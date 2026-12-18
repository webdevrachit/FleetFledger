import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';
import { audit, db, digest, historyScope, HttpError } from './security';
import { id, name } from './validation';
import { LocalPhotoStorage } from './storage';

export const photos = Router();
const storage = new LocalPhotoStorage(process.env.UPLOAD_DIR ?? './data/photos');
const upload = multer({ limits: { fileSize: 8 * 1024 ** 2, files: 1, fields: 2, parts: 3 } });
const uploadLimit = rateLimit({ windowMs: 60_000, limit: 30, keyGenerator: req => req.actor.id,
  message: { error: { message: 'Too many uploads. Wait a minute and retry.' } } });
photos.post('/services/:serviceId/photos', uploadLimit, upload.single('photo'), async (req, res) => {
  const serviceId = id.parse(req.params.serviceId);
  const scope = { id: serviceId, engineerId: req.actor.id, ...historyScope(req.actor) };
  if (!await db.service.findFirst({ where: scope, select: { id: true } })) throw new HttpError(404, 'Service record unavailable.');
  const data = z.object({ phase: z.enum(['BEFORE', 'AFTER']), label: name }).parse(req.body);
  const file = req.file;
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) throw new HttpError(415, 'Upload a JPEG, PNG, or WebP photograph.');
  let full: Buffer;
  let thumbnail: Buffer;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 25_000_000 });
    const { format, pages } = await image.metadata();
    if (!format || !['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) > 1) throw new Error('Unsupported format');
    full = await image.rotate().resize(1800, 1800, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 83 }).toBuffer();
    thumbnail = await sharp(full).resize(440, 440, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
  } catch { throw new HttpError(415, 'The file is not a supported photograph.'); }
  const hash = digest(full);
  const photoId = randomUUID();
  let wroteFiles = false;
  try {
    const photo = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Service" WHERE id = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findFirst({ where: scope, include: { _count: { select: { photos: true } } } });
      if (!service) throw new HttpError(404, 'Service record unavailable.');
      const prior = await tx.photo.findUnique({ where: { serviceId_digest: { serviceId, digest: hash } } });
      if (prior) return prior;
      if (service.status !== 'DRAFT') throw new HttpError(409, 'Submitted photographs cannot be changed.');
      if (service._count.photos >= service.maxPhotos) throw new HttpError(422, 'This service has reached its photo limit.');
      wroteFiles = true;
      await storage.write(photoId + '.jpg', full);
      await storage.write(photoId + '-thumb.jpg', thumbnail);
      const photo = await tx.photo.create({ data: { ...data, id: photoId, serviceId, digest: hash, size: full.length } });
      await audit(tx, req.actor, 'photo.uploaded', photo.id, service.projectId);
      return photo;
    });
    res.status(201).json({ id: photo.id, phase: photo.phase, label: photo.label, createdAt: photo.createdAt });
  } catch (error) {
    if (wroteFiles) {
      // Confirm the database outcome before removing content after an ambiguous commit.
      const committed = await db.photo.findUnique({ where: { id: photoId } }).catch(() => undefined);
      if (committed === null) await Promise.allSettled([storage.remove(photoId + '.jpg'), storage.remove(photoId + '-thumb.jpg')]);
    }
    throw error;
  }
});
photos.get('/photos/:photoId', async (req, res) => {
  const photoId = id.parse(req.params.photoId);
  const photo = await db.photo.findFirst({ where: { id: photoId, service: historyScope(req.actor) } });
  if (!photo) throw new HttpError(404, 'Photograph unavailable.');
  const buffer = await storage.read(photo.id + (req.query.thumb === '1' ? '-thumb.jpg' : '.jpg'));
  res.set('Cache-Control', 'private, no-store').type('jpeg').send(buffer);
});
photos.delete('/photos/:photoId', async (req, res) => {
  const photoId = id.parse(req.params.photoId);
  const scope = { id: photoId, service: { ...historyScope(req.actor), engineerId: req.actor.id } };
  const candidate = await db.photo.findFirst({ where: scope });
  if (!candidate) throw new HttpError(404, 'Photograph unavailable.');
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Service" WHERE id = ${candidate.serviceId} FOR UPDATE`;
    const photo = await tx.photo.findFirst({ where: scope, include: { service: true } });
    if (!photo) return;
    if (photo.service.status !== 'DRAFT') throw new HttpError(409, 'Submitted photographs cannot be changed.');
    await tx.photo.delete({ where: { id: photoId } });
    await audit(tx, req.actor, 'photo.removed', photoId, photo.service.projectId);
  });
  await Promise.allSettled([storage.remove(photoId + '.jpg'), storage.remove(photoId + '-thumb.jpg')]);
  res.sendStatus(204);
});

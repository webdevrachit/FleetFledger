import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { admin, audit, db, historyScope, HttpError, projectScope, superAdmin } from './security';
import { id, name, notes, pageOptions, pageQuery, serviceInput, submission } from './validation';

export const services = Router();
export const serviceInclude = {
  project: { select: { id: true, name: true } },
  engineer: { select: { id: true, name: true } },
  type: true, repair: true, cleaning: { include: { tasks: true } }, components: true,
  photos: { select: { id: true, phase: true, label: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
  asset: { select: { id: true, tag: true, serial: true, brand: true, model: true } },
  statusHistory: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ServiceInclude;
type Included = Prisma.ServiceGetPayload<{ include: typeof serviceInclude }>;
export const presentService = (record: Included) => ({
  ...record,
  type: { ...record.type, name: record.typeName, maxPhotos: record.maxPhotos, minPhotos: record.minPhotos, checklist: record.checklist },
  cleaning: record.cleaning && { observations: record.cleaning.observations, checklist: record.cleaning.tasks },
});

const typeInput = z.object({
  name, workflow: z.enum(['REPAIR', 'CLEAN']), active: z.boolean().default(true),
  minPhotos: z.number().int().min(0).max(12), maxPhotos: z.number().int().min(0).max(12),
  checklist: z.array(name).max(40).refine(labels => new Set(labels).size === labels.length, 'Checklist labels must be unique.'),
}).refine(v => v.minPhotos <= v.maxPhotos, 'Minimum photos cannot exceed maximum.');
services.get('/service-types', async (req, res) => {
  res.json(await db.serviceType.findMany({ where: req.actor.role === 'SUPER_ADMIN' ? {} : { active: true }, orderBy: { name: 'asc' } }));
});
services.post('/service-types', async (req, res) => {
  superAdmin(req.actor);
  const data = typeInput.parse(req.body);
  res.status(201).json(await db.$transaction(async tx => {
    const type = await tx.serviceType.create({ data });
    await audit(tx, req.actor, 'service_type.created', type.id);
    return type;
  }));
});
services.put('/service-types/:typeId', async (req, res) => {
  superAdmin(req.actor);
  const { workflow: _workflow, ...data } = typeInput.parse(req.body);
  const typeId = id.parse(req.params.typeId);
  res.json(await db.$transaction(async tx => {
    const type = await tx.serviceType.update({ where: { id: typeId, workflow: _workflow }, data });
    await audit(tx, req.actor, 'service_type.updated', typeId);
    return type;
  }));
});
services.get('/services', async (req, res) => {
  const q = pageQuery.parse(req.query);
  const where: Prisma.ServiceWhereInput = {
    ...historyScope(req.actor), assetId: q.assetId, projectId: q.projectId,
    status: q.status, typeId: q.typeId,
    ...(q.submitted === undefined ? {} : { submittedAt: q.submitted === 'true' ? { not: null } : null }),
    engineerId: q.mine === 'true' ? req.actor.id : q.engineerId,
    ...(q.q ? { AND: [{ OR: ['tag', 'serial', 'model'].map(field => ({ asset: { [field]: { contains: q.q, mode: 'insensitive' } } })) }] } : {}),
  };
  const direction = q.sort === 'oldest' ? 'asc' : 'desc';
  const chronologicalField = q.submitted === 'true' ? 'submittedAt' : 'createdAt';
  const [rows, total] = await db.$transaction([
    db.service.findMany({ where, include: serviceInclude, ...pageOptions(q), orderBy: [{ [chronologicalField]: direction }, { id: 'desc' }] }),
    db.service.count({ where }),
  ]);
  res.json({ items: rows.map(presentService), total, page: q.page, limit: q.limit });
});
services.get('/services/:serviceId', async (req, res) => {
  const row = await db.service.findFirst({ where: { id: id.parse(req.params.serviceId), ...historyScope(req.actor) }, include: serviceInclude });
  if (!row) throw new HttpError(404, 'Service record unavailable.');
  res.json(presentService(row));
});
services.post('/services', async (req, res) => {
  const input = serviceInput.parse(req.body);
  const row = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Asset" WHERE id = ${input.assetId} FOR UPDATE`;
    const asset = await tx.asset.findFirst({ where: { id: input.assetId, project: projectScope(req.actor) }, include: { project: true } });
    if (!asset) throw new HttpError(404, 'Asset unavailable.');
    const prior = await tx.service.findUnique({ where: { requestId: input.requestId }, include: serviceInclude });
    if (prior) {
      if (prior.engineerId !== req.actor.id || prior.assetId !== asset.id || prior.typeId !== input.typeId ||
          !await tx.project.findFirst({ where: { id: prior.projectId, ...projectScope(req.actor) } })) {
        throw new HttpError(409, 'Service request already used.');
      }
      return prior;
    }
    if (!asset.project.active) throw new HttpError(409, 'This project is archived.');
    const type = await tx.serviceType.findFirst({ where: { id: input.typeId, active: true } });
    if (!type) throw new HttpError(422, 'Select an active service type.');
    const arrivalDate = new Date(input.arrivalDate);
    if (Number.isNaN(arrivalDate.getTime()) || arrivalDate > new Date()) throw new HttpError(422, 'Enter a valid arrival date up to today.');
    const existing = await tx.service.findFirst({
      where: { assetId: asset.id, typeId: type.id, status: 'DRAFT' },
      include: serviceInclude,
    });
    if (existing) {
      if (existing.engineerId === req.actor.id) return existing;
      throw new HttpError(409, 'Another engineer has this service in progress.');
    }
    const service = await tx.service.create({ data: {
      ...input, arrivalDate, projectId: asset.projectId, engineerId: req.actor.id, typeName: type.name,
      checklist: type.checklist, minPhotos: type.minPhotos, maxPhotos: type.maxPhotos,
      statusHistory: { create: { status: 'DRAFT' } },
    }, include: serviceInclude });
    await tx.asset.update({ where: { id: asset.id }, data: {
      status: 'DRAFT', engineerId: req.actor.id,
      lastArrival: asset.lastArrival && asset.lastArrival > arrivalDate ? asset.lastArrival : arrivalDate,
    } });
    await audit(tx, req.actor, 'service.started', service.id, asset.projectId);
    return service;
  });
  res.status(201).json(presentService(row));
});
services.post('/services/:serviceId/submit', async (req, res) => {
  const serviceId = id.parse(req.params.serviceId);
  const input = submission.parse(req.body);
  const result = await db.$transaction(async tx => {
    const scope = { id: serviceId, engineerId: req.actor.id, ...historyScope(req.actor) };
    const pointer = await tx.service.findFirst({ where: scope, select: { assetId: true } });
    if (!pointer) throw new HttpError(404, 'Service record unavailable.');
    await tx.$queryRaw`SELECT id FROM "Asset" WHERE id = ${pointer.assetId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Service" WHERE id = ${serviceId} FOR UPDATE`;
    const row = await tx.service.findFirst({ where: scope, include: serviceInclude });
    if (!row) throw new HttpError(404, 'Service record unavailable.');
    if (row.status !== 'DRAFT') return row;
    if (row.photos.length < row.minPhotos) throw new HttpError(422, `Upload at least ${row.minPhotos} photographs.`);
    if (row.minPhotos >= 2 && (!row.photos.some(p => p.phase === 'BEFORE') || !row.photos.some(p => p.phase === 'AFTER'))) {
      throw new HttpError(422, 'Add at least one before and one after photograph.');
    }
    if (row.type.workflow === 'REPAIR' && (!input.repair || input.cleaning)) throw new HttpError(422, 'Complete the repair details.');
    if (row.type.workflow === 'CLEAN' && (!input.cleaning || input.repair || input.cleaning.completed.some(item => !row.checklist.includes(item)))) {
      throw new HttpError(422, 'Complete the configured cleaning checklist.');
    }
    const submittedAt = new Date();
    const updated = await tx.service.update({ where: { id: serviceId }, data: {
      status: input.status, after: input.after, remarks: input.remarks, submittedAt,
      components: { create: input.components },
      repair: input.repair ? { create: input.repair } : undefined,
      cleaning: input.cleaning ? { create: { observations: input.cleaning.observations, tasks: {
        create: row.checklist.map(label => ({ label, completed: input.cleaning!.completed.includes(label) })),
      } } } : undefined,
      statusHistory: { create: { status: input.status } },
    }, include: serviceInclude });
    const otherDraft = await tx.service.findFirst({ where: { assetId: row.assetId, status: 'DRAFT' }, orderBy: { createdAt: 'desc' } });
    await tx.asset.update({ where: { id: row.assetId }, data: {
      condition: input.after, status: otherDraft ? 'DRAFT' : input.status, lastService: submittedAt,
      engineerId: otherDraft?.engineerId ?? row.engineerId,
    } });
    await audit(tx, req.actor, 'service.submitted', serviceId, row.projectId);
    return updated;
  });
  res.json(presentService(result));
});
services.put('/services/:serviceId/review', async (req, res) => {
  admin(req.actor);
  const serviceId = id.parse(req.params.serviceId);
  const { review } = z.object({ review: notes.min(1) }).parse(req.body);
  const row = await db.service.findFirst({ where: {
    id: serviceId, status: { not: 'DRAFT' }, ...historyScope(req.actor),
  } });
  if (!row) throw new HttpError(404, 'Submitted service unavailable.');
  res.json(await db.$transaction(async tx => {
    const updated = await tx.service.update({ where: { id: serviceId }, data: { review, reviewedAt: new Date() }, include: serviceInclude });
    await audit(tx, req.actor, 'service.reviewed', serviceId, row.projectId);
    return presentService(updated);
  }));
});

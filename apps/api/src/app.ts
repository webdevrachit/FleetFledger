import { resolve } from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import pinoHttp from 'pino-http';
import { Prisma } from '@prisma/client';
import { z, ZodError } from 'zod';
import { authenticate, audit, db, hashPassword, HttpError, issueSession, userFields, verifyPassword } from './security';
import { registry } from './registry';
import { services } from './services';
import { photos } from './photos';
import { reporting } from './reporting';
import { email, name, password } from './validation';

const signupEnabled = () => process.env.SELF_SIGNUP_ENABLED === 'true' ||
  (process.env.SELF_SIGNUP_ENABLED === undefined && process.env.NODE_ENV !== 'production');

export function createApp(adminDist?: string, mobileDist?: string) {
  const app = express();
  app.disable('x-powered-by');
  app.use(pinoHttp({ quietReqLogger: true, autoLogging: process.env.FLEETLEDGER_HTTP_LOG !== 'off', serializers: {
    req: request => ({ method: request.method, url: request.url?.split('?')[0] }),
    res: response => ({ statusCode: response.statusCode }),
  } }));
  app.use(helmet({ contentSecurityPolicy: {
    directives: {
      imgSrc: ["'self'", 'blob:', 'data:'], connectSrc: ["'self'", 'blob:'], scriptSrc: ["'self'"], workerSrc: ["'self'", 'blob:'],
    },
  } }));
  app.use(cors({ origin: (process.env.ADMIN_ORIGIN ?? 'http://localhost:3000').split(',') }));
  app.use(express.json({ limit: '128kb' }));
  app.get('/api/health', async (_req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
      res.json({ status: 'healthy', database: 'up' });
    } catch { res.status(503).json({ status: 'unavailable', database: 'down' }); }
  });
  const api = express.Router();
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/auth/options', (_req, res) => {
    res.json({ signupEnabled: signupEnabled() });
  });
  api.post('/auth/signup', rateLimit({
    windowMs: 60 * 60_000, limit: 8,
    message: { error: { message: 'Too many registration attempts. Try again in an hour.' } },
  }), async (req, res) => {
    if (!signupEnabled()) throw new HttpError(403, 'Contact your administrator to create an account.');
    const input = z.object({ name, email, password }).strict().parse(req.body);
    const hashedPassword = await hashPassword(input.password);
    try {
      await db.$transaction(async tx => {
        const user = await tx.user.create({
          data: { name: input.name, email: input.email, password: hashedPassword, role: 'ENGINEER' },
          select: userFields,
        });
        await audit(tx, user, 'auth.signup', user.id);
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    }
    res.status(202).json({ accepted: true });
  });
  api.post('/auth/login', rateLimit({
    windowMs: 15 * 60_000, limit: 20, skipSuccessfulRequests: true,
    message: { error: { message: 'Too many sign-in attempts. Try again in 15 minutes.' } },
  }), async (req, res) => {
    const input = z.object({ email, password: z.string().min(1).max(128) }).parse(req.body);
    const row = await db.user.findUnique({ where: { email: input.email }, select: { ...userFields, password: true } });
    const valid = await verifyPassword(input.password, row?.password);
    if (!valid || !row?.active) throw new HttpError(401, 'Email or password is incorrect.');
    const user = { id: row.id, email: row.email, name: row.name, role: row.role, active: row.active };
    const token = await issueSession(user.id);
    await audit(db, user, 'auth.login', user.id);
    res.json({ token, user });
  });
  api.use(authenticate);
  api.get('/auth/me', (req, res) => { res.json(req.actor); });
  api.post('/auth/logout', async (req, res) => {
    await db.session.deleteMany({ where: { hash: req.sessionHash } });
    res.sendStatus(204);
  });
  api.use(registry, services, photos, reporting);
  api.use((_req, _res, next) => next(new HttpError(404, 'API endpoint unavailable.')));
  app.use('/api', api);
  if (mobileDist) {
    app.use('/engineer', express.static(resolve(mobileDist), { index: 'index.html' }));
  }
  if (adminDist) app.use(express.static(resolve(adminDist)));
  const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) { next(err); return; }
    if (err instanceof HttpError) { res.status(err.status).json({ error: { message: err.message } }); return; }
    if (err instanceof ZodError) {
      res.status(422).json({ error: { message: 'Check the supplied fields.', fields: err.issues.map(issue => ({
        field: issue.path.join('.'), message: issue.message,
      })) } });
      return;
    }
    if (err instanceof multer.MulterError) {
      res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 422).json({ error: { message: 'Upload one photograph no larger than 8 MB.' } });
      return;
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') { res.status(409).json({ error: { message: 'A record already uses this unique identifier.' } }); return; }
      if (err.code === 'P2025') { res.status(404).json({ error: { message: 'Record unavailable.' } }); return; }
      if (err.code === 'P2003') { res.status(422).json({ error: { message: 'A related record is unavailable.' } }); return; }
    }
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      res.status(err.status).json({ error: { message: 'Invalid or oversized request body.' } }); return;
    }
    req.log.error({ err }, 'Request failed');
    res.status(500).json({ error: { message: 'The service encountered an error. Try again.' } });
  };
  app.use(errorHandler);
  return app;
}

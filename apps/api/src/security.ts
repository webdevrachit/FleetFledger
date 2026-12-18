import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { RequestHandler } from 'express';
import { Prisma, PrismaClient } from '@prisma/client';

export const db = new PrismaClient();
export const userFields = { id: true, name: true, email: true, role: true, active: true } as const;
export type Actor = Prisma.UserGetPayload<{ select: typeof userFields }>;
declare module 'express-serve-static-core' {
  interface Request { actor: Actor; sessionHash: string }
}
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const derive = promisify(scrypt);
export const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export async function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  const key = await derive(password, salt, 64) as Buffer;
  return salt + ':' + key.toString('hex');
}
export async function verifyPassword(password: string, stored?: string) {
  const expected = stored ?? '00000000000000000000000000000000:' + '0'.repeat(128);
  const actual = await hashPassword(password, expected.split(':')[0]);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(actual)) && Boolean(stored);
}
export async function issueSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await db.$transaction([
    db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } }),
    db.session.create({ data: { hash: digest(token), userId, expiresAt: new Date(Date.now() + 12 * 3600_000) } }),
  ]);
  return token;
}
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = /^Bearer ([\w-]{43})$/.exec(req.get('authorization') ?? '')?.[1];
  if (!token) throw new HttpError(401, 'Sign in to continue.');
  const hash = digest(token);
  const session = await db.session.findUnique({ where: { hash }, include: { user: { select: userFields } } });
  if (!session?.user.active || session.expiresAt <= new Date()) throw new HttpError(401, 'Your session has expired.');
  req.actor = session.user;
  req.sessionHash = hash;
  next();
};
export function admin(actor: Actor) {
  if (actor.role === 'ENGINEER') throw new HttpError(403, 'Administrator access required.');
}
export function superAdmin(actor: Actor) {
  if (actor.role !== 'SUPER_ADMIN') throw new HttpError(403, 'Super administrator access required.');
}
export function projectScope(actor: Actor): Prisma.ProjectWhereInput {
  return actor.role === 'SUPER_ADMIN' ? {} : { assignments: { some: { userId: actor.id } } };
}
export async function requireProject(actor: Actor, id: string, write = false) {
  const project = await db.project.findFirst({ where: { id, ...projectScope(actor) } });
  if (!project) throw new HttpError(404, 'Project unavailable.');
  if (write && !project.active) throw new HttpError(409, 'This project is archived.');
  return project;
}
export function historyScope(actor: Actor): Prisma.ServiceWhereInput {
  return {
    project: projectScope(actor),
    ...(actor.role === 'ENGINEER' ? { OR: [{ status: { not: 'DRAFT' } }, { engineerId: actor.id }] } : {}),
  };
}
export const audit = (tx: Prisma.TransactionClient, actor: Actor, action: string, target: string, projectId?: string) =>
  tx.audit.create({ data: { userId: actor.id, action, target, projectId } });

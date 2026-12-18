import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { admin, audit, db, hashPassword, HttpError, projectScope, requireProject, superAdmin, userFields } from './security';
import { assetInput, email, id, name, notes, pageOptions, pageQuery, password } from './validation';

export const registry = Router();
const named = { id: true, name: true } as const;
const projectInclude = { client: true } as const;
const assetInclude = { project: { include: projectInclude }, engineer: { select: named } } as const;
const scopedAsset = (actor: Parameters<typeof projectScope>[0], assetId: string) =>
  ({ id: assetId, project: projectScope(actor) });

registry.get('/users', async (req, res) => {
  admin(req.actor);
  const q = pageQuery.parse(req.query);
  const where: Prisma.UserWhereInput = {
    ...(req.actor.role === 'ADMIN' ? { role: 'ENGINEER', assignments: { some: { project: projectScope(req.actor) } } } : {}),
    OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }],
  };
  const [items, total] = await db.$transaction([
    db.user.findMany({ where, select: userFields, orderBy: [{ name: 'asc' }, { id: 'asc' }], ...pageOptions(q) }),
    db.user.count({ where }),
  ]);
  res.json({ items, total, page: q.page, limit: q.limit });
});
registry.post('/users', async (req, res) => {
  admin(req.actor);
  const input = z.object({ name, email, password, role: z.enum(['ADMIN', 'ENGINEER']), projectId: id.optional() }).parse(req.body);
  if (input.role === 'ADMIN') superAdmin(req.actor);
  if (req.actor.role === 'ADMIN' && !input.projectId) throw new HttpError(422, 'Select an assigned project.');
  if (input.projectId) await requireProject(req.actor, input.projectId, true);
  const hashed = await hashPassword(input.password);
  const user = await db.$transaction(async tx => {
    const user = await tx.user.create({ data: {
      email: input.email, name: input.name, role: input.role, password: hashed,
      assignments: input.projectId ? { create: { projectId: input.projectId } } : undefined,
    }, select: userFields });
    await audit(tx, req.actor, 'user.created', user.id, input.projectId);
    return user;
  });
  res.status(201).json(user);
});
registry.patch('/users/:userId', async (req, res) => {
  superAdmin(req.actor);
  const userId = id.parse(req.params.userId);
  const input = z.object({ active: z.boolean().optional(), name: name.optional(), password: password.optional() }).parse(req.body);
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target || target.role === 'SUPER_ADMIN') throw new HttpError(404, 'Managed user unavailable.');
  const hashed = input.password ? await hashPassword(input.password) : undefined;
  const user = await db.$transaction(async tx => {
    const user = await tx.user.update({ where: { id: userId }, data: { active: input.active, name: input.name, password: hashed }, select: userFields });
    if (input.active === false || hashed) await tx.session.deleteMany({ where: { userId } });
    await audit(tx, req.actor, 'user.updated', userId);
    return user;
  });
  res.json(user);
});

registry.get('/clients', async (req, res) => {
  admin(req.actor);
  res.json(await db.client.findMany({ where: req.actor.role === 'SUPER_ADMIN' ? {} : {
    projects: { some: projectScope(req.actor) },
  }, orderBy: { name: 'asc' } }));
});
registry.post('/clients', async (req, res) => {
  superAdmin(req.actor);
  const data = z.object({ name }).parse(req.body);
  res.status(201).json(await db.$transaction(async tx => {
    const client = await tx.client.create({ data });
    await audit(tx, req.actor, 'client.created', client.id);
    return client;
  }));
});
registry.patch('/clients/:clientId', async (req, res) => {
  superAdmin(req.actor);
  const clientId = id.parse(req.params.clientId);
  const data = z.object({ name }).parse(req.body);
  res.json(await db.$transaction(async tx => {
    const client = await tx.client.update({ where: { id: clientId }, data });
    await audit(tx, req.actor, 'client.updated', client.id);
    return client;
  }));
});

registry.get('/projects', async (req, res) => {
  res.json(await db.project.findMany({ where: projectScope(req.actor), include: projectInclude, orderBy: { name: 'asc' } }));
});
const projectInput = z.object({ name, clientId: id, description: notes.default(''), active: z.boolean().default(true) });
registry.post('/projects', async (req, res) => {
  admin(req.actor);
  const data = projectInput.parse(req.body);
  if (req.actor.role === 'ADMIN' && !await db.client.findFirst({ where: { id: data.clientId, projects: { some: projectScope(req.actor) } } })) {
    throw new HttpError(404, 'Client unavailable.');
  }
  res.status(201).json(await db.$transaction(async tx => {
    const project = await tx.project.create({ data: { ...data, assignments: req.actor.role === 'ADMIN' ? { create: { userId: req.actor.id } } : undefined }, include: projectInclude });
    await audit(tx, req.actor, 'project.created', project.id, project.id);
    return project;
  }));
});
registry.patch('/projects/:projectId', async (req, res) => {
  admin(req.actor);
  const projectId = id.parse(req.params.projectId);
  await requireProject(req.actor, projectId);
  const data = projectInput.omit({ clientId: true }).partial().parse(req.body);
  res.json(await db.$transaction(async tx => {
    const project = await tx.project.update({ where: { id: projectId }, data, include: projectInclude });
    await audit(tx, req.actor, 'project.updated', project.id, project.id);
    return project;
  }));
});
registry.get('/projects/:projectId/assignments', async (req, res) => {
  admin(req.actor);
  const projectId = id.parse(req.params.projectId);
  await requireProject(req.actor, projectId);
  res.json(await db.assignment.findMany({ where: { projectId }, include: { user: { select: userFields } } }));
});
registry.put('/projects/:projectId/assignments/:userId', async (req, res) => {
  admin(req.actor);
  const projectId = id.parse(req.params.projectId);
  const userId = id.parse(req.params.userId);
  const { assigned, canRegister } = z.object({ assigned: z.boolean(), canRegister: z.boolean().default(false) }).parse(req.body);
  await requireProject(req.actor, projectId);
  const user = await db.user.findFirst({ where: {
    id: userId,
    ...(req.actor.role === 'ADMIN' ? { role: 'ENGINEER', assignments: { some: { project: projectScope(req.actor) } } } : { role: { not: 'SUPER_ADMIN' } }),
  } });
  if (!user || (assigned && !user.active)) throw new HttpError(404, 'Managed user unavailable.');
  await db.$transaction(async tx => {
    if (assigned) await tx.assignment.upsert({
      where: { projectId_userId: { projectId, userId } },
      create: { projectId, userId, canRegister }, update: { canRegister },
    });
    else await tx.assignment.deleteMany({ where: { projectId, userId } });
    await audit(tx, req.actor, assigned ? 'assignment.updated' : 'assignment.removed', userId, projectId);
  });
  res.sendStatus(204);
});

registry.get('/assets', async (req, res) => {
  const q = pageQuery.parse(req.query);
  const where: Prisma.AssetWhereInput = {
    project: projectScope(req.actor), projectId: q.projectId, status: q.status,
    OR: ['serial', 'tag', 'brand', 'model', 'id'].map(field => ({ [field]: { contains: q.q, mode: 'insensitive' } })),
  };
  const orderBy: Prisma.AssetOrderByWithRelationInput[] = [
    q.sort === 'tag' ? { tag: 'asc' } : { createdAt: q.sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' },
  ];
  const [items, total] = await db.$transaction([
    db.asset.findMany({ where, include: assetInclude, orderBy, ...pageOptions(q) }), db.asset.count({ where }),
  ]);
  res.json({ items, total, page: q.page, limit: q.limit });
});
registry.get('/assets/lookup', async (req, res) => {
  const value = name.parse(req.query.value);
  const asset = await db.asset.findFirst({ where: {
    project: projectScope(req.actor),
    OR: [{ tag: value.toUpperCase() }, { serial: value.toUpperCase() }, { id: value.toLowerCase() }],
  }, include: assetInclude });
  res.json(asset);
});
registry.get('/assets/:assetId', async (req, res) => {
  const asset = await db.asset.findFirst({ where: scopedAsset(req.actor, id.parse(req.params.assetId)), include: assetInclude });
  if (!asset) throw new HttpError(404, 'Asset unavailable.');
  res.json(asset);
});
registry.post('/assets', async (req, res) => {
  const data = assetInput.parse(req.body);
  await requireProject(req.actor, data.projectId, true);
  if (req.actor.role === 'ENGINEER' && !await db.assignment.findFirst({
    where: { userId: req.actor.id, projectId: data.projectId, canRegister: true },
  })) throw new HttpError(403, 'Asset registration is disabled for this assignment.');
  res.status(201).json(await db.$transaction(async tx => {
    const asset = await tx.asset.create({ data, include: assetInclude });
    await audit(tx, req.actor, 'asset.registered', asset.id, asset.projectId);
    return asset;
  }));
});
registry.patch('/assets/:assetId', async (req, res) => {
  admin(req.actor);
  const assetId = id.parse(req.params.assetId);
  const data = assetInput.partial().omit({ condition: true }).extend({ engineerId: id.nullable().optional() }).parse(req.body);
  const current = await db.asset.findFirst({ where: scopedAsset(req.actor, assetId) });
  if (!current) throw new HttpError(404, 'Asset unavailable.');
  const projectId = data.projectId ?? current.projectId;
  await requireProject(req.actor, projectId, true);
  if (data.engineerId && !await db.assignment.findFirst({ where: { projectId, userId: data.engineerId, user: { role: 'ENGINEER', active: true } } })) {
    throw new HttpError(422, 'Select an active engineer assigned to the project.');
  }
  res.json(await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Asset" WHERE id = ${assetId} FOR UPDATE`;
    const locked = await tx.asset.findFirst({ where: scopedAsset(req.actor, assetId) });
    if (!locked || locked.projectId !== current.projectId) throw new HttpError(409, 'The asset project has changed. Reload and retry.');
    if (projectId !== locked.projectId && await tx.service.count({ where: { assetId, status: 'DRAFT' } })) {
      throw new HttpError(409, 'Submit in-progress work before transferring this asset.');
    }
    const asset = await tx.asset.update({ where: { id: assetId }, data: {
      ...data, engineerId: data.engineerId === undefined && projectId !== locked.projectId ? null : data.engineerId,
    }, include: assetInclude });
    await audit(tx, req.actor, 'asset.updated', assetId, locked.projectId);
    if (projectId !== locked.projectId) await audit(tx, req.actor, 'asset.transferred', assetId, projectId);
    return asset;
  }));
});

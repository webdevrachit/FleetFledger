import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { admin, db, historyScope, projectScope } from './security';
import { pageOptions, pageQuery } from './validation';
import { presentService, serviceInclude } from './services';

export const reporting = Router();
export function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
reporting.get('/dashboard', async (req, res) => {
  admin(req.actor);
  const q = pageQuery.parse(req.query);
  const project = { ...projectScope(req.actor), id: q.projectId };
  const projectAsset = { project };
  const [assets, engineers, activeProjects, pending, completed, repairing, cleaning, groups, byEngineer, recent] = await db.$transaction([
    db.asset.count({ where: projectAsset }),
    db.user.count({ where: { role: 'ENGINEER', ...(req.actor.role !== 'SUPER_ADMIN' || q.projectId ? { assignments: { some: { project } } } : {}) } }),
    db.project.count({ where: { ...project, active: true } }),
    db.service.count({ where: { project, status: { in: ['DRAFT', 'NEEDS_FOLLOW_UP'] } } }),
    db.service.count({ where: { project, status: 'COMPLETED' } }),
    db.asset.count({ where: { project, services: { some: { project, type: { workflow: 'REPAIR' }, status: 'DRAFT' } } } }),
    db.asset.count({ where: { project, services: { some: { project, type: { workflow: 'CLEAN' }, status: 'DRAFT' } } } }),
    db.service.groupBy({ by: ['projectId', 'status'], orderBy: { projectId: 'asc' }, where: { project }, _count: { _all: true } } as const),
    db.service.groupBy({ by: ['engineerId', 'status'], orderBy: { engineerId: 'asc' }, where: { project }, _count: { _all: true } } as const),
    db.service.findMany({ where: { project }, include: serviceInclude, orderBy: { createdAt: 'desc' }, take: 6 }),
  ]);
  const [projects, users] = await Promise.all([
    db.project.findMany({ where: { ...project, id: { in: groups.map(row => row.projectId) } }, select: { id: true, name: true } }),
    db.user.findMany({ where: { id: { in: byEngineer.map(row => row.engineerId) } }, select: { id: true, name: true } }),
  ]);
  res.json({
    assets, engineers, activeProjects, pending, completed, repairing, cleaning,
    progress: projects.map(row => ({ ...row, counts: groups.filter(g => g.projectId === row.id).map(g => ({ status: g.status, count: g._count._all })) })),
    engineersActivity: users.map(row => ({ ...row, counts: byEngineer.filter(g => g.engineerId === row.id).map(g => ({ status: g.status, count: g._count._all })) })),
    recent: recent.map(presentService),
  });
});
reporting.get('/audit', async (req, res) => {
  admin(req.actor);
  const q = pageQuery.parse(req.query);
  const projects = req.actor.role === 'SUPER_ADMIN' ? null : await db.project.findMany({
    where: projectScope(req.actor), select: { id: true },
  });
  const where: Prisma.AuditWhereInput = {
    AND: [{ projectId: q.projectId }, ...(projects ? [{ projectId: { in: projects.map(p => p.id) } }] : [])],
    action: q.q ? { contains: q.q, mode: 'insensitive' } : undefined,
  };
  const [items, total] = await db.$transaction([
    db.audit.findMany({ where, ...pageOptions(q), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { user: { select: { name: true } } } }),
    db.audit.count({ where }),
  ]);
  res.json({ items, total, page: q.page, limit: q.limit });
});
reporting.get('/reports/services.csv', async (req, res) => {
  admin(req.actor);
  const q = pageQuery.parse(req.query);
  const where: Prisma.ServiceWhereInput = {
    ...historyScope(req.actor), projectId: q.projectId, assetId: q.assetId,
    engineerId: q.engineerId, status: q.status, typeId: q.typeId,
  };
  const headers = ['Asset tag', 'Serial', 'Project', 'Engineer', 'Service', 'Status', 'Arrival', 'Submitted', 'Condition before', 'Condition after', 'Remarks'];
  res.attachment('fleetledger-services.csv').type('text/csv; charset=utf-8');
  res.write(headers.map(csvCell).join(',') + '\r\n');
  let cursor: string | undefined;
  try {
    while (!res.destroyed) {
      const rows = await db.service.findMany({
        where,
        select: {
          id: true, asset: { select: { tag: true, serial: true } }, project: { select: { name: true } },
          engineer: { select: { name: true } }, typeName: true, status: true, arrivalDate: true,
          submittedAt: true, before: true, after: true, remarks: true,
        },
        orderBy: { id: 'asc' }, take: 250, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!rows.length) break;
      const chunk = rows.map(row => [
        row.asset.tag, row.asset.serial, row.project.name, row.engineer.name, row.typeName, row.status,
        row.arrivalDate.toISOString().slice(0, 10), row.submittedAt?.toISOString(), row.before, row.after, row.remarks,
      ].map(csvCell).join(',')).join('\r\n') + '\r\n';
      if (!res.write(chunk)) await new Promise<void>(resolve => {
        const finish = () => { res.off('drain', finish); res.off('close', finish); resolve(); };
        res.once('drain', finish);
        res.once('close', finish);
        if (res.destroyed) finish();
      });
      cursor = rows.at(-1)?.id;
    }
    res.end();
  } catch (error) {
    req.log.error({ err: error }, 'CSV export interrupted');
    res.destroy();
  }
});

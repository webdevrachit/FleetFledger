import { cleaningTasks } from '@fleetledger/shared';
import { db, hashPassword } from './security';

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Development seeding is disabled in production.');
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12 || password.startsWith('REPLACE_')) throw new Error('Set a development SEED_PASSWORD in .env.');
  const hashed = await hashPassword(password);
  const created = await db.$transaction(async tx => {
    const client = await tx.client.upsert({ where: { name: 'Northstar · Development' }, update: {}, create: { name: 'Northstar · Development' } });
    const project = await tx.project.upsert({
      where: { clientId_name: { clientId: client.id, name: 'Campus Refresh' } }, update: {},
      create: { name: 'Campus Refresh', clientId: client.id, description: 'Synthetic laptop servicing project.' },
    });
    for (const [local, name, role] of [
      ['owner', 'Development Owner', 'SUPER_ADMIN'],
      ['admin', 'Development Admin', 'ADMIN'],
      ['engineer', 'Development Engineer', 'ENGINEER'],
    ] as const) {
      const email = local + '@fleetledger.test';
      const user = await tx.user.upsert({ where: { email }, update: {}, create: { email, name, role, password: hashed } });
      if (role !== 'SUPER_ADMIN') await tx.assignment.upsert({
        where: { projectId_userId: { projectId: project.id, userId: user.id } }, update: {},
        create: { projectId: project.id, userId: user.id, canRegister: role === 'ENGINEER' },
      });
    }
    for (const [name, workflow, checklist] of [
      ['Repairing', 'REPAIR', []], ['Cleaning', 'CLEAN', cleaningTasks],
    ] as const) await tx.serviceType.upsert({ where: { name }, update: {},
      create: { name, workflow, minPhotos: 2, maxPhotos: 7, checklist: [...checklist] },
    });
    for (const [suffix, brand, model, condition] of [
      ['001', 'Lenovo', 'ThinkPad T14', 'Awaiting inspection'],
      ['002', 'Dell', 'Latitude 5440', 'Minor exterior wear'],
      ['003', 'HP', 'EliteBook 840', 'Good'],
    ]) await tx.asset.upsert({ where: { tag: 'DEV-' + suffix }, update: {}, create: {
      tag: 'DEV-' + suffix, serial: 'FLEET-DEV-' + suffix, brand, model, condition,
      processor: 'Intel Core i5', ram: '16 GB', storage: '512 GB SSD', projectId: project.id,
    } });
    return project;
  });
  console.info('Synthetic data seeded for ' + created.name + '. See LOCAL_SETUP.md for account addresses.');
}
seed().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect()); 

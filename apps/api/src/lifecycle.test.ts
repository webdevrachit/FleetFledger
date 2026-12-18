import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { once } from 'node:events';
import { test } from 'node:test';
import sharp from 'sharp';
import type { Asset, Page, Project, Service, ServiceType, Session } from '@fleetledger/shared';
import { csvCell } from './reporting';
import { db, hashPassword, verifyPassword } from './security';

test('scrypt credentials and spreadsheet-safe CSV values', async () => {
  const password = randomUUID();
  const stored = await hashPassword(password);
  assert.equal(await verifyPassword(password, stored), true);
  assert.equal(await verifyPassword('incorrect', stored), false);
  assert.equal(await verifyPassword(password), false);
  assert.notEqual(await hashPassword(password), stored);
  assert.equal(csvCell('=example'), '"\'=example"');
  assert.equal(csvCell('A,"B"'), '"A,""B"""');
});

test('PostgreSQL lifecycle, access control, report, and storage integration', async t => {
  if (process.env.NODE_ENV === 'production') throw new Error('Use a development database for integration tests.');
  const suffix = randomUUID();
  await mkdir(join(process.cwd(), 'data'), { recursive: true });
  const directory = await mkdtemp(join(process.cwd(), 'data', 'qa-'));
  process.env.UPLOAD_DIR = directory;
  const { createApp } = await import('./app');
  let server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  let address = server.address();
  assert.ok(address && typeof address !== 'string');
  let base = 'http://127.0.0.1:' + address.port + '/api';
  const password = 'Development!' + suffix;
  const credentials = { email: suffix + '@fleetledger.test', password };
  const hashed = await hashPassword(password);
  const owner = await db.user.create({ data: { ...credentials, password: hashed, name: 'Synthetic QA owner', role: 'SUPER_ADMIN' } });
  const users = [owner.id];
  const typeIds: string[] = [];
  t.after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    const projects = await db.project.findMany({ where: { clientId: clientId ?? 'unused' }, select: { id: true } });
    const ids = projects.map(project => project.id);
    const service = { projectId: { in: ids } };
    await db.$transaction([
      db.cleaningItem.deleteMany({ where: { cleaning: { service } } }),
      db.cleaning.deleteMany({ where: { service } }), db.repair.deleteMany({ where: { service } }),
      db.photo.deleteMany({ where: { service } }), db.component.deleteMany({ where: { service } }),
      db.statusHistory.deleteMany({ where: { service } }), db.service.deleteMany({ where: service }),
      db.asset.deleteMany({ where: service }), db.audit.deleteMany({ where: { userId: { in: users } } }),
      db.assignment.deleteMany({ where: service }), db.user.deleteMany({ where: { id: { in: users } } }),
      db.project.deleteMany({ where: { id: { in: ids } } }),
      db.client.deleteMany({ where: { id: clientId ?? 'unused' } }), db.serviceType.deleteMany({ where: { id: { in: typeIds } } }),
    ]);
    await db.$disconnect();
    await rm(directory, { recursive: true, force: true });
  });
  async function call<T>(path: string, expected: number, token = '', method = 'GET', data?: unknown) {
    const form = data instanceof FormData;
    const response = await fetch(base + path, { method, headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(data !== undefined && !form ? { 'Content-Type': 'application/json' } : {}),
    }, body: data === undefined ? undefined : form ? data : JSON.stringify(data) });
    if (response.status !== expected) assert.fail(path + ' returned ' + response.status + ': ' + await response.text());
    if (expected === 204) return undefined as T;
    if (response.headers.get('content-type')?.includes('json')) return await response.json() as T;
    return response as T;
  }
  const login = (email: string) => call<Session>('/auth/login', 200, '', 'POST', { email, password });
  await call('/health', 200);
  await call('/auth/login', 401, '', 'POST', { ...credentials, password: 'wrong' });
  const root = (await login(credentials.email)).token;
  const clientId = (await call<{ id: string }>('/clients', 201, root, 'POST', { name: 'Synthetic ' + suffix })).id;
  const project = await call<Project>('/projects', 201, root, 'POST', { name: 'Repair QA', clientId });
  const outsiderProject = await call<Project>('/projects', 201, root, 'POST', { name: 'Other QA', clientId });
  async function createUser(role: string, projectId: string) {
    const email = randomUUID() + '@fleetledger.test';
    const user = await call<{ id: string }>('/users', 201, root, 'POST', { name: role, email, password, role, projectId });
    users.push(user.id);
    return { id: user.id, email, token: (await login(email)).token };
  }
  const signup = { name: 'Self-registered engineer', email: 'signup-' + credentials.email, password };
  await call('/auth/signup', 422, '', 'POST', { ...signup, role: 'SUPER_ADMIN' });
  const priorSignup = process.env.SELF_SIGNUP_ENABLED;
  process.env.SELF_SIGNUP_ENABLED = 'false';
  try {
    assert.deepEqual(await call('/auth/options', 200), { signupEnabled: false });
    await call('/auth/signup', 403, '', 'POST', signup);
  } finally {
    process.env.SELF_SIGNUP_ENABLED = 'true';
  }
  try {
    assert.deepEqual(await call('/auth/options', 200), { signupEnabled: true });
    await call('/auth/signup', 202, '', 'POST', signup);
    await call('/auth/signup', 202, '', 'POST', { ...signup, password: 'Different-password' });
  } finally {
    if (priorSignup === undefined) delete process.env.SELF_SIGNUP_ENABLED;
    else process.env.SELF_SIGNUP_ENABLED = priorSignup;
  }
  const newEngineer = await login(signup.email);
  users.push(newEngineer.user.id);
  assert.equal(newEngineer.user.role, 'ENGINEER');
  assert.deepEqual(await call('/projects', 200, newEngineer.token), []);
  await call('/projects/' + project.id + '/assignments/' + newEngineer.user.id, 204, root, 'PUT', { assigned: true });
  assert.equal((await call<Project[]>('/projects', 200, newEngineer.token))[0].id, project.id);
  const admin = await createUser('ADMIN', project.id);
  const engineer = await createUser('ENGINEER', project.id);
  const outsider = await createUser('ENGINEER', outsiderProject.id);
  await call('/dashboard', 403, engineer.token);
  await call('/projects', 201, admin.token, 'POST', { name: 'Admin QA', clientId });
  const assetData = { projectId: project.id, tag: 'QA-' + suffix, serial: 'SERIAL-' + suffix,
    brand: 'Example', model: 'Notebook', processor: 'Test CPU', ram: '8 GB', storage: '256 GB', condition: 'Faulty' };
  await call('/assets', 403, engineer.token, 'POST', assetData);
  await call('/projects/' + project.id + '/assignments/' + engineer.id, 204, admin.token, 'PUT', { assigned: true, canRegister: true });
  const asset = await call<Asset>('/assets', 201, engineer.token, 'POST', assetData);
  await call('/assets', 409, engineer.token, 'POST', { ...assetData, serial: assetData.serial.toLowerCase() });
  await call('/assets/' + asset.id, 404, outsider.token);
  assert.equal((await call<Page<Asset>>('/assets?q=' + asset.serial, 200, engineer.token)).items[0].id, asset.id);
  const type = async (workflow: 'REPAIR' | 'CLEAN') => {
    const result = await call<ServiceType>('/service-types', 201, root, 'POST', {
      name: suffix + workflow, workflow, minPhotos: workflow === 'REPAIR' ? 2 : 0, maxPhotos: 7,
      checklist: workflow === 'CLEAN' ? ['Screen', 'Keyboard'] : [],
    });
    typeIds.push(result.id);
    return result;
  };
  const repair = await type('REPAIR');
  const cleaning = await type('CLEAN');
  const arrivalDate = new Date().toISOString().slice(0, 10);
  const start = (typeId: string, requestId: string, before: string) =>
    call<Service>('/services', 201, engineer.token, 'POST', { assetId: asset.id, typeId, requestId, before, arrivalDate });
  const requestId = randomUUID();
  const task = await start(repair.id, requestId, 'Faulty');
  assert.equal((await start(repair.id, requestId, 'Faulty')).id, task.id);
  await call('/services/' + task.id, 404, outsider.token);
  const submitPath = '/services/' + task.id + '/submit';
  const repairBody = { after: 'Working', status: 'COMPLETED', remarks: 'Bench QA', repair: {
    problem: 'Does not boot', diagnosis: 'Missing storage', actions: 'Replaced SSD', tests: 'Boot passed',
  }, components: [
    { name: 'SSD', action: 'MISSING', details: 'No drive' }, { name: 'Battery', action: 'FAULTY', details: 'Low capacity' },
    { name: 'SSD', action: 'REPLACED', details: 'Synthetic replacement' }, { name: 'Keyboard', action: 'REPAIRED', details: 'Reseated' },
  ] };
  await call(submitPath, 422, engineer.token, 'POST', repairBody);
  function form(bytes: Uint8Array, phase: string) {
    const result = new FormData();
    result.append('phase', phase); result.append('label', 'Laptop ' + phase);
    result.append('photo', new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), 'photo.jpg');
    return result;
  }
  const photos = '/services/' + task.id + '/photos';
  await call(photos, 415, engineer.token, 'POST', form(new Uint8Array([1, 2]), 'BEFORE'));
  const image = async (background: string) => sharp({ create: { width: 32, height: 32, channels: 3, background } }).jpeg().toBuffer();
  const before = await image('#2b6040');
  const after = await image('#c8df88');
  const photo = await call<{ id: string }>(photos, 201, engineer.token, 'POST', form(before, 'BEFORE'));
  assert.equal((await call<{ id: string }>(photos, 201, engineer.token, 'POST', form(before, 'BEFORE'))).id, photo.id);
  await call(photos, 201, engineer.token, 'POST', form(after, 'AFTER'));
  await call('/photos/' + photo.id, 401);
  await call('/photos/' + photo.id, 404, outsider.token);
  const preview = await call<Response>('/photos/' + photo.id + '?thumb=1', 200, admin.token);
  assert.equal(preview.headers.get('content-type'), 'image/jpeg');
  assert.equal(preview.headers.get('cache-control'), 'private, no-store');
  await preview.arrayBuffer();
  const saved = await call<Service>(submitPath, 200, engineer.token, 'POST', repairBody);
  assert.equal(saved.components.length, 4);
  assert.equal(saved.photos.length, 2);
  await call('/photos/' + photo.id, 409, engineer.token, 'DELETE');
  await call(submitPath, 200, engineer.token, 'POST', { ...repairBody, after: 'Retry cannot overwrite' });
  const next = await start(cleaning.id, randomUUID(), 'Working');
  const cleaned = await call<Service>('/services/' + next.id + '/submit', 200, engineer.token, 'POST', {
    after: 'Clean', status: 'COMPLETED', cleaning: { observations: 'Synthetic inspection', completed: ['Screen'] },
  });
  assert.equal(cleaned.cleaning?.checklist.filter(item => item.completed).length, 1);
  await call('/services/' + next.id + '/review', 200, admin.token, 'PUT', { review: 'Reviewed' });
  const report = await call<Response>('/reports/services.csv?assetId=' + asset.id, 200, admin.token);
  assert.match(await report.text(), new RegExp(asset.tag));
  await call('/dashboard?projectId=' + project.id, 200, admin.token);
  await call('/audit?projectId=' + project.id, 200, admin.token);
  await new Promise<void>(resolve => server.close(() => resolve()));
  await db.$disconnect();
  await assert.rejects(() => fetch(base + '/health', { signal: AbortSignal.timeout(2000) }));
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = 'http://127.0.0.1:' + address.port + '/api';
  const timeline = await call<Page<Service>>('/services?assetId=' + asset.id, 200, admin.token);
  assert.equal(timeline.total, 2);
  assert.equal(timeline.items.find(row => row.id === task.id)?.after, 'Working');
  assert.equal((await call<Asset>('/assets/' + asset.id, 200, engineer.token)).condition, 'Clean');
  assert.ok((await call<Response>('/photos/' + photo.id, 200, admin.token)).headers.get('content-type')?.includes('jpeg'));
  await call('/users/' + engineer.id, 200, root, 'PATCH', { active: false });
  await call('/auth/me', 401, engineer.token);
  await call('/auth/login', 401, '', 'POST', { email: engineer.email, password });
  await call('/services/' + task.id, 200, admin.token);
  await call('/auth/logout', 204, admin.token, 'POST');
  await call('/auth/me', 401, admin.token);
});

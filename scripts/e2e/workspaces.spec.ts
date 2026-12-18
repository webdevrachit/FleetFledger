import { test, expect } from '@playwright/test';

const password = process.env.SEED_PASSWORD ?? '';
test('admin uses the registry and report on phone and desktop widths', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByLabel('Email address').fill('admin@fleetledger.test');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Fleet at a glance' })).toBeVisible();
  await page.getByRole('button', { name: 'All services' }).click();
  await expect(page.getByRole('heading', { name: 'Service records' })).toBeVisible();
  await page.getByRole('button', { name: 'Workspace menu' }).click();
  await page.getByRole('button', { name: 'Laptop assets', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('searchbox', { name: 'Search assets' }).fill('DEV-001');
  const assetLink = page.getByRole('button', { name: 'DEV-001', exact: true });
  await assetLink.click();
  await expect(page.getByRole('heading', { name: 'Lifecycle timeline' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('fleetledger-services.csv');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole('heading', { name: 'Lifecycle timeline' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(assetLink).toBeFocused();
});

test('engineer browser recovers from network failure and opens laptop details', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/engineer/');
  await expect(page.getByText('Engineer workspace', { exact: true })).toBeVisible();
  await page.getByLabel('Email address').fill('engineer@fleetledger.test');
  await page.getByLabel('Password').fill(password);
  await page.route('**/api/auth/login', route => route.abort());
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Cannot reach FleetLedger. Check your connection and retry.')).toBeVisible();
  await page.unroute('**/api/auth/login');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Engineer dashboard', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Find a laptop' }).click();
  await page.getByLabel('Search tag, serial or model').fill('DEV-002');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('Dell Latitude 5440', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Open laptop,/ }).click();
  await expect(page.getByText('Lifecycle timeline', { exact: true })).toBeVisible();
});

test('an engineer can sign up and sign in on a narrow phone', async ({ page }) => {
  const email = 'browser-' + crypto.randomUUID() + '@fleetledger.test';
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient();
  try {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/engineer/');
    await page.getByRole('button', { name: 'Create an engineer account' }).click();
    await page.getByLabel('Full name').fill('Synthetic QA signup');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByText(/You can sign in if this is your new account/)).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('Awaiting project assignment')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally {
    await db.$transaction([
      db.audit.deleteMany({ where: { user: { email } } }), db.session.deleteMany({ where: { user: { email } } }),
      db.user.deleteMany({ where: { email } }),
    ]);
    await db.$disconnect();
  }
});

test('engineer captures, retries an interrupted upload, and submits cleaning', async ({ page, request }) => {
  const login = await request.post('/api/auth/login', {
    data: { email: 'engineer@fleetledger.test', password },
  });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  const headers = { Authorization: 'Bearer ' + token };
  const projects = await (await request.get('/api/projects', { headers })).json();
  const project = projects.find((project: { name: string }) => project.name === 'Campus Refresh');
  expect(project).toBeTruthy();
  const code = 'QA-' + crypto.randomUUID();
  const response = await request.post('/api/assets', { headers, data: {
    projectId: project.id, tag: code, serial: code + '-SERIAL', brand: 'Synthetic', model: 'Browser QA',
    processor: 'Test CPU', ram: '8 GB', storage: '256 GB', condition: 'Dusty',
  } });
  expect(response.status()).toBe(201);
  const asset = await response.json();
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient();
  try {
    const types = await (await request.get('/api/service-types', { headers })).json();
    const cleaning = types.find((type: { name: string }) => type.name === 'Cleaning');
    const target = Math.min(cleaning.maxPhotos, Math.max(2, cleaning.minPhotos));
    expect(target).toBeGreaterThanOrEqual(2);
    await page.setViewportSize({ width: 430, height: 932 });
    await page.context().grantPermissions(['camera']);
    // Use a different camera frame per reopening so deduplication cannot mistake
    // matching simulated input for another view of the device.
    await page.addInitScript(() => {
      let opened = 0;
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 320;
        const context = canvas.getContext('2d')!;
        const hue = (opened++ * 59) % 360;
        const stream = canvas.captureStream(20);
        const track = stream.getVideoTracks()[0];
        const draw = () => {
          context.fillStyle = `hsl(${hue} 70% 45%)`;
          context.fillRect(0, 0, canvas.width, canvas.height);
        };
        draw();
        const timer = window.setInterval(() => {
          if (track.readyState === 'ended') window.clearInterval(timer);
          else draw();
        }, 50);
        return stream;
      };
    });
    await page.goto('/engineer/');
    await page.getByLabel('Email address').fill('engineer@fleetledger.test');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('button', { name: 'Find a laptop' }).click();
    await page.getByLabel('Search tag, serial or model').fill(code);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByRole('button', { name: /^Open laptop,/ }).click();
    await page.getByRole('button', { name: 'Start service' }).click();
    await expect(page.getByText('No previous service is available for this laptop.')).toBeVisible();
    await page.getByRole('radio', { name: 'Select Cleaning', exact: true }).click();
    await page.getByRole('button', { name: 'Open service form' }).click();
    await page.getByRole('button', { name: 'Open camera' }).click();
    const permission = page.getByRole('button', { name: 'Allow camera access' });
    await permission.waitFor({ state: 'visible', timeout: 2500 }).catch(() => undefined);
    if (await permission.isVisible()) await permission.click();
    await page.getByRole('button', { name: 'Take photograph' }).click();
    await expect(page.getByLabel('Photograph preview')).toBeVisible();
    const uploadEndpoint = '**/api/services/*/photos';
    await page.route(uploadEndpoint, route => route.abort());
    await page.getByRole('button', { name: 'Upload photograph', exact: true }).click();
    await expect(page.getByText('Upload interrupted. Your photograph is ready to retry.')).toBeVisible();
    await expect(page.getByLabel('Photograph preview')).toBeVisible();
    await page.unroute(uploadEndpoint);
    await page.getByRole('button', { name: 'Retry upload' }).click();
    await expect(page.getByText(/1 uploaded/)).toBeVisible();
    for (let number = 2; number <= target; number++) {
      if (number === target) await page.getByRole('button', { name: 'After', exact: true }).click();
      await page.getByLabel('Photograph label').fill('Condition view ' + number);
      await page.getByRole('button', { name: 'Open camera' }).click();
      await page.getByRole('button', { name: 'Take photograph' }).click();
      await expect(page.getByLabel('Photograph preview')).toBeVisible();
      await page.getByRole('button', { name: 'Upload photograph', exact: true }).click();
      await expect(page.getByText(new RegExp('^' + number + ' uploaded'))).toBeVisible();
    }
    await page.getByLabel('Component or custom name').fill('Battery');
    await page.getByRole('button', { name: 'Add component entry' }).click();
    await page.getByLabel('Component or custom name').fill('Keyboard');
    await page.getByRole('button', { name: 'faulty', exact: true }).click();
    await page.getByRole('button', { name: 'Add component entry' }).click();
    await page.getByRole('checkbox', { name: /Screen cleaning/ }).click();
    await page.getByLabel('Condition after service').fill('Clean and inspected');
    await page.getByRole('button', { name: 'Review submission' }).click();
    await page.getByRole('button', { name: 'Submit service', exact: true }).click();
    await expect(page.getByText('Service submitted', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'View laptop history' }).click();
    await expect(page.getByText('Lifecycle timeline', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Start service' }).click();
    await expect(page.getByText('Condition after previous service')).toBeVisible();
    await expect(page.getByText('Clean and inspected', { exact: true }).and(page.locator('div'))).toBeVisible();
    await expect(page.getByText('Missing parts')).toBeVisible();
    await expect(page.getByText('Battery', { exact: true })).toBeVisible();
    await expect(page.getByText('Faulty parts')).toBeVisible();
    await expect(page.getByText('Keyboard', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Condition view ' + target })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(430);
  } finally {
    const { rm } = await import('node:fs/promises');
    const { resolve } = await import('node:path');
    const service = { assetId: asset.id };
    const photos = await db.photo.findMany({ where: { service }, select: { id: true } });
    const serviceIds = (await db.service.findMany({ where: service, select: { id: true } })).map(row => row.id);
    await db.$transaction([
      db.cleaningItem.deleteMany({ where: { cleaning: { service } } }),
      db.cleaning.deleteMany({ where: { service } }),
      db.statusHistory.deleteMany({ where: { service } }),
      db.component.deleteMany({ where: { service } }),
      db.photo.deleteMany({ where: { service } }),
      db.service.deleteMany({ where: service }),
      db.audit.deleteMany({ where: { target: { in: [asset.id, ...serviceIds, ...photos.map(row => row.id)] } } }),
      db.asset.delete({ where: { id: asset.id } }),
    ]);
    for (const photo of photos) for (const file of [photo.id + '.jpg', photo.id + '-thumb.jpg']) {
      await rm(resolve(process.env.UPLOAD_DIR ?? './data/photos', file), { force: true });
    }
    await db.$disconnect();
  }
});

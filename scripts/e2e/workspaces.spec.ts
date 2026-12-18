import { test, expect } from '@playwright/test';

const password = process.env.SEED_PASSWORD ?? '';
test('admin signs in, filters the registry, and opens asset history', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email address').fill('admin@fleetledger.test');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible();
  await page.getByRole('button', { name: 'Laptop assets', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search assets' }).fill('DEV-001');
  await page.getByRole('button', { name: 'DEV-001', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lifecycle timeline' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('fleetledger-services.csv');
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
  await page.getByRole('button', { name: 'Open laptop' }).click();
  await expect(page.getByText('Lifecycle timeline', { exact: true })).toBeVisible();
});

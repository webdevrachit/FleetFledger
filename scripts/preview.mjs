import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

for (const [name, directory] of Object.entries({ ADMIN_DIST: 'apps/admin/dist', MOBILE_DIST: 'apps/mobile/dist' })) {
  if (!existsSync(resolve(directory, 'index.html'))) throw new Error('Run npm run build before starting the preview.');
  process.env[name] = resolve(directory);
}
process.env.PORT = process.env.PREVIEW_PORT ?? '3000';
await import('../apps/api/src/index.ts');

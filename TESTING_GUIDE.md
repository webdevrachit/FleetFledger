# Testing guide

Run `npm run typecheck`, `npm run lint`, and `CI=1 npm run build`. For the PostgreSQL integration suite, apply both migrations to a development database and run `FLEETLEDGER_HTTP_LOG=off npm test`. The tests create isolated synthetic records, run the API on an ephemeral local port, and remove their fixtures after the test.

For browser end-to-end checks, build and seed the app, start `npm run preview`, and run `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e` if system Chromium is installed. Otherwise run Playwright's Chromium install and omit `CHROMIUM_PATH`. Set `E2E_URL` to a reachable development preview when testing somewhere other than localhost. The default test credentials come from `.env`.

The API suite exercises signup configuration, role and project boundaries, duplicate signup handling, valid and invalid login, project creation, permissions, engineer assignments, duplicate rejection, asset search, independent repair and cleaning submissions, component actions, image validation and retry deduplication, thumbnails and protected image access, CSV, audit, restart persistence, and account deactivation.

The Chromium suite checks a 320 px phone layout, signup, connectivity recovery, camera upload retry, and the next visit’s conditions, photo thumbnails, and component notes.

On physical devices, check camera permission grant and denial, front and rear camera differences across devices, before/after captures, retake and deletion, seven photos on a typical service, deliberate connection interruption and retry, temporary cache cleanup, printed QR and barcode variants, SecureStore session restoration, and the complete first-service and return-service scenario. A browser harness with Chromium's simulated camera cannot validate native camera, scanner, storage, or memory behavior.

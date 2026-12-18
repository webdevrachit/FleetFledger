# Local setup

## Database and dependencies

Use Node 22 or newer and npm. Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` and update `DATABASE_URL` with the same password. Set a local synthetic `SEED_PASSWORD` of at least 12 characters.

```sh
npm ci
docker compose up -d --wait
npm run db:generate
npm run db:migrate
npm run db:seed
```

Without Docker, start a local PostgreSQL 16 instance, create a dedicated `fleetledger` login and database owned by that login, set `DATABASE_URL`, then run the same Prisma commands. FleetLedger needs no additional PostgreSQL extensions. On managed Cloud, the working Docker endpoint for this instance was `/run/codex-docker/docker.sock` through an approved command.

Seed logins are `owner@fleetledger.test`, `admin@fleetledger.test`, and `engineer@fleetledger.test`, each using the synthetic `SEED_PASSWORD`. Seeding is idempotent and leaves existing account passwords intact.

Self-registration is on by default in development. Set `SELF_SIGNUP_ENABLED=false` to disable it. In production, leave it disabled for administrator-provisioned accounts, or enable it only after deciding how your organization will verify identities. FleetLedger does not send verification or password reset emails. An owner can assign an engineer from the **Projects → Manage assignments** interface and reset a password from **Users**. Verify the engineer’s identity before assigning a project.

New seed configurations require six to seven photographs, including at least one before and one after. Owners can edit these limits under **Service types**. Existing workflows keep their configured limits until edited. Existing drafts keep the rules from their creation.

In separate terminals, start the API with `npm run dev:api`, dashboard with `npm run dev:admin`, and Metro with `npm run dev:mobile`. The default API port is 4000 and the Vite admin port is 3000. For a single-origin build, run `CI=1 npm run build` and then `npm run preview`. Open the admin root and `/engineer/` on port 3000.

`UPLOAD_DIR` must be writable and outside served static directories. `ADMIN_ORIGIN` is a comma-separated CORS allowlist for separate browser origins. `PREVIEW_PORT` overrides the single-origin preview port. Keep `.env` and photo backups private.

## Development reset

For a deliberately disposable database, run `npx prisma migrate reset --schema apps/api/prisma/schema.prisma`, then `npm run db:seed`. Delete the matching development photo directory only if you also intend to discard its uploads. Reset removes existing database history. On Docker, `docker compose down` stops the service and retains its volume.

## Testing on an iPhone

The authenticated Codex HTTP preview on port 3000 serves both browser workspaces. Open the owner-only preview from Codex and use the engineer path for mobile browser testing. Camera access depends on browser permission and whether the preview opens in a secure top-level page. Native barcode scanning is available in the Expo application. The browser accepts serials and tags through search.

For a native test, Metro and the API are two separate connections. On an authorized development network where the phone can reach the development host, run `EXPO_PUBLIC_API_URL=http://<reachable-development-host>:4000 npm run dev:mobile -- --lan`. Scan the Metro QR code in a compatible Expo Go build. The physical phone's localhost reaches the phone itself. The Codex owner-authenticated HTTP preview generally requires browser cookies and is not a drop-in native API endpoint. Metro tunnel, if available, forwards Metro only. Confirm the device can reach an explicitly approved development API endpoint before using it.

If the installed Expo Go version cannot run SDK 54, use an SDK 54 development client. On a macOS host with Xcode and device signing, run `npx expo install expo-dev-client` in `apps/mobile`, set the reachable API URL, run `npx expo run:ios --device`, and launch Metro with `npx expo start --dev-client --lan`. Android uses the same development client with `npx expo run:android --device` on a host with the Android SDK. The Linux Cloud workspace can export the JavaScript bundles. Physical iOS installation requires Apple tooling and signing. Use the browser preview for this Cloud session.

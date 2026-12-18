# Architecture

The npm monorepo uses TypeScript, Express 5, Prisma 6, PostgreSQL 16, React 19 and Expo SDK 54. Expo SDK 54 aligns with React Native 0.81 and React 19.1. Node 22 or newer runs local tools. The lockfile pins resolved dependencies.

The API mounts registry, service, photo, and reporting routes under `/api`. Route handlers validate input with Zod. Prisma provides typed data access and transactions. Central authentication middleware loads the current role and active state on each request. Project scoping is applied in database queries, including history, images, audit lists, and CSV exports.

Passwords use scrypt with per-user salts. Sessions use random 256-bit bearer tokens, hashed in the database, with a 12-hour fixed expiry and explicit logout. Deactivation and administrator password reset revoke existing sessions. Mobile saves its token in Expo SecureStore. Browser sessions stay in memory. Login rate limiting uses the immediate peer address in this single-instance development configuration. Upload rate limiting uses the authenticated user.

Asset and service row locks serialize draft creation, transfers, photo additions and submissions. Service completion writes component records, repair or cleaning details, status history, asset state, and audit activity in one database transaction. A client-generated request ID or existing same-workflow draft makes start retries safe. A submitted record response is returned on a valid submission retry.

Images are decoded under a pixel limit, restricted to supported formats, re-encoded to JPEG without original metadata, and written atomically. SHA-256 hashes of normalized bytes deduplicate uploads within a service. Thumbnails use the same access check as full photographs. Photos reference the asset, project and engineer through their immutable service relation. The storage interface accepts write, read and remove operations for a future private object store. Filesystem and database are separate resources. Interrupted processes can leave an orphan file, so both stores need backup and reconciliation in production.

The browser preview serves the admin build at `/`, the Expo web build at `/engineer/`, and the API on the same origin. List endpoints cap page size at 100. Service reports stream rows in batches. Photos load on demand. Common relational lookups have indexes. General substring matching can become a scan and should be profiled against larger real workloads before production sizing.

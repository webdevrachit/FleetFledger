# REST API

Base path is `/api`. Except for health and the public authentication routes, send `Authorization: Bearer <token>`. A resource outside the caller's project scope returns 404. Invalid input may return 422 with `error.fields`. Duplicate identifiers and incompatible state transitions return 409. Successful list endpoints documented as paginated return `items`, `total`, `page`, and `limit`.

| Method and route | Purpose |
| --- | --- |
| GET `/health` | Database readiness |
| GET `/auth/options` | Returns whether engineer self-registration is enabled |
| POST `/auth/signup` | Accepts name, email, and password. New accounts are engineers with no project grants. Returns 202 for both new and already-registered email addresses |
| POST `/auth/login` | Email and password to bearer token and user |
| GET `/auth/me`, POST `/auth/logout` | Session profile and revocation |
| GET/POST `/clients`, PATCH `/clients/:id` | List, create, rename clients |
| GET/POST `/projects`, PATCH `/projects/:id` | List, create, edit or archive projects |
| GET `/projects/:id/assignments` | List project users and registration grants |
| PUT `/projects/:id/assignments/:userId` | Set `assigned` and `canRegister` |
| GET/POST `/users`, PATCH `/users/:id` | Search, create, deactivate/reactivate, or reset managed accounts |
| GET/POST `/assets` | Search/list and register an asset |
| GET `/assets/lookup?value=...` | Exact authorized tag, serial or UUID lookup, returning asset or null |
| GET/PATCH `/assets/:id` | View asset or update registry, assignment, and project |
| GET/POST `/service-types`, PUT `/service-types/:id` | Read or configure workflow types |
| GET/POST `/services` | Search/list or start a draft |
| GET `/services/:id` | Get a service and its detail rows |
| POST `/services/:id/submit` | Submit a repair or cleaning service |
| PUT `/services/:id/review` | Set administrator review remarks |
| POST `/services/:id/photos` | Multipart upload to an owned draft |
| GET `/photos/:id` | Stream JPEG, with `thumb=1` for thumbnail |
| DELETE `/photos/:id` | Remove a photo from an owned draft |
| GET `/dashboard` | Project-scoped aggregates and activity |
| GET `/audit` | Paginated authorized audit events |
| GET `/reports/services.csv` | Stream project or asset service CSV |

Use `page` and `limit` for assets, users, services and audit. Asset lists support `q`, `projectId`, `status` and `sort`. Services support `q`, `assetId`, `projectId`, `engineerId`, `typeId`, `status`, `mine` and `submitted`. The same identifier and status filters are available on CSV, excluding free-text search. Dashboard supports `projectId`. Audit supports `projectId` and event substring `q`.

Start a service with `requestId` (client UUID), `assetId`, `typeId`, `arrivalDate` (YYYY-MM-DD), and `before`. Submit with `after`, `status` (`COMPLETED` or `NEEDS_FOLLOW_UP`), optional `remarks`, `components` (name, action, details), and the corresponding details object. Repair uses `repair` with `problem`, `diagnosis`, `actions`, `tests`. Cleaning uses `cleaning` with `observations` and `completed` (checklist labels). Upload requires multipart fields `label`, `phase` (`BEFORE` or `AFTER`), and a `photo` file no larger than 8 MiB.

For `submitted=true`, services are ordered by submission time. This powers the previous-visit summary.

# Database schema

The source of truth is [schema.prisma](apps/api/prisma/schema.prisma) and the versioned [migration history](apps/api/prisma/migrations).

| Model | Relationship and constraints |
| --- | --- |
| User | Unique normalized email, role enum, active flag |
| Session | Token hash primary key, user FK, expiry index |
| Client | Unique name, one-to-many projects |
| Project | Client FK, unique client/name pair, active flag |
| Assignment | Composite project/user key and registration grant. Supports both engineers and scoped administrators |
| Asset | Unique serial and tag, current project and optional engineer FK. Project/date and project/status indexes |
| ServiceType | Unique name, workflow enum, enabled state, photo requirements and checklist |
| Service | Asset, originating project, engineer and service type FKs. Unique request ID, configuration snapshot, conditions, timestamp and status |
| Repair | One-to-one service PK/FK with problem, diagnosis, actions and testing |
| Cleaning | One-to-one service PK/FK with observations |
| CleaningItem | Composite service/label key with individual task completion |
| Component | Service FK, unique service/name/action, custom name and details |
| Photo | Service FK, unique service/image digest, byte size, label, phase and capture upload timestamp |
| StatusHistory | Service FK with chronological transition timestamps |
| Audit | Actor FK when available, optional project scope, action, target and timestamp |

PostgreSQL integrity checks enforce photo limits, positive image sizes, and valid combinations of submission state and timestamp. The built-in component catalog is defined in shared code. Submitted components are normalized child rows. Checklist configuration is a small ordered array per service type. Completed checklist items are persisted individually for historical reporting.

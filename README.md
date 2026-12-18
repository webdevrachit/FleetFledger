# FleetLedger

FleetLedger is a development application for tracking laptops through registration, repair, cleaning, inspection, and subsequent returns. It includes a React Native engineer app with Expo, a responsive React administrator dashboard, an Express REST API, and PostgreSQL with Prisma migrations.

An engineer can search for a laptop, inspect its timeline, record work and components, capture before and after photos, and submit a new record. Administrators can manage projects, users and asset assignments, review submitted records, and export reports.

| Workspace | Purpose |
| --- | --- |
| `apps/api` | Authentication, authorization, project registry, servicing, photo storage, and reporting |
| `apps/admin` | Admin dashboard, management tools, asset history, gallery, and audit |
| `apps/mobile` | Engineer app for Android, iOS, and compatible web browsers |
| `packages/shared` | Shared types, status labels, and default component and cleaning lists |

Start with [Local setup](LOCAL_SETUP.md), then use the [Testing guide](TESTING_GUIDE.md). See [Requirements](REQUIREMENTS.md), [Architecture](ARCHITECTURE.md), [Database schema](DATABASE_SCHEMA.md), [REST API](API_DOCUMENTATION.md), and [Development progress](DEVELOPMENT_PROGRESS.md).

Use synthetic development data. PostgreSQL and the photo directory must both be retained to preserve service history and photographs.

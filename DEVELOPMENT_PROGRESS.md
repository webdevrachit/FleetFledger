# Development progress

FleetLedger has three runnable development workspaces. PostgreSQL migrations and synthetic data are in place. No production services were created.

| Phase | Result |
| --- | --- |
| 1–2 | Initialized Git, npm workspaces, PostgreSQL, Prisma, Express, Expo and Vite. |
| 3–4 | Added token authentication, project access checks, account deactivation, assignments and asset registry. |
| 5–7 | Added repair and cleaning forms, camera capture, filesystem image storage, and a permanent timeline. |
| 8 | Added the dashboard, project and user management, service review, photo gallery, audit view and CSV exports. |
| 9–10 | Added automated integration and browser tests. See the testing guide and final verification notes. |

The user explicitly authorized pushing to the existing public `webdevrachit/FleetFledger` repository after initially requesting private access. The development branch preserves the repository's existing default branch. Runtime credentials, database files, logs and photos are excluded from Git.

## Resuming

Read LOCAL_SETUP.md, apply migrations, seed only a development database, run the test suites, and use the preview command. Use a real device for final native QA. Do not change hosting, publish apps, or add production storage without user approval.

## Known limits

No persistent offline forms or configurable ordering between service families. Transferred assets retain project-level privacy for older service entries. Upload retries require the form to stay open. Bulk asset import, load benchmarking, a storage reconciliation process, and production backup and rollout remain follow-up work.

## Verified in Codex Cloud

- PostgreSQL 16 started under the managed Docker socket. Both Prisma migrations applied successfully and synthetic accounts were seeded.
- The final TypeScript checks, ESLint, and build completed. Expo exported Android, iOS and web JavaScript bundles. The backend and admin UI built successfully.
- Two automated Node suites passed, including a database-backed lifecycle test that restarts the API, checks authorization, and confirms that earlier service data and photos persist.
- The owner-only HTTP preview on port 3000 served both application paths and returned database readiness.
- npm audit reported 19 moderate and 7 high results after updating the upload image processor to Sharp 0.35.6. The Sharp advisories cleared. Prisma and Expo/React Native development tooling still require an upgrade and a production dependency review. No critical advisory was reported by that command.
- Native device checks and signed package installation remain pending. See TESTING_GUIDE.md.
- Three Chromium end-to-end tests passed. They covered administrator sign-in and asset reporting, mobile browser connection failure recovery, and simulated browser camera capture with interrupted upload retry, two confirmed photos, and a submitted cleaning record.

GitHub initially denied the development push. After write access was granted, `fleetledger-development` was pushed and merged into `main` through pull request #1.

## Mobile UI and onboarding refresh

- Refreshed the admin and engineer interfaces with a shared visual palette, larger touch targets, native safe areas, phone navigation, and mobile asset and audit tables.
- Added engineer self-registration and sign-in without automatic project access. An owner assigns project access after verifying the engineer's identity.
- Put the last arrival, last submitted service, condition, missing and faulty parts, and protected photo thumbnails on the start-service screen. The service form can reopen this summary.
- Set fresh development workflows to six to seven photos. The existing synthetic preview received the same configuration for new visits. In-progress records retain their original limits.
- Production rollout still requires verified account onboarding, production storage and backups, dependency review, and physical-device testing.
- Type checks, lint, both Node tests, and all four Chromium tests passed. Verified narrow phone layouts at 320, 390, and 430 CSS pixels and the admin layout at 1440 pixels. The final browser flow submitted six simulated camera captures after a forced upload failure and confirmed the next visit displayed the prior condition, parts, and authenticated thumbnails. Android, iOS, and web JavaScript bundles exported successfully.

## Simplified workspace design

- Unified the engineer and admin screens around ink, teal, and light neutral surfaces. The engineer dashboard highlights laptop search, while asset results and service history use compact tappable rows.
- Grouped admin fleet totals and service status counts. Recent activity links to service records. Project and engineer progress remain alongside recent work on wide screens.
- Cleaned up service selection, part shortcuts, checklist controls, photo actions, and previous-visit evidence. Admin dialogs support keyboard dismissal and restore focus to the triggering control.
- Final verification passed for type checking, lint, admin and API builds, Expo web and native bundle export, both PostgreSQL integration tests, and all four Chromium tests. Browser coverage included 320–430 px phone layouts, desktop admin use, keyboard dismissal and focus restoration, signup, and the full six-photo lifecycle workflow.

# GLC27 Registration Control Room — v23.9.0

## Dashboard features
- Overview with submission, pending, approved and PDF archive metrics.
- Search across Application ID, Player ID, registration number, application reference, name, email and team.
- Status filters, sorting, pagination and CSV export.
- Full application details with the original PDF preview/download and SHA-256 verification.
- Approval, rejection and changes-requested actions with internal notes.
- A permanent Application ID is assigned when an application is submitted.
- A permanent Player ID is issued on first approval and retained across later review changes.
- Approved-player directory and administrative audit trail.
- Responsive, high-contrast layout using the existing light/dark site themes.

## Firebase data paths
- `registrations/{applicationReference}` — application metadata, Application ID, optional Player ID and review state.
- `registrationPdfs/{applicationReference}` — original PDF bytes and verification metadata.
- `registrationNumberIndex/{registrationNumber}` — registration-number uniqueness index (string application reference).
- `playerIdIndex/{playerId}` — approved-player ID index.
- `registrationAuditLogs/{applicationReference}/{eventId}` — append-only review events.

The registration dashboard reads and writes the archive only through the verified administrator session and App Check preflight. The database rules retain the existing applicant-create/admin-review model and add admin-only access for the Player ID index and audit trail.

## Deployment notes
1. Upload the project files to the existing GitHub repository. The included GitHub Pages workflow builds and deploys the static site.
2. The updated `database.rules.json` is **not** deployed by GitHub Pages. Review it, then deploy it separately to Firebase Realtime Database Rules using the Firebase CLI or Firebase Console. Do not enable App Check enforcement as part of this update.
3. Keep the existing GitHub Actions variable `VITE_FIREBASE_APPCHECK_SITE_KEY` set to the approved GLC27 Production reCAPTCHA Enterprise key. `.env.example` remains a placeholder; do not replace it with a secret.
4. Run `npm run lint`, `npm run check-imports`, `npm run build`, `npm run verify-build` and `npm run test:registration` before publishing.

## Important behaviour
- Player IDs are issued only on first approval. Changing the status later does not recycle or replace the Player ID.
- The approved-player directory includes records whose current status is `approved` and which have a Player ID.
- Submission history is represented by the immutable submission timestamp; subsequent review decisions are stored as separate audit events.
- No delete-registration action is exposed in the dashboard.

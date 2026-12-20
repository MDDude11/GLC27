# GLC27 v23.8.7 — Private registration archive

## Current release

- The player registration form collects player identity, cricket profile, tournament history, availability and committee interest.
- Each registration generates an original PDF limited to **1 MB**. The PDF bytes are stored in Firebase Realtime Database as Base64, with a SHA-256 fingerprint for integrity verification.
- Reconstructed admin downloads are byte-for-byte copies of the original PDF. The admin interface verifies file signature, byte length and SHA-256 before preview or download.
- Open-ended responses are limited to 500 characters; the final additional-notes field allows 1,000 characters.
- Registration records are readable only by the verified administrator account `manaansh2@gmail.com`. Public clients can create a new pending record but cannot read, update or delete existing registrations.
- The organiser workspace includes a live registration archive, search, status review, internal notes, PDF preview and PDF download.
- Registration no longer uses Firebase Cloud Functions, SMTP secrets or Cloud Storage.
- The existing organiser/scorer authentication and match-management features remain in place.

## Local testing

1. Install dependencies with `npm ci`.
2. Start the local Firebase services with `firebase emulators:start --only auth,database`.
3. In another terminal, run `npm run dev`.
4. Open `http://localhost:5173/questionnaire.html` to test the public form.
5. Open `http://localhost:5173/settings.html` to test the organiser workspace. Create a verified `manaansh2@gmail.com` account in the Auth emulator before signing in.
6. Use dummy player details only. The local app skips production App Check on localhost and sends registration records to the local Database emulator.

The local Authentication and Database emulators are separate from production. Do not use real player data while testing.

---

# GLC27 v23.8.1 — Admin workspace, questionnaire foundation and polish

## v23.8.1

- Retired the public DRAFTS programme and match-archive entry points. Legacy `/programme` and `/matches` routes now resolve to the locked GLC27 hub.
- Added a restricted GLC27 organiser workspace with a weighted player-evaluation calculator and browser-local evaluation records.
- Preserved the established 100-point evaluation rubric: batting 20, bowling 20, adaptability 20, fielding 10, captaincy 10, discipline 10 and reliability 10.
- Added the player registration page with conditional tournament details, custom availability calendar, committee interest, PDF export and organiser-only email delivery.
- Updated page navigation, wording, release identity, PWA cache and theme manifests for the GLC27-only direction.
- Polished the new restricted workspace, questionnaire shell, admin forms, responsive spacing and keyboard focus states.

## v23.5.0

- App navigation is available only from the installed PWA, with browser-mode gating.
- Added dynamic themed browser/PWA chrome handling and per-theme manifests for install-time theme colour selection.
- Fixed device-notification controls, Android live-score pin gating, match-start notifications, and admin Push Notifications UI.
- Added Android-only install prompt on the homepage for users who have not installed the app.
- Improved halftone pointer response and in-place dot growth.
- Increased Wide/No-Ball option readability on desktop.
- Improved wicket and incoming-batter player-choice popups: visible themed selects, cleaner spacing and less nested padding.

## v23.0.0
- Removed the homepage bat-and-ball section for now.
- Standardized all popups as centered fixed-size frames with internal scrolling, anchored shrinking headers and in-frame actions.
- Restored v1–v13 to the About → Release notes history and added five-entry progressive reveal with SHOW PREVIOUS.
- Added the App navbar page (app version v1.1.0) with performance, display, notification, device and live-score controls.
- Added Android PWA live-score pinning and service-worker notification updates.
- Tightened ball-result spacing/mobile width and replaced WIDE/NO BALL controls with one-row morphing option groups.
- Improved PWA theme-color metadata and light-mode select readability.

# ITB v22.9.1 — Code-drawn landing artwork

## v22.9.1
- Recreated the approved landing bat-and-ball visual as inline SVG/CSS in the React codebase rather than shipping it as a page image.
- Preserved the diagonal bat, dark ribbed grip, blue/gold accent, neon green COSCO tennis ball, halftone dots, rays and GLC27 badge while keeping the graphic bounded and responsive.

## v22.9.0
- Fixed the landing bat-and-ball artwork expanding according to its intrinsic image height and breaking the homepage layout.
- The approved supplied artwork is now rendered as a bounded decorative graphic inside the hero region, with responsive sizing that preserves its proportions.
- Bumped the PWA shell/cache and offline write-queue identifiers for v22.9.

# ITB v22.8.5 — PWA chrome, offline navigation, visual system and scorer polish

## v22.8.5
- Applied the v22.8.5 eleven-item visual, PWA, offline and scorer fix set: themed PWA chrome and icons, offline navigation, pull-to-refresh theming metadata, exact landing artwork, three new themes, continuous text sizing, themed scrollbars, setup UI refinement, manual-popup cleanup, ball-result strips and sole-batter Retired Out cleanup.
- Release notes are also available in About → Release notes.


## v22.8.0 — Standalone reliability + UI polish
- Applied the eight requested v22.6 fixes: themed setup selectors, actual sound defaulting off, custom scrollbars, anchored/shrinking popup headers, 10-second REDO, Retired Out solo handling, full crest header branding, and 4s/10s homepage messaging.
- Added generic descendant-scroll detection so every long popup can condense its heading consistently.

## v22.6.0
- Fixed scorer/setup `<select>` controls rendering with browser-default dark/black chrome; they now use the active GLC theme with a custom in-theme arrow and readable selected text.
- Applied the setup-control correction to opening-player setup, second-innings setup and Super Over setup.
- Rebuilt the interaction click cue so it reliably resumes/starts the Web Audio context from the user gesture and uses an audible two-note comic tick when Sound effects is enabled.
- Kept **Sound effects OFF by default** and removed the possibility of the stale/default-on presentation surviving the new sound migration.
- Bumped the PWA shell version so v22.6 assets supersede cached v22.5 assets.

## v22.5.0
- Made scorer/setup controls follow the active visual theme instead of using legacy light/default fills, including borders, shadows, labels, focus states and select arrows.
- Fixed interaction sound settings so **Sound effects is OFF by default**, including a one-time migration of existing settings that still carried the broken/default-on state.
- Tuned the short interaction cue so it is actually audible while remaining subtle.
- Added **RESUME UNDOING** to mandatory-choice states reached because of Undo, allowing the scorer to continue to the previous normal state rather than being trapped at the same required choice.
- Applied the mandatory-choice undo handling to incoming-batter and Retired Hurt return checkpoints.

## v22.0.0
- Fixed Standalone scoring after 2 wickets or 1 wicket + 1 retirement so a sole remaining batter no longer triggers a false non-striker requirement.
- Added **EDIT MANUALLY** to adjust either team's score by **+1, +2, +5, -5, -2, -1** without creating a delivery or changing player/ball/bowler figures.
- Popup headers now condense while scrolling in normal and compact modes.
- Added a real short click tune controlled by Settings; sound is off by default and earlier settings are migrated off once for v22.
- Added the supplied Gala Luxuria Cup 2027 emblem as the favicon across site entry points.
- Protected **RESET DEMO** in matches.html behind the organiser access flow.
- Added v22 release notes to the site About page and refreshed the PWA shell version.

## v21.0.0 — Scorer replacement flow + in-place dot growth
- Fixed the incoming-batter selection race after wickets/retirements.
- Applied the incoming-batter fix to main match and recursive Super Over stages.
- Made halftone dots grow at their original coordinates instead of pulling/repainting a second dot.

## v20.0.0 — Match experience + recursive Super Overs
- Added recursive Super Overs, stage progression and scorecard coverage.
- Added Retired Hurt / Retired Out controls with the defined wicket/return semantics.
- Added compact match presentation, anchored headers, setup/theme fixes and match UI hardening.

# GLsiteITB18 — Gala Luxuria Cup 2027 / The *DRAFTS*

Version 18.0.1 internal test build / publish candidate.

The v18 release family includes the complete incremental patch history for v17.5, v17.6, v17.7 and v17.7.1 in the About → Release notes panel.

## v18.0.1 — Scorer render hotfix
- Fixed a production scorer-render failure where `components.jsx` used `normalizeDeliveries` without importing it, causing `ReferenceError: normalizeDeliveries is not defined`.
- Kept the v18 Firebase, PWA, offline queue and delivery-normalization architecture unchanged; this patch only restores the scorer component dependency and bumps the service-worker cache.

## v18.0.0 — Firebase + PWA stability pass
- Restored the scorer on GitHub Pages by making scorer links use the stable `scorer.html` entry point and strengthening clean-route service-worker fallbacks.
- Made Firebase match reads REST-first with a controlled Firebase SDK fallback so scorer startup is not blocked solely by the remote module import path.
- Added REST polling fallbacks for live match updates and the match archive when Firebase realtime subscriptions cannot initialise.
- Preserved queued offline scorer writes across the v17 → v18 queue-key migration.
- Normalized Firebase delivery lists consistently across custom-match reads, writes, scorer state and statistics.
- Added post-build output verification to CI so all public entry pages and the scorer bundle must exist before deployment.

## v17.7.1 — Scoring hotfix
- Fixed the `deliveries is not iterable` live-scorer crash when Firebase returned deliveries as an object.
- Restored numeric-keyed Firebase delivery objects in their stored order instead of discarding them.
- Applied delivery normalization across scorer, store, commentary, wicket display and statistics.
- Bumped the service-worker cache version.

## v17.7 — Scoring hardening groundwork
- Introduced centralized delivery normalization for resilient Firebase-backed live scoring.
- Hardened innings calculations and scorer data handling against inconsistent delivery-list shapes.
- Kept match rules and the Firebase data model unchanged.

## v17.6 — PWA + low-network hardening
- Versioned the service-worker cache and strengthened update checks.
- Pre-cached public pages and built local assets, including offline extensionless routes.
- Added a short navigation timeout and static-asset caching strategy for weak networks.
- Retained the offline match snapshot and queued Firebase-write path.

## v17.5 — Performance pass
- Optimized innings calculations with delivery-array memoization and linear iteration.
- Reduced halftone rendering work by caching the static dot field and repainting only the affected region.
- Reduced decorative rendering cost on small screens and deferred below-the-fold match detail painting.
- No intentional scoring, Firebase, navigation or match-rule changes.

## v17 — PWA + live-state resilience
- Added installable PWA support, persistent offline Firebase write queue, ordered revisions, race protection, and improved modal/release-note behaviour.


## v23.8.7 setup notes — private registration archive

The registration archive uses the project's existing Realtime Database and verified administrator account. It does not require Firebase Blaze, Cloud Functions, SMTP credentials or Cloud Storage.

1. In Firebase Console → Authentication → Sign-in method, enable **Email/Password**. Create or retain the verified administrator account `manaansh2@gmail.com` and use a strong unique password. No password is stored in this repository.
2. In Firebase App Check, confirm that the web app is registered with **reCAPTCHA Enterprise** and that the configured site key includes the production website domain `mddude11.github.io`. Set the public site key as the GitHub repository Actions variable `VITE_FIREBASE_APPCHECK_SITE_KEY`.
3. Build and publish the updated frontend. Review App Check metrics to confirm legitimate GLC27 traffic is receiving valid tokens before enforcing App Check.
4. Confirm legacy private-match migration is complete, then deploy the included Realtime Database rules using `firebase deploy --only database`. A visitor can create a new validated registration at `/registrations/<id>` and its matching PDF record at `/registrationPdfs/<id>`. Only the verified `manaansh2@gmail.com` account can read or manage either path. The rules enforce the 1 MiB PDF size cap, Base64 limit, response lengths, field types and permitted availability dates.
5. Enable App Check enforcement for **Realtime Database** in Firebase Console → Security → App Check. App Check and database security rules serve different purposes; both are required for this public-write/private-read workflow. Then test one registration and verify its preview and download from the admin archive.

The public form generates the PDF in the browser. It rejects PDFs above 1 MiB (1,048,576 bytes), Base64-encodes the exact PDF bytes, and stores the metadata and PDF bytes in separate Realtime Database paths using one multi-location write. The administrator preview/download reconstructs the PDF from Base64 and checks the PDF header, byte count and SHA-256 before use. SHA-256 is an integrity check, not encryption; access privacy is enforced by Firebase Authentication, App Check and the Realtime Database security rules.
This direct Spark-compatible submission design does not include a server-side per-IP rate limiter. App Check, the hidden honeypot field, create-only record rules and strict validation reduce casual abuse, but they are not equivalent to backend request throttling. The organisers should monitor App Check metrics and the registration archive; sustained abuse would require an authenticated submission flow or a backend service.

### Registration record and access model

- Public visitor: may create a new record only, with `status: "pending"`; cannot read the archive or modify/delete an existing record.
- Verified organiser: may read the archive and update review status/internal notes.
- Registration metadata and answers: stored under `/registrations/<id>`; the admin list reads this smaller record only.
- Original PDF: stored separately under `/registrationPdfs/<id>` as Base64. The admin dashboard fetches it only when Preview or Download is selected. Both records carry the byte count and SHA-256 fingerprint, and the values must match before the PDF is opened.
- Review states: Pending review, Approved, Rejected and Changes requested.
- Response caps: 500 characters for open-ended fields and 1,000 characters for the final additional-notes field.

App Check reCAPTCHA Enterprise Essentials currently includes up to 10,000 assessments per calendar month per organisation without billing; requests beyond the quota may be rejected until the next month if billing is not enabled. See the official [Firebase App Check](https://firebase.google.com/docs/app-check) and [Google reCAPTCHA billing information](https://docs.cloud.google.com/recaptcha/docs/billing-information) documentation when setting up enforcement.

## Firebase Hosting
Install the CLI with `npm install -g firebase-tools`, then authenticate with `firebase login`. From the repository root:

`npm run lint`
`npm run check-imports`
`npm run test:registration`
`npm run build`
`firebase deploy --only hosting`

Do **not** deploy Hosting and Database rules together on the first security rollout. First deploy Hosting with `firebase deploy --only hosting`, sign in once as the verified administrator, and confirm that legacy `custom-*` and `ITB11-*` records have been moved out of the public `/matches` collection. Only then deploy the restrictive rules with `firebase deploy --only database`.

Realtime Database writes are restricted to the verified Firebase Authentication account `manaansh2@gmail.com`. The `internalMatches` and `internalPlayerStats` paths are readable and writable only by that verified administrator. Public match fixtures remain publicly readable for the viewer. Do not re-open public write access. If migration fails, do not deploy the new rules until the legacy internal records have been secured and verified.

Before first production use, enable Email/Password in Firebase Authentication and create the `manaansh2@gmail.com` account. Verify its email address and use a strong password that is never stored in this repository. The site contains no administrator password.

For local development, start the Auth and Database emulators with `firebase emulators:start --only auth,database`. The emulator UI is available at `http://127.0.0.1:4000`; create a local test account with the administrator email and mark it verified in the emulator. Local emulator accounts and records are separate from production.


## v14 internal admin


New custom matches use the administrator-only Firebase Realtime Database `/internalMatches/<matchId>` path. Official fixtures remain in the public-read `/matches` collection. New matches use `custom-XXXXX-` IDs; legacy `ITB11-...` records are moved into the private path during the administrator's first authenticated load.

GitHub Pages can serve the Vite build output from `dist`; Firebase Hosting uses `firebase.json` and the same static build.


## v14 changes

- Internal test matches use a separate administrator-only `internalMatches` Firebase collection.
- Internal match creation is Firebase-first and verified before local caching, with REST fallback.
- Internal match subscriptions use direct RTDB realtime updates with REST fallback.
- Internal matches can be deleted from the admin panel.
- Create Match is guarded against duplicate rapid submissions.
- Internal archive cards use stable pastel comic colours with spacing between repeated colour families.
- Internal admin form typography and small-text contrast were cleaned up for both themes.
- Landing presenter label is `The Host presents`.


## ITB16.1 changes

- New custom matches are created with `custom-XXXXX-` IDs and are shown in the same match archive grid as D1/D2.
- Creating a match no longer provides a direct Viewer/Scorer launch from Admin Mode; return through Home → Matches.
- The Start Match action is Firebase-first and verified: the match must be saved with its toss, first innings and live state before the scorer switches to the live desk.
- Custom match object updates merge with the existing full match record so team, player, label and metadata cannot be accidentally wiped by a status/innings update.
- Custom matches use the private `internalMatches/{id}` live record path; official fixtures use `matches/{id}`.
- New custom IDs use `custom-XXXXX-` followed by a randomized seven-character sequence containing exactly 3 letters and 4 numbers.
- Internal legacy `ITB11-...` IDs remain supported.
- Custom scorer setup now records toss winner, toss decision, batting/bowling sides, opening batters and opening bowler before the first delivery. Drafts do not show the GLC27 pace/spin control yet.
- Second innings has an explicit opening-player setup before scoring resumes.
- Internal match archive filtering recognizes both legacy and new custom IDs.


## ITB16.2 changes

- GitHub Pages clean URLs are available without `.html`, including `/GLC27`, `/GLC27/programme`, `/GLC27/matches`, `/GLC27/match`, `/GLC27/scorer`, `/GLC27/settings`, and `/GLC27/about`.
- Existing `.html` entry pages remain available for backward compatibility.
- About now includes an ITB release-notes panel covering v12 through v16.2.
- Navigation and match/scorer links now use the clean routes.

## ITB17 changes

- Added an installable PWA shell with a manifest, standalone display metadata, app icons and a GitHub Pages-aware service worker.
- Added a persistent offline Firebase write queue for scorer state. The latest complete match snapshot is retained locally and retried automatically when connectivity returns.
- Added monotonic per-match revisions and serialized remote writes so rapid ball-by-ball updates are committed in order; older Firebase callbacks are ignored when they cannot represent newer local state.
- Viewer startup now hydrates immediately from its last-known LocalStorage snapshot before attempting Firebase, keeping the viewer usable during temporary network loss.
- Made modal closing consistent: every shared modal responds to Escape, and long release-note content keeps its close control in a sticky header while the body scrolls independently.
- Refined the About page so `THE DRAFTS` is the section kicker and `The official player evaluation point` is the main heading, matching the hierarchy of `The Official Tournament`.
- Added a deterministic project lint gate backed by the TypeScript parser and wired it ahead of the production build in GitHub Actions. This release does not claim third-party ESLint coverage because the environment cannot install new registry packages during offline validation.

## Registration Control Room v23.9.3

The organiser registration workspace includes Overview, Applications, Accepted Players, PDF Archive and Audit Trail sections. It supports Application ID / temporary ID / Player ID / registration-number search, review decisions, internal notes, CSV exports, verified PDF preview/download and administrative review history.

Application IDs are created at submission. Approval issues a temporary Player ID (`GLC27-TMP-*`) while the organiser confirms details with the player using the built-in email/call/WhatsApp contact buttons; acceptance then issues the permanent Player ID (`GLC27-PLY-*`). IDs are never replaced on re-review. Everything runs on the free Firebase Spark plan with no backend or email service. The updated Realtime Database rules are in `database.rules.json`; GitHub Pages deployment does not deploy database rules. Review and deploy those rules separately before relying on Player ID indexing and audit writes. App Check enforcement remains a separate Firebase setting and is not enabled by this release.

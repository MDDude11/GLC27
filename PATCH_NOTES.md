# v23.9.15 — Admin registration dashboard phone layout

- Registration check page on phones: near full-bleed dashboard, wrapping tabs, 2-up metrics, stacked cards/facts, full-width action buttons, tables become cards. No theme/structure change.

# v23.9.14 — Playbook polish, privacy and speed (deployed 28 Dec 2026)

- Registration status check is re-keyed: knowing an Application ID alone no longer reveals status or any date-of-birth hash. Same Application ID + date of birth check for players.
- Faster first load: scorer/engine code no longer ships to home, about and registration pages; fonts load without blocking; offline precache trimmed to shell, hub and registration.
- Polish without theme/structure change: buttons stay one line, small labels raised to a readable floor, numbers stop jittering, cobalt/scarlet button contrast fixed, registration page gets its own share preview.
- Security hardening: crypto-only IDs, Unicode-normalised email duplicate guard, specific admin error messages.

# v23.9.13 — Player score breakdowns

- Tap a player in The table to see every category score, with bars, plus notes. Tap again to close.

# v23.9.12 — Main page fits phones properly

- GALA LUXURIA CUP 2027 no longer overlaps itself or the Enter button on phones; the title scales with screen width.
- Enter and Install buttons sit under the tagline in a stable stack. Tapping Install no longer makes anything jump around.
- Hero fills the phone screen evenly instead of leaving the bottom half empty.

# v23.9.11 — Status check with Application ID + date of birth

- Check your registration status with your Application ID and the date of birth you registered with. No email, no registration number needed.
- Keep your Application ID safe after registering, you will need it for the status check.

# v23.9.10 — Full-site check: test matches, fixes everywhere

- Played through test matches end to end: chases, ties, super overs, all-out, last-ball wides, free hits, retired hurt, last batter standing. Fixed the last batter losing strike on odd runs.
- Viewer now follows super overs live, says who is batting, shows the target at the break and what is needed off how many balls. Share button added.
- Scorer: keyboard scoring (0-6, W, N, U), tap an empty player card to choose, share result, manual adjustments count towards the result, reset really resets.
- Registration: age must match date of birth, pending players get the right message, safer CSV export, dashboard no longer rewrites indexes on every load.
- Faster: pages load only what they need, icons are much smaller, offline cache fetches each file once.
- Pop-ups trap focus properly, focus rings visible in light mode, phone tap targets back to 44px.

# v23.9.9 — Combo scoring: wide/no-ball/run-out together

- Wide + stumped or run out, wide with extra runs, no-ball + runs or run out, and run out with up to 4 completed runs.
- Run out lets you pick which batter is out and at which end. New batter walks in at the correct end, even on the last ball of the over.
- Ball-by-ball chips show combos like Wd+W, Nb+2, 1+W. Extras line on the scorecard.

# v23.9.8 — Scorer pop-ups, theme highlights, faster taps

- Pop-ups no longer hide under the top bar; they fit below it and scroll inside.
- Selected players, tabs and choices now use your chosen theme colour instead of fixed lime/blue.
- Scoring taps are snappier: less background repaint and blur while you score.

# v23.9.7 — Scorer and hidden pages readable in both modes

- Dark/light contrast fixed across scorer, viewer, app, programme, admin and settings pages: buttons, modals, scorecards, chips and inputs that were pale-on-cream or dark-on-dark now read properly.
- Focus rings, checkboxes and placeholders visible in light mode again.
- Scorer phone layout: player cards stack, wide/no-ball keys are tappable.

# v23.9.6 — Slimmer phone nav, calmer form

- Top bar is one slim row on phones now.
- Submit button sits at the end of the form instead of following you.
- Background dots trail after your cursor or finger.
- Home page height is the same in dark and light mode. Footer removed.
- Copy Application ID and share registration link buttons, back-to-top.

# v23.9.5 — Status lookup, one form per email, plainer words

- Players can check their status with Application ID + email.
- One registration per email.
- Dashboard flags new applications; message buttons match the decision (approve / accept / fix / not selected).
- Copy trimmed across the site. Countdown and a small celebration added.
- README cut to the basics; organiser notes now live in the dashboard.

# v23.8.7 — Private registration archive and PDF integrity

- Replaced the paid Cloud Functions email workflow with direct, validated Firebase Realtime Database registration storage.
- Added administrator-only registration archive access using the existing verified `manaansh2@gmail.com` Firebase Authentication account.
- Added live submission listing, search, status tracking, internal notes, PDF preview and PDF download to the organiser workspace.
- Registration PDFs are capped at 1 MiB. PDF bytes are stored as Base64 with SHA-256 and byte-length metadata; the admin flow verifies both before preview/download.
- Added 500-character limits for open-ended answers and a 1,000-character limit for final additional notes.
- Updated Realtime Database rules so public visitors can create only new pending submissions; only the verified administrator can read or manage the archive.
- Updated App Check initialization to use the configured reCAPTCHA Enterprise provider before Firebase Database access.
- Added the MAP option to the 2026 team selector without changing tournament team definitions.
- Removed the unused registration Cloud Function, SMTP secrets, Hosting rewrite and Functions emulator dependency.
- Bumped the PWA cache and app version to 23.8.7.

# v23.8.6 — Security, connectivity, performance and registration contrast

- Replaced the client-side administrator password model with Firebase Email/Password Authentication restricted to the verified `manaansh2@gmail.com` account.
- Tightened Realtime Database writes to the verified administrator identity; private match and internal player-stat collections are administrator-only. Public match data remains public-read for live viewers.
- Made legacy internal-match migration fail closed so the administrator workspace does not unlock if private migration fails.
- Added App Check verification with single-use token consumption, fixed recipient delivery to `manaansh2@gmail.com`, allowed-origin checks, PDF validation and request throttling for registration email delivery. Applicant emails are used as reply-to only; no applicant email-copy option is presented.
- Added a two-second offline grace period based on browser network state only. Realtime database reconnects no longer create a false offline banner.
- Added explicit light/dark form colour tokens and corrected contrast for labels, helper text, inputs, policy copy, calendar states, committee fields and submission/error states.
- Halftone pointer animation now stops when the pointer settles and skips raster generation when fast-app or reduced-background settings are enabled.
- Improved narrow-phone form layout, updated the PWA shell cache and refreshed the package version.

## v23.8.2 — Custom GLC27 registration form

- Replaced the closed questionnaire placeholder with a complete multi-section player registration form.
- Added age (10–18) and gender (Male/Female) dropdowns; cricket roles are Batter, Bowler and All-rounder.
- GLT10CUP 2026 team and feedback fields are conditionally displayed only when the player answers Yes.
- Added a custom May 1–July 20, 2027 calendar with date toggle and double-click range selection.
- Added availability time selection, a detailed attendance/rescheduling notice and declarations.
- Added server-delivered PDF registration to the organiser mailbox, with a local PDF download for applicants.

# GLC27 v23.8.0

## v23.8.0 — GLC27-only direction, evaluation workspace and questionnaire foundation

- Retired the public Drafts programme selector and public match-archive experience. Legacy routes now open the locked GLC27 hub.
- Migrated the player-evaluation scoring workflow into the restricted GLC27 admin workspace.
- Implemented the 100-point rubric: Batting 20, Bowling 20, Adaptability 20, Fielding 10, Captaincy 10, Discipline 10 and Reliability 10. Scores are clamped to category maximums and the total updates live.
- Added Local evaluation records with save, refresh, ranking and delete support; the new assessment data is not sent to the currently open Firebase database.
- Added a questionnaire page and reusable schema-based renderer, validation and Firebase submission path. The question configuration is deliberately empty and inactive until organisers add approved questions.
- Replaced the former client-side password checks with verified Firebase Authentication for organiser-only tools and matching Realtime Database rules.
- Updated navigation, page copy, PWA manifests, cache versioning and responsive polish to reflect the GLC27-only direction.

---

# ITB v23.7 — PWA theming fixes, popup polish and viewer ball-by-ball

## v23.7.0

- Fixed the installed PWA's status-bar/theme colour always appearing lemon regardless of the selected comic colour. The themed manifest is now loaded before the browser can resolve a default one, and the app shell cache was bumped so already-installed clients get the corrected manifest.
- Fixed popups leaving a stuck blurred backdrop after clicking outside them, previously fixable only by refreshing. The underlying bug was a Modal effect re-running on every render and cancelling its own close timer.
- Removed the lemon default-colour flash when navigating between pages after changing the theme colour, by applying the saved accent colour synchronously before first paint instead of waiting for the app to mount.
- Added a live current-over ball-by-ball strip to the public Match Viewer page, matching the equivalent strip already shown to the scorer.
- Fixed bright white thick borders (and the resulting oversized/padded look) in the scorecard popup in dark mode.
- Applied a blurred backdrop layer above the header navbar so page content no longer looks visually broken scrolling underneath it.
- Fixed the run-out batter selection in the wicket popup being non-scrollable, which could make some options unreachable.
- Removed the translucent padded border/background behind the button row at the bottom of popups, other than the manual-adjustment popup which already had this fix; buttons now sit directly on the popup content everywhere.

# ITB v23.5 — PWA chrome, notifications and scorer UI polish

## v23.5.0

- App nav is now PWA-only; browser visits show a disabled App item.
- Browser and installed-PWA theme colour metadata now follows the selected comic colour where the platform supports dynamic updates; added per-theme install manifests.
- PWA icons are regenerated directly from the supplied Gala Luxuria Cup crest.
- Navigation stays usable offline; only truly network-dependent work is restricted or queued.
- Added Android PWA device-notification controls: notification permission gates live-score pinning, match-start notifications, and an admin Push Notifications composer.
- Added Android-only homepage install prompt.
- Accelerated halftone pointer following and improved in-place dot enlargement.
- Improved desktop readability of WIDE / WIDE+N and NO BALL / NO BALL+N controls.
- Refined wicket, retirement and incoming-batter player-choice popup selects for stronger theme contrast and cleaner spacing.

## v23.0.0
- Removed the bat-and-ball section from the homepage while keeping the coded artwork available in the project for future reuse.
- Standardized all modal dialogs on a centered fixed viewport frame with internal scrolling and anchored headers/actions.
- Restored the full ITB release-history timeline through v1 and changed Release Notes to reveal the latest five entries first, with SHOW PREVIOUS paging back five at a time.
- Added the App section to the navbar with app version v1.1.0 and device/PWA controls for themed browser chrome, fast mode, fullscreen, notifications, wake lock, reduced background effects, startup behavior and scorer safety.
- Added Android PWA live-score pin controls on Match Viewer screens and service-worker live-score notifications.
- Fixed the current-over ball strip to use uniform spacing and a larger mobile viewing area.
- Reworked WIDE and NO BALL into one-row morphing option groups with equal-size cells and no wrapping.
- Improved light-mode selection controls and PWA theme-color metadata.

# ITB v22.9.1 — Code-drawn landing artwork

## v22.9.1
- Removed the supplied landing artwork image from the homepage entirely.
- Recreated the approved bat-and-ball composition as inline SVG/CSS inside `home.jsx`, including the bat, dark grip, blue/gold detail, dotted background, burst rays, GLC27 badge and neon green COSCO tennis ball.
- The new artwork is vector-scaled and remains decorative/out of document flow, so it cannot expand the homepage from image intrinsic dimensions.
- Bumped the PWA shell/cache identifier for v22.9.1.

## v22.9.0
- Fixed the supplied bat-and-ball artwork taking the full intrinsic 950×1655 image height and expanding the landing-page grid.
- The artwork now behaves as a bounded decorative graphic positioned inside the hero art region, so it no longer pushes content down or breaks the page layout.
- Preserved the exact supplied artwork asset and its proportions across desktop, tablet and mobile layouts.
- Bumped the PWA shell/cache identifier and offline write-queue key for clean v22.9 delivery.

# ITB v22.8.5 — PWA chrome, offline navigation, visual system and scorer polish

## v22.8.5
- Matched browser/PWA theme metadata to the active accent where supported and made installed-app icons use the supplied Gala Luxuria Cup 2027 crest.
- Kept local navigation available offline while retaining the existing queued-write path for network-dependent match actions.
- Added theme-aware pull-to-refresh metadata where browser chrome supports it.
- Replaced the homepage bat-and-ball graphic with the exact supplied comic artwork and green COSCO tennis ball.
- Added Cobalt, Scarlet and Teal as fresh accent themes.
- Replaced Large text with a continuous `step="any"` Text Size slider.
- Applied custom comic scrollbars to the main page and popup scroll surfaces.
- Refined setup cards to the approved sharp rectangular treatment and kept light-mode selects light and readable.
- Removed the stray bottom band from the manual score adjustment popup.
- Replaced the OVER/LEGAL/LEGAL BALL box with a themed current-over delivery result strip.
- Cleaned up Retired Out sole-batter state so no stale incoming-batter popup remains when no replacement is available.

# ITB v22.8 — Standalone state, themed controls, popup polish and crest update

## v22.8.0
- Applied the eight v22.6 fixes as the v22.8 release: standalone batting state repair, themed setup controls, popup header anchoring/condensation, timed REDO, Retired Out no-incoming handling, full crest branding and homepage carousel timing.
- Added custom theme-aware scrollbars across the site and scrollable modal/panel surfaces.
- Reworked all modal scroll detection to listen to the actual scrolling descendant so popup headers condense reliably across normal and compact mode.
- Added a 10-second REDO window after Undo; a new action invalidates the pending redo.
- Hardened sole-remaining-batter state so scoring does not demand a nonexistent non-striker after wicket/retirement transitions.
- Retired Out now enters the solo-batter path when no eligible replacement remains instead of forcing an incoming-batter popup.
- Replaced the small GLC27 header mark with the supplied full Gala Luxuria Cup 2027 crest.
- Changed homepage rotation to 4 seconds for normal lines and 10 seconds for **STEAMING FURY**.
- Kept Sound effects explicitly OFF by default and advanced the settings migration for this release.

# GLC27 ITB Patch Notes

## v22.6.0 — Setup theming + interaction sound repair

### Setup control theming
- Fixed the scorer setup `<select>` controls showing as browser-default black/dark fields with oversized native arrows instead of the GLC visual language.
- Added a theme-aware custom dropdown arrow, readable selected-value styling, consistent borders/shadows, and appropriate colour-scheme handling for light and dark themes.
- Applied the same treatment to opening-player setup, second-innings setup and Super Over setup.

### Interaction sound
- Reworked the click cue so the browser AudioContext is resumed from the initiating user gesture before tones are scheduled.
- Increased the cue to an intentionally audible but still brief two-note comic tick.
- Kept Sound effects **OFF by default** and versioned the sound migration again so stale v22.5 state cannot leave the toggle incorrectly presented as on.
- The Settings toggle remains the single source of truth for whether interaction audio plays.

No scoring rules, Firebase schema or match-lifecycle semantics were intentionally changed.

## v22.5.0 — Theme + sound + undo refinement

### Theme consistency
- Updated scorer/setup controls to inherit the active site theme instead of using legacy light/default fills.
- Team-derived cards, toss controls and player selectors now share the active surface, accent, border, shadow and focus treatment.
- Kept the treatment consistent across light/dark presentation and all accent choices.

### Interaction sound
- Made Sound effects explicitly **OFF by default** with a one-time migration for existing settings that retained the previous incorrect/default-on state.
- Kept the click tune fully controlled by the Settings toggle.
- Tuned the cue so it is actually audible when enabled while remaining short and unobtrusive.

### Undo checkpoints
- When Undo restores a state that requires a mandatory player choice, the popup now identifies that it was reached because of Undo and provides **RESUME UNDOING**.
- RESUME UNDOING continues through the next history checkpoint instead of forcing the same mandatory choice again.
- Applied this to incoming-batter replacement and Retired Hurt return checkpoints, with the same checkpoint mechanism ready to cover additional mandatory-choice states.
- Ordinary mandatory choices opened by normal scoring/actions do not show RESUME UNDOING.

No ordinary scoring rules, Firebase schema or match lifecycle semantics were intentionally changed.

## v22.0.0 — Scorer controls, popup polish and state reliability

### Standalone batting state
- Fixed the live-state/scoring mismatch after **2 wickets**, or **1 wicket + 1 retirement**, where the sole remaining batter could be shown as standalone but scoring still demanded a non-striker.
- Standalone status now follows the actual number of eligible remaining batters.

### Manual score overrides
- Added **EDIT MANUALLY** at the bottom of the scorer.
- Supports **+1, +2, +5, -5, -2 and -1**.
- The scorer chooses either team before applying the adjustment.
- Adjustments affect displayed team scores and result calculations without becoming a delivery and without changing batter, ball, wicket or bowler figures.

### Popup headers
- Popup headers now condense as the popup's scrollable content moves.
- This applies in **normal mode and compact mode**.

### Click sound
- Added a short UI click tune for interactive controls.
- The existing **Sound effects** setting now controls the sound.
- Sound is **off by default**, including migration from earlier settings where the old default was on.

### Favicon
- Added the supplied Gala Luxuria Cup 2027 emblem as the browser favicon across the site's HTML entry points.

### Demo reset protection
- **RESET DEMO** in matches.html is restricted to the verified organiser session.

### UI polish
- Added a compact official-tools treatment around manual score editing.
- Refreshed the v22 PWA shell/cache version.

## v21.0.0 — Incoming batter + halftone interaction fix

### Incoming batter fix
- Fixed the **Bring in** flow after a wicket or retirement.
- The popup now keeps a stable eligible-player list and passes the selected batter directly into the commit handler.
- Removed the stale React-state validation race that could show **Please select a new batsman** even though the user had already selected one.
- Added a final live-state availability check immediately before writing the replacement batter.
- Applied the fix to both the main match and every recursive Super Over stage.

### Halftone dots
- Changed pointer interaction so the original background dot grows in place.
- Removed the positional pull that could make the enlarged state look like a second dot.
- Removed the destination-out/repaint approach that could visually read as a duplicate dot.
- The enlarged dot now shares the exact original dot coordinates throughout the interaction.

### Release shell
- Bumped the service-worker shell cache for v21 so the corrected scorer and background interaction assets are refreshed.
- No intentional changes were made to the underlying wicket, retirement, Firebase schema or ordinary scoring rules.

## v20.0.0 — Match experience + recursive Super Overs

The build previously labelled v21 was formally treated as v20.

### Match and scoring
- Added recursive **Super Over** stages for tied matches and tied Super Overs, with no arbitrary depth limit.
- Kept the main match and every Super Over in the same Firebase match record.
- Added **BEGIN SUPER OVER** beside **VIEW SCORECARD** whenever the current stage is tied.
- Included the complete stage progression and all Super Overs in scorecard views.
- Restored dedicated **RETIRED HURT** and **RETIRED OUT** controls below WIDE.
- Kept the normal WICKET menu limited to genuine dismissals.
- Retired Hurt records no wicket/no bowler wicket, displays a grey H state, and permits return only after two wickets are down.
- Retired Out records an innings wicket but no bowler wicket.
- Hardened incoming-player, duplicate-player and stale-dismissed-player handling.
- Hardened Super Over team derivation and opening-player validation.

### Match interface
- Added true compact information-at-a-glance mode rather than a simple CSS scale-down.
- Added compact live cards, responsive over/ball strip placement, collapsed commentary and scorecard rows, and touch-safe controls.
- Added anchored section headings that condense while scrolling.
- Removed Pace/Spin setup choices.
- Made setup surfaces theme-aware.
- Moved modal layers above the footer/page chrome.
- Refined Programme Drafts hover treatment.
- Refined halftone interaction architecture and viewer production constants.
- Fixed the viewer MAX_WICKETS reference issue.


## v23.8.1 — Registration page naming
- Renamed the public questionnaire experience to **Registration for GLC27**.
- Updated the page heading, browser title, navigation label and registration-closed messaging.
- Registration questions remain intentionally unpublished; no responses are collected while the form is closed.
- Localhost-only testing; no GitHub deployment performed.

## v23.8.3 — Registration refinement

- Refined the GLC27 registration form with high-contrast section themes and narrow-screen layouts.
- Limited the availability calendar to 1 May–20 July 2027; 21–31 July remain visible but disabled.
- Added conditional GLT10CUP 2026 team selection and feedback, date-specific availability details, and an organising-committee application.
- Added required parent/guardian acknowledgement for applicants under 18.
- Replaced the availability policy with the organiser-supplied GLC27 commitment and rescheduling terms.
- Added registration PDF generation and a Firebase Functions SMTP endpoint that sends the PDF only to the organiser mailbox; applicants can download their own copy.
- Moved organiser controls behind collapsed access sections and removed public-facing local-test/developer copy.
- Added a honeypot field for the registration email endpoint and refreshed the PWA shell cache identifier.



## v23.8.4 — Authentication, registration delivery and connection stability
- Replaced client-embedded organiser/scorer passwords with verified Firebase Email/Password Authentication for `manaansh2@gmail.com`.
- Restricted writes to public match records and all access to internal match/player-stat paths to the verified organiser account.
- Added one-time Firebase App Check verification to the registration email endpoint, origin restrictions, input validation and request throttling.
- Registration PDFs are emailed only to the organiser; applicants receive an on-screen PDF download option only.
- Added a two-second offline-state grace period to suppress transient connection banners during page startup and network handover.
- Moved Firebase Auth, Database and Functions emulator setup into the local development workflow; bumped PWA cache version.
- Removed obsolete password references from deployment documentation and CI configuration.


## v23.9.0 — Registration Control Room

- Replaced the basic registration archive panel with a responsive organiser dashboard: Overview, Applications, Approved Players, PDF Archive and Audit Trail.
- Added permanent Application IDs at submission and permanent Player IDs on first approval.
- Added search across Application ID, Player ID, registration number, application reference, applicant name, email and team; status filtering, sorting, pagination and CSV exports.
- Added one-click approve, reject and request-changes actions with internal notes and reviewer metadata.
- Added administrative audit events for review decisions and a derived initial submission event.
- Preserved verified PDF preview/download and SHA-256 checks.
- Added admin-only Firebase paths for Player ID indexing and review audit history; database rules are included for separate review/deployment.
- Retained the App Check preflight fix and opt-in Firebase emulator configuration.
- Updated the registration PDF header to include Application ID and registration number.
- Refreshed the service-worker cache identifier for v23.9.0.

## v23.9.1 — Two-step approval and dashboard readability

- Split the registration decision into two steps: **Approve** issues a temporary Player ID (`GLC27-TMP-*`) and keeps the application in Applications while details are confirmed; **Accept** issues the final permanent Player ID (`GLC27-PLY-*`, same suffix) and moves the player into the Accepted players directory. Accept requires approval first.
- Added admin contact buttons on each application: prefilled email, phone call and WhatsApp for the player, plus guardian call/WhatsApp, using the details from the form. No backend, email service or paid Firebase plan is involved; messages open in the admin's own apps.
- Request changes remains a manual organiser marker with internal notes; it does not message the player automatically.
- Search and CSV export now include the temporary ID; overview metrics separate approved-awaiting-acceptance from accepted players; audit trail records approval and acceptance separately with both IDs.
- Records approved under v23.9.0 that already hold a permanent Player ID keep it and appear in the Accepted players directory.
- Registration dashboard restyled into the organiser workspace design language (comic panels, hard shadows, site accent tokens) with larger, higher-contrast text throughout.
- Database rules: additive only (`accepted` status/audit action, `temporaryPlayerId` validation); deployable before the site. Firebase stays on the free Spark plan.
- Refreshed the service-worker cache identifier for v23.9.1.

## v23.9.2 — Site-wide polish

- Theme mode is now Dark / Light / System (follows the device, live-updates if the device theme changes), chosen in Settings and persisted on-device; a ☀/☾ quick toggle sits in the top bar on every page. Boot scripts resolve System before first paint, so no theme flash.
- Contrast pass: per-accent readable ink (white on Cobalt/Scarlet), accent colours used as fills rather than text in light mode, stronger muted text in both themes, `color-scheme` set so native controls/scrollbars match, focus ring visible in both themes.
- Comic motion: panels and cards rise/pop in with a stagger, hero cricket ball and burst sticker bob gently, cards lift on hover (fine pointers), press feedback on touch, tab content fades in. All transform/opacity only; fully disabled by Reduce Motion, Fast App and the device reduced-motion setting.
- Phone pass: nav scrolls horizontally instead of wrapping/clipping, 44px+ tap targets everywhere, 16px inputs (no iOS focus zoom), sticky registration submit bar, tables scroll inside their panels, single-column grids and safe-area padding at small widths.
- Readability floor: body text 16px, kickers/labels no longer below 11px, consistent panel/button/pill treatment across home, hub, registration, settings, scorer, viewer and about.
- No backend or paid services added; Firebase remains on the free Spark plan. Refreshed the service-worker cache identifier for v23.9.2.

## v23.9.3 — Dark-mode contrast fix

- Surface-aware foreground rule: text on accent/pastel/lemon/yellow/cream surfaces always uses dark ink in both themes, instead of inheriting the theme text colour (which was near-white in dark mode).
- Comic titles are now ink on a full-height accent marker plaque in both themes; questionnaire hero/success headings are solid ink on cream with no outline stroke. Fixes pale/white headings on lemon strips (questionnaire hero, Settings hero and card headings).
- Questionnaire section-header subtitles, progress percentage and Submit button now render dark ink on their pastel/yellow fills in dark mode.
- Settings: selected theme-mode button, comic-colour label/swatches and the text-size percentage bubble use dark ink on their lemon/cream fills; card headings use normal letter-spacing and line-height so they no longer look cramped or overlapping.
- Theme sync fix: `applyThemeMode` broadcasts a same-tab `glt-theme-changed` event; the Settings theme picker and topbar toggle listen to it plus storage (other tabs) and device theme changes in System mode, so the picker always reflects the current mode.
- Site-wide audit of white text on accent/pastel/cream fills (nav, buttons, pills, calendar/choice selected states, modal headings, dashboard tabs/badge, amber Approve button) switched to dark ink; white remains only on genuinely dark/red/green/blue surfaces.
- Refreshed the service-worker cache identifier for v23.9.3. No backend or paid services; Firebase remains on the free Spark plan.

## v23.9.4 — Targeted contrast fix (cascade root cause)

- Root cause: higher-specificity dark-mode rules beat the v23.9.3 overrides — `html:not([data-theme="light"]) .paper-panel .comic-title` (white) outranked `.paper-panel .comic-title`, and `.paper-panel p` outranked the questionnaire subtitle rule. Fixed those winning rules at source instead of appending more overrides.
- Settings card headings (`.settings-card-title`: Theme, Text size, Compact mode, Reduce motion, Sound effects, Click vibration) are dark ink `#17140f` on the accent plaque in both themes, with letter-spacing `.01em` and line-height `1.02` so glyphs no longer overlap.
- Questionnaire section subtitles (new explicit `.registration-section-subtitle` class) are soft dark ink `#352e25` on pastel section tones in both themes; the dark paper-panel paragraph rule now excludes them.
- Settings "Comic colour" label uses the theme text colour on the card surface (readable in both themes); only the value chip stays dark ink on accent.
- Refreshed the service-worker cache identifier for v23.9.4. No backend or paid services; Firebase remains on the free Spark plan.

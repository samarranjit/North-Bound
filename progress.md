# Progress

Update this after every significant change. The rule is in [CLAUDE.md](CLAUDE.md).

## Current state

As of 2026-12-20:

- Working: sign-in, 9-step onboarding, four-year path, planner (events, courses, internships), mark as done, profile and resume export.
- Last code commit: 2026-09-19.
- Web build succeeded and the backend type-check passed on 2026-12-19. The app has 9 type errors.
- Not verified: signed-in flows against live services (including the new Convex deployments), and iOS and Android builds.

## Self-hosted model (in progress)

- App side: done. `completeChat` in `convex/chatgpt.ts` calls only the self-hosted model (`LLM_BASE_URL`, `LLM_API_KEY`, optional `LLM_MODEL`, default `gemma4:26b`, 170 s timeout). The AI Gateway and OpenAI fallbacks are removed. If the model is unreachable, each feature falls back to unranked listings or default titles.
- Server side, on cholab2 (scripts are not in this repo): a `serve/` folder in the lab machine's checkpoint folder. The gate and keep-warm timer are installed as user services, running, with linger on, listening on 127.0.0.1:8787 only. See its `README.md`.
- Tunnel: Tailscale Funnel is on, serving the gate at its Funnel address (kept out of this public repo) (set once with `tailscale funnel --bg 8787`; the `--operator` setting was applied with sudo). Checked from this Mac: no token, wrong token, and direct Ollama paths all return 401; a real prompt with the token returned valid JSON in about 4 s when warm. The Mac is on the same tailnet, so this is not a test from a fully separate network.
- Convex backend now lives in our own account (team `samar-ranjit`, project `north-bound`): dev `different-roadrunner-796` and production `accurate-elk-102` (`https://accurate-elk-102.convex.cloud`). Both have `PRIVY_APP_ID`, `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` set, have the current code deployed, and start with empty tables (no data was copied from the old project). `.env.local` points at the new dev deployment.
- Old project (Jacob's team `jacob-homanics-cfe94`, dev `doting-eagle-685` plus a production deployment with 3 users) was not touched. A dev-data backup is at `~/convex-backup-dev-2026-12-22.zip` and the old `.env.local` at `~/env.local.backup-2026-12-22` (both outside the repo).
- Not done: deploy the stored-catalog backend to production (`npx convex deploy`, then `npx convex run ingest:refreshInternships --prod`); production currently has the older backend without it.
- Not done: host the web app (Vercel needs `EXPO_PUBLIC_CONVEX_URL=https://accurate-elk-102.convex.cloud` plus the Privy variables, and the new site address allowed in the Privy dashboard). The live site is not moved.
- Not verified: the signed-in app flow against the live endpoint (Events, Courses, Internships tabs and home path titles), `muse-glimmer`, and whether a 26B model's picks match gpt-4o-mini's quality.
- If the lab machine reboots: the gate and timer restart on their own (linger is on); check `tailscale funnel status` still shows Funnel on.

## Known issues

- [ ] Internship coverage outside tech comes mostly from coawp (newest 75 roles per field), so a niche field can still have few postings, and big consulting and bank programs (McKinsey, Goldman) are mostly absent because they use their own application sites. More boards can be added in `BOARDS` in `convex/internshipSources.ts`.
- [ ] coawp has no licence or terms page we could find. Its robots.txt allows use in search and AI assistants and it publishes the MCP server for that purpose; we pull about 80 requests a day and credit it on the card. Confirm with them before a public launch.
- [ ] Non-tech events depend on the city: Luma is community and startup heavy, so some cities have few finance, healthcare or marketing events.
- [ ] The SimplifyJobs repo shows no licence. We link to each posting and credit "via Simplify" on the card; check their terms before a public launch.
- [ ] Luma and YouTube's keyless search use unofficial endpoints that could change or block us.
- [ ] A student's old saved internship result (0 items from before this change) stays until they press Refresh internships or it is a day old.
- [x] Planner results never refreshed (fixed 2026-12-22): saved results older than 24 h are replaced when a tab opens, and each tab has a Refresh button. Home path titles still only regenerate when the profile changes.
- [ ] Each pick's reason and fit, and the summary, are saved but never shown.
- [ ] `not_yet` is missing from `YEARS_UNTIL_GRADUATION` and `YEAR_INDEX` in `src/constants/journey.ts`, so students not in college see the wrong home screen.
- [ ] Type errors in `src/app/(tabs)/index.tsx`, `src/components/planner-preview.tsx` and `src/constants/journey.ts`.
- [ ] Profile can't be edited after onboarding.
- [ ] Names are never collected, so the resume usually shows an email address.
- [ ] Path progress reflects college year only, not logged activity.
- [ ] Prompts send more personal data than needed (date of birth, high school, GPA).
- [ ] May counts as Spring in `src/constants/journey.ts` but Summer in `src/lib/profile-resume.ts`.
- [ ] `package-lock.json` has a large uncommitted change (seen 2026-12-19) of unconfirmed origin. Review before committing.

## Log

### 2026-12-22

- Git: pushed the work to the fork `samarranjit/North-Bound` (remote `fork`; its `main` now holds it, rebased onto the original repo's latest commit) and removed the branch that had been pushed to the original repo by mistake. The original repo (`origin`) was not otherwise touched. `package-lock.json` remains an uncommitted local change.
- Beyond tech roles: internships now also come from coawp.com (1,881 roles across 26 fields: marketing, finance, healthcare, legal, education, consulting, operations and more; newest 75 per field, read daily through its public MCP server, credited "via coawp" on the cards), and matching understands coawp's categories and each industry. Same posting in several cities now shows once. Events: Luma is now also searched by each student's role, field and preferred company (up to 8 topics per city), and stored events are ranked by how well their title or host matches those topics. Checked on dev with marketing, consulting, policy, operations, finance and design profiles; finance and marketing look good, operations and healthcare are weaker. Courses already searched by role and field, unchanged. Dev deployment only; production does not have it yet.
- Onboarding redesign (same style as the sign-in screen): (first made top-aligned, then changed back at the user's request so the title and fields sit vertically centered between the progress bar and the Continue button) "Step n of 9" with an accent progress bar, left-aligned serif title and hint, full-width Continue at the bottom with a plain "Back" / "Use another login" link under it (replaces the side-by-side buttons). Restyled the shared pieces: dropdowns (52 pt bordered trigger, accent highlight on the chosen option), 1 to 5 level picker (outlined cells, solid accent for the chosen one), birthday calendar (bordered card, accent circle for the chosen day, bigger touch targets), college choices (two-column bordered cards), hard skills (each skill is a bordered card with its own level row). Type-check clean and web build succeeds; NOT yet looked at on screen because the simulator was on the login screen. Next: step through onboarding in the simulator and tune from screenshots.
- Onboarding step 1 (School) now has a "Use another login" button in the place where Back appears on later steps. It signs out through Privy and returns to the login screen. Type-check shows no new errors; not tried in the app. A user row created by the first login stays in Convex; each login method (email, phone, Google, Twitter) is a separate account.
- Privy: the project uses the Privy app "NorthBound" (App ID in `.env.local`, same on both Convex deployments), which the user says is in their own account. The mobile client now has the identifiers `com.aitx.hackathon` and `host.exp.Exponent` and the scheme `cursoraitxhackathon` saved (confirmed by reading Privy's public settings). The web provider no longer passes the Client ID, because a phone client makes browsers fail with "invalid native app ID". Still to confirm: web allowed origin `http://localhost:8081`, and that SMS, Google and Twitter login are switched on (last read: only email). iOS simulator showed "Fetch request has been cancelled" on Send code, likely from before the mobile settings were saved; to retry.
- Sign-in redesign (checked in the iPhone 17 Pro simulator): the Email/Phone switch had collapsed to an empty bar on iOS (`flex: 1` inside an auto-height container); rebuilt it as a proper segmented control. Stacked layout: 52 pt bordered input, full-width solid accent "Send code" button, "or continue with" divider, outlined Google and Twitter buttons. Replaced the Expo template logo with an "N" mark, and added keyboard avoidance and scrolling. `AppTextField` (52 pt, 14 pt radius, border that turns accent on focus) and `AppButton` (50 pt, 14 pt radius, solid accent primary and outlined secondary) are shared, so onboarding and Profile buttons and inputs changed look too and have not been looked at yet. The blue gear button in simulator screenshots is Expo's dev menu, not part of the app.
- Orientation: `app.json` `orientation` changed from `default` (any) to `portrait`, because the iOS app opened in landscape. Takes effect after a rebuild of the native app, not a reload.
- Mobile-only, single-screen layout: `MaxContentWidth` 800 to 520 and `DesktopBreakpoint` raised out of reach, so every browser width gets the phone layout and bottom tab bar (the desktop top bar, with its leftover Expo "Docs" link, no longer shows). Home: path rows 168 to 116 px, tighter header and spacing, removed the large bottom padding. Planner: event and course cards now use a small thumbnail on the left (titles capped at 2 lines, details at 1) instead of a full-width image on top, tighter header and spacing, and the full-width Refresh button became a small "Refresh" link. Onboarding: the step body now scrolls instead of clipping when it is taller than the screen. Type-check shows no new errors and the web build succeeds. Not looked at on a real phone or in a signed-in browser; heights are estimates from the code.
- Theme: the app now starts in light mode regardless of the device setting, and Profile has a "Dark mode" switch at the top. The choice is saved (browser storage on web, secure store on phones) and applied at startup, so there can be a brief light flash for dark-mode users. New `src/lib/theme-preference.ts`; `useColorScheme` now reads it; both tab bars use it; removed `use-color-scheme.web.ts`. App type-check shows no new errors and the web build succeeds. Not checked by eye in a browser or on a phone.
- Stored catalog: events, courses and internships are now fetched on a schedule into our own database and the recommenders read from there. New tables `internshipListings`, `eventListings`, `courseListings`, `lumaPlaces`, `ingestRuns`; new files `ingest.ts`, `catalog.ts`, `crons.ts`, `internshipSources.ts`, `usStates.ts`; removed `jobs.ts` (The Muse, now blocked by bot protection). Internship sources: SimplifyJobs Summer 2027 list (5,172 active) and 15 company boards on Greenhouse, Lever and Ashby (167 intern postings). Matching is plain scoring (role words, preferred company, location, recency), no model. Crons: internships daily, events and courses every 12 h. Pushed to the dev deployment only and filled once (5,339 internships, 10 Austin events, 60 course rows, no source failures). Internship cards show "via Simplify" for that source. Not pushed to production yet.
- Dropped sources: The Muse (blocked), Remotive (few internships; terms require attribution and rate limits), coawp.com (website only, no data file or licence text found).
- Moved the app to our own Convex project (`samar-ranjit/north-bound`) with empty dev and production deployments, instead of Jacob's team. Repointed `.env.local` (not committed), set the four variables on both deployments, deployed the code to both, and confirmed all tables are empty. Chose a fresh start rather than copying the old production data, which belongs to other users.
- Planner refresh: found the dev deployment's saved events, courses and internships were all from 2026-09-19 because `usePlannerLoad` only fetched when nothing was saved. It now also refetches when the saved result is over 24 h old, and exposes `refresh`; Events, Courses and Internships tabs got a Refresh button and keep showing old results while refreshing or if a refresh fails. App type-check shows only the same 9 errors as before; not yet tried in the browser.
- `convex/chatgpt.ts`: `completeChat` now calls only the self-hosted OpenAI-style endpoint (`LLM_BASE_URL`, `LLM_API_KEY`, optional `LLM_MODEL`) with a 170 s timeout. Removed the AI Gateway and OpenAI fallbacks on request. Updated `README.md` and `.env.example` to match. Backend type-check passes; not tested against the live endpoint.
- Wrote and localhost-tested the endpoint scripts on cholab2, then installed the gate and keep-warm timer as running user services. Set `LLM_API_KEY` and `LLM_MODEL` on the Convex dev deployment. Opened the Tailscale Funnel tunnel, set `LLM_BASE_URL`, pushed the code to the dev deployment, and tested a real prompt through the public address.
- Why: reduce cost and keep student profile data off OpenAI. Recommendation method (embeddings, XGBoost) and data logging are still only ideas.

### 2026-12-20

- Expanded `CLAUDE.md` into a project reference and created this file. No code changes.

### 2026-09-19

- Initial hackathon build: Privy login, Convex backend, recommendations, activity log, journey path, profile tab, onboarding and the North Bound rename.

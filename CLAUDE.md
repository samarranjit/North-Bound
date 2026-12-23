@AGENTS.md

# North Bound

Career planner for students. After sign-in and onboarding, a student sees a four-year internship path, a planner of events, courses and internships, and a profile that exports a resume. Built as a hackathon project. The repo and package are still named `cursor-aitx-hackathon`.

## Keep `progress.md` up to date

[progress.md](progress.md) records where the project stands. **After every significant change to the repo, update it in the same piece of work, before reporting the task as done.** Read it before starting work.

Significant means any of: a feature added, removed or changed in behavior; a bug fixed; a schema, API or environment variable change; a dependency or architecture change; a decision about direction. Typos, formatting and comment edits don't count.

For each update:
- Add a dated entry at the top of the log: what changed, why, and what's left or unverified.
- Update the "Current state" and "Known issues" sections so they stay true.
- If the change makes something in this file wrong, fix this file too.

## Stack

- **App:** Expo 57, React Native 0.86, React 19, Expo Router (typed routes), React Compiler. One codebase for web, iOS and Android.
- **Backend:** Convex (database and server functions).
- **Auth:** Privy. `@privy-io/react-auth` on web, `@privy-io/expo` on native.
- **AI:** `completeChat` in `convex/chatgpt.ts` calls only a self-hosted Ollama model (needs `LLM_BASE_URL` and `LLM_API_KEY` on the deployment). There is no hosted fallback; each caller falls back to non-AI results when it throws. The server's scripts live on the lab machine cholab2, not in this repo (see `progress.md`).
- **Sources:** Luma (events), YouTube (courses), and for internships the SimplifyJobs list (tech), coawp.com (all fields, read through its public MCP server) and public Greenhouse, Lever and Ashby job boards of a curated company list. All are fetched on a schedule into our own database; the app never calls them directly.
- **Hosting:** static web export on Vercel.

## Git

- Our work lives on the fork `samarranjit/North-Bound`, which is the git remote `fork`. The remote `origin` is the original repo (`JacobHomanics/cursor-aitx-hackathon`), which belongs to someone else. Push to `fork`. Never push to `origin` without asking first.
- Commits are authored by whoever runs the session. Do not add AI co-author or "generated with" lines.
- Leave unexplained `package-lock.json` churn out of commits. The repo is public, so keep tokens, tunnel addresses and lab paths out of everything committed, including notes.

## Commands

```bash
npm install                # .npmrc sets legacy-peer-deps
npm run convex:dev         # push backend changes and regenerate convex/_generated
npm run web                # web app on http://localhost:8081
npm start                  # Expo dev server, then i / a / w
npm run export:web         # production web build into dist/
npx tsc --noEmit           # type-check the app
npx tsc --noEmit -p convex # type-check the backend
```

- Node 20 or newer.
- There are no tests or CI. `npm run lint` is defined, but ESLint isn't installed.

## Layout

```
src/app/            routes (Expo Router)
  _layout.tsx       providers and the auth-guarded stack
  sign-in.tsx
  onboarding.tsx    9-step profile form
  (tabs)/index.tsx  home: the roadmap (destination, future terms, current term, finished work)
  (tabs)/weekly-planner/   events, courses, internships
  (tabs)/profile.tsx       goals, activity, resume
  dashboard.tsx     redirects to /
src/components/     UI; ui/ holds form controls
src/hooks/          React hooks, some split by platform
src/constants/      onboarding options, path logic, locations, theme
src/lib/            env, Privy user parsing, resume HTML and printing
src/providers/      Privy and Convex providers
convex/             backend
entrypoint.js       polyfills Privy needs, loaded before the router
metro.config.js     module resolution workarounds for Privy's dependencies
```

Import aliases: `@/*` is `src/*`, `@/assets/*` is `assets/*`, `@convex/*` is `convex/*`.

## Backend

| File | Contents |
|---|---|
| `schema.ts` | Per-user tables: `users`, `eventAnalyses`, `courseAnalyses`, `internshipAnalyses`, `roadmaps`, `activityLog` (and the old `journeyPlans`). Shared catalog tables: `internshipListings`, `eventListings`, `courseListings`, plus `lumaPlaces` and `ingestRuns` for bookkeeping. |
| `users.ts` | `current`, `store` (upsert on login), `completeOnboarding` |
| `analyzer.ts` | **Events** recommendations: `latest`, `analyzeEvents` |
| `courses.ts` | `latest`, `analyzeCourses` |
| `internships.ts` | `latest`, `recommendInternship` |
| `roadmap.ts` | `latest`, `generate` (writes the student's roadmap with the model), `setGoalDone` |
| `roadmapPlan.ts` | Plain logic for the roadmap: which terms it covers, the fallback plan, the prompt, and merging the model's reply. Testable with `node` (no Convex imports). |
| `journey.ts` | Old four-year path titles. No longer used by the app (the roadmap replaced it); kept because its table has data. |
| `activity.ts` | `list`, `setCompleted`, history used by the prompts |
| `luma.ts`, `youtube.ts`, `internshipSources.ts` | Fetching and parsing from outside sources (plain modules). Add an internship company by adding a line to `BOARDS` in `internshipSources.ts`. Events are also searched by each student's role, field and company (`eventTopics` in `profile.ts`). |
| `ingest.ts` | Scheduled refresh actions (`"use node"`, actions only) and the `ensure*` actions the recommenders call |
| `catalog.ts` | Reads and writes the stored `internshipListings`, `eventListings`, `courseListings`; internship scoring |
| `crons.ts` | Daily internship refresh, 12-hourly event and course refresh |
| `usStates.ts` | State name to code, for location matching |
| `chatgpt.ts` | Model calls and JSON parsing |
| `profile.ts` | Formats a profile for prompts |
| `auth.config.ts` | Verifies Privy's ES256 JWT |

Each recommendation action follows the same steps: read the profile and activity log, call the matching `ingest.ensure*` action (a no-op unless that city, search or source was never loaded or is stale), read candidates from the stored catalog, drop logged ones, ask the model to pick by id, save one row per user. The client reads it through the matching `latest` query.

The catalog is filled by `crons.ts` (daily internships, 12-hourly events and courses for the cities and searches in use). Catalog rows are never deleted: a refresh that no longer sees a row marks it `active: false`. A failed source keeps its old rows. To fill or refresh by hand: `npx convex run ingest:refreshInternships` or `ingest:refreshScopes` (add `--prod` for production).

### Rules for backend changes

- Public functions check `ctx.auth.getUserIdentity()` and scope data by `identity.tokenIdentifier`. Keep anything the client shouldn't call `internal`.
- The model only chooses among fetched candidates, by id. Don't let it invent names or URLs.
- Keep the fallback: a model failure still returns a usable unranked list.
- New fields on existing tables start as `v.optional`, so stored rows stay valid.
- Don't edit `convex/_generated/` by hand.
- `setCompleted` only logs an item that is in the user's latest saved result.

## App conventions

- Platform differences use file suffixes (`.web.ts`, `.web.tsx`). Change both files and keep their signatures matching.
- Use `ThemedText`, `ThemedView` and the tokens in `src/constants/theme.ts` (`Spacing`, `Colors`, `JourneyColors`, `Fonts`).
- Theme: the app is light by default and ignores the device setting. The student switches to dark with the toggle at the top of Profile; the choice is kept in `src/lib/theme-preference.ts` (local storage on web, secure store on phones). Always get the scheme from `useColorScheme` in `src/hooks/use-color-scheme.ts`, never from `react-native`, or the toggle won't reach that component.
- Phones come first: design each screen so its key content is visible on one phone screen (about 390 x 844) without scrolling; prefer compact rows and tight spacing. Wider web windows get more, using `useBreakpoint` (`src/hooks/use-breakpoint.ts`): below 768 px (`TabletBreakpoint`) is the phone layout with a bottom tab bar; from 768 px (iPad) a side rail replaces the tab bar and pages show two panes (Home: road plus a side panel on tablets only, planner: card grid); from 1100 px (`DesktopBreakpoint`) the rail shows labels and content grows to `WideContentWidth`. Native builds always use the phone layout.
- Check layouts at phone width, iPad width (about 820) and desktop width (about 1440) on web and on a real phone or simulator.
- Query with `'skip'` until authenticated. `undefined` means loading, `null` means no result.

## Logic duplicated between app and backend

Change both sides together:

- Option values and labels: `src/constants/onboarding.ts` and `convex/profile.ts` (also the role and industry keyword lists in `convex/catalog.ts`).
- Roadmap cache key: `roadmapProfileKey` in `src/hooks/use-roadmap.ts` must match `roadmapProfileKey` in `convex/roadmap.ts`, or the roadmap is regenerated on every visit.
- Onboarding requirements: `isOnboardingComplete` and `completeOnboarding`.

## Environment variables

| Where | Variables |
|---|---|
| `.env.local` (built into the app) | `EXPO_PUBLIC_CONVEX_URL`, `EXPO_PUBLIC_PRIVY_APP_ID`, `EXPO_PUBLIC_PRIVY_CLIENT_ID` |
| Convex deployment (`npx convex env set`) | `PRIVY_APP_ID`, `LLM_BASE_URL` and `LLM_API_KEY` (self-hosted model), and optionally `LLM_MODEL` (default `gemma4:26b`), `LLM_REASONING_EFFORT`, `YOUTUBE_API_KEY` |

- Never commit `.env.local` or print its values. Anything prefixed `EXPO_PUBLIC_` is visible to users.
- Development and production Convex deployments have separate data and variables. Production uses `npx convex deploy`.
- Privy must allow each web origin and the `cursoraitxhackathon` scheme. See [README.md](README.md) for setup and Vercel deployment.

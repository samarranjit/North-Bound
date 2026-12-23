# North Bound

Figuring out college is hard. You have a dream job in mind, but getting there can feel like guesswork. North Bound gives high school and college students a personal career companion from the start—a north star that turns their interests, skills, and ambitions into a clear path forward. Discover courses to take, events to attend, and internships to apply for, all aligned with your long-term goal. Each weekly step helps you build toward bigger milestones, from your first internship to graduation. As you gain experience, your progress informs future recommendations, and your accomplishments come together in a resume. Spend less time wondering what comes next and more time building the future you want.

Expo app for desktop web, mobile web, iOS, and Android, with a Convex backend and Privy login.

## Quick start

**Prerequisites:** Node.js 20.19+, a [Privy](https://dashboard.privy.io) app, and [Expo Go](https://expo.dev/go) (or Xcode / Android Studio) if you want native.

```bash
npm install
cp .env.example .env.local
```

Fill `EXPO_PUBLIC_PRIVY_APP_ID` and `EXPO_PUBLIC_PRIVY_CLIENT_ID` in `.env.local` (see [Reproduce the demo](#reproduce-the-demo)).

In the Privy dashboard, enable **Email**, **SMS**, **Google**, and **Twitter**. Allow `http://localhost:8081` for web. For native, add an app client, allow the `cursoraitxhackathon` scheme, allow the app identifiers `com.aitx.hackathon` (and for Expo Go `host.exp.Exponent`). The web app does not use the Client ID.

Start Convex, then copy the Privy app ID onto the deployment:

```bash
npm run convex:dev
npx convex env set PRIVY_APP_ID <your-privy-app-id>
```

`convex dev` writes `EXPO_PUBLIC_CONVEX_URL` into `.env.local`. In another terminal:

```bash
npm start            # then press i, a, or w
npm run web          # desktop and mobile web
```

Other scripts: `npm run ios`, `npm run android`, `npm run export:web` (static web build in `dist/`).

## Tech stack and architecture

| Layer | Stack |
| --- | --- |
| Client | Expo 57, Expo Router, React Native 0.86 / React 19 |
| Auth | Privy (email, SMS, Google, Twitter) |
| Backend | Convex (queries, mutations, actions, schema) |
| Ranking | Self-hosted model (Ollama behind a token-protected gate), set with `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` |
| Catalog | Events, courses and internships stored in Convex and refreshed on a schedule from [Luma](https://lu.ma), YouTube, the SimplifyJobs list, [coawp](https://coawp.com) and company job boards |
| Resume | Profile + activity log, printable PDF (`expo-print`) |

```mermaid
flowchart LR
  student[Student]
  expo[Expo app<br/>Home / Weekly planner / Profile]
  privy[Privy]
  convex[Convex]
  luma[Luma Discover]
  yt[YouTube]
  jobs[Internship sources<br/>Simplify / coawp / job boards]
  llm[Self-hosted model]

  student --> expo
  expo --> privy
  expo --> convex
  privy -.->|ES256 JWT| convex
  convex --> luma
  convex --> yt
  convex --> jobs
  convex --> llm
```

**Flow**

1. Sign in with Privy. Convex verifies the JWT (`convex/auth.config.ts`) and upserts the user (`convex/users.ts`).
2. Onboarding stores school, year, location, birthday, industry, role, preferred company, and skills.
3. Home shows a roadmap the model writes from that profile: the destination at the top, a plan for each term until graduation, the current term open with its goals and this week's picks, and finished work below. Goals tick off from the activity log or by hand.
4. Scheduled jobs keep events, YouTube courses and internships in Convex tables. Weekly planner reads from them (fetching only what a new city or role is missing), then ranks the best candidates with the model against the profile and activity log.
5. Completing an item writes `activityLog`. The next analysis skips those IDs and uses the log as prompt context.
6. Profile turns logged events, courses, and internships into a resume PDF.

## Reproduce the demo

### Environment

Copy `.env.example` to `.env.local`. Client keys are inlined at build time.

```bash
# Client (Expo)
EXPO_PUBLIC_CONVEX_URL=https://<your-deployment>.convex.cloud
EXPO_PUBLIC_PRIVY_APP_ID=clxxxxxxxx
EXPO_PUBLIC_PRIVY_CLIENT_ID=client-xxxxxxxx

# Convex deployment (set with npx convex env set, not only .env.local)
PRIVY_APP_ID=clxxxxxxxx

# Self-hosted model (set on the Convex deployment)
LLM_BASE_URL=https://<your-model-gate>
LLM_API_KEY=<gate-token>
LLM_MODEL=gemma4:26b   # optional, this is the default
LLM_REASONING_EFFORT=  # only for "thinking" models such as muse-glimmer: set to low

# Optional; without it, course search uses YouTube's public search API
YOUTUBE_API_KEY=
```

Set secrets on Convex (they never go to Vercel):

```bash
npx convex env set PRIVY_APP_ID <same-as-EXPO_PUBLIC_PRIVY_APP_ID>
npx convex env set LLM_BASE_URL <https-address-of-the-model-gate>
npx convex env set LLM_API_KEY <gate-token>
npx convex env set YOUTUBE_API_KEY <youtube-data-api-key>  # optional
```

`PRIVY_APP_ID`, `LLM_BASE_URL` and `LLM_API_KEY` are required. To use `muse-glimmer:latest` instead of gemma, also set `LLM_MODEL muse-glimmer:latest` and `LLM_REASONING_EFFORT low`: its default reasoning takes 80 to 160 seconds, and turning reasoning off makes it return unusable text. Luma, SimplifyJobs, coawp and the job boards are public and need no keys. After a fresh deploy, fill the catalog once with `npx convex run ingest:refreshInternships` (add `--prod` for production); scheduled jobs keep it current after that.

### Production web (Vercel)

The web app is a static Expo export (`expo.web.output` is `static`). Import the repo in [Vercel](https://vercel.com/new) with framework **Other**. Set `EXPO_PUBLIC_CONVEX_URL` (production Convex URL), `EXPO_PUBLIC_PRIVY_APP_ID`, and `EXPO_PUBLIC_PRIVY_CLIENT_ID`. Allow the Vercel origin in Privy. Redeploy after changing `EXPO_PUBLIC_*` values.

### Demo walkthrough

Use a fresh account so onboarding runs.

1. Open the app (`npm run web` is the fastest path). Sign in with email or Google.
2. Complete onboarding with a dense profile, for example:
   - High school / GPA: any plausible values
   - College: 2nd year
   - Location: **United States → Texas → Austin** (Luma has a city hub)
   - Industry: Technology · Role: Software engineer · Company: OpenAI
   - Hard skills: e.g. Python 4/5, React 3/5
   - Soft skills: any 1–5 ratings
3. On **Home**, confirm the journey path (current year vs graduation goal).
4. Open **Weekly planner → Events / Courses / Internships**. First load may take a few seconds (live fetch + ranking). You should see a short summary plus ranked cards with reasons.
5. Mark an event attended and a course completed. Refresh recommendations: logged items should drop out, and the prompt should mention prior activity.
6. Open **Profile**, check standing / this week, then export or print the resume PDF.

If events are empty, try a mapped hub city (Austin, San Francisco, NYC, Boston, Chicago). If ranking fails, confirm `LLM_BASE_URL` and `LLM_API_KEY` and that the model server is reachable; the planner still shows unranked results. If a field has few internships, that field has few postings in the free sources (see limitations).

## Datasets and synthetic data

This repo does **not** ship a training dataset or scraped dump. Recommendations are candidates fetched from public sources into Convex tables on a schedule, ranked by a self-hosted LLM.

| Source | What it is | Provenance |
| --- | --- | --- |
| Luma Discover | Public events near the student’s city | Unofficial `api.luma.com/discover` endpoints, fetched by scheduled jobs and also searched by each student's role, field and company (`convex/luma.ts`, `convex/ingest.ts`). City names map onto Luma hub slugs (e.g. Berkeley → SF). |
| YouTube | Playlists and long videos as “courses” | Official YouTube Data API v3 when `YOUTUBE_API_KEY` is set; otherwise YouTube’s public Innertube search (`convex/youtube.ts`). Short videos are filtered out. |
| SimplifyJobs | Community-maintained Summer 2027 internship list (tech) | Public `listings.json` in the SimplifyJobs GitHub repo (`convex/internshipSources.ts`). The repo shows no licence; cards credit "via Simplify". |
| coawp | Internships and co-ops in every field | Public MCP server at coawp.com/mcp (no sign-in), about 80 requests a day. Cards credit "via coawp". No licence page was found, so confirm with them before a public launch. |
| Company job boards | Intern-titled postings | Public Greenhouse, Lever and Ashby board APIs for a curated company list (`BOARDS` in `convex/internshipSources.ts`). |
| Self-hosted model | Rank, summarize, name yearly internship titles | Ollama (default `gemma4:26b`) behind a token gate, called from `convex/chatgpt.ts`. Outputs are stored per user in `eventAnalyses`, `courseAnalyses`, `internshipAnalyses`, `journeyPlans`. |
| Onboarding catalogs | Industries, roles, companies, city/state tree | Hand-authored lists in `src/constants/onboarding.ts` and `src/constants/locations.ts` (not scraped). Students can enter custom values. |
| Journey title presets | Fallback intern titles by role/year | Hand-authored in `src/constants/journey.ts`; used when the model is unavailable. |
| Student data | Profile + activity log | Created in-app. No seed users. |

No synthetic resumes, fake events, or fixture job boards are committed.

## Known limitations and next steps

**Limitations**

- Events depend on Luma coverage and a coarse city→hub map; many college towns fold into a nearby metro.
- “Courses” are public YouTube playlists/videos, not registrar or Coursera catalogs.
- Internship coverage depends on the free sources: strong for tech, thinner for other fields, and big programs that use their own application sites (for example McKinsey or Goldman) are mostly absent.
- Luma is community and startup heavy, so some cities have few non-tech events.
- YouTube without an API key uses an unofficial public search client that can break.
- Each planner category keeps one latest analysis per user (refresh replaces it). The activity log is the durable history.
- Resume is assembled from logged items and profile fields, not a full employment history.
- Location pickers are a curated country/state/city tree, not geocoding.
- `@stripe/stripe-js` is unused (Privy dependency). There is no payments product.

**Next steps**

- Official university / Coursera / Handshake (or similar) catalogs for courses and internships.
- Tighter internship filters and company-specific recruiting calendars.
- Multi-week planner with deadlines, reminders, and application tracking.
- Richer resume export (projects, coursework, school transcripts) and shareable public profile.
- Better geo matching for events beyond Luma hubs.
- Rate-limit handling for Luma, YouTube and coawp, and more company boards.
- Native-polish pass (Expo Go vs store builds) and production observability.

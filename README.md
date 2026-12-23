<div align="center">

# North Bound

**An AI career planner for students: a road from where you are to the job you want.**

Expo (iOS, Android, web) · Convex · Privy · self-hosted LLM on Ollama

<img src="docs/screenshots/roadmap-destination.png" width="250" alt="Roadmap: the destination at the top of a hill" />
<img src="docs/screenshots/roadmap-current.png" width="250" alt="Roadmap: the current term and the road ahead" />
<img src="docs/screenshots/planner-events.png" width="250" alt="Weekly planner with pinned events" />

</div>

## What it is

Choosing courses, events and internships is guesswork when you don't know how the pieces connect. North Bound turns a student's goal (for example "product manager at Microsoft") into a four-year roadmap drawn as a winding road. Each term has a checkpoint sign. The student's current term shows this week's few actions. Below it sits a weekly planner of real events, courses and internships, ranked for that student's field, city and progress. Finished work feeds a printable resume.

It is not limited to tech. Internship matching covers every field, using about 7,000 postings from 17 sources.

## Highlights

- **Self-hosted LLM, no hosted-API bill.** All AI features call an open-weight model (Gemma 4 26B, or Muse Glimmer 28B) served by [Ollama](https://ollama.com) on a GPU server with 2x NVIDIA RTX A6000. A small token-gated proxy sits in front of it, it is reached over a Tailscale Funnel tunnel, and it uses the OpenAI-compatible `/v1/chat/completions` endpoint with JSON mode. A full roadmap takes about 25 to 40 seconds.
- **Grounded recommendations.** The model never invents listings. It only chooses among real candidates by id, so every name and link comes from a fetched source. If the model is down, the app falls back to unranked results instead of failing.
- **Scheduled ingestion pipeline.** Convex cron jobs pull events (Luma), courses (YouTube) and internships (SimplifyJobs, coawp.com over its MCP server, and Greenhouse, Lever and Ashby boards) into our own tables. Rows are deactivated rather than deleted, and one failing source never wipes the rest. A scoring step ranks candidates by role keywords, company, location and recency before the model sees them.
- **Custom road visualisation.** The roadmap is drawn with `react-native-svg`: stroked cubic curves for asphalt, edge lines and lane dashes, highway-style checkpoint signs, a hill and a trophy at the destination, and past terms in gray.
- **One codebase for web, iOS and Android**, with a phone-first layout, light and dark themes, and platform-specific files where needed.
- **Privacy-minded prompts.** Birth date, school and GPA are never sent to the model.

## Tech stack

| Layer | Technology |
| --- | --- |
| App | Expo 57, React Native 0.86, React 19, Expo Router (typed routes), React Compiler, TypeScript |
| Graphics | react-native-svg |
| Backend | Convex: reactive queries, mutations, actions, cron jobs, schema |
| Auth | Privy (email, SMS, Google), JWT verified in Convex |
| AI | Ollama serving Gemma 4 26B / Muse Glimmer 28B, behind a token-gated proxy and Tailscale Funnel |
| Data sources | Luma, YouTube, SimplifyJobs, coawp.com (MCP), Greenhouse, Lever, Ashby |
| Hosting | Static web export on Vercel, Convex cloud |

## Architecture

```mermaid
flowchart LR
  student[Student]
  expo[Expo app<br/>Roadmap / Weekly planner / Profile]
  privy[Privy]
  convex[Convex<br/>queries, actions, crons]
  src[Luma / YouTube<br/>Simplify / coawp / job boards]
  gate[Token-gated proxy]
  llm[Ollama on a GPU server<br/>Gemma 4 / Muse Glimmer]

  student --> expo
  expo --> privy
  expo <--> convex
  privy -.->|ES256 JWT| convex
  src -->|scheduled fetch| convex
  convex -->|Tailscale Funnel| gate --> llm
```

1. Sign in with Privy. Convex verifies the JWT and stores the user.
2. A nine-step onboarding collects school, year, location, industry, role, target company and skills.
3. The model writes the roadmap: a destination, a plan for each remaining term, and goals that tick off from the activity log.
4. Crons keep the catalog fresh. The planner scores candidates from the catalog, the model picks the best by id, and the pick is saved per user.
5. Completed items drop out of future picks and become resume lines.

## My role

North Bound started at the Cursor x AITX hackathon, where I built it with [Jacob Homanics](https://github.com/JacobHomanics), who created the original repository. This fork is my continuation. What I built:

- The hackathon app: the dashboard and four-year path, the activity log for events and courses, the resume-style Profile tab with printable PDF, the expanded onboarding, and the North Bound rebrand.
- Afterwards: the move to the self-hosted Ollama model (including the token-gated proxy and tunnel), my own Convex and Privy setup, the scheduled multi-source catalog and ranker, the roadmap generator and road UI, weekly pins, internship matching for all fields, the redesigned sign-in and onboarding, dark mode, and the production deployment.

## Getting started

### Run it locally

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
3. On **Home**, confirm the roadmap (destination, future terms, current term).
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
| Self-hosted model | Rank, summarize, name yearly internship titles | Ollama (`gemma4:26b` or `muse-glimmer`) behind a token gate, called from `convex/chatgpt.ts`. Outputs are stored per user in `eventAnalyses`, `courseAnalyses`, `internshipAnalyses`, `roadmaps`. |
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

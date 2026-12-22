/**
 * Fetchers for free, public internship sources. Plain modules (no Convex functions), used by the
 * scheduled refresh in ingest.ts. Each source is one group; a group is only "complete" when its
 * fetch succeeded, so a failing source never makes its old listings disappear.
 *
 * Sources:
 * - SimplifyJobs Summer 2027 internships (community-maintained GitHub list, tech roles).
 *   The repo shows no licence; we link to each posting and credit "Simplify" on the card.
 * - Public job-board APIs of a curated set of companies (Greenhouse, Lever, Ashby), keeping only
 *   postings whose title says intern or co-op.
 * - coawp.com, which lists internships and co-ops in every field (business, finance, marketing,
 *   health, legal, engineering, ...) from employers' own job boards. We read it through the public
 *   MCP server it publishes for AI assistants (no sign-in), a few dozen requests once a day, and
 *   credit "via coawp" on the card. Its robots.txt allows use in search and AI assistants.
 */

export type SourceListing = {
  listingId: string;
  source: string;
  name: string;
  url: string;
  company?: string;
  location?: string;
  category?: string;
  publishedAt?: string;
  terms?: string[];
};

/** What the recommendation actions work with. `id` is the listing id. */
export type InternshipListing = {
  id: string;
  name: string;
  url: string;
  company?: string;
  location?: string;
  category?: string;
  publishedAt?: string;
  source?: string;
};

export type SourceGroup = { source: string; listings: SourceListing[] };

const SIMPLIFY_URL =
  'https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json';
const HEADERS = { Accept: 'application/json', 'User-Agent': 'NorthBound/1.0' };
const TITLE_PATTERN = /\bintern(ship)?s?\b|\bco-?op\b/i;
/** Below this many rows the Simplify file is treated as broken, not as "everything closed". */
const SIMPLIFY_MIN_ROWS = 500;

type Board = { ats: 'greenhouse' | 'lever' | 'ashby'; token: string; company: string };

/** Boards checked to exist and to list intern roles. Add a company here to include it. */
export const BOARDS: Board[] = [
  { ats: 'greenhouse', token: 'stripe', company: 'Stripe' },
  { ats: 'greenhouse', token: 'airbnb', company: 'Airbnb' },
  { ats: 'greenhouse', token: 'coinbase', company: 'Coinbase' },
  { ats: 'greenhouse', token: 'databricks', company: 'Databricks' },
  { ats: 'greenhouse', token: 'figma', company: 'Figma' },
  { ats: 'greenhouse', token: 'robinhood', company: 'Robinhood' },
  { ats: 'greenhouse', token: 'dropbox', company: 'Dropbox' },
  { ats: 'greenhouse', token: 'instacart', company: 'Instacart' },
  { ats: 'greenhouse', token: 'cloudflare', company: 'Cloudflare' },
  { ats: 'greenhouse', token: 'datadog', company: 'Datadog' },
  { ats: 'greenhouse', token: 'asana', company: 'Asana' },
  { ats: 'greenhouse', token: 'pinterest', company: 'Pinterest' },
  { ats: 'lever', token: 'palantir', company: 'Palantir' },
  { ats: 'ashby', token: 'notion', company: 'Notion' },
  { ats: 'ashby', token: 'ramp', company: 'Ramp' },
];

/** Fetches every source at once. Sources that fail are named in `failed` and left out of `groups`. */
export async function fetchAllInternshipGroups(): Promise<{
  groups: SourceGroup[];
  failed: string[];
}> {
  const jobs: { source: string; run: () => Promise<SourceListing[]> }[] = [
    { source: 'simplify', run: fetchSimplify },
    { source: 'coawp', run: fetchCoawp },
    ...BOARDS.map((board) => ({
      source: `${board.ats}:${board.token}`,
      run: () => fetchBoard(board),
    })),
  ];

  const settled = await Promise.allSettled(jobs.map((job) => job.run()));
  const groups: SourceGroup[] = [];
  const failed: string[] = [];
  settled.forEach((result, index) => {
    const source = jobs[index].source;
    if (result.status === 'fulfilled') {
      groups.push({ source, listings: result.value });
    } else {
      failed.push(source);
    }
  });
  return { groups, failed };
}

async function fetchSimplify(): Promise<SourceListing[]> {
  const rows = await getJson(SIMPLIFY_URL, 90_000);
  if (!Array.isArray(rows) || rows.length < SIMPLIFY_MIN_ROWS) {
    throw new Error('Simplify list looks empty or changed shape');
  }

  return rows.flatMap((row): SourceListing[] => {
    const entry = asRecord(row);
    if (!entry || entry.active !== true || entry.is_visible === false) {
      return [];
    }
    const id = asString(entry.id);
    const name = asString(entry.title);
    const url = asString(entry.url);
    if (!id || !name || !url) {
      return [];
    }

    const locations = Array.isArray(entry.locations)
      ? entry.locations.map(asString).filter((value): value is string => Boolean(value))
      : [];
    const posted = asNumber(entry.date_posted);
    const terms = Array.isArray(entry.terms)
      ? entry.terms.map(asString).filter((value): value is string => Boolean(value))
      : undefined;

    return [
      {
        listingId: `simplify:${id}`,
        source: 'simplify',
        name,
        url,
        company: asString(entry.company_name),
        location: locations.length > 0 ? locations.slice(0, 3).join('; ') : undefined,
        category: asString(entry.category),
        publishedAt: posted ? new Date(posted * 1000).toISOString() : undefined,
        terms,
      },
    ];
  });
}

const COAWP_URL = 'https://coawp.com/mcp';
/** 25 roles per page; the newest few pages of each field are plenty for matching. */
const COAWP_PAGES_PER_CATEGORY = 3;
const COAWP_PARALLEL = 4;
/** Below this many roles the result is treated as broken, not as "everything closed". */
const COAWP_MIN_ROLES = 300;

async function fetchCoawp(): Promise<SourceListing[]> {
  const session = await coawpSession();
  const overview = await coawpCall(session, 'list_filters', {});
  const categories = Object.keys(asRecord(overview.categories) ?? {});
  if (categories.length < 5) {
    throw new Error('coawp field list missing');
  }

  const byId = new Map<string, SourceListing>();
  for (let i = 0; i < categories.length; i += COAWP_PARALLEL) {
    const batch = categories.slice(i, i + COAWP_PARALLEL);
    const pages = await Promise.all(batch.map((category) => fetchCoawpCategory(session, category)));
    for (const listing of pages.flat()) {
      byId.set(listing.listingId, listing);
    }
  }

  if (byId.size < COAWP_MIN_ROLES) {
    throw new Error('coawp returned too few roles');
  }
  return [...byId.values()];
}

async function fetchCoawpCategory(session: string, category: string): Promise<SourceListing[]> {
  const out: SourceListing[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < COAWP_PAGES_PER_CATEGORY; page += 1) {
    const result = await coawpCall(session, 'search_roles', {
      categories: [category],
      types: ['internship', 'co_op'],
      limit: 25,
      ...(cursor ? { cursor } : {}),
    });
    const roles = Array.isArray(result.roles) ? result.roles : [];
    for (const role of roles) {
      const entry = asRecord(role);
      const id = asString(entry?.id);
      const name = asString(entry?.title);
      const url = asString(entry?.applyUrl);
      if (!id || !name || !url) {
        continue;
      }
      const locations = Array.isArray(entry?.locations)
        ? entry.locations.map(asString).filter((value): value is string => Boolean(value))
        : [];
      const terms = Array.isArray(entry?.terms)
        ? entry.terms.map(asString).filter((value): value is string => Boolean(value))
        : undefined;
      out.push({
        listingId: `coawp:${id}`,
        source: 'coawp',
        name,
        url,
        company: asString(entry?.company),
        location: locations.length > 0 ? locations.slice(0, 3).join('; ') : undefined,
        category: asString(entry?.category),
        publishedAt: asString(entry?.posted),
        terms,
      });
    }
    cursor = asString(result.nextCursor);
    if (!cursor || roles.length === 0) {
      break;
    }
  }
  return out;
}

/** Opens an MCP session with coawp and returns its session id. */
async function coawpSession(): Promise<string> {
  const response = await coawpPost(undefined, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'north-bound', version: '1.0' },
    },
  });
  const session = response.headers.get('mcp-session-id');
  if (!session) {
    throw new Error('coawp gave no session');
  }
  await coawpPost(session, { jsonrpc: '2.0', method: 'notifications/initialized' });
  return session;
}

/** Calls one coawp tool and returns the JSON its text result holds. */
async function coawpCall(session: string, tool: string, args: Record<string, unknown>) {
  const response = await coawpPost(session, {
    jsonrpc: '2.0',
    id: Math.floor(Math.random() * 1_000_000) + 2,
    method: 'tools/call',
    params: { name: tool, arguments: args },
  });
  const message = asRecord(parseMcpBody(await response.text()));
  const result = asRecord(message?.result);
  const first = Array.isArray(result?.content) ? asRecord(result.content[0]) : null;
  const text = asString(first?.text);
  if (!text) {
    throw new Error(`coawp ${tool} returned no content`);
  }
  return asRecord(JSON.parse(text)) ?? {};
}

async function coawpPost(session: string | undefined, body: Record<string, unknown>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(COAWP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-06-18',
        'User-Agent': 'NorthBound/1.0',
        ...(session ? { 'Mcp-Session-Id': session } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

/** The server answers with plain JSON or a one-event stream; accept both. */
function parseMcpBody(raw: string): unknown {
  const data = raw
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .join('\n');
  return JSON.parse(data || raw);
}

async function fetchBoard(board: Board): Promise<SourceListing[]> {
  const source = `${board.ats}:${board.token}`;
  const out: SourceListing[] = [];

  if (board.ats === 'greenhouse') {
    const payload = asRecord(
      await getJson(`https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs`, 25_000),
    );
    const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
    for (const job of jobs) {
      const entry = asRecord(job);
      const id = entry?.id != null ? String(entry.id) : undefined;
      const name = asString(entry?.title);
      const url = asString(entry?.absolute_url);
      if (!id || !name || !url || !TITLE_PATTERN.test(name)) {
        continue;
      }
      out.push({
        listingId: `${source}:${id}`,
        source,
        name,
        url,
        company: board.company,
        location: asString(asRecord(entry?.location)?.name),
        publishedAt: asString(entry?.first_published) ?? asString(entry?.updated_at),
      });
    }
  } else if (board.ats === 'lever') {
    const jobs = await getJson(`https://api.lever.co/v0/postings/${board.token}?mode=json`, 25_000);
    for (const job of Array.isArray(jobs) ? jobs : []) {
      const entry = asRecord(job);
      const id = asString(entry?.id);
      const name = asString(entry?.text);
      const url = asString(entry?.hostedUrl);
      if (!id || !name || !url || !TITLE_PATTERN.test(name)) {
        continue;
      }
      const created = asNumber(entry?.createdAt);
      out.push({
        listingId: `${source}:${id}`,
        source,
        name,
        url,
        company: board.company,
        location: asString(asRecord(entry?.categories)?.location),
        category: asString(asRecord(entry?.categories)?.team),
        publishedAt: created ? new Date(created).toISOString() : undefined,
      });
    }
  } else {
    const payload = asRecord(
      await getJson(`https://api.ashbyhq.com/posting-api/job-board/${board.token}`, 25_000),
    );
    const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
    for (const job of jobs) {
      const entry = asRecord(job);
      const id = asString(entry?.id);
      const name = asString(entry?.title);
      const url = asString(entry?.jobUrl);
      if (!id || !name || !url || !TITLE_PATTERN.test(name) || entry?.isListed === false) {
        continue;
      }
      out.push({
        listingId: `${source}:${id}`,
        source,
        name,
        url,
        company: board.company,
        location: asString(entry?.location),
        category: asString(entry?.department),
        publishedAt: asString(entry?.publishedAt),
      });
    }
  }

  return out;
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

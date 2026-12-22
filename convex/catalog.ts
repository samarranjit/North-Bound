/**
 * Reads and writes the stored catalog (internshipListings, eventListings, courseListings) and
 * the bookkeeping tables. Everything here is internal: the scheduled refresh in ingest.ts writes,
 * and the recommendation actions read. The app never calls these directly.
 */
import { v } from 'convex/values';

import { internalMutation, internalQuery } from './_generated/server';
import type { InternshipListing } from './internshipSources';
import { courseQueries, eventTopics, formatProfile, locationKey, normalizeQuery } from './profile';
import { STATE_ABBREVIATIONS } from './usStates';

/** Most active internship rows read per recommendation. Well under Convex's per-query limits. */
const MAX_SCAN = 6000;
/** Most listings from one company in a set of picks, so one employer can't fill the list. */
const MAX_PER_COMPANY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const internshipInput = v.object({
  listingId: v.string(),
  source: v.string(),
  name: v.string(),
  url: v.string(),
  company: v.optional(v.string()),
  location: v.optional(v.string()),
  category: v.optional(v.string()),
  publishedAt: v.optional(v.string()),
  terms: v.optional(v.array(v.string())),
});

const eventInput = v.object({
  itemId: v.string(),
  placeSlug: v.string(),
  placeName: v.optional(v.string()),
  name: v.string(),
  url: v.string(),
  startAt: v.optional(v.string()),
  startMs: v.number(),
  timezone: v.optional(v.string()),
  location: v.optional(v.string()),
  calendarName: v.optional(v.string()),
  guestCount: v.optional(v.number()),
  isFree: v.optional(v.boolean()),
  coverUrl: v.optional(v.string()),
});

const courseInput = v.object({
  query: v.string(),
  itemId: v.string(),
  name: v.string(),
  url: v.string(),
  channel: v.optional(v.string()),
  kind: v.union(v.literal('playlist'), v.literal('video')),
  videoCount: v.optional(v.string()),
  duration: v.optional(v.string()),
  coverUrl: v.optional(v.string()),
});

/* ---------- writes (called by the refresh jobs, in small batches) ---------- */

export const upsertInternships = internalMutation({
  args: { items: v.array(internshipInput), seenAt: v.number() },
  handler: async (ctx, { items, seenAt }) => {
    for (const item of items) {
      const existing = await ctx.db
        .query('internshipListings')
        .withIndex('by_listing_id', (q) => q.eq('listingId', item.listingId))
        .unique();
      const doc = { ...item, active: true, lastSeenAt: seenAt };
      if (existing) {
        await ctx.db.replace(existing._id, doc);
      } else {
        await ctx.db.insert('internshipListings', doc);
      }
    }
  },
});

/** Marks up to 200 postings from `source` that a refresh no longer saw as inactive. Returns how many. */
export const deactivateInternships = internalMutation({
  args: { source: v.string(), before: v.number() },
  handler: async (ctx, { source, before }) => {
    const stale = await ctx.db
      .query('internshipListings')
      .withIndex('by_source_and_active', (q) => q.eq('source', source).eq('active', true))
      .filter((q) => q.lt(q.field('lastSeenAt'), before))
      .take(200);
    for (const row of stale) {
      await ctx.db.patch(row._id, { active: false });
    }
    return stale.length;
  },
});

export const upsertEvents = internalMutation({
  args: { items: v.array(eventInput), seenAt: v.number() },
  handler: async (ctx, { items, seenAt }) => {
    for (const item of items) {
      const existing = await ctx.db
        .query('eventListings')
        .withIndex('by_item_id', (q) => q.eq('itemId', item.itemId))
        .unique();
      const doc = { ...item, active: true, lastSeenAt: seenAt };
      if (existing) {
        await ctx.db.replace(existing._id, doc);
      } else {
        await ctx.db.insert('eventListings', doc);
      }
    }
  },
});

export const upsertCourses = internalMutation({
  args: { items: v.array(courseInput), seenAt: v.number() },
  handler: async (ctx, { items, seenAt }) => {
    for (const item of items) {
      const existing = await ctx.db
        .query('courseListings')
        .withIndex('by_query_and_item', (q) => q.eq('query', item.query).eq('itemId', item.itemId))
        .unique();
      const doc = { ...item, active: true, lastSeenAt: seenAt };
      if (existing) {
        await ctx.db.replace(existing._id, doc);
      } else {
        await ctx.db.insert('courseListings', doc);
      }
    }
  },
});

export const deactivateCourses = internalMutation({
  args: { query: v.string(), before: v.number() },
  handler: async (ctx, { query, before }) => {
    const stale = await ctx.db
      .query('courseListings')
      .withIndex('by_query_and_active', (q) => q.eq('query', query).eq('active', true))
      .filter((q) => q.lt(q.field('lastSeenAt'), before))
      .take(200);
    for (const row of stale) {
      await ctx.db.patch(row._id, { active: false });
    }
    return stale.length;
  },
});

/* ---------- bookkeeping ---------- */

export const lastRun = internalQuery({
  args: { scope: v.string() },
  handler: async (ctx, { scope }) => {
    const row = await ctx.db
      .query('ingestRuns')
      .withIndex('by_scope', (q) => q.eq('scope', scope))
      .unique();
    return row ? { finishedAt: row.finishedAt, ok: row.ok, count: row.count } : null;
  },
});

export const recordRun = internalMutation({
  args: { scope: v.string(), ok: v.boolean(), count: v.number() },
  handler: async (ctx, { scope, ok, count }) => {
    const existing = await ctx.db
      .query('ingestRuns')
      .withIndex('by_scope', (q) => q.eq('scope', scope))
      .unique();
    const doc = { scope, ok, count, finishedAt: Date.now() };
    if (existing) {
      await ctx.db.replace(existing._id, doc);
    } else {
      await ctx.db.insert('ingestRuns', doc);
    }
  },
});

export const getPlace = internalQuery({
  args: { locationKey: v.string() },
  handler: async (ctx, { locationKey: key }) => {
    const row = await ctx.db
      .query('lumaPlaces')
      .withIndex('by_location_key', (q) => q.eq('locationKey', key))
      .unique();
    return row ? { placeSlug: row.placeSlug, placeName: row.placeName } : null;
  },
});

export const setPlace = internalMutation({
  args: {
    locationKey: v.string(),
    placeSlug: v.optional(v.string()),
    placeName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('lumaPlaces')
      .withIndex('by_location_key', (q) => q.eq('locationKey', args.locationKey))
      .unique();
    const doc = { ...args, resolvedAt: Date.now() };
    if (existing) {
      await ctx.db.replace(existing._id, doc);
    } else {
      await ctx.db.insert('lumaPlaces', doc);
    }
  },
});

/** The cities and course searches that current students need, for the scheduled refresh. */
export const knownScopes = internalQuery({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query('users').take(500);
    const locations = new Map<string, { city: string; state: string; topics: Set<string> }>();
    const queries = new Set<string>();

    for (const user of users) {
      if (user.city && user.state) {
        const key = locationKey(user.city, user.state);
        const entry = locations.get(key) ?? { city: user.city, state: user.state, topics: new Set<string>() };
        if (user.roleInterest && user.industryInterest) {
          for (const topic of eventTopics(formatProfile(user))) {
            entry.topics.add(topic);
          }
        }
        locations.set(key, entry);
      }
      if (user.roleInterest && user.industryInterest) {
        for (const query of courseQueries(formatProfile(user))) {
          queries.add(query);
        }
      }
    }

    return {
      locations: [...locations.values()]
        .slice(0, 50)
        .map(({ city, state, topics }) => ({ city, state, topics: [...topics].slice(0, 12) })),
      queries: [...queries].slice(0, 100),
    };
  },
});

/* ---------- reads (called by the recommendation actions) ---------- */

/**
 * Upcoming events for a Luma place that were seen in the last three days, minus ones the student
 * already logged. Events whose name or host mention the student's topics come first, then the
 * soonest.
 */
export const eventsForPlace = internalQuery({
  args: {
    placeSlug: v.string(),
    excludeIds: v.array(v.string()),
    topics: v.array(v.string()),
    limit: v.number(),
  },
  handler: async (ctx, { placeSlug, excludeIds, topics, limit }) => {
    const excluded = new Set(excludeIds);
    const now = Date.now();
    const rows = await ctx.db
      .query('eventListings')
      .withIndex('by_place_active_start', (q) =>
        q.eq('placeSlug', placeSlug).eq('active', true).gte('startMs', now),
      )
      .take(300);

    const words = topicWords(topics);
    return rows
      .filter((row) => !excluded.has(row.itemId) && row.lastSeenAt >= now - 3 * DAY_MS)
      .map((row) => {
        const text = `${row.name} ${row.calendarName ?? ''}`.toLowerCase();
        return { row, score: words.filter((word) => text.includes(word)).length };
      })
      .sort((a, b) => b.score - a.score || a.row.startMs - b.row.startMs)
      .slice(0, limit)
      .map(({ row }) => ({
        id: row.itemId,
        name: row.name,
        url: row.url,
        startAt: row.startAt,
        timezone: row.timezone,
        location: row.location,
        calendarName: row.calendarName,
        guestCount: row.guestCount,
        isFree: row.isFree,
        coverUrl: row.coverUrl,
      }));
  },
});

/** Courses stored under any of the student's searches, taking turns between searches. */
export const coursesForQueries = internalQuery({
  args: { queries: v.array(v.string()), excludeIds: v.array(v.string()), limit: v.number() },
  handler: async (ctx, { queries, excludeIds, limit }) => {
    const excluded = new Set(excludeIds);
    const lists = await Promise.all(
      queries.map((query) =>
        ctx.db
          .query('courseListings')
          .withIndex('by_query_and_active', (q) =>
            q.eq('query', normalizeQuery(query)).eq('active', true),
          )
          .take(40),
      ),
    );

    const seen = new Set<string>();
    const out: {
      id: string;
      name: string;
      url: string;
      channel?: string;
      kind: 'playlist' | 'video';
      videoCount?: string;
      duration?: string;
      coverUrl?: string;
    }[] = [];
    for (let position = 0; out.length < limit; position += 1) {
      let any = false;
      for (const rows of lists) {
        const row = rows[position];
        if (!row) {
          continue;
        }
        any = true;
        if (excluded.has(row.itemId) || seen.has(row.itemId) || out.length >= limit) {
          continue;
        }
        seen.add(row.itemId);
        out.push({
          id: row.itemId,
          name: row.name,
          url: row.url,
          channel: row.channel,
          kind: row.kind,
          videoCount: row.videoCount,
          duration: row.duration,
          coverUrl: row.coverUrl,
        });
      }
      if (!any) {
        break;
      }
    }
    return out;
  },
});

/**
 * The best internship postings for a profile. Plain scoring, no model: role words in the title
 * or category, preferred company, location, industry and how recent the posting is. At most
 * three postings per company.
 */
export const internshipCandidates = internalQuery({
  args: {
    roleInterest: v.string(),
    industryInterest: v.optional(v.string()),
    preferredCompany: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    excludeIds: v.array(v.string()),
    limit: v.number(),
  },
  handler: async (ctx, args): Promise<InternshipListing[]> => {
    const rows = await ctx.db
      .query('internshipListings')
      .withIndex('by_active', (q) => q.eq('active', true))
      .take(MAX_SCAN);

    const excluded = new Set(args.excludeIds);
    const roleWords = roleKeywords(args.roleInterest);
    const categoryHints = ROLE_CATEGORY_HINTS[args.roleInterest] ?? [];
    const industryCategories = INDUSTRY_CATEGORY_HINTS[args.industryInterest ?? ''] ?? [];
    const industryWords = INDUSTRY_KEYWORDS[args.industryInterest ?? ''] ?? [];
    const company = compact((args.preferredCompany ?? '').replace(/_/g, ' '));
    const city = args.city?.trim().toLowerCase();
    const stateName = args.state?.trim().toLowerCase() ?? '';
    const stateCode = STATE_ABBREVIATIONS[stateName]?.toLowerCase();
    const now = Date.now();

    const scored: { row: (typeof rows)[number]; score: number; posted: number }[] = [];
    for (const row of rows) {
      if (excluded.has(row.listingId)) {
        continue;
      }
      const title = row.name.toLowerCase();
      const category = (row.category ?? '').toLowerCase();
      const roleHit = roleWords.some((word) => title.includes(word));
      const categoryHit = categoryHints.some((hint) => category.includes(hint));
      const companyHit = company.length >= 3 && compact(row.company ?? '').includes(company);
      const industryCategoryHit = industryCategories.some((hint) => category.includes(hint));
      if (!roleHit && !categoryHit && !companyHit && !industryCategoryHit) {
        continue;
      }

      // A named dream company outweighs a nearby city, so those postings come first.
      let score =
        (roleHit ? 5 : 0) + (categoryHit ? 3 : 0) + (companyHit ? 6 : 0) + (industryCategoryHit ? 2 : 0);
      if (industryWords.some((word) => title.includes(word) || category.includes(word))) {
        score += 1;
      }

      const location = (row.location ?? '').toLowerCase();
      if (city && location.includes(city)) {
        score += 3;
      } else if (stateCode && new RegExp(`(^|[ ,;])${stateCode}($|[ ,;])`).test(location)) {
        score += 1;
      }
      if (location.includes('remote')) {
        score += 1;
      }

      const posted = row.publishedAt ? Date.parse(row.publishedAt) : 0;
      if (posted && now - posted < 45 * DAY_MS) {
        score += 1;
      }
      scored.push({ row, score, posted: posted || 0 });
    }

    scored.sort((a, b) => b.score - a.score || b.posted - a.posted);

    const perCompany = new Map<string, number>();
    const seenTitles = new Set<string>();
    const picked: InternshipListing[] = [];
    for (const { row } of scored) {
      // The same role posted for several cities counts once.
      const titleKey = `${row.company ?? ''}|${row.name}`.toLowerCase();
      if (seenTitles.has(titleKey)) {
        continue;
      }
      seenTitles.add(titleKey);

      const key = (row.company ?? row.listingId).toLowerCase();
      const used = perCompany.get(key) ?? 0;
      if (used >= MAX_PER_COMPANY) {
        continue;
      }
      perCompany.set(key, used + 1);
      picked.push({
        id: row.listingId,
        name: row.name,
        url: row.url,
        company: row.company,
        location: row.location,
        category: prettyCategory(row.category),
        publishedAt: row.publishedAt,
        source: row.source,
      });
      if (picked.length >= args.limit) {
        break;
      }
    }
    return picked;
  },
});

/* ---------- matching vocabulary ---------- */

const ROLE_KEYWORDS: Record<string, string[]> = {
  software_engineer: ['software', 'engineer', 'developer', 'swe', 'backend', 'frontend', 'full stack', 'fullstack', 'platform', 'infrastructure', 'mobile'],
  product_manager: ['product manag', 'apm', 'associate product', 'product'],
  designer: ['design', 'ux', 'user experience', 'creative'],
  data_scientist: ['data', 'machine learning', 'analytics', 'scientist', 'ml ', 'ai '],
  researcher: ['research', 'scientist', 'phd'],
  founder: ['founding', 'startup', 'product', 'engineer'],
  consultant: ['consult', 'strategy', 'analyst', 'business'],
  operations: ['operations', 'program', 'supply', 'logistics', 'business'],
  marketing: ['marketing', 'growth', 'brand', 'content', 'communications'],
  policy: ['policy', 'government', 'public', 'legal', 'analyst'],
};

/**
 * Category names (Simplify's and coawp's, lowercase) that fit each role. A posting whose category
 * contains one of these counts as a category match.
 */
const ROLE_CATEGORY_HINTS: Record<string, string[]> = {
  software_engineer: ['software'],
  product_manager: ['product'],
  designer: ['design'],
  data_scientist: ['data', 'ai/ml', 'ai_ml'],
  researcher: ['ai/ml', 'ai_ml', 'science_research', 'data'],
  founder: ['sales_business', 'business_operations'],
  consultant: ['consulting', 'quant', 'business_operations', 'corporate_finance'],
  operations: ['business_operations', 'human_resources'],
  marketing: ['marketing', 'sales'],
  policy: ['legal', 'risk_compliance'],
};

/** Category names that fit each industry, so a finance student also sees accounting and banking. */
const INDUSTRY_CATEGORY_HINTS: Record<string, string[]> = {
  technology: ['software', 'ai_ml', 'ai/ml', 'data', 'it_', 'cybersecurity'],
  finance: ['finance', 'capital_markets', 'investments', 'banking', 'accounting', 'quant', 'risk'],
  healthcare: ['healthcare', 'science_research'],
  energy: ['engineering'],
  consulting: ['consulting', 'business_operations'],
  education: ['education'],
  government: ['legal', 'risk_compliance'],
  media: ['marketing', 'design'],
  consumer: ['sales', 'marketing'],
  nonprofit: ['human_resources', 'education'],
};

const INDUSTRY_KEYWORDS: Record<string, string[]> = {
  technology: ['software', 'engineer', 'tech'],
  finance: ['finance', 'quant', 'trading', 'investment', 'analyst'],
  healthcare: ['health', 'clinical', 'bio', 'medical'],
  energy: ['energy', 'power', 'grid'],
  consulting: ['consult', 'strategy'],
  education: ['education', 'learning', 'teach'],
  government: ['policy', 'government', 'public'],
  media: ['media', 'content', 'entertainment'],
  consumer: ['retail', 'consumer', 'brand'],
  nonprofit: ['nonprofit', 'program', 'community'],
};

const FILLER_WORDS = new Set(['the', 'and', 'for', 'with', 'intern', 'internship']);

/** Preset roles have a keyword list; a role the student typed is split into its words. */
function roleKeywords(role: string) {
  const preset = ROLE_KEYWORDS[role];
  if (preset) {
    return preset;
  }
  return role
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !FILLER_WORDS.has(word));
}

/** "marketing_communications" to "Marketing communications"; already readable names pass through. */
function prettyCategory(category: string | undefined) {
  if (!category || !category.includes('_')) {
    return category;
  }
  const words = category.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The words worth matching in an event title, from topics like "Software engineer". */
function topicWords(topics: string[]) {
  const words = topics.flatMap((topic) => topic.toLowerCase().split(/[^a-z0-9]+/));
  return [...new Set(words.filter((word) => word.length >= 3 && !FILLER_WORDS.has(word)))];
}

function compact(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

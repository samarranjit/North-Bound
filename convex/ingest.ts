'use node';

/**
 * Scheduled refresh of the stored catalog (see crons.ts). This file only holds actions, and runs
 * in Convex's Node runtime because the Simplify list is about 14 MB.
 *
 * Two ways in:
 * - the cron jobs refresh everything on a schedule;
 * - ensure* actions, called by the recommendation actions, refresh just what a student needs when
 *   it has never been fetched or is stale (a city or role nobody has used yet).
 * If a refresh fails, the stored rows from the last good run are still served.
 */
import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalAction, type ActionCtx } from './_generated/server';
import { fetchAllInternshipGroups } from './internshipSources';
import { searchLumaEvents } from './luma';
import { locationKey, normalizeQuery } from './profile';
import { searchYoutubeCourses } from './youtube';

const HOUR_MS = 60 * 60 * 1000;
const INTERNSHIP_TTL_MS = 24 * HOUR_MS;
const EVENTS_TTL_MS = 12 * HOUR_MS;
const COURSES_TTL_MS = 24 * HOUR_MS;
/** The scheduled job skips course searches refreshed within this window. */
const COURSES_CRON_SKIP_MS = 20 * HOUR_MS;
/** After a run that found nothing, wait this long before another recommendation retries it. */
const EMPTY_RETRY_MS = 10 * 60 * 1000;
const BATCH = 150;

type Place = { placeSlug?: string; placeName?: string };

/* ---------- internships ---------- */

export const refreshInternships = internalAction({
  args: {},
  handler: async (ctx): Promise<{ listings: number; failed: string[] }> => {
    const seenAt = Date.now();
    const { groups, failed } = await fetchAllInternshipGroups();
    let total = 0;

    for (const group of groups) {
      for (let i = 0; i < group.listings.length; i += BATCH) {
        await ctx.runMutation(internal.catalog.upsertInternships, {
          items: group.listings.slice(i, i + BATCH),
          seenAt,
        });
      }
      total += group.listings.length;

      let patched = 0;
      do {
        patched = await ctx.runMutation(internal.catalog.deactivateInternships, {
          source: group.source,
          before: seenAt,
        });
      } while (patched >= 200);
    }

    if (failed.length > 0) {
      console.warn('Internship sources failed:', failed.join(', '));
    }
    await ctx.runMutation(internal.catalog.recordRun, {
      scope: 'internships',
      ok: failed.length === 0,
      count: total,
    });
    return { listings: total, failed };
  },
});

/** Fetches internships now only if they were never fetched or are over a day old. */
export const ensureInternships = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    const run = await ctx.runQuery(internal.catalog.lastRun, { scope: 'internships' });
    const age = run ? Date.now() - run.finishedAt : Infinity;
    const fresh = run && run.count > 0 ? age < INTERNSHIP_TTL_MS : age < EMPTY_RETRY_MS;
    if (fresh) {
      return;
    }
    try {
      await ctx.runAction(internal.ingest.refreshInternships, {});
    } catch (error) {
      console.warn('Internship refresh failed:', errorMessage(error));
    }
  },
});

/* ---------- events ---------- */

export const ensureEvents = internalAction({
  args: { city: v.string(), state: v.string(), topics: v.array(v.string()) },
  handler: async (ctx, { city, state, topics }): Promise<Place> => {
    const known: Place | null = await ctx.runQuery(internal.catalog.getPlace, {
      locationKey: locationKey(city, state),
    });
    if (known?.placeSlug) {
      const run = await ctx.runQuery(internal.catalog.lastRun, {
        scope: eventsScope(known.placeSlug, topics),
      });
      if (run && Date.now() - run.finishedAt < EVENTS_TTL_MS) {
        return known;
      }
    }

    try {
      return await refreshPlace(ctx, city, state, topics);
    } catch (error) {
      console.warn('Event refresh failed:', errorMessage(error));
      if (known) {
        return known;
      }
      throw error;
    }
  },
});

/** Freshness is tracked per place and per set of topics, since each set searches Luma differently. */
function eventsScope(placeSlug: string, topics: string[]) {
  const key = [...new Set(topics.map(normalizeQuery))].sort().join('|');
  return `events:${placeSlug}:${key || 'general'}`;
}

async function refreshPlace(
  ctx: ActionCtx,
  city: string,
  state: string,
  topics: string[],
): Promise<Place> {
  const seenAt = Date.now();
  const key = locationKey(city, state);
  const result = await searchLumaEvents(city, state, topics, new Set());

  if (!result.placeSlug) {
    await ctx.runMutation(internal.catalog.setPlace, { locationKey: key });
    return {};
  }

  const placeSlug = result.placeSlug;
  const items = result.events.flatMap((event) => {
    const startMs = event.startAt ? Date.parse(event.startAt) : NaN;
    if (!Number.isFinite(startMs)) {
      return [];
    }
    return [
      {
        itemId: event.id,
        placeSlug,
        placeName: result.placeName,
        name: event.name,
        url: event.url,
        startAt: event.startAt,
        startMs,
        timezone: event.timezone,
        location: event.location,
        calendarName: event.calendarName,
        guestCount: event.guestCount,
        isFree: event.isFree,
        coverUrl: event.coverUrl,
      },
    ];
  });

  for (let i = 0; i < items.length; i += BATCH) {
    await ctx.runMutation(internal.catalog.upsertEvents, { items: items.slice(i, i + BATCH), seenAt });
  }
  // No "mark the rest inactive" step: each run finds a different slice of the city's events
  // (the general feed plus this topic set), so the reader ignores rows not seen for three days.

  await ctx.runMutation(internal.catalog.setPlace, {
    locationKey: key,
    placeSlug,
    placeName: result.placeName,
  });
  await ctx.runMutation(internal.catalog.recordRun, {
    scope: eventsScope(placeSlug, topics),
    ok: true,
    count: items.length,
  });
  return { placeSlug, placeName: result.placeName };
}

/* ---------- courses ---------- */

export const ensureCourses = internalAction({
  args: { queries: v.array(v.string()) },
  handler: async (ctx, { queries }): Promise<void> => {
    for (const raw of queries) {
      const query = normalizeQuery(raw);
      if (!query) {
        continue;
      }
      const run = await ctx.runQuery(internal.catalog.lastRun, { scope: `courses:${query}` });
      if (run && Date.now() - run.finishedAt < COURSES_TTL_MS) {
        continue;
      }
      try {
        await refreshQuery(ctx, query);
      } catch (error) {
        console.warn('Course refresh failed:', errorMessage(error));
      }
    }
  },
});

async function refreshQuery(ctx: ActionCtx, query: string) {
  const seenAt = Date.now();
  const courses = await searchYoutubeCourses([query], new Set());
  const items = courses.map((course) => ({
    query,
    itemId: course.id,
    name: course.name,
    url: course.url,
    channel: course.channel,
    kind: course.kind,
    videoCount: course.videoCount,
    duration: course.duration,
    coverUrl: course.coverUrl,
  }));

  for (let i = 0; i < items.length; i += BATCH) {
    await ctx.runMutation(internal.catalog.upsertCourses, { items: items.slice(i, i + BATCH), seenAt });
  }
  if (items.length > 0) {
    let patched = 0;
    do {
      patched = await ctx.runMutation(internal.catalog.deactivateCourses, { query, before: seenAt });
    } while (patched >= 200);
  }
  await ctx.runMutation(internal.catalog.recordRun, {
    scope: `courses:${query}`,
    ok: true,
    count: items.length,
  });
}

/* ---------- scheduled: events and courses for everyone who uses the app ---------- */

export const refreshScopes = internalAction({
  args: {},
  handler: async (ctx): Promise<{ places: number; queries: number }> => {
    const scopes: {
      locations: { city: string; state: string; topics: string[] }[];
      queries: string[];
    } =
      await ctx.runQuery(internal.catalog.knownScopes, {});
    let places = 0;
    let queries = 0;

    for (const { city, state, topics } of scopes.locations) {
      try {
        await refreshPlace(ctx, city, state, topics);
        places += 1;
      } catch (error) {
        console.warn('Scheduled event refresh failed:', errorMessage(error));
      }
    }

    for (const query of scopes.queries) {
      const run = await ctx.runQuery(internal.catalog.lastRun, { scope: `courses:${query}` });
      if (run && Date.now() - run.finishedAt < COURSES_CRON_SKIP_MS) {
        continue;
      }
      try {
        await refreshQuery(ctx, query);
        queries += 1;
      } catch (error) {
        console.warn('Scheduled course refresh failed:', errorMessage(error));
      }
    }

    return { places, queries };
  },
});

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'unknown error';
}

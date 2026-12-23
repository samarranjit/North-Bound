import { v } from 'convex/values';

import { findItem, type ActivityKind } from './activity';
import { mutation, query, type MutationCtx } from './_generated/server';

const kindValidator = v.union(v.literal('event'), v.literal('course'), v.literal('internship'));

/** Start of the current week, as the Monday 00:00 UTC. */
export function weekStartOf(now = Date.now()) {
  const date = new Date(now);
  const sinceMonday = (date.getUTCDay() + 6) % 7;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - sinceMonday);
}

/** What the student has set for this week. */
export const thisWeek = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const rows = await ctx.db
      .query('weekPins')
      .withIndex('by_token_and_week', (q) =>
        q.eq('tokenIdentifier', identity.tokenIdentifier).eq('weekStart', weekStartOf()),
      )
      .take(40);

    return rows.map(({ kind, itemId, name, url, detail }) => ({ kind, itemId, name, url, detail }));
  },
});

/** Sets or clears one item for this week. The item must be in the student's latest results. */
export const setPinned = mutation({
  args: { kind: kindValidator, itemId: v.string(), pinned: v.boolean() },
  handler: async (ctx, { kind, itemId, pinned }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error('Not authenticated');
    }

    const weekStart = weekStartOf();
    const existing = await ctx.db
      .query('weekPins')
      .withIndex('by_token_week_kind_item', (q) =>
        q
          .eq('tokenIdentifier', identity.tokenIdentifier)
          .eq('weekStart', weekStart)
          .eq('kind', kind)
          .eq('itemId', itemId),
      )
      .unique();

    if (!pinned) {
      if (existing) {
        await ctx.db.delete(existing._id);
      }
      return;
    }
    if (existing) {
      return;
    }

    const item = await findItem(ctx, identity.tokenIdentifier, kind, itemId);
    if (!item) {
      throw new Error('That item is no longer in your latest results');
    }
    await ctx.db.insert('weekPins', {
      tokenIdentifier: identity.tokenIdentifier,
      weekStart,
      kind,
      itemId,
      ...item,
      createdAt: Date.now(),
    });
  },
});

/** One tap to fill the week: the top event and top two courses from the latest results. */
export const pinSuggested = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error('Not authenticated');
    }

    const token = identity.tokenIdentifier;
    const events = await ctx.db
      .query('eventAnalyses')
      .withIndex('by_token', (q) => q.eq('tokenIdentifier', token))
      .unique();
    const courses = await ctx.db
      .query('courseAnalyses')
      .withIndex('by_token', (q) => q.eq('tokenIdentifier', token))
      .unique();

    let added = 0;
    added += await pinFirst(ctx, token, 'event', (events?.events ?? []).map((event) => event.id), 1);
    added += await pinFirst(ctx, token, 'course', (courses?.courses ?? []).map((course) => course.id), 2);
    return added;
  },
});

/** Pins up to `count` of the given ids that are not already done or already pinned. */
async function pinFirst(
  ctx: MutationCtx,
  token: string,
  kind: ActivityKind,
  ids: string[],
  count: number,
) {
  const weekStart = weekStartOf();
  let added = 0;

  for (const itemId of ids) {
    if (added >= count) {
      break;
    }

    const done = await ctx.db
      .query('activityLog')
      .withIndex('by_token_and_kind_and_item', (q) =>
        q.eq('tokenIdentifier', token).eq('kind', kind).eq('itemId', itemId),
      )
      .unique();
    const pinned = await ctx.db
      .query('weekPins')
      .withIndex('by_token_week_kind_item', (q) =>
        q.eq('tokenIdentifier', token).eq('weekStart', weekStart).eq('kind', kind).eq('itemId', itemId),
      )
      .unique();
    if (done || pinned) {
      continue;
    }

    const item = await findItem(ctx, token, kind, itemId);
    if (!item) {
      continue;
    }
    await ctx.db.insert('weekPins', {
      tokenIdentifier: token,
      weekStart,
      kind,
      itemId,
      ...item,
      createdAt: Date.now(),
    });
    added += 1;
  }
  return added;
}

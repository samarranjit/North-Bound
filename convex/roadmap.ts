import { v } from 'convex/values';

import { formatActivityLog, type ActivityHistory } from './activity';
import { internal } from './_generated/api';
import { action, internalMutation, mutation, query } from './_generated/server';
import { completeChat, extractJson, prettyJson } from './chatgpt';
import { formatProfile, type StudentProfile } from './profile';
import {
  buildRoadmapPrompt,
  fallbackTerm,
  mergeModelPlan,
  planTerms,
  type PlanProfile,
  type RoadmapTerm,
} from './roadmapPlan';

const goalValidator = v.object({
  id: v.string(),
  kind: v.union(v.literal('event'), v.literal('course'), v.literal('task')),
  text: v.string(),
  target: v.number(),
});

const termValidator = v.object({
  id: v.string(),
  label: v.string(),
  startMs: v.number(),
  endMs: v.number(),
  title: v.string(),
  overview: v.string(),
  goals: v.array(goalValidator),
});

export const latest = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }

    return await ctx.db
      .query('roadmaps')
      .withIndex('by_token', (q) => q.eq('tokenIdentifier', identity.tokenIdentifier))
      .unique();
  },
});

export const saveLatest = internalMutation({
  args: {
    profileKey: v.string(),
    destination: v.string(),
    summary: v.string(),
    terms: v.array(termValidator),
    createdAt: v.number(),
    response: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error('Not authenticated');
    }

    const existing = await ctx.db
      .query('roadmaps')
      .withIndex('by_token', (q) => q.eq('tokenIdentifier', identity.tokenIdentifier))
      .unique();
    // A new plan starts with no hand-ticked goals; the activity log still counts.
    const doc = { tokenIdentifier: identity.tokenIdentifier, doneGoalIds: [], ...args };

    if (existing) {
      await ctx.db.replace(existing._id, doc);
      return existing._id;
    }
    return await ctx.db.insert('roadmaps', doc);
  },
});

/** Ticks or unticks a goal by hand. Event and course goals also count by themselves from the log. */
export const setGoalDone = mutation({
  args: { goalId: v.string(), done: v.boolean() },
  handler: async (ctx, { goalId, done }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error('Not authenticated');
    }

    const roadmap = await ctx.db
      .query('roadmaps')
      .withIndex('by_token', (q) => q.eq('tokenIdentifier', identity.tokenIdentifier))
      .unique();
    if (!roadmap) {
      throw new Error('No roadmap yet');
    }
    if (!roadmap.terms.some((term) => term.goals.some((goal) => goal.id === goalId))) {
      throw new Error('That goal is not in your roadmap');
    }

    const others = roadmap.doneGoalIds.filter((id) => id !== goalId);
    await ctx.db.patch(roadmap._id, { doneGoalIds: done ? [...others, goalId] : others });
  },
});

export const generate = action({
  args: {},
  handler: async (ctx): Promise<{ profileKey: string; fromModel: number; terms: number }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error('Sign in to build your roadmap');
    }

    const user: StudentProfile | null = await ctx.runQuery(internal.users.currentInternal, {});
    if (!user?.roleInterest || !user.industryInterest) {
      throw new Error('Finish onboarding so we know your role and field');
    }

    const history: ActivityHistory = await ctx.runQuery(internal.activity.historyInternal, {});
    const profile = formatProfile(user);
    const planProfile: PlanProfile = {
      role: profile.role,
      industry: profile.industry,
      company: profile.preferredCompany,
      hasCompany: profile.preferredCompany !== 'Unknown',
    };
    const profileKey = roadmapProfileKey(user);
    const terms = planTerms(user.collegeYear);
    const destination = planProfile.hasCompany
      ? `${profile.role} at ${profile.preferredCompany}`
      : `${profile.role} in ${profile.industry}`;

    let merged: { summary: string | undefined; terms: RoadmapTerm[]; fromModel: number } = {
      summary: undefined,
      terms: terms.map((term, index) => ({
        ...term,
        ...fallbackTerm(term, index, terms.length, planProfile),
      })),
      fromModel: 0,
    };
    let response: string | undefined;

    try {
      const { system, userMessage } = buildRoadmapPrompt(profile, formatActivityLog(history), terms, destination);
      response = prettyJson(
        await completeChat(
          [
            { role: 'system', content: system },
            { role: 'user', content: userMessage },
          ],
          0.6,
        ),
      );
      merged = mergeModelPlan(extractJson(response), terms, planProfile);
    } catch (error) {
      // The plain plan above is already complete; keep the reason for debugging.
      response = error instanceof Error ? error.message : 'The model is unavailable';
    }

    await ctx.runMutation(internal.roadmap.saveLatest, {
      profileKey,
      destination,
      summary:
        merged.summary ??
        `Your path to ${destination}: a few focused goals each term, from now until graduation.`,
      terms: merged.terms,
      createdAt: Date.now(),
      response,
    });
    return { profileKey, fromModel: merged.fromModel, terms: merged.terms.length };
  },
});

/** Changes to any of these mean the plan no longer fits, so it is rewritten. */
export function roadmapProfileKey(user: StudentProfile) {
  return [
    'v1',
    user.collegeYear ?? '',
    user.roleInterest ?? '',
    user.industryInterest ?? '',
    user.preferredCompany ?? '',
  ].join('|');
}

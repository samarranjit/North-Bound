import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    privyDid: v.string(),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    collegeYear: v.optional(
      v.union(
        v.literal('not_yet'),
        v.literal('first_year'),
        v.literal('second_year'),
        v.literal('third_year'),
        v.literal('fourth_year'),
        v.literal('fifth_year_plus'),
        v.literal('graduate'),
        v.literal('other'),
      ),
    ),
    inCollege: v.optional(v.boolean()),
    highSchool: v.optional(v.string()),
    gpa: v.optional(v.number()),
    dateOfBirth: v.optional(v.string()),
    country: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    industryInterest: v.optional(v.string()),
    roleInterest: v.optional(v.string()),
    preferredCompany: v.optional(v.string()),
    hardSkills: v.optional(
      v.array(
        v.object({
          name: v.string(),
          level: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
        }),
      ),
    ),
    softSkills: v.optional(
      v.object({
        communication: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
        teamwork: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
        problemSolving: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
        timeManagement: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
        adaptability: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
        leadership: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4), v.literal(5)),
      }),
    ),
    onboardingCompletedAt: v.optional(v.number()),
  })
    .index('by_token', ['tokenIdentifier'])
    .index('by_privy_did', ['privyDid']),

  eventAnalyses: defineTable({
    tokenIdentifier: v.string(),
    summary: v.string(),
    lumaPlace: v.optional(v.string()),
    lumaSlug: v.optional(v.string()),
    events: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        url: v.string(),
        startAt: v.optional(v.string()),
        timezone: v.optional(v.string()),
        location: v.optional(v.string()),
        calendarName: v.optional(v.string()),
        guestCount: v.optional(v.number()),
        isFree: v.optional(v.boolean()),
        coverUrl: v.optional(v.string()),
        reason: v.optional(v.string()),
        fit: v.optional(v.union(v.literal('high'), v.literal('medium'), v.literal('low'))),
      }),
    ),
    createdAt: v.number(),
    prompt: v.optional(v.string()),
    response: v.optional(v.string()),
  }).index('by_token', ['tokenIdentifier']),

  /**
   * Events the student attended and courses they completed. Name, url and detail are copied from
   * the analysis at the time so the log survives the analysis being replaced on refresh.
   */
  activityLog: defineTable({
    tokenIdentifier: v.string(),
    kind: v.union(v.literal('event'), v.literal('course'), v.literal('internship')),
    itemId: v.string(),
    name: v.string(),
    url: v.string(),
    detail: v.optional(v.string()),
    completedAt: v.number(),
  })
    .index('by_token_and_kind', ['tokenIdentifier', 'kind'])
    .index('by_token_and_kind_and_item', ['tokenIdentifier', 'kind', 'itemId']),

  courseAnalyses: defineTable({
    tokenIdentifier: v.string(),
    summary: v.string(),
    courses: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        url: v.string(),
        channel: v.optional(v.string()),
        kind: v.optional(v.union(v.literal('playlist'), v.literal('video'))),
        videoCount: v.optional(v.string()),
        duration: v.optional(v.string()),
        coverUrl: v.optional(v.string()),
        reason: v.optional(v.string()),
        fit: v.optional(v.union(v.literal('high'), v.literal('medium'), v.literal('low'))),
      }),
    ),
    createdAt: v.number(),
    prompt: v.optional(v.string()),
    response: v.optional(v.string()),
  }).index('by_token', ['tokenIdentifier']),

  journeyPlans: defineTable({
    tokenIdentifier: v.string(),
    profileKey: v.string(),
    titles: v.array(v.string()),
    createdAt: v.number(),
    prompt: v.optional(v.string()),
    response: v.optional(v.string()),
  }).index('by_token', ['tokenIdentifier']),

  internshipAnalyses: defineTable({
    tokenIdentifier: v.string(),
    title: v.string(),
    summary: v.string(),
    listings: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          url: v.string(),
          company: v.optional(v.string()),
          location: v.optional(v.string()),
          category: v.optional(v.string()),
          publishedAt: v.optional(v.string()),
          source: v.optional(v.string()),
          reason: v.optional(v.string()),
          fit: v.optional(v.union(v.literal('high'), v.literal('medium'), v.literal('low'))),
        }),
      ),
    ),
    createdAt: v.number(),
    prompt: v.optional(v.string()),
    response: v.optional(v.string()),
  }).index('by_token', ['tokenIdentifier']),

  /**
   * One roadmap per student: a short plan from the current term to graduation, written by the
   * model from the profile (with a plain template as fallback). Terms and dates are decided in
   * code; the model only writes the words and the goals. Progress is not stored here: event and
   * course goals count from activityLog inside each term's dates, and doneGoalIds holds the
   * goals the student ticked by hand.
   */
  roadmaps: defineTable({
    tokenIdentifier: v.string(),
    profileKey: v.string(),
    destination: v.string(),
    summary: v.string(),
    terms: v.array(
      v.object({
        id: v.string(),
        label: v.string(),
        startMs: v.number(),
        endMs: v.number(),
        title: v.string(),
        overview: v.string(),
        goals: v.array(
          v.object({
            id: v.string(),
            kind: v.union(v.literal('event'), v.literal('course'), v.literal('task')),
            text: v.string(),
            target: v.number(),
          }),
        ),
      }),
    ),
    doneGoalIds: v.array(v.string()),
    createdAt: v.number(),
    response: v.optional(v.string()),
  }).index('by_token', ['tokenIdentifier']),

  /**
   * What a student set for a given week: events, courses or internships taken from their planner
   * picks. weekStart is the Monday (UTC) the week began. Done-ness is not stored here; it comes
   * from activityLog, so ticking an item anywhere counts everywhere.
   */
  weekPins: defineTable({
    tokenIdentifier: v.string(),
    weekStart: v.number(),
    kind: v.union(v.literal('event'), v.literal('course'), v.literal('internship')),
    itemId: v.string(),
    name: v.string(),
    url: v.string(),
    detail: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_token_and_week', ['tokenIdentifier', 'weekStart'])
    .index('by_token_week_kind_item', ['tokenIdentifier', 'weekStart', 'kind', 'itemId']),

  /*
   * The catalog: everything the planner can recommend, fetched from outside sources by scheduled
   * jobs (convex/crons.ts, convex/ingest.ts) and read from here. Rows are never deleted; a row
   * that a refresh no longer sees is marked inactive.
   */

  /** One row per internship posting. listingId is "<source>:<id at the source>". */
  internshipListings: defineTable({
    listingId: v.string(),
    source: v.string(),
    name: v.string(),
    url: v.string(),
    company: v.optional(v.string()),
    location: v.optional(v.string()),
    category: v.optional(v.string()),
    publishedAt: v.optional(v.string()),
    terms: v.optional(v.array(v.string())),
    active: v.boolean(),
    lastSeenAt: v.number(),
  })
    .index('by_listing_id', ['listingId'])
    .index('by_active', ['active'])
    .index('by_source_and_active', ['source', 'active']),

  /** One row per Luma event. itemId is Luma's own event id. */
  eventListings: defineTable({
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
    active: v.boolean(),
    lastSeenAt: v.number(),
  })
    .index('by_item_id', ['itemId'])
    .index('by_place_active_start', ['placeSlug', 'active', 'startMs']),

  /** One row per (search query, YouTube id), so the same course can sit under several queries. */
  courseListings: defineTable({
    query: v.string(),
    itemId: v.string(),
    name: v.string(),
    url: v.string(),
    channel: v.optional(v.string()),
    kind: v.union(v.literal('playlist'), v.literal('video')),
    videoCount: v.optional(v.string()),
    duration: v.optional(v.string()),
    coverUrl: v.optional(v.string()),
    active: v.boolean(),
    lastSeenAt: v.number(),
  })
    .index('by_query_and_item', ['query', 'itemId'])
    .index('by_query_and_active', ['query', 'active']),

  /** Which Luma place a "city|state" resolves to, so reading events needs no network call. */
  lumaPlaces: defineTable({
    locationKey: v.string(),
    placeSlug: v.optional(v.string()),
    placeName: v.optional(v.string()),
    resolvedAt: v.number(),
  }).index('by_location_key', ['locationKey']),

  /** When each refresh scope last finished, e.g. "internships", "events:nyc", "courses:<query>". */
  ingestRuns: defineTable({
    scope: v.string(),
    finishedAt: v.number(),
    ok: v.boolean(),
    count: v.number(),
  }).index('by_scope', ['scope']),
});

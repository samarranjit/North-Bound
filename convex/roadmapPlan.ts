/**
 * The pure parts of the roadmap: which terms the plan covers, the plain fallback plan, and how
 * the model's reply is checked and merged. No Convex imports, so it can be tested on its own.
 */

export type GoalKind = 'event' | 'course' | 'task';

export type RoadmapGoal = { id: string; kind: GoalKind; text: string; target: number };

export type PlanTerm = { id: string; label: string; startMs: number; endMs: number };

export type RoadmapTerm = PlanTerm & { title: string; overview: string; goals: RoadmapGoal[] };

type Season = 'Spring' | 'Summer' | 'Fall';

/** Most terms a roadmap covers, so a first-year student still gets a readable plan. */
const MAX_TERMS = 8;
/** A roadmap always covers at least this many terms, even in the last term before graduating. */
const MIN_TERMS = 3;

const REMAINING_YEARS: Record<string, number> = {
  not_yet: 4,
  first_year: 4,
  second_year: 3,
  third_year: 2,
  fourth_year: 1,
  fifth_year_plus: 1,
  graduate: 0,
  other: 4,
};

/** Fall runs August to December, Spring January to May, Summer June and July. */
function seasonOf(date: Date): Season {
  const month = date.getUTCMonth();
  if (month >= 7) {
    return 'Fall';
  }
  return month <= 4 ? 'Spring' : 'Summer';
}

function windowOf(season: Season, year: number) {
  if (season === 'Fall') {
    return { startMs: Date.UTC(year, 7, 1), endMs: Date.UTC(year, 11, 31, 23, 59, 59) };
  }
  if (season === 'Spring') {
    return { startMs: Date.UTC(year, 0, 1), endMs: Date.UTC(year, 4, 31, 23, 59, 59) };
  }
  return { startMs: Date.UTC(year, 5, 1), endMs: Date.UTC(year, 6, 31, 23, 59, 59) };
}

const NEXT_SEASON: Record<Season, Season> = { Fall: 'Spring', Spring: 'Summer', Summer: 'Fall' };

/** The terms from the current one until the spring of graduation (at least three, at most eight). */
export function planTerms(collegeYear: string | undefined, now = new Date()): PlanTerm[] {
  const remaining = REMAINING_YEARS[collegeYear ?? ''] ?? 4;
  const academicStart = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const graduationYear = remaining === 0 ? now.getUTCFullYear() : academicStart + remaining;

  let season = seasonOf(now);
  // Spring and Summer belong to the calendar year they fall in; Fall starts a new academic year.
  let year = now.getUTCFullYear();
  const terms: PlanTerm[] = [];

  while (terms.length < MAX_TERMS) {
    const pastGraduation = year > graduationYear || (year === graduationYear && season !== 'Spring');
    if (terms.length >= MIN_TERMS && pastGraduation) {
      break;
    }

    terms.push({ id: `t${terms.length + 1}`, label: `${season} ${year}`, ...windowOf(season, year) });

    const next = NEXT_SEASON[season];
    if (season === 'Fall') {
      year += 1;
    }
    season = next;
  }
  return terms;
}

export type PlanProfile = {
  role: string;
  industry: string;
  company: string;
  hasCompany: boolean;
};

/** The plain plan used when the model is unavailable, and to fill any term it left out. */
export function fallbackTerm(term: PlanTerm, index: number, total: number, profile: PlanProfile) {
  const season = term.label.split(' ')[0] as Season;
  const role = profile.role.toLowerCase();
  const isLast = index === total - 1;
  const target = (n: number) => n;

  let title: string;
  let overview: string;
  let goals: Omit<RoadmapGoal, 'id'>[];

  if (isLast) {
    title = 'Turn it into an offer';
    overview = profile.hasCompany
      ? `Bring your projects, courses and contacts together and aim for ${profile.company}.`
      : `Bring your projects, courses and contacts together and land a ${role} offer.`;
    goals = [
      { kind: 'task', text: 'Apply to 8 full-time roles', target: 1 },
      { kind: 'task', text: 'Practice interviews with a friend or mentor', target: 1 },
      { kind: 'event', text: 'Attend a career or networking event', target: target(2) },
    ];
  } else if (season === 'Summer') {
    title = 'Summer proof points';
    overview = `Spend the summer on a ${role} internship or a project you can show.`;
    goals = [
      { kind: 'task', text: 'Land an internship or start a project', target: 1 },
      { kind: 'course', text: `Finish one ${role} course`, target: 1 },
      { kind: 'event', text: 'Attend an industry event', target: 1 },
    ];
  } else if (season === 'Spring') {
    title = 'Recruit and apply';
    overview = `Apply for summer ${role} internships and build contacts in ${profile.industry.toLowerCase()}.`;
    goals = [
      { kind: 'task', text: 'Apply to 5 internships', target: 1 },
      { kind: 'event', text: 'Attend 2 events and meet people in the field', target: target(2) },
      { kind: 'task', text: 'Update your resume and profile', target: 1 },
    ];
  } else {
    title = 'Build skills and contacts';
    overview = `Learn the skills ${role} roles ask for and start meeting people in ${profile.industry.toLowerCase()}.`;
    goals = [
      { kind: 'course', text: `Finish one ${role} course`, target: 1 },
      { kind: 'event', text: 'Attend 2 events', target: target(2) },
      { kind: 'task', text: 'Draft your resume', target: 1 },
    ];
  }

  return {
    title,
    overview,
    goals: goals.map((goal, i) => ({ ...goal, id: `${term.id}-g${i + 1}` })),
  };
}

const KINDS = new Set<GoalKind>(['event', 'course', 'task']);

function asRecord(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function cleanText(value: unknown, max: number) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > 0 ? text.slice(0, max) : undefined;
}

/**
 * Merges the model's JSON with the plan's terms. Anything missing or malformed for a term is
 * filled from the plain fallback, so the result always has every term with a title, an overview
 * and two to four valid goals.
 */
export function mergeModelPlan(
  json: Record<string, unknown>,
  terms: PlanTerm[],
  profile: PlanProfile,
): { summary: string | undefined; terms: RoadmapTerm[]; fromModel: number } {
  const modelTerms = new Map<string, Record<string, unknown>>();
  if (Array.isArray(json.terms)) {
    for (const entry of json.terms) {
      const record = asRecord(entry);
      const id = typeof record?.id === 'string' ? record.id : undefined;
      if (record && id) {
        modelTerms.set(id, record);
      }
    }
  }

  let fromModel = 0;
  const merged = terms.map((term, index) => {
    const fallback = fallbackTerm(term, index, terms.length, profile);
    const record = modelTerms.get(term.id);
    const title = cleanText(record?.title, 48);
    const overview = cleanText(record?.overview, 220);

    const goals: RoadmapGoal[] = [];
    if (Array.isArray(record?.goals)) {
      for (const raw of record.goals) {
        const goal = asRecord(raw);
        const text = cleanText(goal?.text, 90);
        const kind = goal?.kind as GoalKind;
        if (!goal || !text || !KINDS.has(kind) || goals.length >= 4) {
          continue;
        }
        const wanted = typeof goal.target === 'number' ? Math.round(goal.target) : 1;
        goals.push({
          id: `${term.id}-g${goals.length + 1}`,
          kind,
          text,
          target: kind === 'task' ? 1 : Math.min(5, Math.max(1, wanted)),
        });
      }
    }

    const usable = Boolean(title && overview && goals.length >= 2);
    if (usable) {
      fromModel += 1;
    }
    return {
      ...term,
      title: usable ? title! : fallback.title,
      overview: usable ? overview! : fallback.overview,
      goals: usable ? goals : fallback.goals,
    };
  });

  return { summary: cleanText(json.summary, 260), terms: merged, fromModel };
}

/** The facts about a student the plan prompt uses. Birth date, school and GPA are left out on purpose. */
export type PromptProfile = {
  collegeYear: string;
  location: string;
  industry: string;
  role: string;
  preferredCompany: string;
  hardSkills: string;
};

export function buildRoadmapPrompt(
  profile: PromptProfile,
  activityText: string,
  terms: PlanTerm[],
  destination: string,
) {
  const system = [
    'You write a short, realistic career roadmap for a college student.',
    'You get their goal, a few profile facts, what they have already done, and a list of terms with ids.',
    'For EVERY term id, return a title (at most 6 words), an overview (1 or 2 plain sentences saying what to focus on that term and why), and exactly 3 goals.',
    'Each goal has a kind: "event" (attend networking or industry events), "course" (finish a course), or "task" (anything else, like apply, build a project, update a resume).',
    'Give each goal short text (at most 80 characters) and a target: 1 to 3 for event and course goals, always 1 for task goals.',
    'Make the plan build from term to term and fit the season: summers suit internships and projects, spring suits applying for summer roles, fall suits skills and contacts, and the last term is about landing the job.',
    'Do not invent company programs, event names or links. Do not repeat goals the student already finished.',
    'Return JSON: { "summary": "one sentence about the whole path", "terms": [ { "id": "...", "title": "...", "overview": "...", "goals": [ { "kind": "event|course|task", "text": "...", "target": 1 } ] } ] }.',
  ].join(' ');

  const userMessage = [
    `Goal: ${destination}`,
    '',
    'Student:',
    `- College year: ${profile.collegeYear}`,
    `- Location: ${profile.location}`,
    `- Field: ${profile.industry}`,
    `- Role: ${profile.role}`,
    `- Preferred company: ${profile.preferredCompany}`,
    `- Hard skills: ${profile.hardSkills}`,
    '',
    activityText,
    '',
    'Terms to plan (the first is the current one):',
    ...terms.map((term, index) => `- ${term.id}: ${term.label}${index === 0 ? ' (current)' : ''}`),
  ].join('\n');

  return { system, userMessage };
}

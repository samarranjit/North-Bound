import type { Doc } from '@convex/_generated/dataModel';

export type RoadmapDoc = Doc<'roadmaps'>;
export type RoadmapTermDoc = RoadmapDoc['terms'][number];
export type RoadmapGoalDoc = RoadmapTermDoc['goals'][number];

type Entry = { completedAt: number; itemId: string; name: string };
export type ActivityLike = { events: Entry[]; courses: Entry[]; internships: Entry[] };

export type TermStatus = 'past' | 'current' | 'future';

/** Index of the term we are in now. Between terms it is the next one, after the last it is the last. */
export function currentTermIndex(terms: RoadmapTermDoc[], now: number) {
  const index = terms.findIndex((term) => now <= term.endMs);
  return index === -1 ? terms.length - 1 : index;
}

export function termStatus(index: number, current: number): TermStatus {
  return index < current ? 'past' : index === current ? 'current' : 'future';
}

/**
 * How far a goal is. Event and course goals count what the student logged inside the term's
 * dates; every goal can also be ticked by hand. Task goals only ever come from the tick.
 */
export function goalProgress(
  goal: RoadmapGoalDoc,
  term: RoadmapTermDoc,
  activity: ActivityLike | null | undefined,
  doneIds: ReadonlySet<string>,
) {
  const entries =
    goal.kind === 'event' ? activity?.events : goal.kind === 'course' ? activity?.courses : undefined;
  const counted = entries
    ? entries.filter((entry) => entry.completedAt >= term.startMs && entry.completedAt <= term.endMs)
        .length
    : 0;
  const ticked = doneIds.has(goal.id);
  const count = ticked ? Math.max(counted, goal.target) : Math.min(counted, goal.target);
  return {
    count,
    target: goal.target,
    done: ticked || counted >= goal.target,
    ticked,
    // Finished by the activity log alone, so a hand tick can't change it.
    auto: counted >= goal.target,
  };
}

export function termProgress(
  term: RoadmapTermDoc,
  activity: ActivityLike | null | undefined,
  doneIds: ReadonlySet<string>,
) {
  const goals = term.goals.map((goal) => ({ goal, ...goalProgress(goal, term, activity, doneIds) }));
  return { goals, done: goals.filter((entry) => entry.done).length, total: goals.length };
}

export function roadmapProgress(
  roadmap: RoadmapDoc,
  activity: ActivityLike | null | undefined,
  now: number,
) {
  const doneIds = new Set(roadmap.doneGoalIds);
  let done = 0;
  let total = 0;
  for (const term of roadmap.terms) {
    const progress = termProgress(term, activity, doneIds);
    done += progress.done;
    total += progress.total;
  }
  const current = currentTermIndex(roadmap.terms, now);
  return { done, total, termsLeft: Math.max(0, roadmap.terms.length - 1 - current) };
}

export type Highlight = {
  kind: 'event' | 'course' | 'internship';
  id: string;
  name: string;
  url: string;
  meta?: string;
};

/** What a finished item reads as in a recap: "Learned: ...", "Attended: ...", "Completed: ...". */
export function recapLine(kind: Highlight['kind'], name: string) {
  const verb = kind === 'course' ? 'Learned' : kind === 'event' ? 'Attended' : 'Completed';
  return `${verb}: ${name}`;
}

/**
 * The highlights of a finished stretch: what the student learned, attended or completed inside the
 * term's dates (newest first), then goals they ticked by hand. At most `max` lines.
 */
export function termHighlights(
  term: RoadmapTermDoc,
  activity: ActivityLike | null | undefined,
  doneIds: ReadonlySet<string>,
  max = 3,
): string[] {
  const inTerm = (entry: Entry) => entry.completedAt >= term.startMs && entry.completedAt <= term.endMs;
  const logged = [
    ...(activity?.courses ?? []).filter(inTerm).map((entry) => ({ at: entry.completedAt, text: recapLine('course', entry.name) })),
    ...(activity?.events ?? []).filter(inTerm).map((entry) => ({ at: entry.completedAt, text: recapLine('event', entry.name) })),
    ...(activity?.internships ?? []).filter(inTerm).map((entry) => ({ at: entry.completedAt, text: recapLine('internship', entry.name) })),
  ]
    .sort((a, b) => b.at - a.at)
    .map((entry) => entry.text);
  const ticked = term.goals.filter((goal) => doneIds.has(goal.id)).map((goal) => goal.text);
  return [...logged, ...ticked].slice(0, max);
}

export function isHighlightDone(highlight: Highlight, activity: ActivityLike | null | undefined) {
  const entries =
    highlight.kind === 'event'
      ? activity?.events
      : highlight.kind === 'course'
        ? activity?.courses
        : activity?.internships;
  return Boolean(entries?.some((entry) => entry.itemId === highlight.id));
}

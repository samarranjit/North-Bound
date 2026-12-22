import { cronJobs } from 'convex/server';

import { internal } from './_generated/api';

const crons = cronJobs();

// Internship postings change slowly and the Simplify file is large, so once a day.
crons.interval('refresh internship listings', { hours: 24 }, internal.ingest.refreshInternships, {});

// Events and course searches for every city and profile in use. Courses skip a search that was
// refreshed in the last 20 hours, so they effectively update daily.
crons.interval('refresh event and course catalog', { hours: 12 }, internal.ingest.refreshScopes, {});

export default crons;

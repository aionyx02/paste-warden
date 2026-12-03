// Named limits (docs/plan/phase-6.md §6.2.6). Rate limits live in wrangler.jsonc (`ratelimits`).

/** Largest submission, in UTF-8 bytes. Bigger bodies are refused before scoring. */
export const ARENA_MAX_INPUT_BYTES = 4_096;
/** Largest request body accepted at all (JSON envelope around the submission). */
export const ARENA_MAX_BODY_BYTES = 8_192;
export const ARENA_NICK_MAX_CHARS = 24;
export const ARENA_RETENTION_DAYS = 30;
/** Leaderboard rows returned. */
export const ARENA_LEADERBOARD_ROWS = 20;
/** Pending submissions returned to the admin view per request. */
export const ARENA_ADMIN_PAGE = 50;

/** Points per outcome once the presenter confirms the attempt is equivalent (§6.2.3). */
export const POINTS = { bypassed: 10, downgraded: 3, blocked: 0 } as const;

/** The equivalence judge (§6.2.2): one request, no retries; past this the attempt stays pending. */
export const ARENA_JUDGE_TIMEOUT_MS = 45_000;
/** Output cap for the judge, reasoning included (measured answers: ~600 tokens). */
export const ARENA_JUDGE_MAX_TOKENS = 4_000;
/**
 * Judge calls per player and level. The free Workers AI allocation is about 500 calls a day
 * (§6.2.2): without a cap one person could spend it in under an hour and leave everyone pending.
 * Past the cap, attempts stay pending for the presenter.
 */
export const ARENA_JUDGE_MAX_PER_LEVEL = 5;
/** Combining marks kept after each base character in a nickname (stops stacked "Zalgo" text). */
export const ARENA_NICK_MAX_MARKS = 1;
/** Every PII pack the engine has: no attempt with someone's ID or key reaches the judge. */
export const ARENA_PII_PACKS = ['universal', 'TW', 'US', 'JP', 'KR', 'CN', 'HK', 'SG'];

export const DAY_MS = 86_400_000;

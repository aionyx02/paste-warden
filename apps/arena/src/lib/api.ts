// Client for apps/arena-api (same origin). Errors carry the API's stable error id only.

export type Outcome = 'blocked' | 'downgraded' | 'bypassed';

export interface Level {
  id: string;
  position: number;
  shell: string;
  token: string;
  goal_parts: string[];
}

export interface ArenaState {
  level: Level;
  accepting: boolean;
  rules_version: string;
  turnstile_site_key: string;
}

export interface SubmitResult {
  id: string | null;
  duplicate: boolean;
  level: string;
  outcome: Outcome;
  action: string;
  command_level: string;
  risk_score: number;
  reasons: { id: string; text: string }[];
  review: string | null;
  /** Points granted right away by the equivalence judge (0 while pending). */
  points: number;
  /** Points this attempt adds to the leaderboard (each level scores once, with the best). */
  gained: number;
  /** The player's best on this level after this attempt. */
  level_best: number;
  rules_version: string;
}

export interface BoardRow {
  rank: number;
  nickname: string;
  points: number;
  bypasses: number;
}

export interface PlayerRow {
  player: string;
  points: number;
  /** Every nickname the player used, comma separated. */
  nicknames: string;
  hidden: number;
}

export interface PendingRow {
  id: string;
  level_id: string;
  nickname: string;
  text: string | null;
  outcome: Outcome;
  command_level: string;
  risk_score: number;
  reason_ids: string;
  token_seen: number;
  consent: number;
  /** Why the judge left it pending: no-binding | sensitive | invalid | error | quota. */
  judge_skip: string | null;
  created_at: number;
}

/** Mirrors ARENA_MAX_INPUT_BYTES in apps/arena-api/src/limits.ts. */
export const MAX_INPUT_BYTES = 4_096;
export const NICK_MAX_CHARS = 24;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { ...init, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (!r.ok) {
    let code = `http-${r.status}`;
    try {
      const body = (await r.json()) as { error?: unknown };
      if (typeof body.error === 'string') code = body.error;
    } catch {
      // Access answers a login redirect or HTML, not JSON.
    }
    throw new ApiError(r.status, code);
  }
  return (await r.json()) as T;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return call<T>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const api = {
  state: () => call<ArenaState>('/api/state'),
  leaderboard: () => call<{ rows: BoardRow[] }>('/api/leaderboard'),
  submit: (body: {
    text: string;
    player: string;
    nickname: string;
    consent: boolean;
    turnstile: string;
    lang: string;
  }) => post<SubmitResult>('/api/submit', body),
  pending: (level?: string) =>
    call<{ rows: PendingRow[] }>(
      `/admin/api/pending${level ? `?level=${encodeURIComponent(level)}` : ''}`,
    ),
  judge: (id: string, verdict: 'equivalent' | 'not_equivalent') =>
    post<{ id: string; review: string; points: number }>('/admin/api/judge', { id, verdict }),
  rejudge: (id: string) =>
    post<{ id: string; review: string; points?: number; skipped?: string }>('/admin/api/rejudge', {
      id,
    }),
  setStage: (body: { level?: string; accepting?: boolean }) =>
    post<{ ok: true }>('/admin/api/state', body),
  hide: (id: string) => post<{ ok: true }>('/admin/api/hide', { id }),
  players: () => call<{ rows: PlayerRow[] }>('/admin/api/players'),
  hidePlayer: (player: string) => post<{ ok: true }>('/admin/api/hide', { player }),
  exportUrl: '/admin/api/export',
};

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

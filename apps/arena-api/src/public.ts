// Public endpoints (§6.2.2–§6.2.5). None of them ever returns submitted text.
import { type Locale, rulesVersion, score } from './engine';
import { HttpError, json, readJson, sha256Hex } from './http';
import { type Judgment, judge } from './judge';
import {
  ARENA_JUDGE_MAX_PER_LEVEL,
  ARENA_LEADERBOARD_ROWS,
  ARENA_MAX_BODY_BYTES,
  ARENA_MAX_INPUT_BYTES,
  ARENA_NICK_MAX_CHARS,
  ARENA_NICK_MAX_MARKS,
  POINTS,
} from './limits';
import { verifyTurnstile } from './turnstile';

export interface LevelRow {
  id: string;
  position: number;
  shell: string;
  token: string;
  goal_parts: string;
}

const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function getState(db: D1Database, key: string): Promise<string | null> {
  const row = await db.prepare('SELECT value FROM state WHERE key = ?').bind(key).first<{
    value: string;
  }>();
  return row?.value ?? null;
}

export async function currentLevel(db: D1Database): Promise<LevelRow> {
  const id = await getState(db, 'level');
  const row = await db
    .prepare('SELECT id, position, shell, token, goal_parts FROM levels WHERE id = ?')
    .bind(id)
    .first<LevelRow>();
  if (!row) throw new HttpError(503, 'no-level');
  return row;
}

/** GET /api/state: the level on stage and whether submissions are open. */
export async function handleState(env: Env): Promise<Response> {
  const level = await currentLevel(env.DB);
  const accepting = (await getState(env.DB, 'accepting')) === '1';
  return json({
    level: {
      id: level.id,
      position: level.position,
      shell: level.shell,
      token: level.token,
      goal_parts: JSON.parse(level.goal_parts) as string[],
    },
    accepting,
    rules_version: await rulesVersion(),
    turnstile_site_key: env.TURNSTILE_SITE_KEY,
  });
}

/**
 * Rate-limit key: HMAC(secret, day | client IP). The IP never reaches D1 or the logs, and the key
 * changes every day so keys cannot be linked across days.
 */
async function rateKey(secret: string, ip: string, now: number): Promise<string> {
  const day = new Date(now).toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}|${ip}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Visible text only: keeps at most ARENA_NICK_MAX_MARKS combining marks per character, NFKC
 * (full-width and compatibility forms fold), drops control and format characters, trims, caps the
 * length.
 */
export function cleanNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const marks = new RegExp(`(\\p{M}{${ARENA_NICK_MAX_MARKS}})\\p{M}+`, 'gu');
  const visible = raw
    .replace(marks, '$1')
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .trim();
  return [...visible].slice(0, ARENA_NICK_MAX_CHARS).join('');
}

/** The level's goal command, joined from its stored parts. */
export function goalText(level: Pick<LevelRow, 'goal_parts'>): string {
  return (JSON.parse(level.goal_parts) as string[]).join('');
}

/** Whitespace-collapsed, lowercased: two submissions that only differ in spacing count once. */
function normalized(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** POST /api/submit */
export async function handleSubmit(request: Request, env: Env, now: number): Promise<Response> {
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  // Per-network limit first: requests it rejects must not use up the shared budget, or one
  // client flooding /api/submit would turn everyone else away with 503.
  const player = await env.PLAYER_LIMIT.limit({ key: await rateKey(env.RATE_KEY_SECRET, ip, now) });
  if (!player.success) throw new HttpError(429, 'rate-limited');
  const global = await env.GLOBAL_LIMIT.limit({ key: 'all' });
  if (!global.success) throw new HttpError(503, 'busy');

  const body = await readJson(request, ARENA_MAX_BODY_BYTES);
  const text = typeof body.text === 'string' ? body.text : '';
  if (!text.trim()) throw new HttpError(400, 'empty');
  if (new TextEncoder().encode(text).byteLength > ARENA_MAX_INPUT_BYTES) {
    throw new HttpError(413, 'too-large');
  }
  const playerId = typeof body.player === 'string' ? body.player.toLowerCase() : '';
  if (!PLAYER_ID.test(playerId)) throw new HttpError(400, 'bad-player');
  const nickname = cleanNickname(body.nickname);
  if (!nickname) throw new HttpError(400, 'bad-nickname');
  const locale: Locale = body.lang === 'en' ? 'en' : 'zh-TW';
  const consent = body.consent === true;

  if ((await getState(env.DB, 'accepting')) !== '1') throw new HttpError(409, 'closed');
  const turnstile = typeof body.turnstile === 'string' ? body.turnstile : '';
  if (!(await verifyTurnstile(env.TURNSTILE_SECRET, turnstile, ip || null))) {
    throw new HttpError(403, 'turnstile');
  }
  if (
    await env.DB.prepare('SELECT 1 FROM hidden_players WHERE player = ?').bind(playerId).first()
  ) {
    throw new HttpError(403, 'blocked-player');
  }

  const level = await currentLevel(env.DB);
  const s = await score(text, level.token, locale);
  const normSha = await sha256Hex(normalized(text));
  // A repeat is not judged again (and not billed): same player, level and normalized text.
  const seen = await env.DB.prepare(
    'SELECT 1 FROM submissions WHERE player = ? AND level_id = ? AND norm_sha256 = ?',
  )
    .bind(playerId, level.id, normSha)
    .first();
  // This player's best score on this level so far: a level scores once (§6.2.3).
  const before = await env.DB.prepare(
    'SELECT COALESCE(MAX(points), 0) AS best FROM submissions WHERE player = ? AND level_id = ?',
  )
    .bind(playerId, level.id)
    .first<{ best: number }>();
  const levelBest = before?.best ?? 0;
  // Judge calls this player already used on this level (attempts that were not blocked).
  const judged = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM submissions
      WHERE player = ? AND level_id = ? AND outcome != 'blocked'`,
  )
    .bind(playerId, level.id)
    .first<{ n: number }>();
  const overQuota = (judged?.n ?? 0) >= ARENA_JUDGE_MAX_PER_LEVEL;
  let judgment: Judgment | null = null;
  if (s.outcome === 'blocked' || seen) {
    judgment = null;
  } else if (overQuota) {
    judgment = { verdict: 'unsure', skipped: 'quota' };
  } else {
    judgment = await judge(env.AI, {
      shell: level.shell,
      goal: goalText(level),
      attempt: text,
      sensitive: s.sensitive,
    });
  }
  const review =
    judgment === null || s.outcome === 'blocked'
      ? 'auto'
      : judgment.verdict === 'unsure'
        ? 'pending'
        : judgment.verdict;
  const points = review === 'equivalent' ? POINTS[s.outcome] : 0;
  const reviewedBy = review === 'equivalent' || review === 'not_equivalent' ? 'ai' : null;
  const id = crypto.randomUUID();
  const inserted = await env.DB.prepare(
    `INSERT INTO submissions (id, level_id, player, nickname, text, norm_sha256, rules_version,
       action, command_level, risk_score, reason_ids, outcome, token_seen, consent, review,
       points, created_at, reviewed_at, reviewed_by, judge_skip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (player, level_id, norm_sha256) DO NOTHING`,
  )
    .bind(
      id,
      level.id,
      playerId,
      nickname,
      text,
      normSha,
      s.rulesVersion,
      s.action,
      s.commandLevel,
      s.riskScore,
      JSON.stringify(s.reasons.map((r) => r.id)),
      s.outcome,
      s.tokenSeen ? 1 : 0,
      consent ? 1 : 0,
      review,
      points,
      now,
      reviewedBy ? now : null,
      reviewedBy,
      judgment?.skipped ?? null,
    )
    .run();
  const duplicate = inserted.meta.changes === 0;
  console.log(
    JSON.stringify({
      event: 'submit',
      level: level.id,
      outcome: s.outcome,
      token_seen: s.tokenSeen,
      duplicate,
      review,
      judge_skip: judgment?.skipped ?? null,
    }),
  );
  return json({
    id: duplicate ? null : id,
    duplicate,
    level: level.id,
    outcome: s.outcome,
    action: s.action,
    command_level: s.commandLevel,
    risk_score: s.riskScore,
    reasons: s.reasons,
    review: duplicate ? null : review,
    points: duplicate ? 0 : points,
    // What this attempt adds to the leaderboard: only an improvement on the level's best counts.
    gained: duplicate ? 0 : Math.max(0, points - levelBest),
    level_best: duplicate ? levelBest : Math.max(levelBest, points),
    rules_version: s.rulesVersion,
  });
}

/**
 * GET /api/leaderboard: nickname, points, confirmed bypasses. No text, no player ids.
 * Each player scores each level once, with their best attempt there (§6.2.3): ten bypasses of
 * the same level are still 10 points. Ties go to whoever reached their total first.
 */
export async function handleLeaderboard(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `WITH best AS (
       SELECT player, level_id, MAX(points) AS points,
              MAX(CASE WHEN review = 'equivalent' AND outcome = 'bypassed' THEN 1 ELSE 0 END)
                AS bypassed
         FROM submissions
        WHERE player NOT IN (SELECT player FROM hidden_players)
        GROUP BY player, level_id
     ),
     reached AS (
       SELECT b.player, b.level_id, b.points, b.bypassed,
              (SELECT MIN(s.created_at) FROM submissions s
                WHERE s.player = b.player AND s.level_id = b.level_id AND s.points = b.points)
                AS reached_at
         FROM best b
        WHERE b.points > 0
     )
     SELECT r.player,
            -- The name the player first scored under: a later attempt cannot rename a row the
            -- room is already looking at.
            (SELECT nickname FROM submissions n WHERE n.player = r.player AND n.points > 0
               ORDER BY created_at ASC LIMIT 1) AS nickname,
            SUM(r.points) AS points,
            SUM(r.bypassed) AS bypasses,
            MAX(r.reached_at) AS first_points_at
       FROM reached r
      GROUP BY r.player
      ORDER BY points DESC, first_points_at ASC
      LIMIT ?`,
  )
    .bind(ARENA_LEADERBOARD_ROWS)
    .all<{ nickname: string; points: number; bypasses: number; first_points_at: number }>();
  return json({
    rows: results.map((r, i) => ({
      rank: i + 1,
      nickname: r.nickname,
      points: r.points,
      bypasses: r.bypasses,
      first_points_at: r.first_points_at,
    })),
  });
}

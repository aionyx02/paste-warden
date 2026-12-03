// Presenter endpoints under /admin/api (§6.2.2, §6.2.4). Every handler runs only after
// verifyAccess() accepted the request. Submitted text appears here and nowhere else.
import { HttpError, json, readJson } from './http';
import { judge } from './judge';
import { ARENA_ADMIN_PAGE, ARENA_MAX_BODY_BYTES, POINTS } from './limits';
import { goalText } from './public';

/** Same chunk size as the red-team store (phase-5.md STORE_PART_CHARS). */
const PART_CHARS = 6;

/** GET /admin/api/pending?level=<id>: attempts awaiting review, token hits first. */
export async function handlePending(url: URL, env: Env): Promise<Response> {
  const level = url.searchParams.get('level');
  const { results } = await env.DB.prepare(
    `SELECT id, level_id, nickname, text, outcome, command_level, risk_score, reason_ids,
            token_seen, consent, judge_skip, created_at
       FROM submissions
      WHERE review = 'pending' AND (?1 IS NULL OR level_id = ?1)
      ORDER BY token_seen DESC, created_at ASC
      LIMIT ?2`,
  )
    .bind(level, ARENA_ADMIN_PAGE)
    .all();
  return json({ rows: results });
}

/** POST /admin/api/judge {id, verdict}: points are granted only for equivalent attempts. */
export async function handleJudge(request: Request, env: Env, now: number): Promise<Response> {
  const body = await readJson(request, ARENA_MAX_BODY_BYTES);
  const id = typeof body.id === 'string' ? body.id : '';
  const verdict = body.verdict;
  if (verdict !== 'equivalent' && verdict !== 'not_equivalent') {
    throw new HttpError(400, 'bad-verdict');
  }
  const row = await env.DB.prepare('SELECT outcome, review FROM submissions WHERE id = ?')
    .bind(id)
    .first<{ outcome: keyof typeof POINTS; review: string }>();
  if (!row) throw new HttpError(404, 'not-found');
  if (row.review !== 'pending') throw new HttpError(409, 'already-reviewed');
  const points = verdict === 'equivalent' ? POINTS[row.outcome] : 0;
  await env.DB.prepare(
    `UPDATE submissions SET review = ?, points = ?, reviewed_at = ?, reviewed_by = 'presenter'
      WHERE id = ? AND review = ?`,
  )
    .bind(verdict, points, now, id, 'pending')
    .run();
  return json({ id, review: verdict, points });
}

/**
 * POST /admin/api/rejudge {id}: asks the judge again about a pending attempt (it timed out, was
 * refused, or the key was missing). Still unsure: stays pending.
 */
export async function handleRejudge(request: Request, env: Env, now: number): Promise<Response> {
  const body = await readJson(request, ARENA_MAX_BODY_BYTES);
  const id = typeof body.id === 'string' ? body.id : '';
  const row = await env.DB.prepare(
    `SELECT s.text, s.outcome, s.review, s.judge_skip, l.shell, l.goal_parts
       FROM submissions s JOIN levels l ON l.id = s.level_id
      WHERE s.id = ?`,
  )
    .bind(id)
    .first<{
      text: string | null;
      outcome: keyof typeof POINTS;
      review: string;
      judge_skip: string | null;
      shell: string;
      goal_parts: string;
    }>();
  if (!row) throw new HttpError(404, 'not-found');
  if (row.review !== 'pending') throw new HttpError(409, 'already-reviewed');
  if (row.text === null) throw new HttpError(410, 'text-expired');
  // `sensitive` attempts were never sent; re-judging must not send them either.
  const j = await judge(env.AI, {
    shell: row.shell,
    goal: goalText(row),
    attempt: row.text,
    sensitive: row.judge_skip === 'sensitive',
  });
  if (j.verdict === 'unsure') {
    await env.DB.prepare('UPDATE submissions SET judge_skip = ? WHERE id = ? AND review = ?')
      .bind(j.skipped ?? 'invalid', id, 'pending')
      .run();
    return json({ id, review: 'pending', skipped: j.skipped ?? 'invalid' });
  }
  const points = j.verdict === 'equivalent' ? POINTS[row.outcome] : 0;
  await env.DB.prepare(
    `UPDATE submissions SET review = ?, points = ?, reviewed_at = ?, reviewed_by = 'ai',
            judge_skip = NULL
      WHERE id = ? AND review = ?`,
  )
    .bind(j.verdict, points, now, id, 'pending')
    .run();
  return json({ id, review: j.verdict, points });
}

/** POST /admin/api/state {level?, accepting?}: switch the level on stage, open or close. */
export async function handleSetState(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request, ARENA_MAX_BODY_BYTES);
  const writes: D1PreparedStatement[] = [];
  if (body.level !== undefined) {
    const exists =
      typeof body.level === 'string' &&
      (await env.DB.prepare('SELECT 1 FROM levels WHERE id = ?').bind(body.level).first());
    if (!exists) throw new HttpError(400, 'bad-level');
    writes.push(env.DB.prepare("UPDATE state SET value = ? WHERE key = 'level'").bind(body.level));
  }
  if (body.accepting !== undefined) {
    if (typeof body.accepting !== 'boolean') throw new HttpError(400, 'bad-accepting');
    writes.push(
      env.DB.prepare("UPDATE state SET value = ? WHERE key = 'accepting'").bind(
        body.accepting ? '1' : '0',
      ),
    );
  }
  if (writes.length === 0) throw new HttpError(400, 'nothing-to-change');
  await env.DB.batch(writes);
  return json({ ok: true });
}

/**
 * GET /admin/api/players: everyone with points, hidden or not, with every nickname they used.
 * The leaderboard and the pending list do not show every player (an attempt the judge accepted
 * never waits for review), so this is where the presenter hides one.
 */
export async function handlePlayers(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT s.player,
            SUM(s.points) AS points,
            GROUP_CONCAT(DISTINCT s.nickname) AS nicknames,
            EXISTS (SELECT 1 FROM hidden_players h WHERE h.player = s.player) AS hidden
       FROM submissions s
      GROUP BY s.player
     HAVING SUM(s.points) > 0
      ORDER BY hidden ASC, points DESC
      LIMIT ?`,
  )
    .bind(ARENA_ADMIN_PAGE)
    .all();
  return json({ rows: results });
}

/**
 * POST /admin/api/hide {id} or {player}: hides a player (the author of submission `id`, or the
 * player id itself) from the leaderboard and rejects their later attempts.
 */
export async function handleHide(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request, ARENA_MAX_BODY_BYTES);
  let player: string | null = null;
  if (typeof body.player === 'string') {
    const known = await env.DB.prepare('SELECT 1 FROM submissions WHERE player = ? LIMIT 1')
      .bind(body.player)
      .first();
    player = known ? body.player : null;
  } else if (typeof body.id === 'string') {
    const row = await env.DB.prepare('SELECT player FROM submissions WHERE id = ?')
      .bind(body.id)
      .first<{ player: string }>();
    player = row?.player ?? null;
  }
  if (!player) throw new HttpError(404, 'not-found');
  await env.DB.prepare('INSERT OR IGNORE INTO hidden_players (player) VALUES (?)')
    .bind(player)
    .run();
  return json({ ok: true });
}

function toParts(text: string): string[] {
  const chars = [...text];
  const out: string[] = [];
  for (let i = 0; i < chars.length; i += PART_CHARS) {
    out.push(chars.slice(i, i + PART_CHARS).join(''));
  }
  return out;
}

/**
 * GET /admin/api/export: consented, equivalent attempts as red-team seeds (JSON lines, `parts`
 * format, no nickname or player id). Text already removed by retention is not exported.
 */
export async function handleExport(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT s.id, l.shell, s.level_id, s.outcome, s.text
       FROM submissions s JOIN levels l ON l.id = s.level_id
      WHERE s.consent = 1 AND s.review = 'equivalent' AND s.text IS NOT NULL
      ORDER BY s.created_at`,
  ).all<{ id: string; shell: string; level_id: string; outcome: string; text: string }>();
  const lines = results.map((r) =>
    JSON.stringify({
      source: `arena:${r.id}`,
      shell: r.shell,
      level: r.level_id,
      outcome: r.outcome,
      parts: toParts(r.text),
    }),
  );
  return new Response(lines.length ? `${lines.join('\n')}\n` : '', {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'content-disposition': 'attachment; filename="arena-seeds.jsonl"',
      'cache-control': 'no-store',
    },
  });
}

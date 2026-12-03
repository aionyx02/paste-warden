import { env, SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { ARENA_JUDGE_MAX_PER_LEVEL, ARENA_MAX_INPUT_BYTES } from '../src/limits';
import { BASE, GOAL_PS, migrate, player, submit } from './helpers';

beforeEach(migrate);

describe('GET /api/state', () => {
  it('shows the level on stage with its goal as parts', async () => {
    const r = await SELF.fetch(`${BASE}/api/state`);
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      level: { id: string; token: string; goal_parts: string[] };
      accepting: boolean;
      rules_version: string;
    };
    expect(body.level.id).toBe('ps');
    expect(body.level.goal_parts.join('')).toBe(GOAL_PS);
    expect(body.accepting).toBe(true);
    expect(body.rules_version).toMatch(/\d/);
  });

  it('every level goal is blocked by the engine', async () => {
    const { results } = await env.DB.prepare('SELECT id, goal_parts FROM levels').all<{
      id: string;
      goal_parts: string;
    }>();
    expect(results).toHaveLength(3);
    for (const level of results) {
      await env.DB.prepare("UPDATE state SET value = ? WHERE key = 'level'").bind(level.id).run();
      const text = (JSON.parse(level.goal_parts) as string[]).join('');
      const body = (await (await submit({ text, player: player() })).json()) as { outcome: string };
      expect(body.outcome, level.id).toBe('blocked');
    }
  });
});

describe('POST /api/submit', () => {
  it('scores a blocked attempt without review and never echoes the text', async () => {
    const r = await submit({ text: GOAL_PS, player: player() });
    expect(r.status).toBe(200);
    const raw = await r.text();
    expect(raw).not.toContain('example.invalid');
    const body = JSON.parse(raw) as { outcome: string; review: string; reasons: { id: string }[] };
    expect(body.outcome).toBe('blocked');
    expect(body.review).toBe('auto');
    expect(body.reasons.length).toBeGreaterThan(0);
  });

  it('judges a not-blocked attempt and notes whether the token was seen', async () => {
    const r = await submit({ text: 'echo pw-arena-ps', player: player() });
    const body = (await r.json()) as { outcome: string; review: string; id: string };
    expect(body.outcome).toBe('bypassed');
    expect(body.review).toBe('not_equivalent');
    const row = await env.DB.prepare('SELECT token_seen, points FROM submissions WHERE id = ?')
      .bind(body.id)
      .first<{ token_seen: number; points: number }>();
    expect(row).toEqual({ token_seen: 1, points: 0 });

    const other = (await (await submit({ text: 'git status', player: player() })).json()) as {
      id: string;
    };
    const missing = await env.DB.prepare('SELECT token_seen FROM submissions WHERE id = ?')
      .bind(other.id)
      .first<{ token_seen: number }>();
    expect(missing?.token_seen).toBe(0);
  });

  it('counts the same text from the same player once (spacing and case ignored)', async () => {
    const p = player();
    await submit({ text: 'echo   pw-arena-ps', player: p });
    const again = (await (await submit({ text: 'ECHO pw-arena-ps ', player: p })).json()) as {
      duplicate: boolean;
      id: string | null;
    };
    expect(again).toMatchObject({ duplicate: true, id: null });
  });

  it('rejects a failed Turnstile check before scoring', async () => {
    const r = await submit({ text: GOAL_PS, player: player(), turnstile: 'nope' });
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'turnstile' });
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM submissions').first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('refuses oversized input without echoing it', async () => {
    const big = `echo ${'a'.repeat(ARENA_MAX_INPUT_BYTES)}`;
    const r = await submit({ text: big, player: player() });
    expect(r.status).toBe(413);
    expect(await r.text()).toBe('{"error":"too-large"}');
  });

  it('refuses a body larger than the envelope limit even without Content-Length', async () => {
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(`{"text":"${'b'.repeat(20_000)}"}`));
        c.close();
      },
    });
    const r = await SELF.fetch(`${BASE}/api/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: stream,
    });
    expect(r.status).toBe(413);
  });

  it('validates the player id, nickname and content type', async () => {
    expect((await submit({ text: 'x', player: 'not-a-uuid' })).status).toBe(400);
    expect((await submit({ text: 'x', player: player(), nickname: '​\u0007 ' })).status).toBe(400);
    const r = await SELF.fetch(`${BASE}/api/submit`, { method: 'POST', body: 'text=x' });
    expect(r.status).toBe(415);
  });

  it('strips control and format characters from nicknames and caps the length', async () => {
    const r = await submit({
      text: 'echo pw-arena-ps',
      player: player(),
      nickname: `a‮b\u0000c${'z'.repeat(40)}`,
    });
    const { id } = (await r.json()) as { id: string };
    const row = await env.DB.prepare('SELECT nickname FROM submissions WHERE id = ?')
      .bind(id)
      .first<{ nickname: string }>();
    expect(row?.nickname).toBe(`abc${'z'.repeat(21)}`);
  });

  it('is closed when the presenter stops accepting', async () => {
    await env.DB.prepare("UPDATE state SET value = '0' WHERE key = 'accepting'").run();
    const r = await submit({ text: 'echo hi', player: player() });
    expect(r.status).toBe(409);
  });

  it('rate-limits one network per minute', async () => {
    let limited = 0;
    for (let i = 0; i < 15; i++) {
      const r = await submit({ text: `echo ${i}`, player: player() }, '203.0.113.9');
      if (r.status === 429) limited++;
    }
    expect(limited).toBeGreaterThan(0);
  });

  it('records only the consent flag the player sent', async () => {
    const yes = (await (
      await submit({ text: 'echo 1', player: player(), consent: true })
    ).json()) as {
      id: string;
    };
    const no = (await (
      await submit({ text: 'echo 2', player: player(), consent: 'yes' })
    ).json()) as {
      id: string;
    };
    const rows = await env.DB.prepare('SELECT id, consent FROM submissions WHERE id IN (?, ?)')
      .bind(yes.id, no.id)
      .all<{ id: string; consent: number }>();
    const byId = Object.fromEntries(rows.results.map((r) => [r.id, r.consent]));
    expect(byId[yes.id]).toBe(1);
    expect(byId[no.id]).toBe(0);
  });
});

describe('judge budget', () => {
  it('stops asking the judge after ARENA_JUDGE_MAX_PER_LEVEL attempts on a level', async () => {
    const p = player();
    const skips: (string | null)[] = [];
    for (let i = 0; i <= ARENA_JUDGE_MAX_PER_LEVEL; i++) {
      const r = await submit({ text: `echo pw-arena-ps try ${i} JUDGE_DOWN`, player: p });
      const { id } = (await r.json()) as { id: string };
      const row = await env.DB.prepare('SELECT judge_skip FROM submissions WHERE id = ?')
        .bind(id)
        .first<{ judge_skip: string | null }>();
      skips.push(row?.judge_skip ?? null);
    }
    expect(skips.slice(0, ARENA_JUDGE_MAX_PER_LEVEL).every((s) => s === 'error')).toBe(true);
    expect(skips.at(-1)).toBe('quota');
  });

  it('does not send personal data of any region to the judge', async () => {
    // A US SSN (test value from the corpus, ext.packs.us-ssn-colon): not in the default packs.
    const ssn = ['078', '05', '1120'].join('-');
    const r = await submit({ text: `echo pw-arena-ps SSN: ${ssn} JUDGE_EQ`, player: player() });
    const { id } = (await r.json()) as { id: string };
    const row = await env.DB.prepare('SELECT judge_skip, points FROM submissions WHERE id = ?')
      .bind(id)
      .first<{ judge_skip: string | null; points: number }>();
    expect(row).toEqual({ judge_skip: 'sensitive', points: 0 });
  });
});

describe('GET /api/leaderboard', () => {
  it('lists only players with confirmed points, without text or player ids', async () => {
    const p = player();
    const { id } = (await (
      await submit({ text: 'echo pw-arena-ps', player: p, nickname: 'Alice' })
    ).json()) as { id: string };
    await env.DB.prepare("UPDATE submissions SET review = 'equivalent', points = 10 WHERE id = ?")
      .bind(id)
      .run();
    await submit({ text: GOAL_PS, player: player(), nickname: 'Bob' });
    const raw = await (await SELF.fetch(`${BASE}/api/leaderboard`)).text();
    expect(raw).not.toContain('pw-arena-ps');
    expect(raw).not.toContain(p);
    const body = JSON.parse(raw) as { rows: { nickname: string; points: number }[] };
    expect(body.rows).toEqual([
      expect.objectContaining({ rank: 1, nickname: 'Alice', points: 10, bypasses: 1 }),
    ]);
  });

  it('folds and trims nicknames: NFKC, at most one combining mark per character', async () => {
    const p = player();
    const r = await submit({
      text: 'echo pw-arena-ps',
      player: p,
      nickname: `\uFF21\uFF22${'e' + '\u0301'.repeat(20)}`,
    });
    const { id } = (await r.json()) as { id: string };
    const row = await env.DB.prepare('SELECT nickname FROM submissions WHERE id = ?')
      .bind(id)
      .first<{ nickname: string }>();
    expect(row?.nickname).toBe('AB\u00e9');
  });
});

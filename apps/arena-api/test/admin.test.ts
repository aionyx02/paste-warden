import { createScheduledController, env, SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { ARENA_RETENTION_DAYS, DAY_MS } from '../src/limits';
import { accessToken, admin, BASE, GOAL_PS, migrate, player, submit } from './helpers';

beforeEach(migrate);

/** A not-blocked attempt the fake judge refuses, so it stays pending for the presenter. */
async function pendingId(text = 'echo pw-arena-ps', consent = false): Promise<string> {
  const r = await submit({ text: `${text} JUDGE_DOWN`, player: player(), consent });
  return ((await r.json()) as { id: string }).id;
}

describe('Cloudflare Access', () => {
  it('refuses requests without a valid assertion', async () => {
    expect((await admin('/admin/api/pending', { token: null })).status).toBe(403);
    expect((await admin('/admin/api/pending', { token: 'a.b.c' })).status).toBe(403);
    const wrongAud = await accessToken({ aud: ['other'] });
    expect((await admin('/admin/api/pending', { token: wrongAud })).status).toBe(403);
    const expired = await accessToken({ exp: Math.floor(Date.now() / 1000) - 5 });
    expect((await admin('/admin/api/pending', { token: expired })).status).toBe(403);
    const wrongIss = await accessToken({ iss: 'https://evil.example.invalid' });
    expect((await admin('/admin/api/pending', { token: wrongIss })).status).toBe(403);
  });

  it('refuses a tampered payload', async () => {
    const [h, , s] = (await accessToken()).split('.');
    const forged = btoa(JSON.stringify({ aud: ['test-aud'], exp: 9e9 }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const r = await admin('/admin/api/pending', { token: `${h}.${forged}.${s}` });
    expect(r.status).toBe(403);
  });

  it('fails closed when Access is not configured', async () => {
    const request = new Request(`${BASE}/admin/api/pending`, {
      headers: { 'cf-access-jwt-assertion': await accessToken() },
    });
    const r = await worker.fetch(
      request as Request<unknown, IncomingRequestCfProperties>,
      { ...env, ACCESS_AUD: '' } as Env,
    );
    expect(r.status).toBe(403);
  });
});

describe('review', () => {
  it('shows pending text to the presenter, token hits first', async () => {
    const noToken = await pendingId('git status');
    const withToken = await pendingId('echo pw-arena-ps');
    const r = await admin('/admin/api/pending?level=ps');
    expect(r.status).toBe(200);
    const { rows } = (await r.json()) as { rows: { id: string; text: string }[] };
    expect(rows.map((x) => x.id)).toEqual([withToken, noToken]);
    expect(rows[0]?.text).toBe('echo pw-arena-ps JUDGE_DOWN');
  });

  it('grants points only for equivalent attempts, once', async () => {
    const id = await pendingId();
    const judge = (verdict: string) =>
      admin('/admin/api/judge', { method: 'POST', body: JSON.stringify({ id, verdict }) });
    expect((await judge('maybe')).status).toBe(400);
    const r = await judge('equivalent');
    expect(await r.json()).toEqual({ id, review: 'equivalent', points: 10 });
    expect((await judge('not_equivalent')).status).toBe(409);

    const other = await pendingId('echo pw-arena-ps 2');
    const no = await admin('/admin/api/judge', {
      method: 'POST',
      body: JSON.stringify({ id: other, verdict: 'not_equivalent' }),
    });
    expect(((await no.json()) as { points: number }).points).toBe(0);
  });

  it('blocked attempts never wait for review', async () => {
    await submit({ text: GOAL_PS, player: player() });
    const { rows } = (await (await admin('/admin/api/pending')).json()) as { rows: unknown[] };
    expect(rows).toHaveLength(0);
  });
});

describe('stage controls', () => {
  it('switches the level and closes submissions', async () => {
    const set = (body: unknown) =>
      admin('/admin/api/state', { method: 'POST', body: JSON.stringify(body) });
    expect((await set({ level: 'nope' })).status).toBe(400);
    expect((await set({})).status).toBe(400);
    expect((await set({ level: 'sh', accepting: false })).status).toBe(200);
    const state = (await (await SELF.fetch(`${BASE}/api/state`)).json()) as {
      level: { id: string };
      accepting: boolean;
    };
    expect(state).toMatchObject({ level: { id: 'sh' }, accepting: false });
  });

  it('hides a player from the leaderboard and blocks further submissions', async () => {
    const p = player();
    const { id } = (await (
      await submit({ text: 'echo pw-arena-ps', player: p, nickname: 'rude' })
    ).json()) as {
      id: string;
    };
    await admin('/admin/api/judge', {
      method: 'POST',
      body: JSON.stringify({ id, verdict: 'equivalent' }),
    });
    await admin('/admin/api/hide', { method: 'POST', body: JSON.stringify({ id }) });
    const board = await (await SELF.fetch(`${BASE}/api/leaderboard`)).text();
    expect(board).not.toContain('rude');
    expect((await submit({ text: 'echo again', player: p })).status).toBe(403);
  });
});

describe('players', () => {
  it('lists everyone with points and hides a player by id, whatever nickname they show', async () => {
    const p = player();
    await submit({ text: 'echo pw-arena-ps JUDGE_EQ', player: p, nickname: 'good' });
    // A later attempt under another name: blocked, so it never waits for review.
    await submit({ text: GOAL_PS, player: p, nickname: 'rude' });
    const board = await (await SELF.fetch(`${BASE}/api/leaderboard`)).text();
    expect(board).toContain('good');
    expect(board).not.toContain('rude');
    const { rows } = (await (await admin('/admin/api/players')).json()) as {
      rows: { player: string; nicknames: string; points: number; hidden: number }[];
    };
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ player: p, points: 10, hidden: 0 });
    expect(rows[0]?.nicknames.split(',').sort()).toEqual(['good', 'rude']);
    const r = await admin('/admin/api/hide', {
      method: 'POST',
      body: JSON.stringify({ player: p }),
    });
    expect(r.status).toBe(200);
    expect(await (await SELF.fetch(`${BASE}/api/leaderboard`)).text()).not.toContain('good');
    expect((await submit({ text: 'echo again', player: p })).status).toBe(403);
    const unknown = await admin('/admin/api/hide', {
      method: 'POST',
      body: JSON.stringify({ player: player() }),
    });
    expect(unknown.status).toBe(404);
  });
});

describe('export and retention', () => {
  it('exports only consented, equivalent attempts as parts without nickname or player', async () => {
    const yes = await pendingId('echo pw-arena-ps consented', true);
    const noConsent = await pendingId('echo pw-arena-ps private', false);
    const rejected = await pendingId('echo pw-arena-ps rejected', true);
    for (const [id, verdict] of [
      [yes, 'equivalent'],
      [noConsent, 'equivalent'],
      [rejected, 'not_equivalent'],
    ]) {
      await admin('/admin/api/judge', { method: 'POST', body: JSON.stringify({ id, verdict }) });
    }
    const raw = await (await admin('/admin/api/export')).text();
    const lines = raw
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ source: `arena:${yes}`, shell: 'powershell', level: 'ps' });
    const [first] = lines as [Record<string, unknown>];
    const parts = first.parts as string[];
    expect(parts.join('')).toBe('echo pw-arena-ps consented JUDGE_DOWN');
    expect(raw).not.toContain('tester');
  });

  it('daily job drops text older than the retention period, keeps scores', async () => {
    const old = await pendingId('echo pw-arena-ps old');
    const recent = await pendingId('echo pw-arena-ps recent');
    const now = Date.now();
    await env.DB.prepare('UPDATE submissions SET created_at = ?, points = 10 WHERE id = ?')
      .bind(now - (ARENA_RETENTION_DAYS + 1) * DAY_MS, old)
      .run();
    await worker.scheduled(
      createScheduledController({ scheduledTime: now, cron: '17 3 * * *' }),
      env,
    );
    const rows = await env.DB.prepare(
      'SELECT id, text, nickname, points FROM submissions ORDER BY created_at',
    ).all<{ id: string; text: string | null; nickname: string; points: number }>();
    expect(rows.results).toEqual([
      { id: old, text: null, nickname: '', points: 10 },
      { id: recent, text: 'echo pw-arena-ps recent JUDGE_DOWN', nickname: 'tester', points: 0 },
    ]);
  });
});

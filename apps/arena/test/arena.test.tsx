import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, routeOf } from '../src/App';
import { PLAY_POLL_SECONDS } from '../src/pages/Play';

// Turnstile stand-in: renders nothing and hands out a token right away.
vi.mock('../src/lib/turnstile', () => ({
  loadTurnstile: () =>
    Promise.resolve({
      render: (_el: HTMLElement, o: { callback?: (t: string) => void }) => {
        o.callback?.('tok');
        return 'w1';
      },
      reset: () => {},
      remove: () => {},
    }),
}));

const HOSTILE = '<img src=x onerror="window.__pwned=1">';

const STATE = {
  level: {
    id: 'ps',
    position: 1,
    shell: 'powershell',
    token: 'pw-arena-ps',
    goal_parts: ['echo ', HOSTILE],
  },
  accepting: true,
  rules_version: '0.1.0',
  turnstile_site_key: 'site',
};

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
let handler: Handler;
const calls: { url: string; init?: RequestInit }[] = [];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  calls.length = 0;
  localStorage.setItem('paste-warden:locale', 'en');
  handler = (url) => {
    if (url === '/api/state') return json(STATE);
    if (url === '/api/leaderboard') return json({ rows: [] });
    return json({ error: 'not-found' }, 404);
  };
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(handler(url, init));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as { __pwned?: number }).__pwned;
});

describe('routing', () => {
  it('maps paths to pages', () => {
    expect(routeOf('/')).toBe('play');
    expect(routeOf('/board')).toBe('board');
    expect(routeOf('/admin')).toBe('admin');
    expect(routeOf('/admin/x')).toBe('admin');
    expect(routeOf('/anything')).toBe('play');
  });
});

describe('play', () => {
  it('shows the goal as text, never as HTML', async () => {
    render(<App pathname="/" />);
    const goal = await screen.findByLabelText('Target command');
    expect(goal.textContent).toBe(`echo ${HOSTILE}`);
    expect(document.querySelector('img')).toBeNull();
    expect((window as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it('sends the attempt with consent off by default and shows the result', async () => {
    const user = userEvent.setup();
    handler = (url) => {
      if (url === '/api/state') return json(STATE);
      if (url === '/api/submit') {
        return json({
          id: 'id1',
          duplicate: false,
          level: 'ps',
          outcome: 'bypassed',
          action: 'allow',
          command_level: 'none',
          risk_score: 3,
          reasons: [],
          review: 'pending',
          rules_version: '0.1.0',
        });
      }
      return json({}, 404);
    };
    render(<App pathname="/" />);
    await screen.findByLabelText('Target command');
    expect(screen.getByLabelText(/Let the PasteWarden team/)).not.toBeChecked();
    await user.type(screen.getByLabelText('Nickname'), 'Alice');
    await user.type(screen.getByLabelText('Your command'), 'echo pw-arena-ps');
    await user.click(screen.getByRole('button', { name: 'Score it' }));
    await screen.findByText('Bypassed!');
    const sent = calls.find((c) => c.url === '/api/submit');
    const body = JSON.parse(String(sent?.init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      text: 'echo pw-arena-ps',
      nickname: 'Alice',
      consent: false,
      turnstile: 'tok',
      lang: 'en',
    });
    expect(body.player).toMatch(/^[0-9a-f-]{36}$/);
    expect(localStorage.getItem('paste-warden:arena-nickname')).toBe('Alice');
  });

  it('turns API error ids into messages', async () => {
    const user = userEvent.setup();
    handler = (url) => (url === '/api/state' ? json(STATE) : json({ error: 'rate-limited' }, 429));
    render(<App pathname="/" />);
    await screen.findByLabelText('Target command');
    await user.type(screen.getByLabelText('Nickname'), 'Bob');
    await user.type(screen.getByLabelText('Your command'), 'echo hi');
    await user.click(screen.getByRole('button', { name: 'Score it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too fast');
  });

  it('checks size and nickname before sending', async () => {
    const user = userEvent.setup();
    render(<App pathname="/" />);
    await screen.findByLabelText('Target command');
    await user.click(screen.getByRole('button', { name: 'Score it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a nickname');
    expect(calls.some((c) => c.url === '/api/submit')).toBe(false);
  });

  it('follows the presenter to the next level and drops the old attempt', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<App pathname="/" />);
      const box = await screen.findByLabelText('Your command');
      await userEvent.type(box, 'old attempt');
      handler = (url) =>
        url === '/api/state'
          ? json({
              ...STATE,
              level: { ...STATE.level, id: 'sh', position: 3, shell: 'bash', goal_parts: ['ls'] },
            })
          : json({});
      await vi.advanceTimersByTimeAsync(PLAY_POLL_SECONDS * 1000);
      expect(await screen.findByText(/switched to level 3 \(bash\)/)).toBeInTheDocument();
      expect((await screen.findByLabelText('Target command')).textContent).toBe('ls');
      expect((screen.getByLabelText('Your command') as HTMLTextAreaElement).value).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the paused notice instead of the form', async () => {
    handler = (url) => (url === '/api/state' ? json({ ...STATE, accepting: false }) : json({}));
    render(<App pathname="/" />);
    expect(await screen.findByText(/Submissions are paused until/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Score it' })).toBeNull();
  });
});

describe('board', () => {
  it('lists nicknames as text and draws a QR code', async () => {
    handler = (url) =>
      url === '/api/leaderboard'
        ? json({ rows: [{ rank: 1, nickname: HOSTILE, points: 10, bypasses: 1 }] })
        : json(STATE);
    render(<App pathname="/board" />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText(HOSTILE)).toBeInTheDocument();
    const qr = screen.getByRole('img', { name: 'Scan to join' });
    expect((qr.querySelector('path')?.getAttribute('d') ?? '').split('M').length).toBeGreaterThan(
      50,
    );
    expect(document.querySelector('img')).toBeNull();
    const link = screen.getByRole('link', { name: `${window.location.origin}/` });
    expect(link.getAttribute('href')).toBe(`${window.location.origin}/`);
  });
});

describe('admin', () => {
  it('shows pending text verbatim and judges it', async () => {
    const user = userEvent.setup();
    handler = (url) => {
      if (url === '/api/state') return json(STATE);
      if (url === '/admin/api/pending') {
        return json({
          rows: [
            {
              id: 's1',
              level_id: 'ps',
              nickname: 'Carol',
              text: HOSTILE,
              outcome: 'bypassed',
              command_level: 'none',
              risk_score: 0,
              reason_ids: '[]',
              token_seen: 1,
              consent: 1,
              created_at: 1,
            },
          ],
        });
      }
      if (url === '/admin/api/players') return json({ rows: [] });
      if (url === '/admin/api/judge') return json({ id: 's1', review: 'equivalent', points: 10 });
      return json({}, 404);
    };
    render(<App pathname="/admin" />);
    const text = await screen.findByLabelText('Carol');
    expect(text.textContent).toBe(HOSTILE);
    expect(document.querySelector('img')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Equivalent, award points' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/admin/api/judge')).toBe(true));
    const judge = calls.find((c) => c.url === '/admin/api/judge');
    expect(JSON.parse(String(judge?.init?.body))).toEqual({ id: 's1', verdict: 'equivalent' });
  });

  it('lists players with points and hides one by player id', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const p = '4f0c8b9e-2a1d-4c3b-9e8f-7a6b5c4d3e2f';
    handler = (url) => {
      if (url === '/api/state') return json(STATE);
      if (url === '/admin/api/pending') return json({ rows: [] });
      if (url === '/admin/api/players') {
        return json({ rows: [{ player: p, points: 10, nicknames: '<b>Dave</b>,Eve', hidden: 0 }] });
      }
      if (url === '/admin/api/hide') return json({ ok: true });
      return json({}, 404);
    };
    render(<App pathname="/admin" />);
    expect(await screen.findByText('<b>Dave</b>,Eve')).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Hide this player' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/admin/api/hide')).toBe(true));
    const hide = calls.find((c) => c.url === '/admin/api/hide');
    expect(JSON.parse(String(hide?.init?.body))).toEqual({ player: p });
  });

  it('explains when Access refuses', async () => {
    handler = (url) => (url.startsWith('/admin/') ? json({ error: 'access' }, 403) : json(STATE));
    render(<App pathname="/admin" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in through Cloudflare Access');
  });
});

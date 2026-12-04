import { describe, expect, it } from 'vitest';
import { RELEASE_TTL_MS, type ReleaseEnv, ReleaseMenu, type ReleaseOutcome } from '../src/release';

interface Fake {
  env: ReleaseEnv;
  /** Registered commands by id. */
  commands: Map<number, { caption: string; onClick: () => void }>;
  written: string[];
  reports: ReleaseOutcome[];
  closed: number;
  advance(ms: number): void;
}

function fake(opts: { unregister?: boolean; ids?: boolean; write?: boolean | 'throw' } = {}): Fake {
  const { unregister = true, ids = true, write = true } = opts;
  let now = 1_000_000;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let nextTimer = 1;
  const f: Fake = {
    commands: new Map(),
    written: [],
    reports: [],
    closed: 0,
    advance(ms) {
      now += ms;
      for (const [h, t] of [...timers]) {
        if (t.at <= now) {
          timers.delete(h);
          t.fn();
        }
      }
    },
    env: {
      register: (caption, onClick) => {
        const id = nextId++;
        f.commands.set(id, { caption, onClick });
        return ids ? id : undefined;
      },
      unregister: unregister ? (id) => void f.commands.delete(id as number) : undefined,
      caption: (at) => (at === null ? 'release' : `release @${at}`),
      closeDialog: () => {
        f.closed++;
      },
      write: async (text) => {
        if (write === 'throw') throw new Error('denied');
        if (write) f.written.push(text);
        return write;
      },
      report: (o) => {
        f.reports.push(o);
      },
      now: () => now,
      setTimer: (fn, ms) => {
        const h = nextTimer++;
        timers.set(h, { at: now + ms, fn });
        return h;
      },
      clearTimer: (h) => void timers.delete(h as number),
    },
  };
  return f;
}

const only = (f: Fake) => {
  expect(f.commands.size).toBe(1);
  const [cmd] = f.commands.values();
  if (!cmd) throw new Error('no command');
  return cmd;
};

describe('ReleaseMenu', () => {
  it('registers nothing until something is blocked', () => {
    const f = fake();
    new ReleaseMenu(f.env);
    expect(f.commands.size).toBe(0);
  });

  it('releases the latest block once, closes the dialog and removes the command', async () => {
    const f = fake();
    const m = new ReleaseMenu(f.env);
    m.offer('first');
    f.advance(1000);
    m.offer('second');
    const cmd = only(f);
    expect(cmd.caption).toBe(`release @${1_001_000}`);
    expect(await m.release()).toBe('released');
    expect(f.written).toEqual(['second']);
    expect(f.closed).toBe(1);
    expect(f.commands.size).toBe(0);
    expect(m.armed).toBe(false);
    expect(await m.release()).toBe('nothing');
    expect(f.written).toEqual(['second']);
  });

  it('the menu click runs the release', async () => {
    const f = fake();
    const m = new ReleaseMenu(f.env);
    m.offer('text');
    only(f).onClick();
    await Promise.resolve();
    expect(f.written).toEqual(['text']);
  });

  it('expires after the TTL and drops the command', async () => {
    const f = fake();
    const m = new ReleaseMenu(f.env);
    m.offer('text');
    f.advance(RELEASE_TTL_MS - 1);
    expect(m.armed).toBe(true);
    f.advance(1);
    expect(m.armed).toBe(false);
    expect(f.commands.size).toBe(0);
    expect(await m.release()).toBe('nothing');
    expect(f.written).toEqual([]);
    expect(f.closed).toBe(0);
  });

  it('a new block restarts the TTL', () => {
    const f = fake();
    const m = new ReleaseMenu(f.env);
    m.offer('a');
    f.advance(RELEASE_TTL_MS - 10);
    m.offer('b');
    f.advance(RELEASE_TTL_MS - 10);
    expect(m.armed).toBe(true);
  });

  it('forget (allowed from the dialog) leaves nothing to release', async () => {
    const f = fake();
    const m = new ReleaseMenu(f.env);
    m.offer('text');
    m.forget();
    expect(f.commands.size).toBe(0);
    expect(await m.release()).toBe('nothing');
  });

  it('reports a refused or throwing clipboard as failed', async () => {
    for (const write of [false, 'throw'] as const) {
      const f = fake({ write });
      const m = new ReleaseMenu(f.env);
      m.offer('text');
      expect(await m.release()).toBe('failed');
      expect(f.reports).toEqual(['failed']);
      expect(m.armed).toBe(false);
    }
  });

  it('without unregister: one fixed command that says when there is nothing', async () => {
    const f = fake({ unregister: false });
    const m = new ReleaseMenu(f.env);
    m.offer('a');
    m.offer('b');
    expect(only(f).caption).toBe('release');
    expect(await m.release()).toBe('released');
    expect(f.written).toEqual(['b']);
    expect(f.commands.size).toBe(1);
    expect(await m.release()).toBe('nothing');
    m.offer('c');
    expect(f.commands.size).toBe(1);
  });

  it('unregister but no ids: falls back to one command instead of piling them up', () => {
    const f = fake({ ids: false });
    const m = new ReleaseMenu(f.env);
    m.offer('a');
    m.offer('b');
    m.offer('c');
    expect(f.commands.size).toBe(1);
    expect(m.armed).toBe(true);
  });

  it('a throwing register does not break blocking', () => {
    const f = fake();
    f.env.register = () => {
      throw new Error('no menu');
    };
    const m = new ReleaseMenu(f.env);
    expect(() => m.offer('text')).not.toThrow();
  });
});

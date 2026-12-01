// Per-browser player identity (phase-6.md §6.2.4): a random id and the last nickname, both in
// localStorage only. Storage can be unavailable (private mode): fall back to memory.

const PLAYER_KEY = 'paste-warden:arena-player';
const NICK_KEY = 'paste-warden:arena-nickname';

let memoryPlayer: string | undefined;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not persisted; the session still works.
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function playerId(): string {
  const stored = read(PLAYER_KEY);
  if (stored && UUID.test(stored)) return stored;
  memoryPlayer ??= crypto.randomUUID();
  write(PLAYER_KEY, memoryPlayer);
  return memoryPlayer;
}

export function savedNickname(): string {
  return read(NICK_KEY) ?? '';
}

export function saveNickname(nickname: string): void {
  write(NICK_KEY, nickname);
}

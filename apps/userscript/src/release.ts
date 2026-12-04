// "Release what was just blocked" from the userscript manager's menu.
//
// The blocked dialog's "allow once" button only takes keyboard activation where the browser
// can't tell whether a page covers it (Firefox, Safari: docs/THREAT_MODEL.md T19). The manager's
// menu is browser UI outside the page, so a page can neither cover it nor click it: a mouse
// user can release from there instead.
//
// - Only the latest block that was shown in a dialog, and only for `RELEASE_TTL_MS` after it.
// - The text lives in this object only: never stored (GM_setValue), logged or put in a label.
// - With `unregister` (Tampermonkey, Violentmonkey) the command exists only while there is
//   something to release, and its label carries the block's time, so the user can match it to
//   the dialog they saw. Without it the command stays, with a fixed label, and says when there
//   is nothing to release.

/** How long after a block the menu can still release it. */
export const RELEASE_TTL_MS = 60_000;

export type ReleaseOutcome = 'released' | 'failed' | 'nothing';

export interface ReleaseEnv {
  /** GM_registerMenuCommand. Returns the command's id where the manager gives one. */
  register(caption: string, onClick: () => void): unknown;
  /** GM_unregisterMenuCommand, when the manager has it. */
  unregister?: (id: unknown) => void;
  /** The caption: with the block's time (ms since epoch), or the fixed one when `at` is null. */
  caption(at: number | null): string;
  /** Closes our dialog if it is still open (it settles as "keep blocked"). */
  closeDialog(): void;
  /** Writes the released text. Resolves false when the clipboard refused it. */
  write(text: string): Promise<boolean>;
  /** Tells the user what happened. */
  report(outcome: ReleaseOutcome): void;
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export class ReleaseMenu {
  private pending: { text: string; at: number } | null = null;
  private timer: unknown = null;
  /** Registered command: its id (or `true` when the manager returned none). */
  private command: unknown = null;
  /** One command per block (with its time) while the manager can remove commands by id. */
  private dynamic: boolean;

  constructor(private readonly env: ReleaseEnv) {
    this.dynamic = typeof env.unregister === 'function';
  }

  /** A block was just shown in a dialog: make it releasable, replacing any earlier one. */
  offer(text: string): void {
    const at = this.env.now();
    this.pending = { text, at };
    if (this.timer !== null) this.env.clearTimer(this.timer);
    this.timer = this.env.setTimer(() => this.forget(), RELEASE_TTL_MS);
    if (this.dynamic) {
      this.unregisterCommand();
      this.registerCommand(at);
    } else if (this.command === null) {
      this.registerCommand(null);
    }
  }

  /** Drops the pending text (released from the dialog, or expired). */
  forget(): void {
    this.pending = null;
    if (this.timer !== null) {
      this.env.clearTimer(this.timer);
      this.timer = null;
    }
    if (this.dynamic) this.unregisterCommand();
  }

  /** Whether something can be released right now (tests). */
  get armed(): boolean {
    return this.pending !== null && this.env.now() - this.pending.at <= RELEASE_TTL_MS;
  }

  /** The menu command. */
  async release(): Promise<ReleaseOutcome> {
    const p = this.armed ? this.pending : null;
    this.forget();
    let outcome: ReleaseOutcome = 'nothing';
    if (p) {
      this.env.closeDialog();
      let ok = false;
      try {
        ok = await this.env.write(p.text);
      } catch {
        ok = false;
      }
      outcome = ok ? 'released' : 'failed';
    }
    this.env.report(outcome);
    return outcome;
  }

  private registerCommand(at: number | null): void {
    try {
      const id = this.env.register(this.env.caption(at), () => void this.release());
      // No id to remove it by: keep this one command from now on (it reads `pending` anyway).
      if (id === undefined || id === null) this.dynamic = false;
      this.command = id ?? true;
    } catch {
      this.command = null;
    }
  }

  private unregisterCommand(): void {
    if (this.command === null) return;
    try {
      this.env.unregister?.(this.command);
    } catch {
      // Already gone (e.g. the manager reloaded the menu).
    }
    this.command = null;
  }
}

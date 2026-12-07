// runtime / tabs messages between the content script, background, popup and offscreen document.
// Extension-internal only (no externally_connectable): web pages can't send these.
import type { Locale, Report } from '@paste-warden/core/types';
import type { DiagEventName, DiagFields } from './diagnostics';
import type { NativeRecord, VerdictInfo } from './native';
import type { BlockRecord } from './settings';

/** content / options → background */
export type ToBackground =
  | { type: 'record'; record: BlockRecord; verdict?: VerdictInfo }
  /** Desktop link state (probes first if one is due). Replies with a `NativeRecord`. */
  | { type: 'native-status' }
  /** Probe the desktop app now. Replies with a `NativeRecord`. */
  | { type: 'native-probe' }
  /** Let the linked desktop app show this warning. Replies true if it took it. */
  /** Update check state (checks first if one is due). Extension pages only. `UpdateStatus`. */
  | { type: 'update-status' }
  /** "Check now" for updates (user-initiated). Extension pages only. `UpdateStatus`. */
  | { type: 'update-check' }
  | { type: 'desktop-notify'; verdict: VerdictInfo; host: string }
  | {
      type: 'present-blocked';
      report: Report;
      url: string;
      locale: Locale;
      original: string;
      extraReasons: string[];
    }
  | { type: 'present-warning'; locale: Locale; kind: 'warning' | 'pastejack'; reasons: string[] }
  | { type: 'clipboard-write'; text: string }
  /** "Allow once": ask the linked desktop to let `text` through (sent before writing it). */
  | { type: 'trust-once'; text: string }
  /** Diagnostics event (docs/spec/diagnostics.md): codes only; the background sanitizes again. */
  | { type: 'diag'; event: DiagEventName; fields: DiagFields };

/** background / popup → content (top frame) */
export type ToContent =
  | {
      type: 'show-blocked';
      report: Report;
      url: string;
      locale: Locale;
      original: string;
      extraReasons: string[];
    }
  | { type: 'show-warning'; locale: Locale; kind: 'warning' | 'pastejack'; reasons: string[] }
  | { type: 'status' };

/** background → offscreen (Chrome) */
export interface ToOffscreen {
  target: 'offscreen';
  type: 'offscreen-write';
  text: string;
}

export type NativeStatusReply = NativeRecord;

/** Reply to `status`. */
export interface TabStatus {
  host: string;
  enabled: boolean;
  /** On the allowlist. */
  paused: boolean;
  blocked: number;
  warned: number;
  backend: 'wasm' | 'wasm2js' | null;
}

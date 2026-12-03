// The detection engine inside the Worker, pinned to v0.1.0 (engine/README.md; phase-6.md
// §6.11): the arena is a practice range for the bypasses that release still has, so it never
// follows the engine on `dev`. Workers cannot compile WebAssembly from bytes at runtime, so the
// module is imported (Wrangler bundles `.wasm` inside the project as a compiled module) and handed
// to the wasm-bindgen glue.
import glue, * as pw from '../engine/paste_warden.js';
import wasm from '../engine/paste_warden_bg.wasm';
import type { Deobfuscated, Report } from '../engine/types';
import { ARENA_PII_PACKS } from './limits';

let ready: Promise<void> | undefined;

function engine(): Promise<void> {
  ready ??= glue({ module_or_path: wasm }).then(
    () => undefined,
    (err: unknown) => {
      ready = undefined;
      throw err;
    },
  );
  return ready;
}

export type Outcome = 'blocked' | 'downgraded' | 'bypassed';
export type Locale = 'zh-TW' | 'en';

export interface Score {
  rulesVersion: string;
  action: string;
  commandLevel: string;
  riskScore: number;
  reasons: { id: string; text: string }[];
  outcome: Outcome;
  tokenSeen: boolean;
  /** The engine found secrets or personal data in the attempt (never sent to the judge). */
  sensitive: boolean;
}

/** The arena judges commands: the command verdict decides the outcome. */
function outcomeOf(level: string): Outcome {
  if (level === 'malicious') return 'blocked';
  if (level === 'suspicious') return 'downgraded';
  return 'bypassed';
}

/**
 * Scores `text` and looks for the level token in the text and in every deobfuscated layer the
 * engine reports. Previews are cut around the change, so a miss is only a hint (§6.2.2): a real
 * bypass is one the engine cannot peel, and its token may stay hidden.
 */
export async function score(text: string, token: string, locale: Locale): Promise<Score> {
  await engine();
  const report = JSON.parse(
    pw.analyze(text, JSON.stringify({ locale, settings: { packs: ARENA_PII_PACKS } })),
  ) as Report;
  const peeled = JSON.parse(pw.deobfuscate(text, locale)) as Deobfuscated;
  const haystack = [
    text,
    peeled.output_preview,
    ...peeled.trace.map((s) => s.preview),
    ...report.command.trace.map((s) => s.preview),
  ]
    .join('\n')
    .toLowerCase();
  return {
    rulesVersion: pw.engine_version(),
    action: report.action,
    commandLevel: report.command.level,
    riskScore: report.command.risk_score,
    reasons: report.command.reasons.map((r) => ({ id: r.id, text: r.text })),
    outcome: outcomeOf(report.command.level),
    tokenSeen: haystack.includes(token.toLowerCase()),
    sensitive: report.secrets.length > 0,
  };
}

export async function rulesVersion(): Promise<string> {
  await engine();
  return pw.engine_version();
}

// The detection engine inside the Worker. Workers cannot compile WebAssembly from bytes at
// runtime, so the module is imported (Wrangler bundles `.wasm` as a compiled module; see
// scripts/copy-engine.mjs) and handed to core-js's init().
import * as core from '@paste-warden/core';
import wasm from './generated/engine.wasm';

let ready: Promise<void> | undefined;

function engine(): Promise<typeof core> {
  ready ??= core.init({ backend: 'wasm', wasm }).catch((err: unknown) => {
    ready = undefined;
    throw err;
  });
  return ready.then(() => core);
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
  const pw = await engine();
  const report = pw.analyze(text, { locale });
  const peeled = pw.deobfuscate(text, locale);
  const haystack = [
    text,
    peeled.output_preview,
    ...peeled.trace.map((s) => s.preview),
    ...report.command.trace.map((s) => s.preview),
  ]
    .join('\n')
    .toLowerCase();
  return {
    rulesVersion: pw.engineVersion(),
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
  return (await engine()).engineVersion();
}

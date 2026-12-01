// Small shared pieces. Untrusted text (goals, attempts, nicknames) is only ever rendered as React
// text children: never as HTML.
import { useT } from '@paste-warden/ui';
import type { ReactNode } from 'react';
import { encode } from 'uqr';
import type { Outcome } from './lib/api';

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      {title ? <h2 className="mb-3 text-base font-semibold">{title}</h2> : null}
      {children}
    </section>
  );
}

/** A command shown verbatim: monospace, wraps long lines, no interpretation. */
export function CommandText({ text, label }: { text: string; label?: string }) {
  return (
    <figure aria-label={label} className="m-0">
      <pre className="max-h-64 overflow-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-sm break-all whitespace-pre-wrap">
        {text}
      </pre>
    </figure>
  );
}

const OUTCOME_STYLE: Record<Outcome, string> = {
  blocked: 'border-quarantine-line bg-quarantine-bg text-quarantine',
  downgraded: 'border-warn-line bg-warn-bg text-warn',
  bypassed: 'border-allow-line bg-allow-bg text-allow',
};

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const t = useT();
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-0.5 text-sm font-medium ${OUTCOME_STYLE[outcome]}`}
    >
      {t(`ui-arena-outcome-${outcome}`)}
    </span>
  );
}

export function Notice({ tone, children }: { tone: 'warn' | 'info'; children: ReactNode }) {
  const style =
    tone === 'warn' ? 'border-warn-line bg-warn-bg text-fg' : 'border-line bg-surface-2 text-fg';
  return (
    <p
      role={tone === 'warn' ? 'alert' : undefined}
      className={`rounded-lg border p-3 text-sm ${style}`}
    >
      {children}
    </p>
  );
}

/** QR code drawn as one SVG path from uqr's module matrix (no HTML strings). */
export function Qr({ value, label }: { value: string; label: string }) {
  const { size, data } = encode(value, { ecc: 'M', border: 2 });
  let d = '';
  data.forEach((row, y) => {
    row.forEach((on, x) => {
      if (on) d += `M${x} ${y}h1v1h-1z`;
    });
  });
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="aspect-square w-full rounded-lg bg-white fill-black p-1"
    >
      <path d={d} />
    </svg>
  );
}

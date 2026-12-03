// The arena scores with the engine pinned in ../engine (README.md there; phase-6.md §6.11).
// Fails when a pinned file no longer matches SHA256SUMS, so a rebuild cannot slip in.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'engine');
const lines = readFileSync(join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n');
let bad = 0;
for (const line of lines) {
  const [want, name] = line.split(/\s+\*?/);
  const got = createHash('sha256')
    .update(readFileSync(join(dir, name)))
    .digest('hex');
  if (got !== want) {
    console.error(`engine/${name}: sha256 ${got}, SHA256SUMS says ${want}`);
    bad++;
  }
}
if (bad) process.exit(1);
console.log(`pinned engine ok (${lines.length} files)`);

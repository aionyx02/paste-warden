// Copies the engine's WebAssembly next to the Worker source. Wrangler's bundler only applies its
// `.wasm` module rule inside the project, not to a file resolved through the workspace package
// (../../packages/core-js), so the Worker imports this copy (gitignored) instead.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const from = createRequire(import.meta.url).resolve('@paste-warden/core/wasm');
const to = join(here, '..', 'src', 'generated', 'engine.wasm');
mkdirSync(dirname(to), { recursive: true });
copyFileSync(from, to);
console.log(`copied ${from} -> src/generated/engine.wasm`);

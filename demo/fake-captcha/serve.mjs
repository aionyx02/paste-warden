// Serves the target page on this machine only (docs/plan/phase-6.md §6.3): bound to 127.0.0.1,
// so nobody else on the venue network can open it, and only the files below are served.
//   pnpm --filter demo-fake-captcha serve        → http://127.0.0.1:4321/
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const PUBLIC = new URL('./public/', import.meta.url);
const FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/commands.js', ['commands.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);
export const HOST = '127.0.0.1';
export const DEFAULT_PORT = 4321;

/** Starts the server; port 0 picks a free one. Resolves with the listening server. */
export function start(port = DEFAULT_PORT) {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const file = req.method === 'GET' || req.method === 'HEAD' ? FILES.get(path) : undefined;
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
      return;
    }
    const body = await readFile(new URL(file[0], PUBLIC));
    res
      .writeHead(200, {
        'content-type': file[1],
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      })
      .end(req.method === 'HEAD' ? undefined : body);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => resolve(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  const server = await start(port);
  const { port: actual } = /** @type {import('node:net').AddressInfo} */ (server.address());
  console.log(
    `PasteWarden demo target: http://${HOST}:${actual}/  (this machine only; Ctrl+C to stop)`,
  );
}

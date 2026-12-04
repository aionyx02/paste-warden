// node --test: the local server binds to 127.0.0.1 and serves only the page's own files.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start } from '../serve.mjs';

let server;
let base;
before(async () => {
  server = await start(0);
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  base = `http://127.0.0.1:${port}`;
});
after(() => server.close());

test('serves the page and its scripts with the right types', async () => {
  for (const [path, type] of [
    ['/', 'text/html'],
    ['/app.js', 'text/javascript'],
    ['/commands.js', 'text/javascript'],
    ['/style.css', 'text/css'],
  ]) {
    const r = await fetch(base + path);
    assert.equal(r.status, 200, path);
    assert.match(r.headers.get('content-type') ?? '', new RegExp(type));
  }
});

test('serves nothing else', async () => {
  for (const path of [
    '/package.json',
    '/_headers',
    '/serve.mjs',
    '/../package.json',
    '/%2e%2e/serve.mjs',
    '/x',
  ]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 404);
});

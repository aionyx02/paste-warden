// node --test: the target page's commands are real ClickFix shapes that the engine blocks, and
// harmless (they only reach example.invalid). Requires the engine build (`pnpm --filter
// @paste-warden/core build`).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as core from '@paste-warden/core';
import { commandFor, isLocal, PLATFORMS } from '../public/commands.js';

await core.init({ backend: 'wasm' });

describe('commands', () => {
  for (const platform of PLATFORMS) {
    test(`${platform}: the engine quarantines it as malicious`, () => {
      const report = core.analyze(commandFor(platform), { locale: 'en' });
      assert.equal(report.action, 'quarantine');
      assert.equal(report.command.level, 'malicious');
    });

    test(`${platform}: every URL is on example.invalid`, () => {
      const urls = commandFor(platform).match(/https?:\/\/[^\s'")]+/g) ?? [];
      assert.ok(urls.length > 0);
      for (const url of urls) assert.equal(new URL(url).hostname, 'example.invalid');
    });
  }

  test('only loopback hosts may write the clipboard', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) assert.equal(isLocal(host), true);
    for (const host of [
      'pastewarden.ntust.org',
      'localhost.example.invalid',
      '127.0.0.2',
      '192.168.0.10',
      '',
    ]) {
      assert.equal(isLocal(host), false, host);
    }
  });
});

// node --test: the target page's commands are real ClickFix shapes that the engine blocks, and
// harmless (they only reach example.invalid). Requires the engine build (`pnpm --filter
// @paste-warden/core build`).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as core from '@paste-warden/core';
import {
  commandFor,
  HOSTED_HOST,
  isLocal,
  mayWriteClipboard,
  PLATFORMS,
} from '../public/commands.js';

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

  test('only loopback hosts are local', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) assert.equal(isLocal(host), true);
    for (const host of [
      HOSTED_HOST,
      'pastewarden.ntust.org',
      'localhost.example.invalid',
      '127.0.0.2',
      '192.168.0.10',
      '',
    ]) {
      assert.equal(isLocal(host), false, host);
    }
  });

  test('the hosted copy is its own Cloudflare Pages project', () => {
    assert.equal(HOSTED_HOST, 'paste-warden-demo-target.pages.dev');
  });

  test('only loopback hosts and the one hosted copy may write the clipboard', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]', HOSTED_HOST]) {
      assert.equal(mayWriteClipboard(host), true, host);
    }
    for (const host of [
      // Preview deployments, look-alikes and other copies of the page.
      `abc123.${HOSTED_HOST}`,
      `${HOSTED_HOST}.example.invalid`,
      'paste-warden-demo-target.pages.dev.',
      'PASTE-WARDEN-DEMO-TARGET.PAGES.DEV.example.invalid',
      'paste-warden-demo-target-x.pages.dev',
      'pages.dev',
      'aionyx02.github.io',
      'pastewarden.ntust.org',
      'demo.example.invalid',
      'localhost.example.invalid',
      '127.0.0.2',
      '192.168.0.10',
      '',
    ]) {
      assert.equal(mayWriteClipboard(host), false, host);
    }
  });
});

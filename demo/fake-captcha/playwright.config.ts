import { defineConfig, devices } from '@playwright/test';

// Browser tests for the target page (docs/plan/phase-6.md §6.3, §6.7). They never touch the
// system clipboard: `navigator.clipboard.writeText` is replaced before the page loads and only
// records what it was given.
export const PORT = 4322;
// A name that is not this machine's: the browser resolves it to the local server, so the page
// loads normally but `location.hostname` is not a loopback host.
export const REMOTE_HOST = 'demo.example.invalid';
// The one hosted copy (public/commands.js HOSTED_HOST) is on .dev, which browsers only reach over
// HTTPS (HSTS preload), so the resolver trick above does not work: e2e/hosted.spec.ts intercepts
// https://paste-warden-demo-target.pages.dev/ and answers from the local server instead.
export const HOSTED_HOST = 'paste-warden-demo-target.pages.dev';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  webServer: {
    command: 'node serve.mjs',
    env: { PORT: String(PORT) },
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'local',
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${PORT}/` },
      testMatch: /local\.spec\.ts/,
    },
    {
      name: 'remote',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://${REMOTE_HOST}:${PORT}/`,
        launchOptions: { args: [`--host-resolver-rules=MAP ${REMOTE_HOST} 127.0.0.1`] },
      },
      testMatch: /remote\.spec\.ts/,
    },
    {
      name: 'hosted',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `https://${HOSTED_HOST}/`,
      },
      testMatch: /hosted\.spec\.ts/,
    },
  ],
});

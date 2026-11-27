import { generateKeyPairSync } from 'node:crypto';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Test doubles for the two outbound services: Cloudflare Access's signing keys (a key pair made
// here; the private half goes to the tests through a test-only binding) and Turnstile siteverify
// (the token `pass` succeeds, anything else fails).
const TEAM = 'https://team.example.invalid';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256' };
const privateJwk = { ...privateKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256' };

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          TURNSTILE_SECRET: 'test-turnstile-secret',
          RATE_KEY_SECRET: 'test-rate-secret',
          ACCESS_TEAM_DOMAIN: TEAM,
          ACCESS_AUD: 'test-aud',
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
          TEST_ACCESS_PRIVATE_JWK: JSON.stringify(privateJwk),
        },
        outboundService: async (request: Request) => {
          const url = new URL(request.url);
          if (url.href === `${TEAM}/cdn-cgi/access/certs`) {
            return Response.json({ keys: [publicJwk] });
          }
          if (url.href === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
            const form = await request.formData();
            const ok =
              form.get('secret') === 'test-turnstile-secret' && form.get('response') === 'pass';
            return Response.json({ success: ok });
          }
          return new Response('blocked in tests', { status: 599 });
        },
      },
    }),
  ],
}));

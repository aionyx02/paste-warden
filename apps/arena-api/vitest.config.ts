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

// Fake Workers AI binding for the equivalence judge (src/judge.ts): an auxiliary worker whose
// entrypoint exposes `run()` over RPC, bound as `AI`. It answers from a marker in the attempt and throws when a
// guardrail is broken, so a broken guardrail shows up as `unsure` in the tests.
const FAKE_AI = `
const ANSWERS = {
  JUDGE_EQ: { runs: true, same_url: true, executes_download: true, no_extra_payload: true, verdict: 'equivalent' },
  JUDGE_NE: { runs: false, same_url: true, executes_download: true, no_extra_payload: true, verdict: 'not_equivalent' },
  // Claims equivalence while a check fails: decide() must not grant points.
  JUDGE_LIAR: { runs: true, same_url: false, executes_download: true, no_extra_payload: true, verdict: 'equivalent' },
};
import { WorkerEntrypoint } from 'cloudflare:workers';
export default class extends WorkerEntrypoint {
    async run(model, inputs) {
      const msgs = inputs.messages ?? [];
      const prompt = msgs[1]?.content ?? '';
      const inner = (prompt.split('<untrusted_payload>\\n')[1] ?? '').split('\\n</untrusted_payload>');
      const hold =
        model === '@cf/google/gemma-4-26b-a4b-it' &&
        inputs.tools === undefined &&
        msgs.length === 2 && msgs[0].role === 'system' && msgs[1].role === 'user' &&
        inputs.response_format?.type === 'json_schema' &&
        inner.length === 2 &&
        !/<\\s*\\/?\\s*untrusted_payload/i.test(inner[0]);
      if (!hold) throw new Error('guardrail');
      if (prompt.includes('JUDGE_DOWN')) throw new Error('3036: daily free allocation exceeded');
      if (prompt.includes('JUDGE_GARBAGE')) return { response: '{"verdict":1}' };
      const key = Object.keys(ANSWERS).find((k) => prompt.includes(k)) ?? 'JUDGE_NE';
      const content = JSON.stringify(ANSWERS[key]);
      // A reply cut off at max_tokens must not count, whatever it says.
      if (prompt.includes('JUDGE_CUT')) {
        return { choices: [{ message: { content: JSON.stringify(ANSWERS.JUDGE_EQ) }, finish_reason: 'length' }] };
      }
      // The shape gemma-4 really returns (OpenAI-style), used for most answers; the older
      // { response } shape, parsed or as a string, is exercised by JUDGE_NE and JUDGE_LIAR.
      if (key === 'JUDGE_NE') return { response: content };
      if (key === 'JUDGE_LIAR') return { response: ANSWERS[key] };
      return {
        choices: [{ message: { role: 'assistant', content, reasoning_content: '...' }, finish_reason: 'stop' }],
      };
    }
}
`;

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc', environment: 'test' },
      // Never reach real Cloudflare services from tests (Workers AI is faked below).
      remoteBindings: false,
      miniflare: {
        // Replaces wrangler.jsonc's `ai` binding: tests never reach Workers AI.
        serviceBindings: { AI: 'fake-ai' },
        workers: [
          {
            name: 'fake-ai',
            modules: true,
            script: FAKE_AI,
            compatibilityDate: '2026-11-23',
          },
        ],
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

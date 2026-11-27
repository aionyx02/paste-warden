// Cloudflare Turnstile server-side check (§6.2.5). There is no binding for siteverify, so this is
// one outbound request per submission.

export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | null,
): Promise<boolean> {
  if (!secret || !token || token.length > 2048) return false;
  const form = new FormData();
  form.set('secret', secret);
  form.set('response', token);
  if (remoteIp) form.set('remoteip', remoteIp);
  try {
    const r = await fetch(SITEVERIFY, { method: 'POST', body: form });
    if (!r.ok) return false;
    const body = (await r.json()) as { success?: unknown };
    return body.success === true;
  } catch {
    return false;
  }
}

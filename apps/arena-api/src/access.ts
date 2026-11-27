// Cloudflare Access check for /admin (§6.2.5). Access sits in front of the route; the Worker still
// verifies the signed assertion itself, so a request that reaches the Worker another way (a
// misconfigured route, workers.dev) is refused. Fails closed when Access is not configured.

const encoder = new TextEncoder();

interface Jwk extends JsonWebKey {
  kid?: string;
}

let cachedKeys: { team: string; at: number; keys: Jwk[] } | undefined;
const KEY_CACHE_MS = 10 * 60_000;

function b64urlBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function b64urlJson(s: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(b64urlBytes(s))) as Record<string, unknown>;
}

async function keys(team: string, now: number): Promise<Jwk[]> {
  if (cachedKeys && cachedKeys.team === team && now - cachedKeys.at < KEY_CACHE_MS) {
    return cachedKeys.keys;
  }
  const r = await fetch(`${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('access-certs');
  const body = (await r.json()) as { keys?: Jwk[] };
  cachedKeys = { team, at: now, keys: body.keys ?? [] };
  return cachedKeys.keys;
}

/** The verified email, or null. `team` is `https://<team>.cloudflareaccess.com`. */
export async function verifyAccess(
  request: Request,
  team: string,
  aud: string,
  now: number,
): Promise<string | null> {
  if (!team.startsWith('https://') || !aud) return null;
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts as [string, string, string];
  try {
    const header = b64urlJson(h);
    const payload = b64urlJson(p);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
    const jwk = (await keys(team, now)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64urlBytes(sig),
      encoder.encode(`${h}.${p}`),
    );
    if (!ok) return null;
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(aud)) return null;
    if (payload.iss !== team) return null;
    const seconds = now / 1000;
    if (typeof payload.exp !== 'number' || payload.exp < seconds) return null;
    if (typeof payload.nbf === 'number' && payload.nbf > seconds + 60) return null;
    return typeof payload.email === 'string' ? payload.email : null;
  } catch {
    return null;
  }
}

/** Tests only: forget the cached signing keys. */
export function resetAccessKeys(): void {
  cachedKeys = undefined;
}

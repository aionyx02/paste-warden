// Response helpers. Every error carries a stable `error` id only: never echo the submission.

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
}

export function errorResponse(err: HttpError): Response {
  return json({ error: err.code }, err.status);
}

/**
 * Reads at most `max` bytes of the body as UTF-8, streaming, so an oversized or endless body
 * never sits in memory. Refuses before reading when Content-Length already says too big.
 */
export async function readBounded(request: Request, max: number): Promise<string> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > max) throw new HttpError(413, 'too-large');
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new HttpError(413, 'too-large');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(all);
  } catch {
    throw new HttpError(400, 'bad-encoding');
  }
}

export async function readJson(request: Request, max: number): Promise<Record<string, unknown>> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'json-only');
  let value: unknown;
  try {
    value = JSON.parse(await readBounded(request, max));
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'bad-json');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpError(400, 'bad-json');
  }
  return value as Record<string, unknown>;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** CORS for the arena page only (the API and page live on the same site in production). */
export function corsHeaders(request: Request, allowed: string): Record<string, string> {
  const origin = request.headers.get('origin');
  if (!origin || origin !== allowed) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '600',
    vary: 'origin',
  };
}

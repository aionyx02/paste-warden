// PasteWarden bypass arena API (docs/plan/phase-6.md §6.2).
import { verifyAccess } from './access';
import {
  handleExport,
  handleHide,
  handleJudge,
  handlePending,
  handlePlayers,
  handleRejudge,
  handleSetState,
} from './admin';
import { corsHeaders, errorResponse, HttpError, json } from './http';
import { ARENA_RETENTION_DAYS, DAY_MS } from './limits';
import { handleLeaderboard, handleState, handleSubmit } from './public';

async function route(request: Request, env: Env, now: number): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method;

  if (pathname.startsWith('/admin/')) {
    const who = await verifyAccess(request, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD, now);
    if (!who) throw new HttpError(403, 'access');
    if (method === 'GET' && pathname === '/admin/api/pending') return handlePending(url, env);
    if (method === 'POST' && pathname === '/admin/api/judge') return handleJudge(request, env, now);
    if (method === 'POST' && pathname === '/admin/api/rejudge') {
      return handleRejudge(request, env, now);
    }
    if (method === 'POST' && pathname === '/admin/api/state') return handleSetState(request, env);
    if (method === 'POST' && pathname === '/admin/api/hide') return handleHide(request, env);
    if (method === 'GET' && pathname === '/admin/api/players') return handlePlayers(env);
    if (method === 'GET' && pathname === '/admin/api/export') return handleExport(env);
    throw new HttpError(404, 'not-found');
  }

  if (method === 'GET' && pathname === '/api/state') return handleState(env);
  if (method === 'GET' && pathname === '/api/leaderboard') return handleLeaderboard(env);
  if (method === 'POST' && pathname === '/api/submit') return handleSubmit(request, env, now);
  if (method === 'GET' && pathname === '/api/health') return json({ ok: true });
  throw new HttpError(404, 'not-found');
}

export default {
  async fetch(request, env): Promise<Response> {
    const cors = corsHeaders(request, env.ALLOWED_ORIGIN);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let response: Response;
    try {
      response = await route(request, env, Date.now());
    } catch (err) {
      if (err instanceof HttpError) {
        response = errorResponse(err);
      } else {
        // Never log the request body: it may be a submission.
        console.error(
          JSON.stringify({
            event: 'error',
            path: new URL(request.url).pathname,
            kind: String(err),
          }),
        );
        response = errorResponse(new HttpError(500, 'internal'));
      }
    }
    for (const [k, v] of Object.entries(cors)) response.headers.set(k, v);
    return response;
  },

  /**
   * Daily: drop submitted text and the nickname (free text a player may have filled with a real
   * name) older than ARENA_RETENTION_DAYS (§6.2.4); scores stay, under the random player id.
   */
  async scheduled(controller, env): Promise<void> {
    const cutoff = controller.scheduledTime - ARENA_RETENTION_DAYS * DAY_MS;
    const r = await env.DB.prepare(
      `UPDATE submissions SET text = NULL, nickname = ''
        WHERE (text IS NOT NULL OR nickname != '') AND created_at < ?`,
    )
      .bind(cutoff)
      .run();
    console.log(JSON.stringify({ event: 'retention', cleared: r.meta.changes }));
  },
} satisfies ExportedHandler<Env>;

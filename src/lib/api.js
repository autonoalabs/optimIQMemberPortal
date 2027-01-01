import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from './auth/session.js';
import { getPermMap, can } from './rbac.js';
import { q } from './db.js';
import { timingSafeEqual } from 'node:crypto';

export const corsOrigins = () => (process.env.CTA_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
export function withCors(res, origin) {
  res.headers.set('Access-Control-Allow-Origin', origin);
  res.headers.set('Vary', 'Origin');
  res.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');
  return res;
}

// Server-to-server key check against CTA_API_KEYS (comma-separated, allows rotation). Fails closed when unset.
function validApiKey(req) {
  const given = Buffer.from(req.headers.get('x-api-key') || '');
  return (process.env.CTA_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean).some((k) => {
    const b = Buffer.from(k);
    return b.length === given.length && timingSafeEqual(b, given);
  });
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Wraps an API handler: CSRF origin check, session, DB-driven RBAC, zod validation, safe errors.
export function route({ page = null, mode = 'read', schema = null, publicRoute = false, crossOrigin = false, apiKey = false }, handler) {
  return async (req, ctx) => {
    const reqOrigin = req.headers.get('origin');
    const allowed = crossOrigin && reqOrigin && corsOrigins().includes(reqOrigin);
    const fail = (body, status) => { const r = NextResponse.json(body, { status }); return allowed ? withCors(r, reqOrigin) : r; };
    try {
      if (apiKey && req.method !== 'OPTIONS' && !validApiKey(req)) throw new HttpError(401, 'Invalid or missing API key');
      if (!apiKey && !['GET', 'HEAD'].includes(req.method) && !allowed) {
        const host = req.headers.get('host');
        let originHost;
        try { originHost = new URL(reqOrigin || '').host; } catch { originHost = ''; }
        if (!reqOrigin || originHost !== host) throw new HttpError(403, 'Bad origin');
      }
      let user = null;
      let perms = {};
      if (!publicRoute) {
        user = await getSessionUser();
        if (!user) throw new HttpError(401, 'Not signed in');
        if (user.must_change_password && new URL(req.url).pathname !== '/api/auth/change-password') {
          throw new HttpError(403, 'Change your temporary password to continue.');
        }
        perms = await getPermMap(user);
        if (page && !can(perms, page, mode)) throw new HttpError(403, 'Forbidden');
      }
      let body;
      if (schema) {
        const parsed = schema.safeParse(await req.json().catch(() => null));
        if (!parsed.success) throw new HttpError(400, 'Invalid input');
        body = parsed.data;
      }
      const params = ctx?.params ? await ctx.params : {};
      const out = await handler({ req, user, perms, body, params });
      const res = out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
      return allowed ? withCors(res, reqOrigin) : res;
    } catch (e) {
      if (e instanceof HttpError) return fail({ error: e.message }, e.status);
      if (e instanceof z.ZodError) return fail({ error: 'Invalid input' }, 400);
      console.error('API error', e);
      return fail({ error: 'Something went wrong' }, 500);
    }
  };
}

export { z };

const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d{1,5})?$/i;
const SAFE_HOST_RE = /^[a-z0-9.\-:\[\]]+$/i;

function firstHeaderValue(value) {
  if (!value) return '';
  return String(value).split(',')[0].trim();
}

function safeHost(value) {
  const host = firstHeaderValue(value).toLowerCase();
  if (!host || host.length > 255 || !SAFE_HOST_RE.test(host)) return '';
  return host;
}

function safeProto(value, fallback) {
  const proto = firstHeaderValue(value).toLowerCase();
  if (proto === 'https' || proto === 'http') return proto;
  return fallback;
}

function parseOrigin(raw) {
  if (!raw) return null;
  try {
    const parsed = new URL(String(raw).trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Resolves the external public origin for redirects when Next.js runs in
 * standalone mode behind a reverse proxy (where `req.url` can be http://localhost:3001).
 *
 * Priority:
 *  1. Non-local `APP_BASE_URL` (trusted deployment config — avoids Host header spoofing)
 *  2. Non-local `X-Forwarded-Host` / `Host` (covers cases where `APP_BASE_URL` was left unset or localhost)
 *  3. Configured `APP_BASE_URL` (local dev)
 *  4. `req.url` origin
 */
export function getPublicOrigin(req) {
  const appEnv = String(process.env.APP_ENV || '').trim().toLowerCase();
  const isLocalEnv = appEnv === 'local';
  const configured = parseOrigin(process.env.APP_BASE_URL);

  if (configured && !LOCAL_HOST_RE.test(configured.host)) {
    return configured.origin;
  }

  const forwardedHost = safeHost(req?.headers?.get('x-forwarded-host'));
  const directHost = safeHost(req?.headers?.get('host'));
  const requestHost =
    (forwardedHost && !LOCAL_HOST_RE.test(forwardedHost) ? forwardedHost : '') ||
    (directHost && !LOCAL_HOST_RE.test(directHost) ? directHost : '');

  if (requestHost) {
    const proto = safeProto(
      req?.headers?.get('x-forwarded-proto'),
      isLocalEnv ? 'http' : 'https'
    );
    return `${proto}://${requestHost}`;
  }

  if (configured) {
    return configured.origin;
  }

  return new URL(req.url).origin;
}

/**
 * Builds an absolute redirect URL pinned to the public portal origin and restricted
 * to relative single-slash paths to prevent open redirects.
 */
export function redirectUrl(req, targetPath) {
  const raw = typeof targetPath === 'string' ? targetPath : '/home';
  const safePath = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/home';
  return new URL(safePath, getPublicOrigin(req));
}

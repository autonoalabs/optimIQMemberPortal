import { NextResponse } from 'next/server';
import { verifyAccess, ACCESS_COOKIE, REFRESH_COOKIE } from './lib/auth/tokens.js';
import { redirectUrl } from './lib/auth/origin.js';

const PUBLIC = ['/login', '/forgot-password', '/reset-password', '/robots.txt', '/sitemap.xml', '/api/auth/login', '/api/auth/refresh', '/api/auth/logout', '/api/auth/password-reset/request', '/api/auth/password-reset/complete', '/api/public/register', '/api/public/interest', '/api/health'];

function csp(nonce) {
  const dev = process.env.NODE_ENV !== 'production';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export async function middleware(req) {
  const { pathname, search } = req.nextUrl;
  const nonce = btoa(crypto.randomUUID());
  const policy = csp(nonce);

  const finish = (res) => {
    res.headers.set('Content-Security-Policy', policy);
    res.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    return res;
  };

  const isApi = pathname.startsWith('/api/');
  const open = PUBLIC.includes(pathname);

  if (pathname === '/') {
    if (open) return finish(NextResponse.next());
    const at = req.cookies.get(ACCESS_COOKIE)?.value;
    const claims = at && (await verifyAccess(at));
    return finish(NextResponse.redirect(new URL(claims ? '/home' : '/login', req.url)));
  }

  if (!open) {
    const at = req.cookies.get(ACCESS_COOKIE)?.value;
    const claims = at && (await verifyAccess(at));
    if (!claims) {
      if (isApi) return finish(NextResponse.json({ error: 'Not signed in' }, { status: 401 }));
      if (req.cookies.get(REFRESH_COOKIE)?.value) {
        const u = redirectUrl(req, '/api/auth/refresh');
        u.searchParams.set('next', pathname + search);
        return finish(NextResponse.redirect(u));
      }
      return finish(NextResponse.redirect(redirectUrl(req, '/login')));
    }
    if (claims.mustChangePassword && !['/change-password', '/api/auth/change-password', '/api/auth/logout'].includes(pathname)) {
      if (isApi) return finish(NextResponse.json({ error: 'Change your temporary password to continue.' }, { status: 403 }));
      return finish(NextResponse.redirect(redirectUrl(req, '/change-password')));
    }
  }

  const reqHeaders = new Headers(req.headers);
  reqHeaders.set('x-nonce', nonce);
  reqHeaders.set('Content-Security-Policy', policy);
  return finish(NextResponse.next({ request: { headers: reqHeaders } }));
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|mark.png|logo.png).*)'],
};

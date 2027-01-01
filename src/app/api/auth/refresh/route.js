import { NextResponse } from 'next/server';
import { rotateSession, endSession } from '@/lib/auth/session.js';
import { homeFor } from '@/lib/rbac.js';
import { redirectUrl } from '@/lib/auth/origin.js';

// GET is used by the auth guard to silently renew an expired access token, then bounce back.
export async function GET(req) {
  const next = req.nextUrl.searchParams.get('next') || '/home';
  const safe = next.startsWith('/') && !next.startsWith('//') ? next : '/home';
  const user = await rotateSession();
  if (!user) {
    await endSession();
    return NextResponse.redirect(redirectUrl(req, '/login'));
  }
  return NextResponse.redirect(redirectUrl(req, safe));
}

export async function POST(req) {
  const origin = req.headers.get('origin');
  if (!origin || new URL(origin).host !== req.headers.get('host')) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const user = await rotateSession();
  if (!user) {
    await endSession();
    return NextResponse.json({ error: 'Session expired' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, redirect: await homeFor(user) });
}

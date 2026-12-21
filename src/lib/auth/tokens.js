import { SignJWT, jwtVerify } from 'jose';

export const ACCESS_COOKIE = 'oiq_at';
export const REFRESH_COOKIE = 'oiq_rt';
export const ACCESS_TTL = 15 * 60;
export const REFRESH_TTL = 7 * 24 * 60 * 60;

const key = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET must be set (32+ chars)');
  return new TextEncoder().encode(s);
};

export async function signAccess(user) {
  return new SignJWT({ type: user.user_type, mustChangePassword: !!user.must_change_password })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuer('optimiq-consultus')
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL}s`)
    .sign(key());
}

export async function verifyAccess(token) {
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: 'optimiq-consultus', algorithms: ['HS256'] });
    return { id: Number(payload.sub), type: payload.type, mustChangePassword: payload.mustChangePassword === true };
  } catch {
    return null;
  }
}

export const cookieOpts = (maxAge) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge,
});

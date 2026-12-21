const B = 'http://localhost:3100';
const pwd = process.env.SEED_ADMIN_PASSWORD;
const H = { 'Content-Type': 'application/json', Origin: B };
class Jar { c = {}; set(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(';'); const i = kv.indexOf('='); this.c[kv.slice(0, i)] = kv.slice(i + 1); } } get h() { return Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join('; '); } }
async function call(j, path, o = {}) {
  const res = await fetch(B + path, { redirect: 'manual', ...o, headers: { ...(o.headers || {}), Cookie: j.h } });
  j.set(res); return res;
}
const ok = (n, c, x = '') => console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`);

let r = await fetch(B + '/', { redirect: 'manual' });
ok('/ unauth redirect', [307, 308].includes(r.status), r.headers.get('location'));
r = await fetch(B + '/admin', { redirect: 'manual' });
ok('/admin guarded', r.headers.get('location')?.includes('/login'), r.headers.get('location'));
r = await fetch(B + '/api/admin/users', { method: 'POST', headers: H, body: '{}' });
ok('api 401', r.status === 401, r.status);
ok('security headers', !!r.headers.get('x-frame-options') && !!r.headers.get('content-security-policy'));

for (const [email, type, expect] of [
  ['consultant@demo.local', 'consultant', '/consultant/terms'],
  ['firm@demo.local', 'firm', '/firm/terms'],
  ['client@demo.local', 'client', '/client/terms'],
  ['admin@optimiq.local', 'staff', '/admin'],
]) {
  const j = new Jar();
  let res = await fetch(B + '/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ email, password: pwd, audience: type }) });
  j.set(res);
  ok(`login ${email}`, res.ok, res.status);
  res = await call(j, '/home');
  ok(`  home -> ${expect}`, res.headers.get('location')?.endsWith(expect), res.headers.get('location'));
  if (type === 'staff') {
    for (const p of ['/admin', '/admin/users', '/admin/submissions', '/admin/weightage', '/admin/ratings', '/admin/tiers', '/admin/composite', '/admin/pages', '/admin/terms']) {
      res = await call(j, p); ok(`  GET ${p}`, res.status === 200, res.status);
    }
    res = await call(j, '/consultant/ctq'); ok('  staff on consultant page', res.status !== 200, res.status);
    res = await call(j, '/api/admin/tiers', { method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: 'http://evil.com', Cookie: j.h }, body: '{}' });
    ok('  CSRF origin rejected', res.status === 403, res.status);
  } else {
    res = await call(j, '/admin'); ok('  non-staff blocked from /admin', res.status !== 200, `${res.status} ${res.headers.get('location')}`);
    const seg = type;
    res = await call(j, `/${seg}/terms`); ok(`  terms page`, res.status === 200, res.status);
    res = await call(j, '/api/auth/refresh', { method: 'POST', headers: { Origin: B } });
    ok('  refresh rotate', res.ok, res.status);
  }
}
let w = await fetch(B + '/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ email: 'consultant@demo.local', password: 'wrongpassword!', audience: 'consultant' }) });
ok('bad pwd rejected', w.status === 401, w.status);
w = await fetch(B + '/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ email: 'consultant@demo.local', password: pwd, audience: 'client' }) });
ok('wrong audience rejected', w.status >= 400, w.status);


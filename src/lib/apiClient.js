// Client-side fetch helper: sends JSON and transparently refreshes an expired access token once.
export async function api(path, { method = 'GET', body } = {}) {
  const run = () => fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let res = await run();
  if (res.status === 401) {
    const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    if (r.ok) res = await run();
    else { window.location.href = '/login'; throw new Error('Session expired'); }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { data });
  return data;
}

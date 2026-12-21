'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Loader from './Loader.js';

const MIN_MS = 450;

// Shows the loader on every internal link click and keeps it visible for a minimum time,
// so even instant navigations give visual feedback.
export default function NavigationLoader() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState({ inset: 0 });
  const startedAt = useRef(0);
  const timer = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      clearTimeout(timer.current);
      startedAt.current = Date.now();
      const m = document.querySelector('main');
      if (m) {
        const r = m.getBoundingClientRect();
        const top = Math.max(r.top, 0);
        setArea({ top, left: r.left, width: r.width, height: window.innerHeight - top, background: 'rgba(244,248,247,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
      } else {
        setArea({ inset: 0 });
      }
      setBusy(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    if (!busy) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - startedAt.current));
    timer.current = setTimeout(() => setBusy(false), wait);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  useEffect(() => {
    if (!busy) return undefined;
    const safety = setTimeout(() => setBusy(false), 15000);
    return () => clearTimeout(safety);
  }, [busy]);

  return busy ? <div style={{ position: 'fixed', zIndex: 9999, ...area }}><Loader label="Loading" overlay /></div> : null;
}

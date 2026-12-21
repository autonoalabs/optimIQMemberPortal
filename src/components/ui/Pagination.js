import Link from 'next/link';
import { PAGE_SIZE, pageLinks } from '@/lib/pagination.mjs';
import ui from './ui.module.css';

export default function Pagination({ basePath, filters, page, pages, total }) {
  const href = (n) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, String(value));
    params.set('page', String(n));
    return `${basePath}?${params}`;
  };
  return (
    <nav className={ui.bar} aria-label="Pagination">
      <span>{total ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total}` : '0 results'} · Page {page} of {pages}</span>
      {page > 1 && <Link className={ui.btnGhost} href={href(page - 1)}>Previous</Link>}
      {pageLinks(page, pages).map((n, index) => n === null
        ? <span key={`gap-${index}`} aria-hidden="true">…</span>
        : <Link key={n} className={n === page ? ui.btn : ui.btnGhost} href={href(n)} aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`}>{n}</Link>)}
      {page < pages && <Link className={ui.btnGhost} href={href(page + 1)}>Next</Link>}
      {pages > 1 && <form action={basePath} className={ui.bar}>
        {Object.entries(filters).filter(([, value]) => value).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <label>Go to page <input className={ui.input} type="number" name="page" min="1" max={pages} defaultValue={page} required style={{ width: 75 }} /></label>
        <button className={ui.btnGhost} type="submit">Go</button>
      </form>}
    </nav>
  );
}

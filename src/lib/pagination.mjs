export const PAGE_SIZE = 10;

export function pageLinks(page, pages) {
  const numbers = [...new Set([1, pages, page - 1, page, page + 1])]
    .filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return numbers.flatMap((n, i) => i && n - numbers[i - 1] > 1 ? [null, n] : [n]);
}

export function pageNumber(value) {
  const text = typeof value === 'string' ? value : '';
  if (!/^[1-9]\d{0,8}$/.test(text)) return 1;
  return Number(text);
}

export function pagination(value, total) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pageNumber(value), pages);
  return { page, pages, total, offset: (page - 1) * PAGE_SIZE };
}

export function searchPattern(value) {
  const text = typeof value === 'string' ? value.trim().slice(0, 100) : '';
  return { text, pattern: `%${text.replace(/[=%_]/g, '=$&')}%` };
}

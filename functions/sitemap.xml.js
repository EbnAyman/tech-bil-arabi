// Dynamic sitemap.
//
// Every URL here is a 200, not a redirect: Cloudflare Pages serves the static
// .html files through clean URLs (/about.html → 308 → /about), so the clean form
// is the canonical one. Live feed stories are listed under the same ?url= form
// the cards link to, and the shipped articles.json seeds are included even when
// the D1 table is empty.
import { ORIGIN, NAV } from './_shared/site.js';
import { safeHttpUrl } from './_shared/text.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function entry(loc, lastmod = '') {
  return `<url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ''}</url>`;
}

export async function onRequestGet({ request, env }) {
  const urls = new Map();
  const add = (loc, lastmod = '') => { if (loc && !urls.has(loc)) urls.set(loc, lastmod); };

  add(`${ORIGIN}/`, new Date().toISOString().slice(0, 10));
  for (const item of NAV) add(`${ORIGIN}${item.href}`);
  for (const page of ['/about', '/privacy', '/terms']) add(`${ORIGIN}${page}`);

  const own = [];
  if (env?.DB) {
    try {
      const { results } = await env.DB.prepare('SELECT id, date FROM articles ORDER BY date DESC LIMIT 200').all();
      for (const row of results || []) own.push(row);
    } catch (error) { console.warn('Sitemap DB read failed:', String(error?.message || error)); }
  }
  const seenIds = new Set(own.map(row => String(row.id)));
  if (env?.ASSETS) {
    try {
      const asset = await env.ASSETS.fetch(new URL('/articles.json', request.url));
      const seeded = await asset.json();
      for (const row of Array.isArray(seeded) ? seeded : []) if (row?.id && !seenIds.has(String(row.id))) { seenIds.add(String(row.id)); own.push(row); }
    } catch (error) { console.warn('Sitemap seed read failed:', String(error?.message || error)); }
  }
  for (const row of own) add(`${ORIGIN}/article.html?id=${encodeURIComponent(String(row.id))}`, String(row.date || '').slice(0, 10));

  try {
    const response = await fetch(new URL('/api/news', request.url), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    if (response.ok) {
      const data = await response.json();
      for (const story of Array.isArray(data.stories) ? data.stories : []) {
        const link = safeHttpUrl(story.url);
        if (link) add(`${ORIGIN}/article.html?url=${encodeURIComponent(link)}`, String(story.date || '').slice(0, 10));
      }
    }
  } catch (error) { console.warn('Sitemap live read failed:', String(error?.message || error)); }

  const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls].map(([loc, lastmod]) => entry(loc, lastmod)).join('')}</urlset>`;
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=1800' } });
}

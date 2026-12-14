// Server-rendered article page.
//
// Two kinds of story land here:
//  • own  — an article written in the admin area (D1) or shipped in
//           public/articles.json. It has a real body, so it is rendered as an
//           article with the editorial byline.
//  • live — a headline from a publisher feed. The feed only supplies a truncated
//           excerpt, so this page shows the publisher's headline, that excerpt
//           labelled as the publisher's own words, and a clear route to the full
//           coverage. Nothing machine-written is presented as his writing.
import { ORIGIN, CATS, headCommon, headerHTML, footerHTML, ogTags, esc } from './_shared/site.js';
import { proxyImage, safeHttpUrl } from './_shared/text.js';

const MAX_RELATED = 3;
const plain = value => String(value ?? '').replace(/\s+/g, ' ').trim();

function dateLabel(value) {
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  } catch { return ''; }
}

export function hrefFor(story) {
  if (story?.id) return `/article.html?id=${encodeURIComponent(story.id)}`;
  const url = safeHttpUrl(story?.url || story?.sourceUrl);
  return url ? `/article.html?url=${encodeURIComponent(url)}` : '';
}

function card(story) {
  const href = hrefFor(story);
  const image = proxyImage(story.imageProxy || story.image);
  const title = esc(plain(story.title));
  return `<article class="story-card"><a class="card-image${image ? '' : ' is-missing'}" href="${esc(href)}" data-img-holder>${image ? `<img src="${esc(image)}" alt="" loading="lazy" decoding="async">` : ''}<span class="card-category">${esc(CATS[story.category] || 'تقنية')}</span></a><div class="card-body"><div class="card-topline"><span>${esc(plain(story.source) || 'تك بالعربي')}</span><time>${esc(dateLabel(story.date))}</time></div><h3 class="card-title"><a href="${esc(href)}">${title}</a></h3><p class="card-summary">${esc(plain(story.summary).slice(0, 150))}</p><div class="card-footer"><span>${esc(plain(story.source) || 'المصدر')}</span><a href="${esc(href)}">اقرأ الموجز ←</a></div></div></article>`;
}

function relatedBlock(story, pool) {
  const others = pool.filter(item => item && item !== story && (item.title || '') !== (story.title || ''));
  const same = others.filter(item => item.category === story.category);
  const picked = [...same, ...others.filter(item => item.category !== story.category)].slice(0, MAX_RELATED);
  if (!picked.length) return '';
  const section = story.category && story.category !== 'all' ? `<a class="see-section" href="/section?category=${encodeURIComponent(story.category)}">كل ${esc(CATS[story.category] || 'الأخبار')} ←</a>` : '';
  return `<section class="related-stories"><div class="section-heading compact"><div><span class="section-overline">بعد هذا الخبر</span><h2>اقرأ أيضًا</h2></div>${section}</div><div class="story-grid related-grid">${picked.map(card).join('')}</div></section>`;
}

function liveArticle(story, pool) {
  const source = plain(story.source) || 'الناشر الأصلي';
  const target = safeHttpUrl(story.url || story.sourceUrl);
  const excerpt = plain(story.summary);
  const image = proxyImage(story.imageProxy || story.image);
  const date = dateLabel(story.date);
  const body = `<div class="article-category">${esc(CATS[story.category] || 'تقنية')}</div>
<h1>${esc(plain(story.title))}</h1>
<div class="article-byline"><span>من خلاصة <b>${esc(source)}</b></span>${date ? `<time>${esc(date)}</time>` : ''}</div>
<aside class="article-live-note" role="note"><b>هذا موجز آلي من خلاصة الناشر، ولم يكتبه محرر «تك بالعربي».</b><p>نعرض عنوان الخبر ومقتطفًا قصيرًا كما وصل من ${esc(source)}، مع رابط مباشر إلى التغطية الأصلية كاملة. النص التالي ليس تحريرًا من الموقع.</p></aside>
${image ? `<div class="article-hero-wrap" data-img-holder><img class="article-hero" src="${esc(image)}" alt="" fetchpriority="high" decoding="async"></div>` : ''}
${excerpt ? `<figure class="article-excerpt"><blockquote><p>${esc(excerpt)}</p></blockquote><figcaption>مقتطف من خلاصة ${esc(source)} — النص كما ورد لدى الناشر.</figcaption></figure>` : ''}
${target ? `<div class="source-cta"><div><b>التغطية الكاملة على ${esc(source)}</b><p>الخبر كاملًا، بالتفاصيل والسياق، من مصدره الأصلي.</p></div><a class="source-cta-button" href="${esc(target)}" target="_blank" rel="noopener noreferrer">افتح التغطية الكاملة ↗</a></div>` : ''}
${relatedBlock(story, pool)}`;
  return body;
}

function ownArticle(story, pool) {
  const image = proxyImage(story.imageProxy || story.image);
  const source = plain(story.source);
  const sourceUrl = safeHttpUrl(story.sourceUrl);
  const date = dateLabel(story.date);
  const summary = plain(story.summary);
  const paragraphs = String(story.body || summary || '').split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  return `<div class="article-category">${esc(CATS[story.category] || 'تقنية')}</div>
<h1>${esc(plain(story.title))}</h1>
${summary ? `<p class="article-deck">${esc(summary)}</p>` : ''}
<div class="article-byline"><span>تحرير: تك بالعربي</span>${source ? `<span>${esc(source)}${story.sourceAuthor ? ' · ' + esc(plain(story.sourceAuthor)) : ''}</span>` : ''}${date ? `<time>${esc(date)}</time>` : ''}</div>
${image ? `<div class="article-hero-wrap" data-img-holder><img class="article-hero" src="${esc(image)}" alt="${esc(plain(story.title))}" fetchpriority="high" decoding="async"></div>` : ''}
<div class="article-body">${paragraphs}<aside class="source-box"><b>المصدر الأصلي</b><span>${esc(source || 'مصدر الخبر')}</span>${sourceUrl ? `<a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">اقرأ التغطية الأصلية كاملة ↗</a>` : ''}</aside></div>
${relatedBlock(story, pool)}`;
}

export function shell({ title, description, canonical, image = `${ORIGIN}/og.png`, body, kind = 'website', publishedTime = '', robots = '' }) {
  const jsonLd = kind === 'article' ? `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: title,
    description,
    datePublished: publishedTime,
    dateModified: publishedTime,
    author: { '@type': 'Organization', name: 'تك بالعربي' },
    publisher: { '@type': 'NewsMediaOrganization', name: 'تك بالعربي', url: `${ORIGIN}/` },
    mainEntityOfPage: canonical,
    image: [image]
  }).replace(/</g, '\\u003c')}</script>` : '';
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>${headCommon()}<title>${esc(title)}</title><meta name="description" content="${esc(description)}">${robots}<link rel="canonical" href="${esc(canonical)}">${ogTags({ title, description, url: canonical, type: kind, image, publishedTime })}${jsonLd}</head>
<body>
${headerHTML({ active: '' })}
<main class="article-page page-width">
  <a href="/" class="article-back">← العودة إلى الصفحة الرئيسية</a>
  <article>${body}</article>
</main>
${footerHTML()}
<script src="/site.js?v=20261214-repair" defer></script>
</body>
</html>`;
}

function statePage({ title, message, status }) {
  return new Response(shell({
    title: `${title} — تك بالعربي`,
    description: message,
    canonical: `${ORIGIN}/article.html`,
    body: `<p class="article-category">تك بالعربي</p><h1>${esc(title)}</h1><p class="article-state">${esc(message)}</p><p><a class="article-back" href="/">← العودة إلى الصفحة الرئيسية</a></p>`,
    robots: '<meta name="robots" content="noindex">'
  }), { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

async function loadPool(request, env) {
  const own = [];
  if (env?.DB) {
    try {
      const { results } = await env.DB.prepare('SELECT id, category, date, title, summary, body, source, sourceAuthor, sourceUrl, image FROM articles ORDER BY date DESC LIMIT 100').all();
      for (const row of results || []) own.push({ ...row, kind: 'own' });
    } catch (error) { console.warn('Article DB read failed:', String(error?.message || error)); }
  }
  if (env?.ASSETS) {
    try {
      const asset = await env.ASSETS.fetch(new URL('/articles.json', request.url));
      const seeded = await asset.json();
      for (const row of Array.isArray(seeded) ? seeded : []) if (!own.some(item => item.id === row.id)) own.push({ ...row, kind: 'own' });
    } catch (error) { console.warn('Article seed read failed:', String(error?.message || error)); }
  }
  let live = [];
  try {
    const response = await fetch(new URL('/api/news', request.url), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    if (response.ok) {
      const data = await response.json();
      live = (Array.isArray(data.stories) ? data.stories : []).map(item => ({ ...item, kind: 'live' }));
    }
  } catch (error) { console.warn('Live story lookup failed:', String(error?.message || error)); }
  return { own, live, pool: [...own, ...live] };
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id') || '';
  const liveUrl = url.searchParams.get('url') || '';
  if (!id && !liveUrl) return statePage({ title: 'الخبر غير موجود', message: 'ارجع للرئيسية واختر خبرًا من الموجز.', status: 404 });

  let requested = null;
  if (liveUrl) {
    requested = safeHttpUrl(liveUrl);
    if (!requested) return statePage({ title: 'رابط غير صالح', message: 'رابط الخبر غير صالح. ارجع للرئيسية واختر خبرًا.', status: 400 });
  }

  const { own, live, pool } = await loadPool(request, env);
  let story = null;
  if (requested) {
    story = live.find(item => safeHttpUrl(item.url) === requested) || own.find(item => safeHttpUrl(item.sourceUrl) === requested) || null;
    if (story && !story.kind) story = { ...story, kind: 'live' };
  } else {
    story = own.find(item => String(item.id) === id) || live.find(item => String(item.id) === id) || null;
  }
  if (!story) return statePage({ title: 'الخبر غير متاح', message: 'الخبر لم يعد ضمن الأخبار المتاحة حاليًا. ارجع للرئيسية واختر خبرًا حديثًا.', status: 404 });

  const isOwn = story.kind === 'own';
  const canonical = `${ORIGIN}${hrefFor(story)}`;
  const description = plain(story.summary).slice(0, 200) || `خبر من ${plain(story.source) || 'مصدر تقني'} على تك بالعربي.`;
  const title = `${plain(story.title)} — تك بالعربي`;
  const image = proxyImage(story.imageProxy || story.image);
  const ogImage = image ? `${ORIGIN}${image}` : `${ORIGIN}/og.png`;
  const body = isOwn ? ownArticle(story, pool) : liveArticle(story, pool);

  return new Response(shell({
    title,
    description,
    canonical,
    image: ogImage,
    body,
    kind: isOwn ? 'article' : 'website',
    publishedTime: isOwn ? String(story.date || '') : '',
    robots: '<meta name="robots" content="max-image-preview:large">'
  }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=120' } });
}

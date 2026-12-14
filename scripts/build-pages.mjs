#!/usr/bin/env node
// Regenerates the shared chrome and the no-JavaScript fallback content in the
// static pages from one source: functions/_shared/site.js.
//
// The deployed files are already generated, so `npm run deploy` works as-is.
// Run `npm run build` after editing the header, the footer, the chat panel or
// the seed articles in public/articles.json.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { headCommon, headerHTML, footerHTML, chatHTML, ogTags, esc, CATS, ORIGIN } from '../functions/_shared/site.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const PAGES = ['index.html', 'section.html', 'article.html', 'about.html', 'privacy.html', 'terms.html', '404.html'];

function attrs(source) {
  const out = { flags: new Set() };
  const quoted = /([a-z][a-z-]*)="([^"]*)"/g;
  let match;
  while ((match = quoted.exec(source))) out[match[1]] = match[2];
  const bare = source.replace(quoted, ' ');
  bare.split(/\s+/).filter(Boolean).forEach(word => out.flags.add(word));
  return out;
}

function proxyImage(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\/media\//.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol)) return '';
    return `/api/image?u=${encodeURIComponent(url.href)}`;
  } catch { return ''; }
}

function dateLabel(value) {
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' }).format(date);
  } catch { return ''; }
}

function hrefFor(story) {
  if (story.id) return `/article.html?id=${encodeURIComponent(story.id)}`;
  try {
    const url = new URL(story.sourceUrl || story.url);
    return `/article.html?url=${encodeURIComponent(url.href)}`;
  } catch { return '/'; }
}

function card(story) {
  const href = hrefFor(story);
  const image = proxyImage(story.image || story.imageProxy);
  const title = esc(story.title);
  const source = esc(story.source || 'تك بالعربي');
  return `<article class="story-card"><a class="card-image${image ? '' : ' is-missing'}" href="${esc(href)}" data-img-holder aria-label="${title}">${image ? `<img src="${esc(image)}" alt="" loading="lazy" decoding="async">` : ''}<span class="card-category">${esc(CATS[story.category] || 'تقنية')}</span></a><div class="card-body"><div class="card-topline"><span>${source}</span><time>${esc(dateLabel(story.date))}</time></div><h3 class="card-title"><a href="${esc(href)}">${title}</a></h3><p class="card-summary">${esc(String(story.summary || '').slice(0, 180))}</p><div class="card-footer"><span>${source}</span><a href="${esc(href)}">اقرأ الموجز ←</a></div></div></article>`;
}

function lead(story) {
  const href = hrefFor(story);
  const image = proxyImage(story.image || story.imageProxy);
  const external = href.charAt(0) !== '/';
  return `<article class="lead-story" id="leadStory"><div class="lead-image${image ? '' : ' is-missing'}" id="leadImage" data-img-holder><img id="leadImageEl" alt=""${image ? ` src="${esc(image)}"` : ' hidden'} fetchpriority="high" decoding="async"><span class="lead-image-credit">${image ? `الصورة: ${esc(story.source || 'المصدر الأصلي')}` : 'لا تتوفر صورة لهذا الخبر'}</span></div><div class="lead-overlay"><div class="lead-meta"><span class="section-label" id="leadCategory">${esc(CATS[story.category] || 'تقنية')}</span><span class="meta-dot" aria-hidden="true">●</span><span id="leadDate">${esc(dateLabel(story.date))}</span></div><h1 id="leadTitle">${esc(story.title)}</h1><p id="leadSummary">${esc(story.summary || 'تابع الخبر والتفاصيل من مصدره الأصلي.')}</p><div class="lead-byline"><span>من إعداد محمد أيمن عبد التواب</span><a id="leadLink" href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>افتح الخبر <b aria-hidden="true">←</b></a></div><div class="carousel-controls"><button id="heroPrev" type="button" aria-label="الخبر السابق">→</button><span id="heroCounter">1 / ${Math.max(1, Math.min(6, story.heroTotal || 1))}</span><button id="heroNext" type="button" aria-label="الخبر التالي">←</button><button id="heroPause" class="hero-pause" type="button" aria-pressed="false" aria-label="إيقاف التبديل التلقائي">⏸</button><span class="carousel-live"><i aria-hidden="true"></i> <span id="heroStatus">يتجدد تلقائيًا</span></span></div></div></article>`;
}

function latestList(stories) {
  return stories.slice(1, 6).map((story, index) => {
    const href = hrefFor(story);
    const external = href.charAt(0) !== '/';
    return `<a class="latest-item" href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}><span class="latest-num">${String(index + 1).padStart(2, '0')}</span><span class="latest-copy"><small>${esc(CATS[story.category] || 'تقنية')} · ${esc(dateLabel(story.date))}</small><strong>${esc(story.title)}</strong></span></a>`;
  }).join('');
}

function renderPage(html, stories) {
  let out = html;
  out = out.replace(/<!--#head-->/g, () => headCommon());
  out = out.replace(/<!--#og([^>]*)-->/g, (_all, raw) => {
    const options = attrs(raw);
    return ogTags({
      title: options.title || 'تك بالعربي',
      description: options.description || '',
      url: options.url || `${ORIGIN}/`,
      type: options.type || 'website'
    });
  });
  out = out.replace(/<!--#header([^>]*)-->[\s\S]*?<!--\/#header-->/g, (_all, raw) => {
    const options = attrs(raw);
    return headerHTML({ search: options.flags.has('search'), chat: options.flags.has('chat'), active: options.active || '' });
  });
  out = out.replace(/<!--#footer-->[\s\S]*?<!--\/#footer-->/g, () => footerHTML());
  out = out.replace(/<!--#chat([^>]*)-->[\s\S]*?<!--\/#chat-->/g, (_all, raw) => {
    const options = attrs(raw);
    const suggestions = options.suggestions ? options.suggestions.split('|').map(item => item.trim()).filter(Boolean) : undefined;
    return chatHTML({ intro: options.intro, greeting: options.greeting, suggestions });
  });
  out = out.replace(/<!--#lead-->[\s\S]*?<!--\/#lead-->/g, () => {
    if (!stories.length) return '<article class="lead-story" id="leadStory"><div class="lead-image is-missing" id="leadImage" data-img-holder><img id="leadImageEl" alt="" hidden><span class="lead-image-credit">صورة الخبر</span></div><div class="lead-overlay"><div class="lead-meta"><span class="section-label" id="leadCategory">أبرز الأخبار</span><span class="meta-dot" aria-hidden="true">●</span><span id="leadDate">تحديث مستمر</span></div><h1 id="leadTitle">أخبار التكنولوجيا من مصر والمنطقة والعالم</h1><p id="leadSummary">الذكاء الاصطناعي والأجهزة والألعاب في مكان واحد.</p><div class="lead-byline"><span>من إعداد محمد أيمن عبد التواب</span><a id="leadLink" href="/section?category=all">افتح الخبر <b aria-hidden="true">←</b></a></div><div class="carousel-controls"><button id="heroPrev" type="button" aria-label="الخبر السابق">→</button><span id="heroCounter">1 / 1</span><button id="heroNext" type="button" aria-label="الخبر التالي">←</button><button id="heroPause" class="hero-pause" type="button" aria-pressed="false" aria-label="إيقاف التبديل التلقائي">⏸</button><span class="carousel-live"><i aria-hidden="true"></i> <span id="heroStatus">يتجدد تلقائيًا</span></span></div></div></article>';
    const first = { ...stories[0], heroTotal: Math.min(6, stories.length) };
    return lead(first);
  });
  out = out.replace(/<!--#latest-->[\s\S]*?<!--\/#latest-->/g, () => latestList(stories));
  out = out.replace(/<!--#grid-->[\s\S]*?<!--\/#grid-->/g, () => stories.slice(0, 6).map(card).join(''));
  if (/<!--#(head|og|header|footer|chat|lead|latest|grid)/.test(out)) throw new Error('unreplaced marker left in output');
  return out;
}

const seeded = JSON.parse(await readFile(join(publicDir, 'articles.json'), 'utf8'));
const stories = (Array.isArray(seeded) ? seeded : []).slice().sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

for (const page of PAGES) {
  const path = join(publicDir, page);
  const before = await readFile(path, 'utf8');
  const after = renderPage(before, stories);
  await writeFile(path, after, 'utf8');
  console.log(`${page}: ${before.length} → ${after.length} bytes`);
}
console.log(`Done. ${stories.length} seed stories prerendered into index.html.`);

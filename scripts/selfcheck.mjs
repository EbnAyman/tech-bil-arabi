#!/usr/bin/env node
// Local checks that do not need Cloudflare. Run with `npm run check`.
//
// What is covered: the pure text/URL helpers, the feed parser on a captured RSS
// sample, the article renderer and the sitemap with stubbed DB/ASSETS/fetch,
// the image proxy with a stubbed R2 bucket, and the generated HTML files.
//
// What is NOT covered here: real D1 queries, real R2 reads/writes, Workers AI
// streaming and the actual edge cache. Those need the deployed bindings.
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
let checks = 0;

function ok(label, condition, detail = '') {
  checks += 1;
  if (condition) return;
  failures += 1;
  console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
}
function group(name) { console.log(`\n${name}`); }

/* ---------- 1. syntax ---------- */
group('syntax');
const files = [
  'functions/api/news.js', 'functions/api/articles.js', 'functions/api/chat.js', 'functions/api/image.js',
  'functions/article.html.js', 'functions/sitemap.xml.js', 'functions/_shared/site.js', 'functions/_shared/text.js',
  'functions/admin/_middleware.js', 'functions/admin/api/articles.js', 'functions/admin/api/upload.js', 'functions/media/[key].js',
  'public/site.js', 'public/app.js', 'public/section.js', 'public/article.js', 'public/admin.js', 'public/admin/admin.js',
  'scripts/build-pages.mjs', 'scripts/selfcheck.mjs'
];
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', join(root, file)], { stdio: 'pipe' });
  } catch (error) {
    ok(`syntax ${file}`, false, String(error.stderr || error.message).split('\n').slice(0, 3).join(' '));
  }
}
console.log(`  ${files.length} files parsed`);

/* ---------- 2. text helpers ---------- */
const { cleanTitle, cleanSummary, sourceForHost, sourceMatchesHost, proxyImage } = await import('../functions/_shared/text.js');
group('feed text');
ok('strips " - الإندبندنت"', cleanTitle('شركة تطلق خدمة جديدة - الإندبندنت') === 'شركة تطلق خدمة جديدة', cleanTitle('شركة تطلق خدمة جديدة - الإندبندنت'));
ok('strips " | BBC News"', cleanTitle('عنوان الخبر | BBC News') === 'عنوان الخبر', cleanTitle('عنوان الخبر | BBC News'));
ok('keeps a dash inside the headline', cleanTitle('مراجعة هاتف — التجربة الكاملة') === 'مراجعة هاتف — التجربة الكاملة', cleanTitle('مراجعة هاتف — التجربة الكاملة'));
ok('host wins over a wrong declared source', sourceForHost('https://www.bbc.com/arabic/articles/x', 'الإندبندنت') === 'BBC News عربي');
ok('declared source kept when it matches the host', sourceMatchesHost('The Verge', 'https://www.theverge.com/x') === true);

const unlimit = 'هذا الموضوع هواوي تطلق جهاز MatePad Air Z اللوحي بشاشة PaperMatte بتردد 144 هرتز وبطارية ضخمة بسعة 10100 مللي أمبير ظهر على التقنية بلا حدود . بعد إطلاقه في الصين كشفت شركة هواوي أخيرا عن جهاز MatePad Air Z اللوحي خلال حدث إطلاق منتجاتها العالمي في إسطنبول بتركيا لينضم الجهاز الجديد إلى سلسلة MatePad Air وهو مصمم للإنتاجية والأعمال الإبدا';
const cleaned = cleanSummary(unlimit, { title: 'هواوي تطلق جهاز MatePad Air Z اللوحي' });
ok('drops the "هذا الموضوع … ظهر على" boilerplate', !cleaned.includes('هذا الموضوع') && !cleaned.includes('ظهر على'), cleaned.slice(0, 60));
ok('does not cut mid-word', !/[^\s.!?؟…،:]$/.test(cleaned) || cleaned.endsWith('…'), cleaned.slice(-24));
ok('keeps the real excerpt', cleaned.startsWith('بعد إطلاقه في الصين'), cleaned.slice(0, 40));
ok('proxyImage wraps a remote url', proxyImage('https://a.b/c.png') === '/api/image?u=https%3A%2F%2Fa.b%2Fc.png');
ok('proxyImage leaves R2 media alone', proxyImage('/media/abc-123.png') === '/media/abc-123.png');
ok('proxyImage is idempotent', proxyImage('/api/image?u=x') === '/api/image?u=x');
ok('proxyImage rejects javascript:', proxyImage('javascript:alert(1)') === '');

/* ---------- 3. feed parser ---------- */
const { parseFeed } = await import('../functions/api/news.js');
group('feed parser');
const rss = `<?xml version="1.0"?><rss><channel>
<item><title>عنوان عربي - الإندبندنت</title><link>https://www.bbc.com/arabic/articles/1</link><pubDate>Sun, 13 Dec 2026 18:00:20 +0000</pubDate><description><![CDATA[<img src="https://www.unlimit-tech.com/x.png"/>هذا الموضوع عنوان عربي ظهر على التقنية بلا حدود . نص المقتطف الحقيقي هنا.]]></description></item>
<item><title>خبر ثان</title><link>javascript:alert(1)</link><description>سيء</description></item>
</channel></rss>`;
const parsed = parseFeed(rss, 'devices', 'التقنية بلا حدود');
ok('parses one valid item', parsed.length === 1, String(parsed.length));
ok('title suffix removed', parsed[0]?.title === 'عنوان عربي', parsed[0]?.title);
ok('source follows the link host', parsed[0]?.source === 'BBC News عربي', parsed[0]?.source);
ok('image kept + proxied', parsed[0]?.image === 'https://www.unlimit-tech.com/x.png' && parsed[0]?.imageProxy.startsWith('/api/image?u='));
ok('summary cleaned', !parsed[0]?.summary.includes('ظهر على'), parsed[0]?.summary);

/* ---------- 4. article renderer ---------- */
group('article page (stubbed env)');
const articleModule = await import('../functions/article.html.js');
const seededArticles = JSON.parse(await readFile(join(root, 'public/articles.json'), 'utf8'));
const liveStory = {
  title: 'هواوي تطلق جهاز MatePad Air Z اللوحي',
  url: 'https://www.unlimit-tech.com/2026/12/matepad/',
  summary: 'بعد إطلاقه في الصين كشفت شركة هواوي أخيرا عن الجهاز الجديد في إسطنبول.',
  source: 'التقنية بلا حدود',
  date: 'Sun, 13 Dec 2026 18:00:20 +0000',
  category: 'devices',
  image: 'https://www.unlimit-tech.com/x.png',
  imageProxy: '/api/image?u=https%3A%2F%2Fwww.unlimit-tech.com%2Fx.png'
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  const url = String(input && input.url ? input.url : input);
  if (url.includes('/api/news')) return new Response(JSON.stringify({ stories: [liveStory] }), { headers: { 'content-type': 'application/json' } });
  return realFetch(input);
};
const env = {
  ASSETS: { fetch: async () => new Response(JSON.stringify(seededArticles), { headers: { 'content-type': 'application/json' } }) },
  DB: { prepare: () => ({ all: async () => ({ results: [] }), first: async () => null }) }
};
const liveResponse = await articleModule.onRequestGet({ request: new Request(`https://tech-bil-arabi.pages.dev/article.html?url=${encodeURIComponent(liveStory.url)}`), env });
const liveHtml = await liveResponse.text();
ok('live article returns 200', liveResponse.status === 200, String(liveResponse.status));
const h1 = (liveHtml.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || '';
const excerpt = (liveHtml.match(/<blockquote><p>([\s\S]*?)<\/p><\/blockquote>/) || [])[1] || '';
ok('headline and excerpt are different blocks', h1.trim() !== excerpt.trim());
ok('excerpt block appears once', (liveHtml.match(/<blockquote><p>/g) || []).length === 1, String((liveHtml.match(/<blockquote><p>/g) || []).length));
ok('no editorial byline on a feed story', !liveHtml.includes('تحرير: تك بالعربي'));
ok('says the excerpt is automatic', liveHtml.includes('هذا موجز آلي من خلاصة الناشر'));
ok('has the full-coverage call to action', liveHtml.includes('افتح التغطية الكاملة'));
ok('og:image is on this origin', /<meta property="og:image" content="https:\/\/tech-bil-arabi\.pages\.dev\/(api\/image|og\.png)/.test(liveHtml));
ok('twitter card is large', liveHtml.includes('name="twitter:card" content="summary_large_image"'));
ok('shared header nav has 6 links', (liveHtml.match(/data-nav="/g) || []).length === 6, String((liveHtml.match(/data-nav="/g) || []).length));
ok('no /admin link in the footer', !liveHtml.includes('/admin/'));
ok('related stories block present', liveHtml.includes('related-stories'));
ok('no redirecting .html links', !/href="\/(section|about|privacy|terms)\.html/.test(liveHtml));

const ownStory = seededArticles[0];
const ownResponse = await articleModule.onRequestGet({ request: new Request(`https://tech-bil-arabi.pages.dev/article.html?id=${ownStory.id}`), env });
const ownHtml = await ownResponse.text();
ok('own article returns 200', ownResponse.status === 200);
ok('own article keeps the editorial byline', ownHtml.includes('تحرير: تك بالعربي'));
ok('own article renders paragraphs', (ownHtml.match(/<div class="article-body">[\s\S]*?<\/div>/) || [''])[0].split('<p>').length > 2);
ok('own article is NewsArticle JSON-LD', ownHtml.includes('"@type":"NewsArticle"'));

const missing = await articleModule.onRequestGet({ request: new Request('https://tech-bil-arabi.pages.dev/article.html?id=nope'), env });
ok('unknown article returns 404', missing.status === 404, String(missing.status));

/* ---------- 5. sitemap ---------- */
group('sitemap (stubbed env)');
const sitemap = await import('../functions/sitemap.xml.js');
const sitemapXml = await (await sitemap.onRequestGet({ request: new Request('https://tech-bil-arabi.pages.dev/sitemap.xml'), env })).text();
ok('lists the home page', sitemapXml.includes('<loc>https://tech-bil-arabi.pages.dev/</loc>'));
ok('uses clean section urls', sitemapXml.includes('/section?category=ai') && !sitemapXml.includes('section.html'));
ok('no .html page urls (they 308)', !/<loc>[^<]*\.html<\/loc>/.test(sitemapXml), (sitemapXml.match(/<loc>[^<]*\.html<\/loc>/g) || []).join(','));
ok('includes seed articles', sitemapXml.includes(encodeURIComponent(ownStory.id)) || sitemapXml.includes(ownStory.id));
ok('includes the live story', sitemapXml.includes('article.html?url=' + encodeURIComponent(liveStory.url).replace(/%2F/g, '%2F')) || sitemapXml.includes('article.html?url='));
ok('escapes ampersands', !/&(?!amp;|lt;|gt;|quot;|#39;)/.test(sitemapXml));
ok('is well formed enough', sitemapXml.startsWith('<?xml') && sitemapXml.trim().endsWith('</urlset>'));

/* ---------- 6. image proxy ---------- */
group('image proxy (stubbed R2)');
const imageModule = await import('../functions/api/image.js');
const store = new Map();
const imageEnv = {
  IMAGES: {
    get: async key => {
      const hit = store.get(key);
      return hit ? { body: hit.body, writeHttpMetadata: headers => headers.set('content-type', hit.type) } : null;
    },
    put: async (key, bytes, options) => { store.set(key, { body: bytes, type: options.httpMetadata.contentType }); }
  }
};
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
let upstreamCalls = 0;
globalThis.fetch = async (input) => {
  upstreamCalls += 1;
  const url = String(input && input.url ? input.url : input);
  if (url.includes('blocked')) return new Response('nope', { status: 403, headers: { 'content-type': 'text/html' } });
  if (url.includes('notimage')) return new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
  return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } });
};
const call = target => imageModule.onRequestGet({ request: new Request(`https://tech-bil-arabi.pages.dev/api/image?u=${encodeURIComponent(target)}`), env: imageEnv });
const good = await call('https://example.com/a.png');
ok('proxies an image', good.status === 200, String(good.status));
ok('sets an immutable cache header', (good.headers.get('cache-control') || '').includes('immutable'));
ok('sets nosniff', good.headers.get('x-content-type-options') === 'nosniff');
ok('stores a copy in R2', store.size === 1, String(store.size));
const second = await call('https://example.com/a.png');
ok('serves the R2 copy without refetching', second.status === 200 && upstreamCalls === 1, `upstream=${upstreamCalls}`);
ok('403 upstream becomes 404', (await call('https://example.com/blocked.png')).status === 404);
ok('non-image content becomes 404', (await call('https://example.com/notimage.png')).status === 404);
ok('rejects http://', (await call('http://example.com/a.png')).status === 400);
ok('rejects localhost', (await call('https://localhost/a.png')).status === 400);
ok('rejects an IP literal', (await call('https://10.0.0.1/a.png')).status === 400);

/* ---------- 7. generated html ---------- */
group('generated html');
const pages = ['index.html', 'section.html', 'article.html', 'about.html', 'privacy.html', 'terms.html', '404.html'];
const navCounts = new Set();
for (const page of pages) {
  const html = await readFile(join(root, 'public', page), 'utf8');
  ok(`${page}: no unreplaced marker`, !/<!--#/.test(html));
  ok(`${page}: og:image present`, /property="og:image" content="https:\/\/tech-bil-arabi\.pages\.dev\//.test(html));
  ok(`${page}: twitter summary_large_image`, html.includes('name="twitter:card" content="summary_large_image"'));
  ok(`${page}: og:title present`, /property="og:title" content="[^"]+"/.test(html));
  ok(`${page}: manifest + icons declared`, html.includes('rel="manifest"') && html.includes('apple-touch-icon') && html.includes('icon-192.png'));
  ok(`${page}: no /admin link`, !/href="\/admin/.test(html));
  ok(`${page}: no redirecting .html links`, !/href="\/(section|about|privacy|terms)\.html/.test(html), (html.match(/href="\/[a-z]+\.html[^"]*"/g) || []).slice(0, 3).join(','));
  navCounts.add((html.match(/data-nav="/g) || []).length);
}
ok('every page has the same 6 nav links', navCounts.size === 1 && navCounts.has(6), [...navCounts].join(','));

const index = await readFile(join(root, 'public', 'index.html'), 'utf8');
ok('homepage prerenders the hero', index.includes('id="leadTitle"') && !index.includes('أخبار التكنولوجيا من مصر والمنطقة والعالم</h1>'));
ok('homepage prerenders card links without JS', (index.match(/class="card-title"><a href="\/article\.html/g) || []).length >= 6, String((index.match(/class="card-title"><a href="\/article\.html/g) || []).length));
ok('hero has a pause control', index.includes('id="heroPause"'));
ok('closed chat panel starts inert', /id="chatPanel"[^>]*inert/.test(index));
ok('card images are lazy', index.includes('loading="lazy"'));
ok('no hotlinked <img> in prerendered markup', !/src="https:\/\/(?!tech-bil-arabi)/.test(index));
ok('search summary element exists', index.includes('id="searchSummary"'));

const css = await readFile(join(root, 'public', 'styles.css'), 'utf8');
group('css');
ok('hero flows on phones', /@media\(max-width:680px\)\{[\s\S]*\.lead-story\{min-height:0/.test(css));
ok('closed panel hidden', /\.chat-panel\{visibility:hidden/.test(css));
ok('search mode hides the other sections', css.includes('body.is-searching .lead-layout'));
ok('fallback tile styles exist', css.includes('.card-image.is-missing'));
ok('footer contrast raised', css.includes('.footer-last{color:#a9aea2}'));
ok('credit line is 11px', css.includes('.lead-image-credit{font-size:11px'));
ok('floating pill is a round icon on phones', /\.floating-ask\{width:46px;height:46px/.test(css));

globalThis.fetch = realFetch;
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) {
  console.error(`${failures} failing check(s)`);
  process.exit(1);
}

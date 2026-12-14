// Single source of truth for the site chrome (header, footer, chat panel, head
// tags). Imported by the Pages Functions and by scripts/build-pages.mjs, which
// injects the same markup into the static HTML files between <!--#…--> markers.
// Keep the markup identical to what public/site.js expects.

export const ORIGIN = 'https://tech-bil-arabi.pages.dev';

export const CATS = { ai: 'الذكاء الاصطناعي', devices: 'الأجهزة', gaming: 'الألعاب', regional: 'مصر والمنطقة', world: 'حول العالم' };

// Cloudflare Pages serves the .html files through clean URLs and 308-redirects
// /section.html to /section, so every internal link uses the clean form.
export const NAV = [
  { key: 'all', label: 'الأحدث', href: '/section?category=all' },
  { key: 'ai', label: 'ذكاء اصطناعي', href: '/section?category=ai' },
  { key: 'devices', label: 'أجهزة', href: '/section?category=devices' },
  { key: 'gaming', label: 'ألعاب', href: '/section?category=gaming' },
  { key: 'regional', label: 'مصر والمنطقة', href: '/section?category=regional' },
  { key: 'world', label: 'حول العالم', href: '/section?category=world' }
];

const ICONS = `<link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">`;
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="/styles.css?v=20261214-repair">`;

export function headCommon() {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#11120f">${ICONS}${FONTS}`;
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Sharing tags for every page. image is always an absolute URL on this site:
// either the static /og.png or a /api/image?u=… copy, never a hotlinked file.
export function ogTags({ title, description, url, type = 'website', image = `${ORIGIN}/og.png`, publishedTime = '' }) {
  const img = image.startsWith('http') ? image : `${ORIGIN}${image}`;
  return [
    `<meta property="og:type" content="${esc(type)}">`,
    `<meta property="og:site_name" content="تك بالعربي">`,
    `<meta property="og:locale" content="ar_AR">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="تك بالعربي — أخبار التقنية بالعربية">`,
    publishedTime ? `<meta property="article:published_time" content="${esc(publishedTime)}">` : '',
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${esc(img)}">`
  ].filter(Boolean).join('');
}

export function headerHTML({ search = false, chat = false, active = '' } = {}) {
  const nav = NAV.map(item => `<a href="${item.href}" data-nav="${item.key}"${item.key === active ? ' class="active" aria-current="page"' : ''}>${item.label}</a>`).join('');
  const tools = [
    search ? `<button class="search-button" id="searchToggle" type="button" aria-label="بحث" aria-expanded="false" aria-controls="searchBox">⌕</button>` : '',
    chat ? `<button class="ask-button" id="openAssistant" type="button" aria-controls="chatPanel" aria-expanded="false"><span aria-hidden="true">✳</span> اسأل تك</button>` : '',
    !search && !chat ? `<a class="home-icon-link" href="/" aria-label="الصفحة الرئيسية">⌂</a>` : ''
  ].filter(Boolean).join('');
  return `<div class="top-strip"><span class="live-pulse" aria-hidden="true"></span><span>نبض التقنية</span><span class="today-date" id="todayDate"></span><span class="strip-edition">القاهرة · المنطقة · العالم</span></div>
<header class="masthead">
  <button class="menu-button" id="menuToggle" type="button" aria-label="فتح القائمة" aria-expanded="false" aria-controls="mainNav">☰</button>
  <a href="/" class="wordmark" aria-label="تك بالعربي — الصفحة الرئيسية"><span class="wordmark-ar">تك</span><span class="wordmark-sub">بالعربي</span></a>
  <nav class="main-nav" id="mainNav" aria-label="الأقسام">${nav}</nav>
  <div class="masthead-tools">${tools}</div>
</header>`;
}

// The editorial area is not linked from the public footer: /admin/ answers with
// a browser password dialog, which is a dead end for readers.
export function footerHTML() {
  return `<footer class="footer">
  <div class="page-width footer-inner">
    <a href="/" class="footer-wordmark">تك <span>بالعربي</span></a>
    <p>أخبار التقنية ببساطة، من المنطقة والعالم.</p>
    <nav class="footer-links" aria-label="روابط الموقع"><a href="/about">عن الموقع</a><a href="/privacy">الخصوصية</a><a href="/terms">شروط الاستخدام</a><a href="/section?category=all">كل الأخبار</a></nav>
  </div>
  <div class="page-width footer-last"><span>© <span id="year"></span> محمد أيمن عبد التواب — تك بالعربي. جميع الحقوق محفوظة.</span><span>كل خبر له مصدر.</span></div>
</footer>`;
}

// Closed panel markup: inert + aria-hidden so nothing inside it is reachable by
// keyboard or screen readers until public/site.js opens it.
export function chatHTML({ intro = 'اسأل عن خبر أو جهاز أو لعبة أو مصطلح تقني.', greeting = 'أهلًا بيك! اسألني عن أخبار الموقع أو أي مصطلح تقني.', suggestions = ['إيه الجديد في الذكاء الاصطناعي؟', 'رشحلي مراجعات أجهزة', 'إيه أخبار الألعاب؟'] } = {}) {
  const chips = suggestions.map(text => `<button type="button">${esc(text)}</button>`).join('');
  return `<button class="floating-ask" id="floatingAssistant" type="button" aria-label="اسأل تك" aria-controls="chatPanel" aria-expanded="false"><span aria-hidden="true">✳</span> <span class="floating-ask-label">اسأل تك</span></button>
<div class="chat-shade" id="chatBackdrop" hidden></div>
<aside class="chat-panel" id="chatPanel" role="dialog" aria-modal="true" aria-labelledby="chatPanelTitle" aria-hidden="true" inert>
  <div class="chat-header"><div class="chat-icon" aria-hidden="true">✳</div><div><b id="chatPanelTitle">مساعد تك</b><span><i aria-hidden="true"></i> جاهز لأسئلتك</span></div><button id="closeAssistant" type="button" aria-label="إغلاق">×</button></div>
  <div class="chat-intro">${esc(intro)}</div>
  <div class="chat-messages" id="chatMessages"><div class="message assistant-message">${esc(greeting)}</div><div class="suggestions">${chips}</div></div>
  <form class="chat-form" id="chatForm"><textarea id="chatInput" rows="1" maxlength="1200" placeholder="اكتب سؤالك…" aria-label="سؤالك للمساعد"></textarea><button type="submit" aria-label="إرسال">↑</button><small>المعلومات الخبرية مرتبطة بالمصادر المعروضة.</small></form>
</aside>
<dialog class="link-preview-dialog" id="linkPreview"><button class="preview-close" id="closePreview" type="button" aria-label="إغلاق">×</button><div id="previewContent"></div></dialog>`;
}

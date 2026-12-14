// Shared text and URL helpers for the feed pipeline and the article renderer.

export function safeHttpUrl(value, { allowEmpty = false } = {}) {
  if (!value && allowEmpty) return '';
  try {
    const url = new URL(String(value));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

// Media uploaded through the admin area lives in R2 and is already served by
// this site. Everything else is fetched and cached by /api/image so a card or a
// sharing preview never points at a publisher URL that can start returning 403.
export function proxyImage(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\/media\/[a-f0-9-]+\.(?:jpg|png|webp|avif)$/i.test(raw)) return raw;
  if (raw.startsWith('/api/image?')) return raw;
  const absolute = safeHttpUrl(raw);
  if (!absolute) return '';
  return `/api/image?u=${encodeURIComponent(absolute)}`;
}

const SOURCE_BY_HOST = [
  [/(^|\.)unlimit-tech\.com$/i, 'التقنية بلا حدود'],
  [/(^|\.)aitnews\.com$/i, 'البوابة التقنية'],
  [/(^|\.)aawsat\.com$/i, 'الشرق الأوسط'],
  [/(^|\.)bbc\.co\.uk$/i, 'BBC News عربي'],
  [/(^|\.)bbc\.com$/i, 'BBC News عربي'],
  [/(^|\.)theverge\.com$/i, 'The Verge'],
  [/(^|\.)techcrunch\.com$/i, 'TechCrunch'],
  [/(^|\.)engadget\.com$/i, 'Engadget'],
  [/(^|\.)ign\.com$/i, 'IGN الشرق الأوسط'],
  [/(^|\.)wired\.com$/i, 'WIRED'],
  [/(^|\.)arstechnica\.com$/i, 'Ars Technica'],
  [/(^|\.)reuters\.com$/i, 'Reuters'],
  [/(^|\.)aljazeera\.net$/i, 'الجزيرة نت'],
  [/(^|\.)youm7\.com$/i, 'اليوم السابع'],
  [/(^|\.)masrawy\.com$/i, 'مصراوي']
];

// The card label must belong to the page the link opens. When a feed item names
// a publisher that is not the link's host (a syndicated copy, or a headline that
// merely mentions another outlet), the host wins.
export function sourceForHost(url, declared = '') {
  let host = '';
  try { host = new URL(url).hostname; } catch { return String(declared || '').trim(); }
  for (const [pattern, name] of SOURCE_BY_HOST) if (pattern.test(host)) return name;
  return String(declared || '').trim() || host.replace(/^www\./, '');
}

export function sourceMatchesHost(declared, url) {
  const name = String(declared || '').trim();
  if (!name) return false;
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return false; }
  const bare = host.split('.').slice(0, -1).join('').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const label = name.toLowerCase().replace(/[^a-z0-9]/gi, '');
  return Boolean(bare) && Boolean(label) && (label.includes(bare) || bare.includes(label));
}

// Feed titles arrive as "<headline> - <publisher>". The suffix is what made a
// BBC Arabic story read like it came from الإندبندنت, so it is always removed.
// Feed titles arrive as "<headline> - <publisher>". The suffix is what made a
// BBC Arabic story read like it came from الإندبندنت, so it is removed: a short
// tail after a spaced hyphen, en dash or pipe is treated as the publisher. An em
// dash is left alone because it is almost always an editorial sub-title
// ("مراجعة هاتف — التجربة الكاملة").
export function cleanTitle(value, declared = '') {
  let title = String(value || '').replace(/\s+/g, ' ').trim();
  const separators = /\s+[-–|•]\s+/g;
  let match;
  let cut = -1;
  while ((match = separators.exec(title))) {
    const tail = title.slice(match.index + match[0].length).trim();
    const words = tail.split(/\s+/).filter(Boolean);
    const known = SOURCE_BY_HOST.some(([, name]) => name === tail) || (declared && tail === String(declared).trim());
    if (known || (tail.length <= 28 && words.length <= 4)) cut = match.index;
  }
  if (cut > 0 && title.slice(0, cut).trim().split(/\s+/).filter(Boolean).length >= 2) title = title.slice(0, cut).trim();
  return title.slice(0, 220);
}

const BOILERPLATE = [
  /^هذا الموضوع\s[\s\S]{0,300}?ظهر(?:ت)?\sعلى\s[^.]{1,80}\.\s*/,
  /^هذه المقالة\s[\s\S]{0,300}?ظهر(?:ت)?\sعلى\s[^.]{1,80}\.\s*/,
  /\s*ظهر(?:ت)?\s(?:هذا الموضوع|هذه المقالة|المقال|الخبر)\sعلى\s[^.]{1,80}\.\s*$/,
  /\s*ظهر(?:ت)?\sعلى\s(?:موقع\s)?[^.]{1,60}\.\s*$/,
  /\s*The post\s[\s\S]{0,200}?appeared first on\s[^.]{1,80}\.\s*$/i,
  /\s*(?:اقرأ|إقرأ)\s(?:أيضًا|المزيد|أكثر)\s*[:：]?\s*[^.]{0,80}\.?\s*$/,
  /\s*Read more\s*[:：]?\s*[^.]{0,80}\.?\s*$/i,
  /\s*المصدر\s*[:：]\s*[^.]{0,60}$/
];

// A feed summary is the publisher's own excerpt, often with their boilerplate
// sentence and a hard character cut. Strip the boilerplate and stop on a
// sentence boundary so the page never ends mid-word.
export function cleanSummary(value, { title = '', max = 460 } = {}) {
  let text = String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const pattern of BOILERPLATE) text = text.replace(pattern, ' ').trim();
  const head = cleanTitle(title);
  if (head) {
    const normalizedHead = head.replace(/\s+/g, ' ').trim();
    if (text.startsWith(normalizedHead)) text = text.slice(normalizedHead.length).replace(/^[\s.،:–-]+/, '').trim();
  }
  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (text.length <= max) {
    // Publishers cut their own excerpt mid-word; never end on a half word.
    if (text.length > 140 && !/[.!?؟…»)"']$/.test(text)) {
      const space = text.lastIndexOf(' ');
      if (space > 80) return `${text.slice(0, space).replace(/[\s,،.:؛-]+$/, '')}…`;
    }
    return text;
  }
  const sentences = text.match(/[^.!?؟…]+[.!?؟…]+/g) || [];
  let out = '';
  for (const sentence of sentences) {
    if ((out + sentence).trim().length > max) break;
    out += sentence;
  }
  out = out.trim();
  if (out.length >= 80) return out;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > 120 ? cut.slice(0, space) : cut).replace(/[\s,،.:؛-]+$/, '')}…`;
}

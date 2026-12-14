// Prefer publishers' own public RSS feeds. Google News RSS searches can return
// an empty feed for valid but complex queries, leaving every section blank.
import { cleanTitle, cleanSummary, sourceForHost, sourceMatchesHost, proxyImage, safeHttpUrl } from '../_shared/text.js';

const FEEDS = [
  { id:'aitnews', url:'https://aitnews.com/feed/', source:'البوابة التقنية', fallback:'world' },
  { id:'unlimit', url:'https://www.unlimit-tech.com/feed/', source:'التقنية بلا حدود', fallback:'devices' },
  { id:'aawsat-tech', url:'https://aawsat.com/feed/information-technology', source:'الشرق الأوسط', fallback:'regional' },
  { id:'bbc-ar', url:'https://feeds.bbci.co.uk/arabic/rss.xml', source:'BBC News عربي', fallback:'regional' }
];

export function decodeXml(value='') {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
function rawTag(block,name){const m=block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`,'i'));return m?m[1]:''}
function tag(block, name) { return decodeXml(rawTag(block,name)); }
function categorize(title, summary, fallback) {
  const t=`${title} ${summary}`.toLowerCase();
  if(/لعبة|ألعاب|الألعاب|للألعاب|بلايستيشن|إكس بوكس|نينتندو|game|gaming|playstation|xbox|nintendo|steam/.test(t))return'gaming';
  if(/ذكاء اصطناعي|artificial intelligence|\bai\b|روبوت|نموذج لغوي|chatgpt|gemini|claude/.test(t))return'ai';
  if(/هاتف|موبايل|آيفون|ايفون|سامسونج|جهاز|لابتوب|حاسوب|كمبيوتر|محمول|ساعة ذكية|شاشة|سماعة|كاميرا|مراجعة|smartphone|iphone|laptop|device|gadget/.test(t))return'devices';
  if(/مصر|السعودية|الإمارات|قطر|الأردن|لبنان|المغرب|تونس|الخليج|arab|middle east/.test(t))return'regional';
  return fallback;
}
// One feed item, cleaned: publisher suffix off the headline, boilerplate off the
// summary, and a source label that matches the page the link opens.
export function normalizeStory({ title, url, summary, declaredSource, date, fallback, image: imageUrl }) {
  const link = safeHttpUrl(url);
  if (!link) return null;
  const cleanHeadline = cleanTitle(title);
  if (!cleanHeadline) return null;
  const declared = String(declaredSource || '').trim();
  const source = sourceMatchesHost(declared, link) ? declared : sourceForHost(link, declared);
  const cleanExcerpt = cleanSummary(summary, { title: cleanHeadline });
  const image = safeHttpUrl(imageUrl, { allowEmpty: true });
  return {
    title: cleanHeadline,
    url: link,
    summary: cleanExcerpt,
    source,
    date: String(date || ''),
    category: categorize(cleanHeadline, cleanExcerpt, fallback),
    image,
    imageProxy: proxyImage(image)
  };
}
export function parseFeed(xml, fallback, defaultSource) {
  const items=[...xml.matchAll(/<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)>/gi)];
  return items.map(([,block])=>{
    const title=tag(block,'title');let url=tag(block,'link');if(!url){const m=block.match(/<link[^>]+href=["']([^"']+)/i);url=decodeXml(m?.[1]||'')}
    const raw=rawTag(block,'description')||rawTag(block,'summary')||rawTag(block,'content:encoded')||rawTag(block,'content');const details=rawTag(block,'content:encoded')||rawTag(block,'content')||raw;const image=decodeXml(details.match(/<img[^>]+src=["']([^"']+)/i)?.[1]||block.match(/<media:(?:thumbnail|content)[^>]+url=["']([^"']+)/i)?.[1]||block.match(/<enclosure[^>]+url=["']([^"']+)/i)?.[1]||'');
    const summary=decodeXml(raw.replace(/<img[^>]*>/gi,'')).replace(/\bhttps?:\/\/\S+/g,'');
    const declared=defaultSource||tag(block,'source')||tag(block,'author')||'';
    const date=tag(block,'pubDate')||tag(block,'published')||tag(block,'updated');
    return normalizeStory({ title, url, summary, declaredSource: declared, date, fallback, image });
  }).filter(Boolean);
}
export async function onRequestGet({request}) {
  // Cloudflare exposes caches.default as a ready-to-use object, not a constructor.
  // Keep the feed available if cache storage is temporarily unavailable.
  const cache=globalThis.caches?.default;const endpoint=new URL('/api/news',request.url);const key=new Request(endpoint);const force=new URL(request.url).searchParams.get('refresh')==='1';
  if(cache&&!force){try{const saved=await cache.match(key);if(saved)return saved}catch(error){console.warn('News cache read failed:',String(error?.message||error))}}
  const requests=FEEDS.map(async(feed)=>{
    const response=await fetch(feed.url,{headers:{'user-agent':'TechBilArabi/1.0 (student journalism project)','accept':'application/rss+xml, application/atom+xml, application/xml, text/xml'},signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error(`Feed ${feed.id} returned ${response.status}`);const stories=parseFeed(await response.text(),feed.fallback,feed.source);return feed.id==='bbc-ar'?stories.filter(s=>/(تقنية|تكنولوجيا|الذكاء الاصطناعي|اصطناعي|رقمي|رقمية|سيبراني|إنترنت|انترنت|هاتف|موبايل|كمبيوتر|حاسوب)/i.test(`${s.title} ${s.summary}`)):stories;
  });
  const batches=await Promise.allSettled(requests);const all=batches.flatMap(x=>x.status==='fulfilled'?x.value:[]);batches.forEach((x,i)=>{if(x.status==='rejected')console.warn(`News feed ${FEEDS[i].id} failed:`,String(x.reason?.message||x.reason))});const unique=new Map();for(const story of all){const k=story.url.split('?')[0]||story.title;if(!unique.has(k))unique.set(k,story)}
  const stories=[...unique.values()].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,40);
  const body=JSON.stringify({stories,updatedAt:new Date().toISOString(),partial:batches.some(x=>x.status==='rejected'),message:stories.length?'أخبار عربية حديثة من مصادر تقنية عربية مع روابط الناشرين.':'الخلاصات الحية غير متاحة مؤقتًا.'});
  const response=new Response(body,{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=300','access-control-allow-origin':'*'}});
  if(cache){try{await cache.put(key,response.clone())}catch(error){console.warn('News cache write failed:',String(error?.message||error))}}
  return response;
}

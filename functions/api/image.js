// Image proxy + cache.
//
// Feed images are hotlinked from publishers. Several of them (notably
// unlimit-tech.com, which answers with a Cloudflare bot challenge) start
// returning 403 to browsers, which left the hero and several cards blank.
// This endpoint fetches the file once, keeps a copy in the R2 IMAGES bucket and
// in the edge cache, and serves it from this origin. A failure returns 404 so
// the front end can draw its fallback tile instead of a hole.

const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = /^image\/(jpeg|png|webp|avif|gif|bmp)$/i;
const CACHE_OK = 'public, max-age=31536000, immutable';
const CACHE_MISS = 'public, max-age=300';

const gone = (status = 404) => new Response(status === 400 ? 'Bad image request' : 'Image unavailable', {
  status,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-content-type-options': 'nosniff' }
});

function parseTarget(raw) {
  let url;
  try { url = new URL(String(raw || '')); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  if (url.port && url.port !== '443') return null;
  const host = url.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.startsWith('[')) return null;
  if (/(^|\.)(localhost|127\.0\.0\.1|0\.0\.0\.0)$/.test(host)) return null;
  return url;
}

async function digest(url) {
  const bytes = new TextEncoder().encode(url);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function extensionFor(type) {
  if (/jpeg/i.test(type)) return 'jpg';
  if (/png/i.test(type)) return 'png';
  if (/webp/i.test(type)) return 'webp';
  if (/avif/i.test(type)) return 'avif';
  if (/gif/i.test(type)) return 'gif';
  return 'img';
}

export async function onRequestGet({ request, env, waitUntil }) {
  const target = parseTarget(new URL(request.url).searchParams.get('u'));
  if (!target) return gone(400);
  const href = target.href;
  const cache = globalThis.caches?.default;
  const cacheKey = new Request(`https://tech-bil-arabi.pages.dev/__image-cache/${await digest(href)}`);

  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    } catch (error) { console.warn('Image cache read failed:', String(error?.message || error)); }
  }

  const key = `imgcache/${await digest(href)}`;
  if (env?.IMAGES) {
    try {
      const object = await env.IMAGES.get(key);
      if (object) {
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('cache-control', CACHE_OK);
        headers.set('x-content-type-options', 'nosniff');
        const response = new Response(object.body, { headers });
        if (cache) waitUntil?.(cache.put(cacheKey, response.clone()).catch(() => {}));
        return response;
      }
    } catch (error) { console.warn('Image R2 read failed:', String(error?.message || error)); }
  }

  let upstream;
  try {
    upstream = await fetch(href, {
      redirect: 'follow',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
        'accept-language': 'ar,en;q=0.8'
      },
      signal: AbortSignal.timeout(9000)
    });
  } catch (error) {
    console.warn('Image fetch failed:', href, String(error?.message || error));
    return gone();
  }

  const type = (upstream.headers.get('content-type') || '').split(';')[0].trim();
  if (!upstream.ok || !ALLOWED_TYPES.test(type)) return gone();
  const length = Number(upstream.headers.get('content-length') || 0);
  if (length > MAX_BYTES) return gone();

  let bytes;
  try { bytes = await upstream.arrayBuffer(); } catch { return gone(); }
  if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) return gone();

  const response = new Response(bytes, {
    headers: {
      'content-type': type,
      'content-length': String(bytes.byteLength),
      'cache-control': CACHE_OK,
      'x-content-type-options': 'nosniff',
      'access-control-allow-origin': '*'
    }
  });

  const store = async () => {
    if (env?.IMAGES) {
      try {
        await env.IMAGES.put(key, bytes, { httpMetadata: { contentType: type, cacheControl: CACHE_OK } });
      } catch (error) { console.warn('Image R2 write failed:', String(error?.message || error)); }
    }
    if (cache) { try { await cache.put(cacheKey, response.clone()); } catch { /* ignore */ } }
  };
  if (waitUntil) waitUntil(store()); else await store();

  return response;
}

export async function onRequestHead({ request, env, waitUntil }) {
  const response = await onRequestGet({ request, env, waitUntil });
  return new Response(null, { status: response.status, headers: response.headers });
}

const MODEL = '@cf/zai-org/glm-4.7-flash';
const rateWindow = new Map();
const SYSTEM = `أنت مساعد موقع «تك بالعربي»، منصة صحفية رقمية مصرية تخاطب القراء العرب. أجب بالعربية الواضحة، ويمكنك استخدام المصرية الخفيفة إذا خاطبك المستخدم بها. اشرح التقنية ببساطة، وميّز بين الخبر والرأي، ولا تختلق معلومة أو مصدرًا. ستتلقى قائمة بعناوين ومقتطفات أخبار حديثة وروابط مصادر. استند إليها عندما يكون السؤال متعلقًا بخبر الموقع، وضع رابط المصدر كاملًا في نهاية الإجابة عند الاستفادة منه. إذا لم تكن المعلومات الموجودة كافية، قل ذلك بوضوح، ثم أجب بالمعرفة العامة مع توضيح أنها ليست تحديثًا خبريًا مباشرًا. لا تدّعِ أنك تصفحت الإنترنت خارج المصادر المعطاة. اجعل الإجابات موجزة ومفيدة، واكتب عربيًا واضحًا دون علامات تنسيق مثل ** أو ## أو قوائم معقدة. إذا استخدمت خبرًا من القائمة فاذكر رابط مصدره كما هو في نهاية الإجابة.`;

export async function onRequestPost({ request, env }) {
  if (!env.AI) return Response.json({ error: 'AI_UNAVAILABLE', message: 'المساعد غير مفعّل بعد.' }, { status: 503 });
  const now = Date.now();
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const bucket = rateWindow.get(ip);
  if (bucket && bucket.expires > now && bucket.count >= 8) return Response.json({ error: 'RATE_LIMIT', message: 'وصلت للحد المؤقت للأسئلة. جرّب تاني بعد دقيقة.' }, { status: 429 });
  if (!bucket || bucket.expires <= now) rateWindow.set(ip, { count: 1, expires: now + 60_000 });
  else bucket.count += 1;
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'BAD_REQUEST' }, { status: 400 }); }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const latest = messages.filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').slice(-6).map(m => ({ role: m.role, content: m.content.slice(0, 900) }));
  if (!latest.length || latest[latest.length - 1].role !== 'user') return Response.json({ error: 'EMPTY_MESSAGE', message: 'اكتب سؤالك الأول.' }, { status: 400 });
  const stories = Array.isArray(body.stories) ? body.stories.slice(0, 7).map(s => `- ${String(s.title || '').slice(0, 150)} | ${String(s.summary || '').slice(0, 160)} | المصدر: ${String(s.source || '').slice(0, 60)} | ${String(s.url || '').slice(0, 220)}`).join('\n') : '';
  const promptMessages = [{ role: 'system', content: `${SYSTEM}\n\nأخبار الموقع الحالية (قد تكون ناقصة أو قديمة):\n${stories || 'لا توجد أخبار محملة حاليًا.'}` }, ...latest];
  try {
    const stream=await env.AI.run(MODEL,{messages:promptMessages,max_completion_tokens:240,temperature:0.35,stream:true,chat_template_kwargs:{enable_thinking:false}});
    return new Response(stream,{headers:{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','x-content-type-options':'nosniff'}});
  } catch (error) {
    const detail = String(error?.message || error || 'unknown');
    console.error('Workers AI request failed:', detail);
    const quota = /limit|quota|neurons|429|exceed/i.test(detail);
    const message = quota
      ? 'المساعد وصل إلى حد الاستخدام المجاني اليومي. جرّب تاني بعد تجدد الحصة.'
      : 'المساعد غير متاح مؤقتًا. حدّث الصفحة وجرّب تاني؛ لو استمرت المشكلة راجع سجل /api/chat في Cloudflare.';
    return Response.json({ error: quota ? 'AI_DAILY_LIMIT' : 'AI_REQUEST_FAILED', message }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}

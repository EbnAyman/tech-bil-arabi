export async function onRequest(context) {
  const { request, env } = context;
  if (!env.ADMIN_PASSWORD) return new Response('لوحة التحرير غير مهيأة.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  const auth=request.headers.get('authorization')||'';let password='';
  if(auth.startsWith('Basic '))try{const value=atob(auth.slice(6));const colon=value.indexOf(':');if(colon>=0)password=value.slice(colon+1)}catch{}
  if(password!==env.ADMIN_PASSWORD)return new Response('يلزم تسجيل الدخول إلى مساحة التحرير.',{status:401,headers:{'www-authenticate':'Basic realm="Tak Bel Arabi Editorial", charset="UTF-8"','content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
  return context.next();
}

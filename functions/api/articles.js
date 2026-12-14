const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
function cleanText(v,max){return typeof v==='string'?v.trim().slice(0,max):''}
function safeHttpUrl(v,allowEmpty=false){if(!v&&allowEmpty)return '';try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
function safeImage(v){if(typeof v==='string'&&/^\/media\/[a-f0-9-]+\.(?:jpg|png|webp|avif)$/i.test(v))return v;return safeHttpUrl(v,true)}
export async function onRequest({request,env}){
 if(!env.DB)return reply({error:'DATABASE_NOT_CONFIGURED'},503);
 const db=env.DB,method=request.method;
 if(method==='GET'){
  try{const {results}=await db.prepare('SELECT id, category, date, title, summary, body, source, sourceAuthor, sourceUrl, image FROM articles ORDER BY date DESC LIMIT 100').all();return reply(results||[])}catch{return reply({error:'DATABASE_ERROR'},500)}
 }
 let password=request.headers.get('x-admin-password')||'';
 if(!password){const auth=request.headers.get('authorization')||'';if(auth.startsWith('Basic ')){try{const value=atob(auth.slice(6));const colon=value.indexOf(':');if(colon>=0)password=value.slice(colon+1)}catch{}}}
 if(!env.ADMIN_PASSWORD)return reply({error:'ADMIN_SECRET_NOT_CONFIGURED'},503);
 if(password!==env.ADMIN_PASSWORD)return reply({error:'UNAUTHORIZED'},401);
 if(method==='POST'){
  let data;try{data=await request.json()}catch{return reply({error:'INVALID_JSON'},400)}
  const category=['ai','devices','gaming','regional','world'].includes(data.category)?data.category:'';
  const title=cleanText(data.title,180),summary=cleanText(data.summary,500),body=cleanText(data.body,12000),source=cleanText(data.source,120),sourceAuthor=cleanText(data.sourceAuthor,120),sourceUrl=safeHttpUrl(data.sourceUrl),image=safeImage(data.image);
  if(!category||!title||!summary||!body||!source||!sourceUrl)return reply({error:'REQUIRED_FIELDS'},400);
  const id=`${Date.now().toString(36)}-${crypto.randomUUID().slice(0,8)}`;
  try{await db.prepare('INSERT INTO articles (id,category,date,title,summary,body,source,sourceAuthor,sourceUrl,image) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id,category,new Date().toISOString(),title,summary,body,source,sourceAuthor,sourceUrl,image).run();return reply({ok:true,id},201)}catch{return reply({error:'DATABASE_ERROR'},500)}
 }
 if(method==='DELETE'){
  const id=cleanText(new URL(request.url).searchParams.get('id'),100);if(!id)return reply({error:'MISSING_ID'},400);
  try{await db.prepare('DELETE FROM articles WHERE id = ?').bind(id).run();return reply({ok:true})}catch{return reply({error:'DATABASE_ERROR'},500)}
 }
 return reply({error:'METHOD_NOT_ALLOWED'},405);
}

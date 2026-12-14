const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const TYPES={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif"};
export async function onRequestPost({request,env}){
  if(!env.IMAGES)return reply({error:'IMAGE_STORAGE_NOT_CONFIGURED',message:'مساحة الصور غير مربوطة بعد.'},503);
  let form;try{form=await request.formData()}catch{return reply({error:'INVALID_FORM'},400)}
  const file=form.get('image');if(!(file instanceof File))return reply({error:'IMAGE_REQUIRED'},400);
  const ext=TYPES[file.type];if(!ext)return reply({error:'UNSUPPORTED_IMAGE',message:'استخدم JPG أو PNG أو WebP أو AVIF.'},400);
  if(file.size<1||file.size>5*1024*1024)return reply({error:'IMAGE_TOO_LARGE',message:'الحد الأقصى لحجم الصورة 5 ميجابايت.'},413);
  const key=`${crypto.randomUUID()}.${ext}`;
  try{await env.IMAGES.put(key,await file.arrayBuffer(),{httpMetadata:{contentType:file.type,cacheControl:'public, max-age=31536000, immutable'}});return reply({ok:true,url:`/media/${key}`},201)}catch{return reply({error:'UPLOAD_FAILED',message:'تعذر حفظ الصورة. جرّب صورة أصغر.'},503)}
}

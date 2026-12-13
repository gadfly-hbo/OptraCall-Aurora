// The document owns a fixed generation. Never let an old tab borrow another tab's cookie.
export const generation=typeof document==='undefined'?'':document.querySelector<HTMLMetaElement>('meta[name=aurora-generation]')?.content??'';
export const backupBase='/api/workspace/backup/';
// First app import, before API clients capture globalThis.fetch.
if(generation){
 const send=window.fetch.bind(window);
 window.fetch=(input,init)=>{
  const url=new URL(input instanceof Request?input.url:input,location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return send(input,init);
  const headers=new Headers(init?.headers??(input instanceof Request?input.headers:undefined));
  headers.set('X-Aurora-Generation',generation);
  return send(input,{...init,headers});
 };
}

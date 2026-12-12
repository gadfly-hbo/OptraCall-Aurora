import {createHash} from 'node:crypto';
/** Browser controls stay normal. CI stdout transports exact synthetic PNG bytes,
 * in bounded chunks, so a reviewer can actually view the remote browser output. */
export async function browserEvidence(page,name,metadata={}){
 await page.evaluate(async()=>{await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));await Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})));});
 const bytes=await page.screenshot(),sha256=createHash('sha256').update(bytes).digest('hex'),base64=bytes.toString('base64'),parts=Math.ceil(base64.length/3000),frame={name,sha256,bytes:bytes.length,parts,url:page.url(),viewport:page.viewportSize(),...metadata};
 if(process.env.CI==='true'||process.env.AURORA_G_EVIDENCE==='1'){
  console.log('AURORA_G_EVIDENCE '+JSON.stringify({kind:'frame',...frame}));
  for(let i=0;i<parts;i++)console.log('AURORA_G_EVIDENCE '+JSON.stringify({kind:'png',name,index:i,data:base64.slice(i*3000,(i+1)*3000)}));
 }
 return frame;
}

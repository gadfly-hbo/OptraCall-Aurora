import {resolve4} from 'node:dns/promises';
import {isIPv4,BlockList} from 'node:net';
import {get} from 'node:https';
import {ensure} from '../../../src/server/market-protocol.ts';

const nonPublic=new BlockList();
for(const range of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
 '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15',
 '198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
 const [ip,n]=range.split('/');nonPublic.addSubnet(ip!,Number(n));
}
export function publicV4(ip:string){return isIPv4(ip)&&!nonPublic.check(ip);}
export function webTarget(input:string){
 ensure(typeof input==='string'&&input.length<=2048&&!/[\p{C}\\]/u.test(input));
 const u=new URL(input);
 ensure(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&
  /^(?:[a-z\d-]+\.)+[a-z]{2,}$/i.test(u.hostname)&&!/(^|\.)(local|internal|localhost|lan|home|onion|ts\.net)$/i.test(u.hostname));
 return u;
}
// No ambient proxy, cookies, redirects, credentials, browser or active content.
// Pin the address from the validated answer for the actual TLS connection.
async function fetchPublic(url:URL,signal:AbortSignal,check:()=>void){
 const addresses=await resolve4(url.hostname);
 ensure(addresses.length&&addresses.every(publicV4));
 check();signal.throwIfAborted();
 return new Promise<string>((ok,bad)=>{
  const req=get(url,{agent:false,family:4,signal:AbortSignal.any([signal,AbortSignal.timeout(16000)]),
   lookup(_host,_options,cb){cb(null,addresses[0]!,4);},
   headers:{'User-Agent':'OptraCall-Aurora/0.1 (https://github.com/gadfly-hbo/OptraCall-Aurora)','Accept-Encoding':'identity'}},res=>{
   const parts:Buffer[]=[];let n=0;
   res.on('error',bad);
   if(res.statusCode!==200||!/^((?:text\/(?:plain|html|markdown))|application\/json)(;|$)/i.test(res.headers['content-type']??'')||
    (res.headers['content-encoding']??'identity')!=='identity'){
    res.destroy();bad(Error('SOURCE_UNAVAILABLE'));return;
   }
   res.on('data',(b:Buffer)=>{if((n+=b.length)>2_000_000)res.destroy(Error('TOO_LARGE'));else parts.push(b);});
   res.on('end',()=>{try{check();ensure(res.complete);ok(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));}catch(e){bad(e);}});
  });req.on('error',bad);
 });
}
const sources={
 mdn:'https://developer.mozilla.org/api/v1/search?locale=en-US&q=',
 wiki:'https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srsearch='
};
function plain(s:string){
 return s.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]{0,3000}>/g,' ').replace(/\s+/g,' ').trim();
}
// The query is frozen by the issuer. Agents can read only this result set or exact registered URLs.
export async function search(source:'mdn'|'wiki',query:string,signal:AbortSignal,check:()=>void){
 const url=webTarget(sources[source]+encodeURIComponent(query));
 const raw=JSON.parse(await fetchPublic(url,signal,check));
 const rows=source==='mdn'?raw.documents:raw.query.search;
 ensure(Array.isArray(rows));
 return rows.slice(0,8).map(r=>{
  ensure(typeof r.title==='string');
  const u=source==='mdn'?webTarget('https://developer.mozilla.org'+r.mdn_url):
   webTarget('https://en.wikipedia.org/wiki/'+encodeURIComponent(r.title.replaceAll(' ','_')));
  ensure(u.hostname===url.hostname&&(source==='mdn'?u.pathname.startsWith('/en-US/docs/'):u.pathname.startsWith('/wiki/'))&&!u.search);
  return {title:r.title.slice(0,200),url:u.href,summary:plain(String(r.summary??r.snippet??'')).slice(0,540)};
 });
}
export async function readPublic(url:string,signal:AbortSignal,check:()=>void){
 const raw=await fetchPublic(webTarget(url),signal,check);
 return {url,title:plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw)?.[1]??url).slice(0,200),at:new Date().toISOString(),text:plain(raw).slice(0,24000)};
}

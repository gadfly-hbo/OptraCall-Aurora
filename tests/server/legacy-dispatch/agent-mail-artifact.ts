import {crc32,inflateSync} from 'node:zlib';
import {ensure} from '../../../src/server/market-protocol.ts';
import {readPackageTransport} from '../../../src/server/knowledge-package-transport.ts';

// Decode only passive, bounded output. Never open a workbook or execute its contents.
export async function verifyWorkbook(bytes:Buffer){
 const entries=await readPackageTransport({kind:'zip',bytes});
 ensure(entries.size<=100&&entries.has('[Content_Types].xml')&&entries.has('_rels/.rels')&&
  entries.has('xl/workbook.xml')&&entries.has('xl/worksheets/sheet1.xml'));
 for(const [name,b] of entries){
  ensure(/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:app|core)\.xml|xl\/(?:_rels\/workbook\.xml\.rels|(?:sharedStrings|styles|workbook|theme\/theme\d+|worksheets\/sheet\d+)\.xml))$/.test(name));
  const xml=new TextDecoder('utf8',{fatal:true}).decode(b).trim();
  ensure(!/<!|\0|TargetMode|macroEnabled|vbaProject|oleObject|externalLink|<([\w.-]+:)?f[\s/>]/i.test(xml));
  const tag=name==='[Content_Types].xml'?'Types':name.endsWith('.rels')?'Relationships':
   name.startsWith('xl/worksheets/')?'worksheet':name==='xl/workbook.xml'?'workbook':'';
  ensure(tag?xml.includes('<'+tag+' ')&&xml.endsWith('</'+tag+'>'):xml.endsWith('>'));
 }
}

export function verifyChart(bytes:Buffer){
 ensure(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a');
 let i=8,width=0,height=0,channels=0;
 const compressed:Buffer[]=[];
 while(i+12<=bytes.length){
  const n=bytes.readUInt32BE(i),end=i+8+n;
  ensure(end+4<=bytes.length&&crc32(bytes.subarray(i+4,end))===bytes.readUInt32BE(end));
  const type=bytes.toString('latin1',i+4,i+8),data=bytes.subarray(i+8,end);
  if(i===8){
   ensure(type==='IHDR'&&n===13&&data[8]===8&&data[10]===0&&data[11]===0&&data[12]===0);
   width=data.readUInt32BE(0);height=data.readUInt32BE(4);
   channels=({0:1,2:3,4:2,6:4} as Record<number,number>)[data[9]!]??0;
   ensure(channels&&width&&height&&width<=4096&&height<=4096&&width*height<=4000000);
  }else if(type==='IDAT')compressed.push(data);
  else if(type==='IEND'){
   ensure(!n&&end+4===bytes.length&&compressed.length);
   const stride=1+channels*width;
   const raw=inflateSync(Buffer.concat(compressed),{maxOutputLength:stride*height});
   ensure(raw.length===stride*height);
   for(let j=0;j<raw.length;j+=stride)ensure(raw[j]!<=4);
   return;
  }else ensure(['pHYs','gAMA','sRGB','cHRM','tEXt'].includes(type));
  i=end+4;
 }
 throw Error('INCOMPLETE_CHART');
}

import {relative} from 'node:path';

// Second reporter alongside spec. Never buffer browser evidence or suppress stdout.
export default async function* reporter(events) {
  for await (const {type,data} of events) {
    const file=data.entryFile && relative('tests/browser',data.entryFile);
    if (type==='test:pass' && data.details.type!=='suite') {
      const name=JSON.stringify([data.classname??'',data.name]);
      yield JSON.stringify({type:'case',file,name,skip:!!data.skip,todo:!!data.todo})+'\n';
    } else if (type==='test:summary') {
      yield JSON.stringify({type:file?'file':'end',file,...data.counts,success:data.success,ms:data.duration_ms})+'\n';
    }
  }
}

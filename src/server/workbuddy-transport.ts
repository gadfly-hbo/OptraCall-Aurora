import type { Readable, Writable } from 'node:stream';

const versions = new Set(['2025-11-25','2025-06-18','2025-03-26','2024-11-05']);
const tool = {
  name:'aurora_connection_status',
  description:'仅检查 Aurora 本地连接器是否已连接，不读取工作空间。',
  inputSchema:{type:'object',properties:{},additionalProperties:false},
};
function record(value: unknown): value is Record<string,unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

type App = {
  // Only the personal Agent accepts whole-document requests.
  documentLimit?:number;
  version:string;
  status:object;
  resource:{uri:string};
  content():object;
  tools:readonly {name:string}[];
  call(name:string,args:Record<string,unknown>,reply:(result:object,afterFlush?:()=>Promise<void>)=>boolean,error:(code:number)=>boolean,meta:Record<string,unknown>):boolean|Promise<boolean>;
};
export function transport(input:Readable,output:Writable,app:App,
  signal?:(state:'protocol'|'panel'|'connected')=>void, release?:()=>Promise<void>) {
  let state: 'waiting'|'negotiating'|'connected'|'closed' = 'waiting';
  let apps=false;
  function disconnect(){
    state='closed';
    return release?.();
  }
  let flush:Promise<boolean>|undefined;
  let afterFlush:(()=>Promise<void>)|undefined;
  function dispatch(line: string) {
    const send = (message: object) => {
      const text=JSON.stringify({jsonrpc:'2.0',...message})+'\n';
      if(!app.documentLimit)return output.write(text);
      // A normal long reply can exceed the stream high-water mark. Wait for
      // that write before accepting the next request, bounded on a stalled pipe.
      flush=new Promise(resolve=>{
        const timer=setTimeout(()=>resolve(false),20000);
        output.write(text,e=>{clearTimeout(timer);resolve(!e)});
      });
      return true;
    };
    const error = (id:unknown,code:number) => send({id,error:{code,message:'Request unavailable'}});
    let message:unknown;
    try { message = JSON.parse(line); } catch { return error(null,-32700); }
    if (!record(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return error(null,-32600);
    const {method,id,params = {}} = message;
    if (id === undefined) {
      if (method === 'notifications/initialized' && state === 'negotiating' && record(params)) {state = 'connected';signal?.(apps?'connected':'panel');}
      return true;
    }
    if (typeof id !== 'string' && !Number.isSafeInteger(id)) return error(null,-32600);
    if(app.documentLimit&&line.length>app.documentLimit)return error(id,-32602);
    if (!record(params)) return error(id,-32602);
    if (method === 'ping') return send({id,result:{}});
    if (method === 'initialize' && state === 'waiting') {
      const {protocolVersion,clientInfo,capabilities} = params;
      if (typeof protocolVersion !== 'string' || !versions.has(protocolVersion)) {
        signal?.('protocol');
        return error(id,-32602);
      }
      if (!record(clientInfo) || typeof clientInfo.name !== 'string' || typeof clientInfo.version !== 'string' ||
          !record(capabilities)) return error(id,-32602);
      apps = record(capabilities.extensions) && record(capabilities.extensions['io.modelcontextprotocol/ui']);
      state = 'negotiating';
      return send({id,result:{protocolVersion,capabilities:apps ? {tools:{},resources:{}} : {tools:{}},serverInfo:{name:'aurora',version:app.version}}});
    }
    if (state !== 'connected') return error(id,-32002);
    if (method === 'tools/list') return send({id,result:{tools:apps ? [tool,...app.tools] : [tool]}});
    if (apps && method === 'resources/list') return send({id,result:{resources:[app.resource]}});
    if (apps && method === 'resources/templates/list') return send({id,result:{resourceTemplates:[]}});
    if (apps && method === 'resources/read' && params.uri === app.resource.uri) {
      try { return send({id,result:{contents:[app.content()]}}); }
      catch { return error(id,-32603); }
    }
    if (method !== 'tools/call') return error(id,-32601);
    const args = params.arguments === undefined ? {} : params.arguments;
    if (!record(args) ||
        Object.keys(params).some(key=>!['name','arguments','_meta'].includes(key))) return error(id,-32602);
    if (params.name === tool.name && !Object.keys(args).length) return send({id,result:app.status});
    if (!apps || !app.tools.some(t=>t.name===params.name)) return error(id,-32602);
    return app.call(String(params.name),args,
      (result,done)=>{afterFlush=done;return send({id,result})},code=>error(id,code),record(params._meta)?params._meta:{});
  }

  async function run() {
    let line = '',discard=false;
    try {
      input.setEncoding('utf8');
      for await (const chunk of input) {
        const parts = String(chunk).split('\n');
        for (const [i,part] of parts.entries()) {
          if(state==='closed')return;
          if(!discard)line+=part;
          if(!app.documentLimit&&line.length>65536)return;
          // Discard malformed oversized frames until the next separator.
          if(app.documentLimit&&line.length>2*1024*1024){discard=true;line=''}
          if (i + 1 < parts.length) {
            flush=undefined;
            if(!await dispatch(line)||flush&&!await flush)return;
            if(afterFlush){
              const done=afterFlush;afterFlush=undefined;
              await done();
            }
            line='';discard=false;
          }
        }
      }
    } catch (error) {
      if (state !== 'closed' || (error as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
    } finally { await disconnect(); }
  }
  const stop = () => { void disconnect(); input.destroy(); };
  output.once('error',stop);
  output.once('close',stop);
  const done = run().finally(()=>{
    output.off('error',stop);
    output.off('close',stop);
  });
  return {state:()=>state,accountChanged:stop,done};
}

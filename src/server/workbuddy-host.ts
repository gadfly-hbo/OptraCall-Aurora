import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir,userInfo } from 'node:os';
import type { Readable, Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { panelContent, panelTools, proposal, requestLocalView, resource } from './workbuddy-panel.ts';
import { checkWorkspaceLocation } from './workbuddy-workspace.ts';
import { openWorkBuddy, reviewWorkBuddySpace } from './workbuddy-runtime.ts';

export { emptyKnowledgeSnapshot, openWorkBuddy } from './workbuddy-runtime.ts';

const versions = new Set(['2025-11-25','2025-06-18','2025-03-26','2024-11-05']);
const tool = {
  name:'aurora_connection_status',
  description:'仅检查 Aurora 本地连接器是否已连接，不读取工作空间。',
  inputSchema:{type:'object',properties:{},additionalProperties:false},
};
const status = {content:[{type:'text',text:'Aurora 本地连接器已连接。查看或办理业务请在本机确认。'}]};

export function workBuddyRegistration() {
  return {mcpServers:{aurora:{type:'stdio',command:process.execPath,args:['--no-warnings',fileURLToPath(import.meta.url)]}}};
}

function record(value: unknown): value is Record<string,unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// The local caller owns this instance. No MCP request can reach the chooser,
// mint a grant, or learn even whether a workspace is selected.
export function serveWorkBuddy(input: Readable, output: Writable,signal?:(state:'protocol'|'panel'|'connected')=>void,epoch?:()=>string) {
  const issued=new Map<string,{value:string,epoch:string}>();
  let state: 'waiting'|'negotiating'|'connected'|'closed' = 'waiting';
  let apps = false;
  let launchPending = false;
  let pending: symbol | undefined;
  let space: ReturnType<typeof openWorkBuddy> | undefined;
  let closing: Promise<void> | undefined;
  const uid = userInfo().uid;

  function revoke() {
    pending = undefined;
    if (space) {
      closing = space.close();
      space = undefined;
    }
    return closing ?? Promise.resolve();
  }
  function disconnect() {
    state = 'closed';
    return revoke();
  }
  function requireLocal() {
    if (state !== 'connected' || uid < 0 || userInfo().uid !== uid) throw Error('请重新连接并确认本人身份。');
  }
  function choose(root: string, mode: 'new'|'existing') {
    requireLocal();
    if (space) throw Error('请先释放当前空间。');
    pending = undefined;
    const preview = mode === 'existing' ? reviewWorkBuddySpace(root) : undefined;
    function checkNew() {
      if (mode !== 'new' || root !== resolve(root) || realpathSync(dirname(root)) !== dirname(root) ||
          lstatSync(root,{throwIfNoEntry:false})) throw Error('请另选新空间。');
      checkWorkspaceLocation(root);
    }
    if (!preview) checkNew();
    const ticket = pending = Symbol();
    const expires = performance.now() + 120_000;
    return Object.freeze({
      workspaceId: preview?.workspaceId,
      cancel() { if (ticket === pending) pending = undefined; },
      confirm() {
        requireLocal();
        if (ticket !== pending || performance.now() >= expires) throw Error('请重新选择空间。');
        pending = undefined;
        if (!preview) {
          checkNew();
          mkdirSync(root,{mode:0o700}); // exclusive, never reopen a prior space as new
        }
        const current = space = preview ? preview.open() : openWorkBuddy(root);
        function local() {
          requireLocal();
          if (space !== current) throw Error('空间授权已失效。');
          return current;
        }
        // The local surface can resume a record. This grants no model, discovery,
        // external delivery, or execution rights and exposes no write commands.
        return Object.freeze({
          workspaceId:current.workspace.id,
          task(id:string) { return local().task(id); },
          knowledgeVersion(id:string,version:number) { return local().knowledgeVersion(id,version); },
        });
      },
    });
  }

  function dispatch(line: string) {
    const send = (message: object) => output.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n');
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
      return send({id,result:{protocolVersion,capabilities:apps ? {tools:{},resources:{}} : {tools:{}},serverInfo:{name:'aurora',version:'1.1.0'}}});
    }
    if (state !== 'connected') return error(id,-32002);
    if (method === 'tools/list') return send({id,result:{tools:apps ? [tool,...panelTools] : [tool]}});
    if (apps && method === 'resources/list') return send({id,result:{resources:[resource]}});
    if (apps && method === 'resources/templates/list') return send({id,result:{resourceTemplates:[]}});
    if (apps && method === 'resources/read' && params.uri === resource.uri) {
      try { return send({id,result:{contents:[panelContent()]}}); }
      catch { return error(id,-32603); }
    }
    if (method !== 'tools/call') return error(id,-32601);
    const args = params.arguments === undefined ? {} : params.arguments;
    if (!record(args) ||
        Object.keys(params).some(key=>!['name','arguments','_meta'].includes(key))) return error(id,-32602);
    if (params.name === tool.name && !Object.keys(args).length) return send({id,result:status});
    if (!apps || !panelTools.some(t=>t.name===params.name)) return error(id,-32602);
    const launch = params.name === 'aurora_local_view';
    const intent = proposal(args,launch);
    if (!intent) return error(id,-32602);
    if (!launch && epoch) {
      if(issued.size>=256)issued.delete(issued.keys().next().value!);
      issued.set(intent.ref,{value:JSON.stringify(intent),epoch:epoch()});
    }
    if (!launch) return send({id,result:{content:[{type:'text',text:'请在 Aurora 面板中进入本机确认。尚未读取或保存业务资料。'}],structuredContent:intent}});
    const card=issued.get(intent.ref);
    if(epoch&&(card?card.epoch!==epoch()||card.value!==JSON.stringify(intent):
      intent.text||intent.date||intent.reply||intent.missing||!['desk','cases','knowledge','note','find','current'].includes(intent.mode)))return error(id,-32602);
    if (launchPending) return error(id,-32002);
    launchPending = true;
    return requestLocalView(intent,card?.epoch??epoch?.()).then(
      ()=>send({id,result:{content:[{type:'text',text:'已请求本机打开，请检查浏览器。'}]}}),
      ()=>error(id,-32603),
    ).finally(()=>{setTimeout(()=>{launchPending=false;},1500).unref();});
  }

  async function run() {
    let line = '';
    try {
      input.setEncoding('utf8');
      for await (const chunk of input) {
        const parts = String(chunk).split('\n');
        for (const [i,part] of parts.entries()) {
          line += part;
          if (state === 'closed' || line.length > 65536) return;
          if (i + 1 < parts.length) {
            if (!await dispatch(line)) return; // bounded output, fail closed on a stalled reader
            line = '';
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
  return Object.freeze({state:()=>state,choose,revoke,accountChanged:stop,done});
}

if (import.meta.main) {
  try {
    const [mode,id]=process.argv.slice(2);
    const file=fileURLToPath(import.meta.url);
    const base=join(homedir(),'.aurora-workbuddy');
    if(mode==='--probe'){
      panelContent();
      process.stdout.write('aurora/1/'+(await import('./root-schema.ts')).SCHEMA_VERSION);
    }else if(mode==='--setup'){
      await (await import('./workbuddy-browser.ts')).launchDesk(undefined,resolve(dirname(file),'../..'));
    }else{
      const installed=file===join(base,'app','dist/server/workbuddy.mjs');
      const guard=id||installed||mode==='--installed'?
       (await import('./workbuddy-install.ts')).running(base,id??'',file):undefined;
      if(mode==='--local-view'){
        try{await (await import('./workbuddy-browser.ts')).launchDesk(guard);}
        catch(e){guard?.close();throw e;}
      }else{
        try{await serveWorkBuddy(process.stdin,process.stdout,guard?.signal,guard?.epoch).done;}
        finally{guard?.close();}
      }
    }
  }
  catch { process.exitCode = 1; }
}

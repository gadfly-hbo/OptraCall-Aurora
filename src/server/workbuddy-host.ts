import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir,userInfo } from 'node:os';
import type { Readable, Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { panelContent, panelTools, proposal, requestLocalView, resource } from './workbuddy-panel.ts';
import { checkWorkspaceLocation } from './workbuddy-workspace.ts';
import { openWorkBuddy, reviewWorkBuddySpace } from './workbuddy-runtime.ts';

export { emptyKnowledgeSnapshot, openWorkBuddy } from './workbuddy-runtime.ts';

import {transport} from './workbuddy-transport.ts';
const status = {content:[{type:'text',text:'Aurora 本地连接器已连接。查看或办理业务请在本机确认。'}]};

export function workBuddyRegistration() {
  return {mcpServers:{aurora:{type:'stdio',command:process.execPath,args:['--no-warnings',fileURLToPath(import.meta.url)]}}};
}

// The local caller owns this instance. No MCP request can reach the chooser,
// mint a grant, or learn even whether a workspace is selected.
export function serveWorkBuddy(input: Readable, output: Writable,signal?:(state:'protocol'|'panel'|'connected')=>void,epoch?:()=>string) {
  const issued=new Map<string,{value:string,epoch:string}>();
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
  function requireLocal() {
    if (link.state() !== 'connected' || uid < 0 || userInfo().uid !== uid) throw Error('请重新连接并确认本人身份。');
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

  const link=transport(input,output,{
    version:'1.1.0',resource,content:panelContent,tools:panelTools,status,
    call(name,args,reply,error){
      const launch = name === 'aurora_local_view';
      const intent = proposal(args,launch);
      if (!intent) return error(-32602);
      if (!launch && epoch) {
        if(issued.size>=256)issued.delete(issued.keys().next().value!);
        issued.set(intent.ref,{value:JSON.stringify(intent),epoch:epoch()});
      }
      if (!launch) return reply({content:[{type:'text',text:'请在 Aurora 面板中进入本机确认。尚未读取或保存业务资料。'}],structuredContent:intent});
      const card=issued.get(intent.ref);
      if(epoch&&(card?card.epoch!==epoch()||card.value!==JSON.stringify(intent):
        intent.text||intent.date||intent.reply||intent.missing||!['desk','cases','knowledge','note','find','current'].includes(intent.mode)))return error(-32602);
      if (launchPending) return error(-32002);
      launchPending = true;
      return requestLocalView(intent,card?.epoch??epoch?.()).then(
        ()=>reply({content:[{type:'text',text:'已请求本机打开，请检查浏览器。'}]}),
        ()=>error(-32603),
      ).finally(()=>{setTimeout(()=>{launchPending=false;},1500).unref();});
    }
  },signal,revoke);
  return Object.freeze({...link,choose,revoke});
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

export type Product='aurora'|'workbuddy';
export type LoadedBuild={version:string;id:string};
export type Peer={state:'active'|'unknown'|'paused'|'revoked'|'offline';version?:string};
export type RuntimeVersion={
 product:Product;
 build?:LoadedBuild&{platform:string;arch:string;dirty:boolean};
 state:'development'|'unknown'|'error'|'dirty'|'stable'|'preview'|'source'|'conflict'|'expired'|'withdrawn'|'offline'|'pending';
 release?:string;
 source?:string;
 checked?:number;
 replaced?:boolean;
 peer?:Peer;
};

// Only these short, grammar-checked public labels can cross a link or enter feedback.
export function publicVersion(value:unknown):string|undefined{
 return typeof value==='string'&&value.length<=100&&/^(?:开发构建 · [a-f0-9]{7}|\d+\.\d+\.\d+-dev\.\d+\+g[a-f0-9]{7})$/u.test(value)?value:undefined;
}

export function versionView(data:RuntimeVersion,loaded?:LoadedBuild,english=false){
 const buddy=data.product==='workbuddy';
 const t=(zh:string,en:string)=>english?en:zh;
 const name=buddy?'Aurora for Buddy':'OptraCall-Aurora';
 const current=data.build;
 const version=publicVersion(current?.version);
 const id=current?.id;
 const display=(s:string)=>english?s.replace('开发构建','Development build'):s;
 const dev=version?display(version):t('版本未知','Unknown version');
 const mismatch=!!(version&&id&&loaded&&loaded.id!==id);
 const release=data.release&&/^\d+\.\d+\.\d+(?:-rc\.[1-9]\d*)?$/.test(data.release)?data.release:undefined;
 const {state}=data;
 const states={
  stable:t('正式版','Released'),preview:t('候选版','Release candidate'),dirty:t('含本地改动','Local changes'),
  development:t('开发版','Development'),withdrawn:t('已撤回','Withdrawn'),source:t('本机构建待核','Local build unverified'),
  conflict:t('信息不一致','Conflicting information')
 };
 const pending=t('发行待核','Release unverified');
 const reload=t('待重新加载','Reload pending');
 const stateLabel=(state==='stable'||state==='preview')&&!release?pending:
  Object.hasOwn(states,state)?states[state as keyof typeof states]:pending;
 const status=mismatch||data.replaced?reload:stateLabel;
 const title=mismatch?t('构建不同','Build mismatch'):release??dev;
 const facts:[string,string][]=[];
 let note='';
 if(mismatch){
  facts.push([buddy?'面板':t('网页','Page'),display(publicVersion(loaded.version)??t('版本未知','Unknown version'))],[t('服务','Service'),dev]);
  note=buddy?'面板与服务加载了不同的构建。':t('网页与服务加载了不同的构建。','The page and service loaded different builds.');
 }else if(!version&&loaded&&publicVersion(loaded.version)){
  facts.push([buddy?'面板':t('网页','Page'),display(loaded.version)]);
 }else if(release)facts.push([t('实际构建','Running build'),dev]);
 if(id&&/^[a-f0-9]{64}$/.test(id))facts.push([t('构建标识','Build ID'),id.slice(0,12)]);
 if(current&&['darwin','linux','win32'].includes(current.platform)&&['arm64','x64','ia32','arm'].includes(current.arch))
  facts.push([t('运行平台','Platform'),(current.platform==='darwin'?'macOS':current.platform)+' · '+current.arch]);
 if(!mismatch){
  if(data.replaced)note=t('磁盘上的新构建尚未运行。','The new build on disk is not running yet.');
  else if(state==='stable')note=buddy?'macOS 分发包已核实':t('源码发行已核实，本机重新构建并已核验。','Source release verified. Local rebuild verified.');
  else if(state==='source'){
   const source=data.source&&/^\d+\.\d+\.\d+$/.test(data.source)?' '+data.source:'';
   note=t('源码发行'+source+' 已核实，仅确认源码来源。','Source release'+source+' verified. This applies to source only.');
  }
  else if(state==='offline')note=t('当前离线，无法确认发行状态。','Offline. Release status cannot be confirmed.');
  else if(state==='expired')note=t('上次核验记录已过期。','The previous verification has expired.');
  else if(state==='error')note=t('暂时无法读取，请稍后重新打开。','Unable to read version information. Reopen later.');
  else if(state==='unknown')note=t('当前服务未提供构建信息。','The service supplied no build information.');
 }
 if((mismatch||data.replaced)&&['withdrawn','conflict','expired'].includes(state))note+=' '+stateLabel;
 const time=data.checked?t('上次核实','Last verified')+' · '+new Date(data.checked).toISOString().slice(0,16).replace('T',' ')+' UTC':'';
 const p=data.peer,peerVersion=publicVersion(p?.version);
 const other=buddy?'OptraCall-Aurora':'Aurora for Buddy';
 const peer=!p?'':p.state==='offline'?t('连接已断开','Disconnected'):p.state==='revoked'?t('授权已撤销','Authorization revoked'):
  p.state==='paused'?t('联用已暂停','Connection paused'):other+' · '+(p.state==='active'&&peerVersion?display(peerVersion):t('版本与能力未知','Version and capabilities unknown'));
 const capability=p?.state==='active'&&peerVersion?t('已核能力 · 查看授权任务','Verified capability · View authorized tasks'):'';
 const copy=[name,title,status,...(status!==stateLabel?[stateLabel]:[]),...facts.map(([k,v])=>k+' · '+v)].join('\n');
 return {name,title,status,note,time,facts,peer,capability,copy,warn:status===reload||!['stable','preview','development'].includes(state)};
}

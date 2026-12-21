const token=location.hash.slice(1);
history.replaceState(null,'','/');
const page=document.querySelector('#content'),notice=document.querySelector('[role=status]'),dialog=document.querySelector('dialog');
let busy=false,installed,clearKey;
function show(text){notice.textContent=text;notice.hidden=!text;}
function render(v){
 clearKey=v.clearKey;
 installed=v.state!=='new';
 if(!installed){
  page.innerHTML=`<h1>为 WorkBuddy 添加 Aurora</h1>
   <p>用 Case 推进工作，用知识保留依据。</p>
   <div class="stack"><div class="row">运行环境 <b>安装包内置</b></div>
   <div class="row">业务数据 <b>保存在这台 Mac 上</b></div>
   <div class="row">智能起草 <b>使用 WorkBuddy 账号与额度</b></div></div>
   ${v.personal?'<small>一并安装普通对话技能 aurora-decisions。已有同名自定义技能将保留。资料保存在本机，相关内容可由 WorkBuddy 和在线模型处理并保留在会话中。</small>':''}
   <button class="primary" data-op="install">安装并连接 WorkBuddy</button>
   <small>下一步在 WorkBuddy 添加并信任连接器。安装自检不会调用模型。</small>
   ${v.clearKey?'<details><summary>管理已保留的数据</summary><button data-op="askClear">清除个人插件数据</button></details>':''}`;
  return;
 }
 const live=v.state==='connected';
 const idle=v.personal&&!live&&v.hint==='connected';
 page.innerHTML=`<div class="row"><h1>${live?'已连接':idle?'曾连接，当前未运行':'等待连接'}</h1><span class="tag good">本地已安装</span></div>
  ${live?'<p>上次检查时连接器已就绪。请在 WorkBuddy 中打开 Aurora 工作台。</p>':
   idle?'<p>上次握手成功，当前未保持连接。请在 WorkBuddy 打开 Aurora，若已停用请重新启用。</p>':
   '<p>在 WorkBuddy 打开「专家·技能·连接器 → 连接器 → 自定义连接器」，仅添加下方 Aurora 项。保存后确认信任。</p>'}
  ${v.personal?'<p>'+(v.skill==='ready'?'已安装配套技能 aurora-decisions。若普通对话未调用，请在技能中检查启用状态并新开会话。':v.skill==='conflict'?'配套技能未就绪。请在 WorkBuddy 核对同名技能和目录权限，原内容已保留。':'请先启动 WorkBuddy，再安装配套技能。')+'</p>':''}
  ${v.personal&&v.skill!=='ready'?'<button data-op="skill">安装配套技能</button>':''}
  ${v.personal?'<small>请只启用 aurora_personal。使用过旧版时请先停用 aurora 连接器及 aurora-workbuddy 技能，避免打开旧面板。</small>':''}
  ${live?'<button data-op="status">重新检查连接</button>':''}
  <details ${live?'':'open'}><summary>连接器配置</summary>
   <p>${v.personal?'“添加 MCP”可能显示全部配置。已有连接器时，请保留原内容，勾选下方选项后在 mcpServers 最后一项末尾粘贴（含逗号），不要整段替换或覆盖同名项。':'可选技能在安装包的 dist/skills/aurora-workbuddy。'}</p>
   ${v.personal?'<label><input type="checkbox" id="merge">已有其他连接器，只显示要追加的条目</label>':''}
   <textarea aria-label="Aurora 配置" readonly></textarea>
   <div class="row"><button data-op="copy">复制配置</button><button data-op="status" class="primary">检查连接</button></div>
  </details>
  ${v.hint==='protocol'?'<p>上次连接的协议版本不兼容。请核对 WorkBuddy 版本后重连。</p>':v.hint==='panel'?'<p>上次连接未声明应用面板支持。请检查 WorkBuddy 版本和连接器类型。</p>':''}
  <small>${v.personal?'本机空间按系统用户独立保存，同一系统用户下共用。相关资料可进入 WorkBuddy 及在线模型。':'尚未授权模型读取本机资料。'}如果之前拒绝了信任，请在自定义连接器中重新启用并信任。若启动失败，请核对安装包和配置后重试。</small>
  <details><summary>更新与卸载</summary><p>请先断开连接并保存工作。更新失败时保留原版本和业务资料。</p>
  <div class="row"><button data-op="upgrade">更新本机组件</button>${v.rollback?'<button data-op="rollback">回退版本</button>':''}
  <button data-op="confirm">卸载本机组件</button></div></details>`;
 const area=page.querySelector('textarea'),merge=page.querySelector('#merge');
 area.value=JSON.stringify(v.config,null,2);
 if(merge)merge.onchange=()=>{
  area.value=merge.checked?','+JSON.stringify(v.config.mcpServers,null,2).slice(1,-1).trimEnd():JSON.stringify(v.config,null,2);
 };
}
async function run(action){
 if(busy)return;
 show('');
 if(action==='confirm'||action==='askClear'){
  const clear=action==='askClear';
  dialog.querySelector('h2').textContent=clear?'清除个人插件数据':'卸载本机组件';
  dialog.querySelector('p').textContent=clear?
   '将永久删除该系统用户的 WorkBuddy 个人插件任务、知识、附件、回执和所有本机备份，无法撤销。不会删除宿主会话或其他产品的数据。':
   (page.querySelector('#merge')?'移除程序、回退版本和本插件安装且未被修改的技能。':'仅移除程序和回退版本。')+'保留业务记录和备份。请先在 WorkBuddy 移除对应连接器。';
  const button=dialog.querySelector('button:last-child');
  button.dataset.op=clear?'clear':'remove';
  button.textContent=clear?'确认永久清除':'确认卸载';
  return dialog.showModal();
 }
 if(action==='cancel')return dialog.close();
 if(action==='copy'){
  const area=page.querySelector('textarea');
  try{await navigator.clipboard.writeText(area.value);show('已复制 Aurora 配置');}
  catch{area.select();show('请复制选中的配置');}
  return;
 }
 dialog.close();busy=true;document.body.setAttribute('aria-busy','true');
 try{
  const r=await fetch('/local',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,confirm:action==='clear'?clearKey:undefined})});
  const v=await r.json();
  if(!r.ok)throw Error(v.code);
  render(v);
  if(action==='clear')show('已清除本机个人插件数据。');
  if(action==='remove')show(v.skill==='conflict'?'已卸载程序，业务空间与未确认归属的技能已保留。':'已卸载，业务空间已保留。');
  if(action==='rollback'||action==='upgrade')show(v.damaged?'已切回可用版本，损坏的程序目录已保留。请重新连接。':'版本已切换，请重新连接。');
 }catch(e){
  if(installed===undefined)page.innerHTML='<button data-op="status">重新检查</button>';
  show(e.message==='INSTALL_BUSY'?'仍有连接、工作台或后台任务，或原空间需要核对。请返回原入口，安全释放后重试。':
   '无法确认组件完整性或连接已过期。请重新打开安装包核对。');
 }finally{busy=false;document.body.removeAttribute('aria-busy');}
}
document.addEventListener('click',e=>{if(e.target.dataset.op)void run(e.target.dataset.op);});
void run('status');

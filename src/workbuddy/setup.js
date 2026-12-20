const token=location.hash.slice(1);
history.replaceState(null,'','/');
const page=document.querySelector('#content'),notice=document.querySelector('[role=status]'),dialog=document.querySelector('dialog');
let busy=false,installed;
function show(text){notice.textContent=text;notice.hidden=!text;}
function render(v){
 installed=v.state!=='new';
 if(!installed){
  page.innerHTML=`<h1>为 WorkBuddy 添加 Aurora</h1>
   <p>用 Case 推进工作，用知识保留依据。</p>
   <div class="stack"><div class="row">运行环境 <b>安装包内置</b></div>
   <div class="row">业务数据 <b>保存在这台 Mac 上</b></div>
   <div class="row">智能起草 <b>使用 WorkBuddy 账号与额度</b></div></div>
   <button class="primary" data-op="install">安装并连接 WorkBuddy</button>
   <small>下一步在 WorkBuddy 添加并信任连接器。安装自检不会调用模型。</small>`;
  return;
 }
 const live=v.state==='connected';
 page.innerHTML=`<div class="row"><h1>${live?'已连接':'等待连接'}</h1><span class="tag good">本地已安装</span></div>
  ${live?'<p>上次检查时连接器已就绪。请在 WorkBuddy 中打开 Aurora 工作台，确认使用的本机空间。</p>':
   '<p>在 WorkBuddy 打开「专家·技能·连接器 → 连接器 → 自定义连接器」，仅添加下方 Aurora 项。保存后确认信任。</p>'}
  ${live?'<button data-op="status">重新检查连接</button>':''}
  <details ${live?'':'open'}><summary>连接器配置</summary>
   <p>可选技能在安装包的 dist/skills/aurora-workbuddy。请保留其他连接器。已有 mcpServers 时，仅合并其中的 aurora 项。</p>
   <textarea aria-label="Aurora 配置" readonly></textarea>
   <div class="row"><button data-op="copy">复制配置</button><button data-op="status" class="primary">检查连接</button></div>
  </details>
  ${v.hint==='protocol'?'<p>上次连接的协议版本不兼容。请核对 WorkBuddy 版本后重连。</p>':v.hint==='panel'?'<p>上次连接未声明应用面板支持。请检查 WorkBuddy 版本和连接器类型。</p>':''}
  <small>尚未授权模型读取本机资料。若未连接，请核实已安装、登录且支持应用面板，检查配置和信任状态后重试。</small>
  <details><summary>更新与卸载</summary><p>请先断开连接并保存工作。更新失败时保留原版本和业务资料。</p>
  <div class="row"><button data-op="upgrade">更新本机组件</button>${v.rollback?'<button data-op="rollback">回退版本</button>':''}
  <button data-op="confirm">卸载本机组件</button></div></details>`;
 page.querySelector('textarea').value=JSON.stringify(v.config,null,2);
}
async function run(action){
 if(busy)return;
 show('');
 if(action==='confirm')return dialog.showModal();
 if(action==='cancel')return dialog.close();
 if(action==='copy'){
  const area=page.querySelector('textarea');
  try{await navigator.clipboard.writeText(area.value);show('已复制 Aurora 配置');}
  catch{area.select();show('请复制选中的配置');}
  return;
 }
 dialog.close();busy=true;document.body.setAttribute('aria-busy','true');
 try{
  const r=await fetch('/local',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action})});
  const v=await r.json();
  if(!r.ok)throw Error(v.code);
  render(v);
  if(action==='remove')show('已卸载，业务空间已保留。');
  if(action==='rollback'||action==='upgrade')show(v.damaged?'已切回可用版本，损坏的程序目录已保留。请重新连接。':'版本已切换，请重新连接。');
 }catch(e){
  if(installed===undefined)page.innerHTML='<button data-op="status">重新检查</button>';
  show(e.message==='INSTALL_BUSY'?'仍有连接、工作台或后台任务，或原空间需要核对。请返回原入口，安全释放后重试。':
   '无法确认组件完整性或连接已过期。请重新打开安装包核对。');
 }finally{busy=false;document.body.removeAttribute('aria-busy');}
}
document.addEventListener('click',e=>{if(e.target.dataset.op)void run(e.target.dataset.op);});
void run('status');

import {VersionInformation} from './runtime-version.tsx';
import {Monthly} from './business.tsx';
import {Continuity} from './memory-work.tsx';
import {LinkManager} from "./personal-link.tsx";
import {uiText,uiLabel,inEnglish} from './language.ts';
import {WorkspaceRenameDialog} from './workspace-rename.tsx';
import {MailBook} from './six-mail.tsx';
import {useEffect,useRef,useState} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {Usage} from '../shared/assistant.ts';
import {usePolicy,Limits,CheckPreferences} from './assistant-policy.tsx';
import {isBook} from './dispatch-accounts.tsx';
import {createManagementClient} from './management-api.ts';
import {read as cloudView} from './cloud-settings.tsx';
import {SettingsPage} from './local-settings.tsx';
import {ModelSettings} from './model-settings.tsx';
import type {Theme} from './device-preferences.ts';
import {SuggestText} from './quick-note.tsx';
import {Option,Sheet} from './six-layer.tsx';

export const views=['信箱','表格','看板'];
export const sorts=['默认顺序','最近变化','截止日期','名称'];
export const defaults={view:'信箱',sort:'默认顺序',cases:'列表'};
export type Display=typeof defaults;
const themes={system:'跟随系统',light:'浅色',dark:'深色'};
const titles={versionInfo:"版本信息",agents:"本机 Agent",profile:'空间资料',space:'空间菜单',settings:'设置',appearance:'外观与显示',view:'显示方式',sort:'排序',cases:'Case 显示方式',model:'模型与权限',provider:'处理方',grants:'使用范围',limits:'例外',checks:'新交付自动核对',usage:'用量与记录',mail:'邮箱与联系人',cloud:'知识云连接',backup:'本地数据与备份',help:'使用帮助',intro:'简短指引',issue:'整理问题描述'};
export type Panel=keyof typeof titles;
type Props={caseId:string;task:string;directory:ManagementDirectory;panel:Panel;open(p:Panel):void;close():void;theme:Theme;apply(t:Theme):void;change(p:Partial<Display>):void;prefs:Display;changed():void;history():void;context:string};
const parents:Partial<Record<Panel,Panel>>={versionInfo:'settings',agents:"settings",profile:'space',settings:'space',appearance:'settings',view:'appearance',sort:'appearance',cases:'appearance',model:'settings',provider:'model',grants:'model',limits:'model',checks:'model',usage:'model',mail:'settings',cloud:'settings',backup:'settings',help:'space',issue:'help',intro:'help'};
const tips={
 快记:'一句话按回车记录。粘贴多行时，先确认任务名称，正文保留为本人稿。',
 任务:'打开一项查看工作要求。编辑后保存新版才会改变正式要求。',
 Case:'标题菜单切换列表与卡片。连接图标打开全局或本案星图，Shift + G 临时查看。从本案创建任务会带入当前 Case。跨案引用不改变任务归属。',
 协作:'发送前核对要求版本、收件人和资料。结果未明时先查原回执。',
 知识:'先核对来源和适用范围。引用保留当时的准确版本。',
 星图:'点选节点查看原对象。切换列表可查找同一批对象。',
 键盘操作:'⌘ N 快记，⌘ K 搜索，F1 帮助，Esc 关闭当前层。'
};
function Problem({w,a}:{w:string;a:string}){
 const [text,set]=useState(''),field=useRef<HTMLTextAreaElement>(null),[message,tell]=useState('');
 return <div className="sx-form"><label>{uiText("遇到了什么？")}<textarea data-focus ref={field} value={text} rows={7} placeholder={uiText("写下在哪一步、发生了什么、希望怎样处理")} onChange={e=>{set(e.target.value);tell('')}}/></label>
 <SuggestText w={w} a={a} label="整理问题" value={text} apply={set} field={field}/>
 <p className="sx-muted">{uiText("只使用你填写的描述，不附原文、日志或账号资料。请勿填写密钥。")}</p>
 <div className="sx-end"><button onClick={()=>{set('');tell('')}}>{uiText("清空")}</button>
 <button className="sx-main" disabled={!text.trim()} onClick={async()=>{try{await navigator.clipboard.writeText(text);tell('已复制')}catch{tell('请选中文字后手动复制')}}}>{uiText("复制描述")}</button></div>
 <span role="status">{uiLabel(message)}</span></div>
}
export function SixSettings({caseId,task,directory,panel,open,close,theme,apply,prefs,change,changed,history,context}:Props){
 const w=directory.workspace.id,a=directory.actor.id;
 const [monthly,plan]=useState(false);
 const state=usePolicy(w,a,!['versionInfo','agents','space','profile','backup','help','intro','appearance','sort','view','cases'].includes(panel));
 const {policy:p,api}=state;
 const [rows,display]=useState<Usage[]>(),[failed,fail]=useState(false),[confirm,ask]=useState(false);
 useEffect(()=>{
  if(panel!=='usage')return;
  let live=true;display(undefined);fail(false);
  api.usage().then(r=>{if(live)display(r)},()=>{if(live)fail(true)});
  return()=>{live=false}
 },[api,panel,p?.epoch]);
 const [mail,setMail]=useState('读取中'),[cloud,setCloud]=useState('读取中');
 useEffect(()=>{
  if(panel!=='settings')return;
  let live=true;
  void createManagementClient().request('/api/dispatch/accounts',isBook).then(x=>{
   if(live)setMail(x.accounts.length?x.accounts.length+' 个邮箱':'未配置')
  },()=>{if(live)setMail('待核')});
  void cloudView(w,a).then(x=>{
   if(live)setCloud(x.verifiedNow?'已核实':x.current&&x.current.state!=='disconnected'?'待核实':'未连接')
  },()=>{if(live)setCloud('待核')});
  return()=>{live=false}
 },[panel,w,a]);
 const status=!p?'读取中':p.state==='paused'?'已暂停':p.state==='revoked'?'已撤销':p.grant?.mode==='once'?'仅本次':p.grant&&!p.valid?'需重新确认':({off:'尚未开启',active:'已授权',paused:'已暂停',revoked:'已撤销'})[p.state];
 const parent=parents[panel],option=(k:Panel,value?:string)=><Option name={uiLabel(titles[k])} value={k==='provider'?value:k==='mail'&&value?.endsWith(' 个邮箱')?value.split(' ')[0]+uiText(' 个邮箱'):uiLabel(value)} click={()=>open(k)}/>;
 const current=tips[context as keyof typeof tips]??tips.快记;
 const section=panel==='mail'?1:panel==='cloud'?2:0;
 if(panel==='profile')return <WorkspaceRenameDialog onRefresh={changed} w={w} actor={directory.actor} back={()=>open('space')} onClose={close} onSaved={()=>{close();changed()}}/>;
 if(panel==='backup')return <SettingsPage initialSection={3} workspace={directory.workspace} actor={directory.actor}
  theme={theme} appearance={()=>open('appearance')} sheet={{back:()=>open('settings'),close}}/>;
 if(panel==='mail')return <MailBook w={w} back={()=>open('settings')} close={close}/>;
 if(panel==='limits'&&p)return <Limits state={state} close={()=>open('model')}/>;
 return <Sheet key={panel} title={uiLabel(titles[panel])} style={panel==='space'?'workspace':'side'} close={close} back={parent?()=>{ask(false);open(parent)}:undefined}>
 {panel==='space'&&<><Option name={directory.workspace.name} value={uiText("空间资料")} click={()=>open('profile')}/>{option('settings')}{option('help')}</>}
 {panel==='settings'&&<>{option('appearance',themes[theme])}{option('model',status)}{option('agents')}{option('mail',mail)}{option('cloud',cloud)}{option('backup')}{option('versionInfo')}</>}
 {panel==='versionInfo'&&<VersionInformation/>}
 {panel==='agents'&&<LinkManager caseId={caseId} task={task} close={close}/>}
 {panel==='appearance'&&<><h3>{uiText("本机外观")}</h3>{(Object.keys(themes) as Theme[]).map(t=><Option key={t} name={uiLabel(themes[t])} selected={theme===t} click={()=>apply(t)}/>)}
 <h3>{uiText("任务")}</h3>{option('view',prefs.view)}{option('sort',prefs.sort)}<h3>Case</h3>{option('cases',prefs.cases)}
 <button className="text-link" onClick={()=>{change(defaults);apply('light')}}>{uiText("恢复默认显示")}</button></>}
 {(['view','sort','cases'] as const).map(k=>k===panel&&(k==='view'?views:k==='sort'?sorts:['列表','卡片']).map(v=><Option key={v} name={uiText(v)} selected={prefs[k]===v} click={()=>{change({[k]:v});open('appearance')}}/>))}
 {panel==='model'&&<><p className="sx-muted">{uiText("当前状态　")}{uiText(status)}</p>{option('provider',p?.model||uiText('未配置'))}{option('grants',status)}{option('limits',p?String(Object.keys(p.limits).length):'')}{option('checks',p?.auto?'开启':inEnglish()?'Off':'关闭')}{option('usage')}
 {p&&<Option name={uiText("成果提炼提示")} value={p.tips?uiText('开启'):inEnglish()?'Off':'关闭'} click={()=>void state.save({type:'tips',value:!p.tips})}/>}
 <p className="sx-muted">{uiText("提炼提示只在本地显示，不提交内容。没有模型也能手工办理。")}</p></>}
 {panel==='provider'&&<ModelSettings w={w} a={a}/>}
 {panel==='grants'&&p&&<><h3>{p.model||uiText('未配置模型')}</h3><p>{uiText(status)}　{p.grant?uiLabel(({case:'指定 Case',work:'当前工作及关联资料',custom:'自定义资料',workspace:'工作空间',once:'仅本次'})[p.grant.mode]):uiText('使用时确认范围')}</p>
 {p.grant&&<p>{p.grant.processor} · {p.grant.future?uiText('包含新增'):uiText('不含新增')} · {p.grant.business?uiText('业务资料'):uiText('无业务资料')} · {p.grant.knowledge?uiText('知识'):uiText('无知识')}</p>}
 <p className="sx-muted">{uiText("关闭跨工作发现会停止新增和取用个人业务记忆。")}{uiText("扩大范围须在对应工作中重新授权。暂停或撤销不能收回已经提供的资料。")}</p>
 {p.grant&&<><button className="sx-option" disabled={p.state==='paused'&&!p.valid} onClick={()=>void state.save({type:p.state==='paused'?'resume':'pause'})}>{p.state==='paused'?uiText('恢复原授权'):uiText('暂停后续请求')}</button>
 <Option name={uiText("撤销授权…")} click={()=>ask(true)}/></>}
 {confirm&&<div className="sx-end"><button onClick={()=>ask(false)}>{uiText("取消")}</button><button className="sx-main" onClick={async()=>{if(await state.save({type:'revoke'}))ask(false)}}>{uiText("确认撤销")}</button></div>}
 <label><input type="checkbox" checked={p.discovery} onChange={()=>void state.save({type:'discovery',value:!p.discovery})}/>{uiText(" 允许跨工作发现")}</label></>}
 {panel==='grants'&&p&&<>{p.localBusiness&&<Option name={inEnglish()?'Business learning':'业务学习'} value={p.continuity?.monthly?.toLocaleString()} click={()=>plan(true)}/>}
 {monthly&&<Monthly w={w} state={state} close={()=>plan(false)}/>}
 {(!p.localBusiness||p.continuity&&!p.continuity.monthly)&&<Continuity key={p.revision} state={state}/>}</>}
 {panel==='checks'&&p&&<CheckPreferences inline state={state} compact={false}/>}
 {panel==='usage'&&<><p>{failed?uiText('使用记录读取失败'):rows?uiText('最近 ')+rows.length+uiText(' 条记录'):uiText('正在读取…')}</p>
 <Option name={uiText("旧讨论记录")} click={history}/>{rows?.map((r,i)=><details key={i}><summary>{r.purpose} · {r.state}</summary>{r.at}　{r.processor||r.recipient}<p>{r.object}</p>{r.passages.join(' · ')}</details>)}</>}
 {section>0&&<SettingsPage initialSection={section} workspace={directory.workspace} actor={directory.actor} theme={theme} appearance={()=>open('appearance')}/>}
 {panel==='help'&&<><h3>{uiText("当前 · ")}{uiText(context)}</h3><p>{uiText(current)}</p>{Object.entries(tips).map(([k,v])=>k!==context&&<details key={k}><summary>{uiText(k)}</summary><p>{uiText(v)}</p></details>)}
 <Option name={uiText("重看简短指引")} click={()=>open('intro')}/>{option('issue')}</>}
 {panel==='intro'&&<><h3>{uiText("从一件事开始")}</h3><p>{uiText(tips.快记)}</p><p>{uiText(tips.Case)}</p><p>{uiText(tips.知识)}</p><button className="text-link" onClick={close}>{uiText("跳过指引")}</button></>}
 {panel==='issue'&&<Problem w={w} a={a}/>}
 {state.error&&<p role="alert">{uiLabel(state.error)}</p>}
 </Sheet>
}

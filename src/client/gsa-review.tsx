import {useLayoutEffect,useMemo,useRef,useState,type MutableRefObject} from 'react';
import {useEditing} from './gsa-presence.ts';
import {WorkEditor,WorkSummary,type Available} from './gsa-work.tsx';
import {reviewTree,type ActionEdit,type Content,type PlanNode,type ReviewChange} from '../shared/gsa.ts';
import {Dialog,Icon} from './ui.tsx';
import {uiText} from './language.ts';
import './gsa-review.css';

type Tree=ReturnType<typeof reviewTree>;
type Editor={kind:'edit'|'add'|'strategy';node:PlanNode};
export type ReviewPosition={scroll:number;selected:string;editing?:boolean};
type Props={
 draftId:string;materials:Available;content:Content;busy:boolean;linked?:{name:string;criterion:string;version:number}|undefined;
 revision:number;savedCopy:boolean;versions():void;position:MutableRefObject<ReviewPosition>;back():void;later():void;impact():void;
 save(change:ReviewChange):Promise<boolean>;
};

function EditorDialog({editor,tree,save,busy,close,materials}:{materials:Available;editor:Editor;tree:Tree;save:Props['save'];busy:boolean;close():void}){
 const {node,kind}=editor,editing=kind==='edit',strategy=kind==='strategy';
 const [assignee,assign]=useState(editing?node.assignee:'');
 const [work,amend]=useState<ActionEdit>({});
 const [step,setStep]=useState<'fields'|'transfer'|'remove'>('fields');
 const [title,name]=useState(editing?node.title:''),[brief,note]=useState(editing?node.brief:'');
 const [parent,move]=useState(editing?node.parent:node.nodeId),[error,warn]=useState('');
 const goal=editing&&node.kind==='goal',action=kind==='add'||editing&&node.kind==='action';
 const value:PlanNode={...(editing?node:{nodeId:'',kind:'action',dependencies:[],due:''}),assignee,title,brief,parent,...work};
 const label=tree.labels.get(node.nodeId);
 const impacted=tree.groups.find(g=>g.strategy===node)?.actions??[];
 const dependencies=[tree.goal,...tree.groups.flatMap(g=>[g.strategy,...g.actions])].filter(n=>n.dependencies.includes(node.nodeId));
 const last=editing&&action&&tree.groups.find(g=>g.strategy.nodeId===node.parent)?.actions.length===1;
 const fields=step==='fields',transfer=step==='transfer';
 const blocked=!fields&&(dependencies.length>0||transfer&&tree.groups.length===1||!!last);
 const caption=transfer?uiText('删除策略并改挂行动'):step==='remove'?uiText('移除此行动'):
  strategy?uiText('添加策略'):kind==='add'?uiText('添加行动'):goal?uiText('修改目标'):
  node.kind==='strategy'?uiText('修改策略'):uiText('编辑行动')+' '+label;
 const titleLabel=uiText(action?'任务名称':goal?'目标名称':'策略');
 const briefLabel=uiText(strategy?'首项行动':action?'工作要求':goal?'判断标准':'策略说明');
 const select=useRef<HTMLSelectElement>(null);
 const cancel=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{if(!fields)(select.current??cancel.current)?.focus()},[step]);
 async function submit(){
  if(busy||blocked)return;
  if(fields&&(!title.trim()||strategy&&!brief.trim()))return warn('请填写名称和必填项。');
  if(transfer&&!parent)return warn('请先选择接收策略。');
  if(last&&parent!==node.parent)return warn('不能留下空策略。请从修改策略中改挂并删除。');
  if(fields&&action&&value.day&&!value.mode)return warn('请先选择办理方式。');
  if(fields&&action&&value.scope==='task'&&(!brief.trim()||!value.deliverable?.trim()||!value.acceptance?.trim()))
   return warn('请补齐工作要求、交付要求和验收方法。');
  const nodeId=node.nodeId;
  const change:ReviewChange=transfer?{type:'transfer',nodeId,to:parent!,children:impacted.map(n=>n.nodeId)}:
   step==='remove'?{type:'remove',nodeId}:strategy?{type:'strategy',title,first:brief}:
   editing?{type:'edit',nodeId,title,brief,parent,...(action?{assignee,work}:{})}:{type:'add',parent:parent!,title,brief,assignee,work};
  if(await save(change))close();
  else warn('未保存，请核对节点、内容长度和草稿容量。');
 }
 return <Dialog title={caption} className="gr-dialog" busy={busy} onClose={close} isolateCancel>
 <form onSubmit={e=>{e.preventDefault();void submit()}}>
 <fieldset disabled={busy}>
 {fields?<><label>{titleLabel}
 <textarea aria-label={titleLabel} rows={1} required maxLength={30000} value={title} onChange={e=>name(e.target.value)}/></label>
 <label>{briefLabel}
 <textarea aria-label={briefLabel} rows={3} required={strategy} maxLength={30000} value={brief} onChange={e=>note(e.target.value)}/></label></>:
 <><p>{label} · {node.title}</p>
 {transfer&&<><p>{uiText('以下行动会一起改挂，原分工和前提保留。')}</p>
 {impacted.map(a=><p key={a.nodeId}><b>{tree.labels.get(a.nodeId)}</b>　{a.title}</p>)}</>}
 {dependencies.length>0?<p>{uiText('仍有节点依赖此项，暂不能移除。')}{dependencies.map(n=>tree.labels.get(n.nodeId)).join(' · ')}</p>:
 blocked&&<p>{uiText(transfer?'请先新增另一条策略，再改挂。':'请先补充行动，避免留下空策略。')}</p>}</>}
 {!blocked&&(transfer||fields&&action)&&<label>{uiText('所属策略')}
 <select aria-label={uiText('所属策略')} ref={select} value={parent??''} onChange={e=>{move(e.target.value);warn('')}}>
 {transfer&&<option value="">{uiText('请选择接收策略')}</option>}
 {tree.groups.map(({strategy:s})=>(!transfer||s!==node)&&<option key={s.nodeId} value={s.nodeId}>{tree.labels.get(s.nodeId)} · {s.title}</option>)}
 </select></label>}
 {fields&&action&&<label>{uiText('负责人')}
 <textarea aria-label={uiText('负责人')} rows={1} maxLength={30000} value={assignee} onChange={e=>assign(e.target.value)}/>
 <small>{uiText('仅修改草稿，不发起交接。')}</small></label>}
 {fields&&action&&<WorkEditor original={editing?node:undefined} value={value} actions={tree.groups.flatMap(g=>g.actions)} labels={tree.labels}
  materials={materials} change={x=>{amend(old=>({...old,...x}));warn('')}}/>}
 {fields&&editing&&!goal&&<button type="button" className="text-link" onClick={()=>{
  warn('');move('');setStep(action?'remove':'transfer');
 }}>{uiText(action?'移除此行动':'删除策略')}</button>}
 {error&&<p role="alert">{uiText(error)}</p>}
 </fieldset>
 <div className="gr-controls"><button ref={cancel} type="button" disabled={busy} onClick={close}>{uiText('取消')}</button>
 {!blocked&&<button type="submit" className="gs-primary" disabled={busy}>
 {uiText(transfer?'改挂并删除策略':step==='remove'?'确认移除':editing&&!action?'保存修改':'保存草稿')}</button>}</div>
 </form></Dialog>;
}

export function DraftReview({draftId,materials,content,busy,linked,revision,savedCopy,versions,position,back,later,impact,save}:Props){
 const tree=useMemo(()=>reviewTree(content.nodes!),[content]);
 const {goal,groups,labels}=tree;
 const [editor,open]=useState<Editor>();
 const mayEdit=useEditing(draftId,!!editor);
 const root=useRef<HTMLDivElement>(null);
 const count=groups.reduce((n,g)=>n+g.actions.length,0);
 function focusNode(id:string){
  const el=root.current?.querySelector<HTMLButtonElement>('[data-node="'+id+'"]');
  el?.focus({preventScroll:true});return el;
 }
 useLayoutEffect(()=>{
  const main=root.current!.closest('.sx-main-area')!;
  main.scrollTop=position.current.scroll;
  if(position.current.selected)focusNode(position.current.selected);
 },[position]);
 function resume(){
  position.current.scroll=root.current!.closest('.sx-main-area')!.scrollTop;
  back();
 }
 function edit(node:PlanNode,kind:Editor['kind']='edit'){
  position.current.editing=true;position.current.selected=node.nodeId;open({node,kind});
 }
 async function saveAndFocus(change:ReviewChange){
  const ok=await save(change);
  if(ok&&editor){
   const n=editor.node;
   const id=change.type==='transfer'?change.to:change.type==='remove'?n.parent!:change.type==='add'?change.parent:n.nodeId;
   position.current.selected=id;
   requestAnimationFrame(()=>focusNode(id)?.scrollIntoView({block:'nearest'}));
  }
  return ok;
 }
 return <div className="gr" ref={root}>
 <div className="gr-intent"><strong>{uiText('我的意图')}</strong>　{content.intent}</div>
 {savedCopy&&<p role="status">{uiText('另一窗口已更新。你的修改已另存为副本。')}</p>}
 <section className="gr-goal"><Icon name="target" size={24}/><div>
 <strong>G · {uiText(linked?'沿用原主目标':'目标')}{linked?' V'+linked.version:''}</strong>
 <h2>{linked?.name??goal.title}</h2><p>{linked?.criterion??goal.brief}</p>
 {linked&&(goal.title!==linked.name||goal.brief)&&<p>{uiText('本轮提议')} · {goal.title}{goal.brief&&' · '+goal.brief}</p>}</div>
 {!linked&&<button data-node={goal.nodeId} aria-label={uiText('修改目标')} onClick={()=>edit(goal)}><Icon name="edit"/></button>}</section>
 <div className="gr-tree">{groups.map(({strategy:s,actions})=>
 <section className="gr-group" key={s.nodeId}>
 <div className="gr-head"><b>{labels.get(s.nodeId)} · {uiText('策略')}</b><h3>{s.title}</h3>
 <button data-node={s.nodeId} aria-label={uiText('修改策略')+' '+labels.get(s.nodeId)} onClick={()=>edit(s)}><Icon name="edit"/></button>
 <button className="text-link" onClick={()=>edit(s,'add')}>{uiText('＋ 行动')}</button></div>
 {s.brief&&<p>{s.brief}</p>}
 <div className="gr-list">{actions.map(a=><button key={a.nodeId} data-node={a.nodeId} className="gr-action" onClick={()=>edit(a)}>
 <span>{labels.get(a.nodeId)}</span><div className="gw-name"><strong>{a.title}</strong><WorkSummary node={a}/></div>
 <span className="gr-owner">{a.assignee||uiText('待分工')}</span>
 <Icon name="chevron" size={15}/></button>)}</div>
 </section>)}</div>
 <button className="text-link" onClick={()=>edit(goal,'strategy')}>{uiText('＋ 策略')}</button>
 {[content.constraints,content.questions].map((items,i)=>items.length>0&&<details key={i} open={i===1}>
 <summary>{uiText(i?'待定':'已记录的条件')} · {items.length}</summary>
 {items.map((x,j)=><p key={j}>{x}</p>)}</details>)}
 <p className="gr-hint">{uiText('仅修改本人草稿，不创建任务，不发送资料。')}</p>
 <footer><button disabled={busy} onClick={resume}><span aria-hidden="true">✧　</span>{uiText('继续讨论')}</button>
 <button className="text-link" disabled={busy} onClick={versions}>{uiText('版本')} {revision}</button>
 <small>{count} {uiText('项行动')}</small>
 <button disabled={busy} onClick={later}>{uiText('稍后提交')}</button>
 <button disabled={busy} className="gi-open" onClick={()=>{
  position.current.scroll=root.current!.closest('.sx-main-area')!.scrollTop;impact()
 }}>{uiText('查看影响')}</button></footer>
 {editor&&mayEdit&&<EditorDialog materials={materials} editor={editor} tree={tree} busy={busy} close={()=>{position.current.editing=false;open(undefined)}} save={saveAndFocus}/>}
 </div>;
}

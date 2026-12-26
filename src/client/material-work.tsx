import {uiText,uiLabel} from './language.ts';
import {ProductNavigation} from './navigation-context.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {useContext,useEffect,useRef,useState} from 'react';
import type {MaterialPreview,MaterialSelection} from '../shared/material-contracts.ts';
import type {TaskRoot} from '../shared/root-contracts.ts';
import type {BriefVersion} from '../shared/brief-contracts.ts';
import type {TaskFormRequest} from './task-forms.tsx';
import {createMaterialsClient} from './material-api.ts';
import {followupPreparation,knowledgeMaterialDraft,canPrepareKnowledge} from './material-preparation.ts';
import {knowledgeDraftKey,knowledgeWindow,saveKnowledgeDraft} from './knowledge-storage.ts';
import {ManagementClientError} from './management-api.ts';
import {Dialog,errorText} from './ui.tsx';
const materials=createMaterialsClient();
/** Only prepares an original local intake draft. Formal confirmation remains the original knowledge command. */
export function PrepareKnowledge({selection,preview}:{selection:MaterialSelection;preview?:MaterialPreview}){
 const navigate=useContext(ProductNavigation);
 const [busy,setBusy]=useState(false),[failure,setFailure]=useState(''),started=useRef(false),request=useRef<AbortController|null>(null);
 useEffect(()=>{started.current=false;setBusy(false);setFailure('');return()=>request.current?.abort();},[canonicalJson(selection)]);
 if(!canPrepareKnowledge(selection.reference))return null;
 async function prepare(){if(started.current)return;started.current=true;setBusy(true);setFailure('');const controller=new AbortController();request.current=controller;try{if(!navigate)throw Error('Product navigation unavailable');const source=preview??await materials.read(selection.reference.workspaceId,selection,controller.signal);if(controller.signal.aborted||request.current!==controller)return;if(source.workspaceId!==selection.reference.workspaceId||canonicalJson(source.snapshot.reference)!==canonicalJson(selection.reference)||canonicalJson(source.snapshot.range)!==canonicalJson(selection.range))throw new ManagementClientError('INVALID_RESPONSE');const id=crypto.randomUUID(),state=knowledgeMaterialDraft(source,id),key=knowledgeDraftKey(state.workspaceId,knowledgeWindow(),id);if(localStorage.getItem(key)!==null)throw Error('Draft slot already exists');saveKnowledgeDraft(key,state);navigate('/knowledge?draft='+id);}catch(e){if(controller.signal.aborted||request.current!==controller)return;const code=e&&typeof e==='object'&&'code'in e?String(e.code):'LOCAL_STORAGE';setFailure(code==='BODY_TOO_LARGE'?'所选正文超过接收稿容量。请改选明确节选或摘要，原准确版和当前工作保持。':code==='OUTCOME_UNKNOWN'?'准确来源暂不可读，尚未准备接收稿或确认知识。原资料和当前工作保持，可以重试。':errorText[code]??'接收稿暂未准备，原准确来源和当前工作保持。');started.current=false;setBusy(false);}}
 return <div className="material-work-action"><button type="button" className="text-link" disabled={busy} onClick={()=>void prepare()}>{busy?uiText('正在准备接收稿…'):uiText('准备知识接收稿')}</button>{failure&&<p role="alert" className="callout warning">{uiLabel(failure)}</p>}</div>;
}
export function FollowupPreparation({task,brief,onClose,onPrepare}:{task:TaskRoot;brief:BriefVersion|null;onClose():void;onPrepare(request:TaskFormRequest):void}){
 const [copy,setCopy]=useState(false),[failure,setFailure]=useState('');
 return <Dialog title={uiText("准备后续任务草稿")} description={uiText("新需求进入独立 Task，原任务与完成事实继续保留。下一步只准备未提交表单。")} onClose={onClose}><div className="dialog-body"><p className="callout">{uiText("关联原任务：")}{task.name} · {task.code}</p><label className="checkbox-row"><input type="checkbox" checked={copy} disabled={!brief} onChange={e=>setCopy(e.target.checked)}/><span>{uiText("参考原任务当前说明书与准确参考资料")}</span></label>{!brief&&<p className="callout warning">{uiText("原说明书暂不可核，未复制要求；仍可准备新的后续草稿。")}</p>}<p className="small muted">{uiText("可在原草稿中核对、修改或移除。不会复制外发、执行者、交付、验收、日期或完成状态；决定依据不自动带入新需求。")}</p>{failure&&<p role="alert">{uiLabel(failure)}</p>}</div><footer className="dialog-footer"><button className="btn secondary" onClick={onClose}>{uiText("取消")}</button><button className="btn primary" onClick={()=>{try{onPrepare(followupPreparation(task,brief,copy));}catch(e){setFailure(errorText[e&&typeof e==='object'&&'code'in e?String(e.code):'INVALID_RESPONSE']??'原要求暂不可核，原稿保持。');}}}>{uiText("准备未提交草稿")}</button></footer></Dialog>;
}

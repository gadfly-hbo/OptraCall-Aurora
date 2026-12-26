import {uiText,uiLabel} from './language.ts';
import type {GoalDetail} from '../shared/goal-management-contracts.ts';

export function GoalFacts({detail,version}:{detail:GoalDetail;version:number}){
 const {summary}=detail,record=summary.record;
 const fact=summary.state==='ready'&&record?.effective&&record.goalVersion===version&&'value' in record.data?record.data:null;
 return <>
 {fact?<p>{uiText("实绩 · ")}{fact.value!==null&&<strong>{fact.value} {fact.unit} </strong>}{fact.text}
  <br/><small>{uiText("观察于 ")}{fact.observedAt||uiText('日期待核')}{uiText(" · 来源 ")}{fact.source||uiText('待核')}</small></p>:
 summary.state==='none'?<p>{uiText("暂无同版有效实绩")}</p>:<p>{uiText("实绩待核对 · ")}{summary.reason}</p>}
 {!fact&&detail.observations.map(r=>r.goalVersion===version&&r.effective&&'value' in r.data&&<p key={r.id}>
  <small>{uiText("待核观察 · ")}{r.data.observedAt||uiText('日期待核')} · {r.data.source||uiText('来源待核')}{uiText(" · 未计为当前实绩")}</small>
  <br/>{r.data.value!==null&&r.data.value+' '+r.data.unit+' '}{r.data.text}</p>)}
 {detail.judgements.map(r=>r.effective&&r.goalVersion===version&&'conclusion' in r.data&&<p key={r.id}>{uiText("本人判断 · ")}<strong>{uiLabel({achieved:'已达成',not_achieved:'未达成',undetermined:'待判断'}[r.data.conclusion])}</strong>
  <br/>{r.data.text}<br/><small>{r.data.judgedAt||uiText('日期待核')} · {r.data.judgedBy||r.actor.name}</small></p>)}
 </>
}

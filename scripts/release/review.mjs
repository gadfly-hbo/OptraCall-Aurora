import assert from 'node:assert/strict';
import {compareVersions} from '../dev-version.mjs';
import {sha256} from '../../src/server/build-identity.ts';

// JSON object member order must not allocate another RC or change an approval.
export const digest=data=>sha256(JSON.stringify(data,(_,value)=>
 value && typeof value==='object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])) : value));
const topics={tasks:'任务管理',knowledge:'知识资产',link:'双端联用',install:'安装和恢复',core:'共享底座',other:'其他能力'};
const levels=['none','patch','minor','major'];
const labels=['无影响','兼容修正','兼容增强','兼容性变化'];
export function text(value){
 assert(typeof value==='string' && value.trim().length>0,'Missing evidence or reason');
 return value;
}

export function review(source,report){
 const {product,base,target,changes,commit}=source;
 assert(['aurora','workbuddy'].includes(product));
 for(const id of [base,commit])assert.match(id,/^[a-f0-9]{40}$/);
 const {items,previous,compatibility,evidence,limitations,exercise}=report;
 assert(compareVersions(target,previous)>0,'Target must advance');
 assert(changes.length && items.length===changes.length,'Incomplete range');
 const notes=[];
 let highest=0;
 changes.forEach(({sha},i)=>{
  const {impact,topic,reason,evidence}=items[i];
  assert.match(sha,/^[a-f0-9]{40}$/);
  const level=levels.indexOf(impact);
  assert(items[i].sha===sha && level>=0 && typeof topic==='string' && Object.hasOwn(topics,topic),'Unresolved change');
  text(reason);
  text(evidence);
  highest=Math.max(highest,level);
  if(level)notes.push('- '+topics[topic]+' · '+labels[level]+' ('+sha.slice(0,12)+')');
 });
 for(const k of ['host','upgrade','data','restore','pair'])text(compatibility[k]);
 for(const k of ['engineering','independent','platform','ui'])text(evidence[k]);
 text(limitations);
 text(exercise);
 const [major,minor,patch]=previous.split('.').map(BigInt);
 if(highest===3)text(compatibility.migration);
 const minimum=highest===3&&major>0n?[major+1n,0,0]:highest>=2?[major,minor+1n,0]:[major,minor,patch+1n];
 assert(compareVersions(target,minimum.join('.'))>=0,'Incompatible target');
 // Public projection is closed vocabulary. Free text, filenames and raw evidence stay private.
 const body=['## '+product+' '+target,'基于 '+previous+' · '+base+' → '+commit,...notes].join('\n');
 const summary=[body,'交付形式 · '+(product==='aurora'?'源码，设备另核重建结果':'macOS 安装包'),
  '体验 · '+exercise,'已知限制 · '+limitations,'宿主 · '+compatibility.host,'升级起点 · '+compatibility.upgrade,
  '数据 · '+compatibility.data,'恢复 · '+compatibility.restore,'联用 · '+compatibility.pair,
  ...(highest===3?['迁移 · '+compatibility.migration]:[]),
  '待决定 · 产品验收与限制、渠道、受众和动作。设备另行决定。'].join('\n');
 return {private:{source,report,summary,impact:levels[highest],suggestion:highest?minimum.join('.'):'无需单独发行',
  decisions:['验收范围及限制','发行对象、渠道与动作','设备另行决定']},changelog:body,release:body};
}

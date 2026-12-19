export const levels=['read','patch','commit','push','pr'] as const;
export type Level=typeof levels[number];
export type Project={ref:string;repo:string;owner:number;repository:number;issue:number;issueHash:string;base:string;
 scope:string[];write:string[];max:Level;ci:boolean};
export type Registration=Pick<Project,'repo'|'issue'|'scope'|'write'|'max'>&{ref:string};
export type Development={base:string;model:boolean;edit:boolean;native:boolean;commit:boolean;push:boolean;pr:boolean};
export type Approval={proof:string;confirmed:boolean;reviewer:string;evidence:string;ui:string;native:string};
export type Phase='prepared'|'reviewed'|'committed'|'push?'|'pushed'|'pr?'|'opened'|'delivery?'|'done';
export type ProjectReceipt={id:string;project:Project;plan:Development;share:boolean;tool:string;branch:string;
 proof:string;phase:Phase;files:string[];checks:string[];commit?:string;ci?:string;pr?:string;message:string;until:number};
export const emptyPlan:Development={base:'',model:false,edit:false,native:false,commit:false,push:false,pr:false};
export function developmentConflict(p:Project,d:Development){
 if(!d||Object.keys(d).sort().join()!==Object.keys(emptyPlan).sort().join()||
  Object.entries(d).some(([k,v])=>k!=='base'&&typeof v!=='boolean')||!d.model||p.base!==d.base)
  return '请核对固定提交，并允许本轮模型读取指定文件、项目规则和检查输出。';
 const level=d.pr?4:d.push?3:d.commit?2:d.edit?1:0;
 if(level>levels.indexOf(p.max)||d.edit&&!p.write.length||!d.edit&&(d.native||d.commit)||d.push&&!d.commit||d.pr&&(!d.push||!p.ci))
  return '超出授权范围，或前置权限、指定 CI 不可用。';
 return '';
}

import type {AcceptanceRecord} from '../shared/acceptance-contracts.ts';
import type {Entrusted} from '../shared/entrusted.ts';

const decisions=['通过并完成','仅通过本份','不接受','要求补交'] as const;
function line(code:string,brief:number,edition:number,verdict:typeof decisions[number]){
 return '协作 '+code+' · 要求 V'+brief+' · 成果 V'+edition+' · '+verdict;
}
export function noticeHeader(subject:string,review:AcceptanceRecord){
 const code=/^〔协作 ([A-F0-9]{8})〕/u.exec(subject)?.[1];
 if(!code)throw Error('INVALID_INPUT');
 const verdict=review.decision==='supplement'?'要求补交':review.decision==='rejected'?'不接受':
  review.completeTask?'通过并完成':'仅通过本份';
 return line(code,review.basis.brief.version,review.version,verdict);
}
export function feedbackFor(row:Entrusted,body:string){
 const [first,...rest]=body.split(/\r?\n/u);
 const verdict=decisions.find(v=>line(row.code,row.version,row.edition,v)===first);
 const opinion=rest.join('\n').trim();
 if(!verdict||opinion.length>2000||/协作 .* · 要求 V/u.test(opinion)||verdict==='要求补交'&&!opinion)return null;
 return {verdict,opinion};
}

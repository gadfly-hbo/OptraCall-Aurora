/** Synthetic setup for pre-existing Case/GSA/map regressions under the full G intake contract. */
export function confirmedGoalFields(input){return {...input,purpose:input.purpose||'合成目标的清晰定义',reason:input.action==='revise'?'合成资料明确确认新版':'',details:{kind:'qualitative',direction:null,target:null,unit:'',owner:'',caliber:'',source:'',confirmedBy:'',confirmedAt:null,sources:[]}};}

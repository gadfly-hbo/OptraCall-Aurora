import {locale} from './language.ts';
/** Display full calendar date and the browser's actual offset; the original instant stays unchanged. */
export function formatWorkspaceTime(value:string,timeZone?:string):string{const date=new Date(value);if(!Number.isFinite(date.getTime()))return '时间待核对';try{return new Intl.DateTimeFormat(locale(),{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZoneName:'shortOffset',...(timeZone?{timeZone}:{})}).format(date);}catch{return '时间待核对';}}

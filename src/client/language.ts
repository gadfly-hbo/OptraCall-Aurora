import {deviceLanguage,saveDevicePreferences} from './device-preferences.ts';
import {english} from './english.ts';

let language=deviceLanguage();
export let saved=true;
const listeners=new Set<()=>void>();
export const subscribe=(update:()=>void)=>{listeners.add(update);return ()=>{listeners.delete(update)}};
export const inEnglish=()=>language==='en';
export const locale=()=>inEnglish()?'en':'zh-CN';

// Only system copy belongs here. Interpolate business values *after* translation.
export function uiText(key:string):string {
 if(!inEnglish())return key;
 const text=key.trim();
 const value=english[text];
 return typeof value==='string'?key.replace(text,()=>value):key;
}

// Keep optional fields and React elements intact when a system label is absent.
export function uiLabel<T>(value:T):Exclude<T,string>|(T extends string?string:never) {
 return (typeof value==='string'?uiText(value):value) as Exclude<T,string>|(T extends string?string:never);
}

export function calendarDate(iso:string,part:'month'|'weekday'|'date'='date'){
 const options:Intl.DateTimeFormatOptions=part==='weekday'?{weekday:'short'}:part==='month'?{month:'long'}:{month:'short',day:'numeric'};
 return new Intl.DateTimeFormat('en',{...options,timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
}

export function switchLanguage(){
 language=inEnglish()?'zh':'en';
 saved=saveDevicePreferences({language});
 for(const update of listeners)update();
}

// The first field is the insight kind. The remaining text belongs to the user.
export function insightTitle(title:string,stopped=false){
 const prefix=stopped?'已停用 · ':'';
 if(!title.startsWith(prefix))return title;
 const end=title.indexOf(' · ',prefix.length);
 if(end<0)return title;
 return (stopped?uiText('已停用')+' · ':'')+uiText(title.slice(prefix.length,end))+title.slice(end);
}

// Only host-defined keys have system titles. A Case, file or task may itself be named "设置".
export function sourceTitle(source:{key:string;title:string}){
 const {key,title}=source;
 if(key.startsWith('memory:insight:'))return insightTitle(title);
 if(key==='summary'||key.startsWith('progress:'))return uiText(title);
 if(key.startsWith('guide:')){
  const at=title.lastIndexOf(' · ');
  if(at>=0)return uiText(title.slice(0,at))+title.slice(at);
  return uiText(title);
 }
 return title;
}

export type Theme='light'|'dark'|'system';
const key='aurora.device';
export function devicePreferences():{theme:Theme;collapsed:boolean} {
 try {
  const stored=JSON.parse(localStorage.getItem(key)??'null');
  const value=stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{};
  const t=value.theme??JSON.parse(localStorage.getItem('aurora.theme')??'null');
  return {theme:['light','dark','system'].includes(t)?t:'light',collapsed:value.collapsed===true};
 }catch{return {theme:'light',collapsed:false};}
}
/** Re-read on every update so independent controls/windows do not erase each other. */
export function saveDevicePreferences(patch:{theme?:Theme;collapsed?:boolean;language?:Language}):boolean {
 try {
  const raw=localStorage.getItem(key),stored=raw===null?{}:JSON.parse(raw);
  if(!stored||typeof stored!=='object'||Array.isArray(stored))return false;
  localStorage.setItem(key,JSON.stringify({...stored,...patch}));return true;
 }catch{return false;}
}
export function validProductLocation(path:string):boolean {
 if(path.length>2500)return false;
 const base=path.split('?')[0];
 return ['/mail','/cases','/tasks','/goals','/starmap','/knowledge','/help','/settings'].includes(base!)||/^\/(cases|tasks|projects)\/[0-9a-f-]{36}$/u.test(base!);
}

export type Language='zh'|'en';
export function deviceLanguage():Language {
 try{return JSON.parse(localStorage.getItem(key)??'null')?.language==='en'?'en':'zh'}
 catch{return 'zh'}
}

import {useLayoutEffect,useSyncExternalStore} from 'react';
import {inEnglish,locale,saved,subscribe,switchLanguage} from './language.ts';

export function useDocumentLanguage(){
 const lang=useSyncExternalStore(subscribe,locale);
 useLayoutEffect(()=>{document.documentElement.lang=lang},[lang]);
}

export function LanguageButton(){
 const en=inEnglish();
 return <><button type="button" className="sx-language" aria-label={en?'Switch to Chinese':'切换为英文'}
  title={en?'切换为中文':'Switch to English'} onMouseDown={e=>e.preventDefault()} onClick={switchLanguage}>
  <span lang="zh-CN" className={!en?'selected':''}>中</span><span aria-hidden="true">/</span><span lang="en" className={en?'selected':''}>EN</span>
 </button>
 {!saved&&<small role="status">{en?'Could not save. Language changed for this session only.':'语言偏好未能保存，仅本次有效。'}</small>}</>
}

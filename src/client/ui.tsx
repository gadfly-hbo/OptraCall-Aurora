import {uiText,locale} from './language.ts';
import { useEffect, useRef, useId } from 'react';
import type { ReactNode } from 'react';
import type { CaseRoot, ProjectRoot } from '../shared/root-contracts.ts';

const paths: Record<string, ReactNode> = {
  inbox:<><path d="M3 4h18v16H3zM3 13h5l2 3h4l2-3h5"/></>,
  person:<><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/></>,
  copy:<><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 8V3H3v12h5"/></>,
  mail:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 6 9 7 9-7"/></>,
  archive:<><path d="M3 3h18v5H3zM5 8v13h14V8M10 12h4"/></>,
  refresh:<><path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 2M4 17l2 2a8 8 0 0 0 13-3"/></>,
  case: <><rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 11h16M8 15h3m-3 3h6"/></>,
  flag: <path d="M5 22V3m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>,
  file: <><path d="M14 2H5v20h14V7zM14 2v5h5M8 12h8M8 16h8"/></>,
  screen: <path d="M3 4h18v13H3zM12 17v3M8 20h8"/>,
  folder: <path d="M3 8V5h6l2 3h10v12H3z"/>,
  calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18M7 14h2m3 0h2M7 17h2"/></>,
  home: <><path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/></>,
  task: <><rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 9 2 2 4-4m-6 9h8"/></>,
  send: <path d="m21 3-7 18-4-7-7-4L21 3Zm0 0L10 14"/>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  book: <><path d="M3 4c5 0 7 2 9 3 2-1 4-3 9-3v15c-5 0-7 1-9 3-2-2-4-3-9-3zM12 7v15"/></>,
  search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></>,
  moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></>,
  bell: <><path d="M5 17h14l-2-4V9a5 5 0 0 0-10 0v4zM10 21h4"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  plus: <path d="M12 4v16M4 12h16"/>,
  close: <path d="m5 5 14 14M5 19 19 5"/>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5"/>,
  back: <path d="M19 12H5m5-5-5 5 5 5"/>,
  chevron: <path d="m9 5 7 7-7 7"/>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1"/>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  edit: <><path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9 8a3 3 0 0 1 6 1c0 2-3 2-3 5m0 3h.01"/></>,
  sparkle: <path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>,
  settings: <><circle cx="12" cy="12" r="4"/><path d="m8 3 1-2h6l1 2 3 2 2 1v6l-2 1-2 3-1 3H9l-1-3-3-2-2-1V7l2-1z"/></>,
};
export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.case}</svg>;
}
export function formatTime(value: string): string {
  return new Intl.DateTimeFormat(locale(), { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
}
export function Status({ item }: { item: CaseRoot | ProjectRoot }) {
  return <span className={`badge status-${item.status}`}><i/>{item.status === 'closed' ? uiText('已结束') : item.status === 'observing' ? uiText('待观察') : uiText('推进中')}</span>;
}
export function Person({ name }: { name: string | undefined }) { return <span className="person">{name && <span className="avatar">{name.slice(0, 1)}</span>}<span className="person-name">{name || uiText('待指定')}</span></span>; }
export function Panel({ title, action, children, className = '' }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}><header className="card-header"><h2>{title}</h2>{action}</header>{children}</section>;
}
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon name="folder" size={24}/></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}
export function Dialog({ extra,title, description, children, onClose, busy = false, wide = false, drawer = false, className='',isolateCancel=false,focusClose=false,opener }: {
  extra?:ReactNode;title: ReactNode; description?: string | undefined; children: ReactNode; onClose(): void; busy?: boolean; wide?: boolean; drawer?: boolean;className?:string;isolateCancel?:boolean;focusClose?:boolean;opener?:HTMLElement|null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const titleId = useId();
  useEffect(() => {
    returnFocus.current = opener ?? document.activeElement;
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLElement>(focusClose?'.dialog-header button':'input,select,textarea')?.focus();
    return () => { if ((returnFocus.current instanceof HTMLElement || returnFocus.current instanceof SVGElement) && returnFocus.current.isConnected && 'focus' in returnFocus.current && typeof returnFocus.current.focus === 'function') returnFocus.current.focus({ preventScroll: true }); else document.getElementById('main-content')?.focus({preventScroll:true}); };
  }, []);
  return <dialog ref={dialog} data-writing={!!extra||undefined} className={`dialog ${wide ? 'dialog-wide' : ''} ${drawer ? 'detail-drawer' : ''} ${className}`} aria-labelledby={titleId}
    onKeyDown={event=>{if(event.key!=='Tab'||event.target instanceof Element&&event.target.closest('dialog')!==event.currentTarget)return;const root=dialog.current;if(!root)return;const controls=Array.from(root.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])')).filter(e=>e.tabIndex>=0&&!e.matches(':disabled')&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden');const first=controls[0],last=controls.at(-1);if(!first){event.preventDefault();root.focus();return;}if(event.shiftKey&&(document.activeElement===first||!controls.includes(document.activeElement as HTMLElement))){event.preventDefault();last!.focus();}else if(!event.shiftKey&&(document.activeElement===last||!controls.includes(document.activeElement as HTMLElement))){event.preventDefault();first.focus();}}}
    onCancel={event => { if(event.target!==event.currentTarget)return;event.preventDefault(); if(isolateCancel)event.stopPropagation(); if (!busy) onClose(); }}>
    <header className="dialog-header"><div><h2 id={titleId}>{title}</h2>{description && <p>{description}</p>}</div>{extra}<button className="icon-btn" aria-label={drawer ? uiText('关闭详情') : uiText('关闭弹窗')} disabled={busy} onClick={onClose}><Icon name="close"/></button></header>{children}
  </dialog>;
}
export function readPreference<T>(key: string, fallback: T, validate: (value: unknown) => value is T): T {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null'); return validate(value) ? value : fallback; } catch { return fallback; }
}
export function savePreference(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export const errorText: Record<string, string> = {
  INVALID_INPUT:'请核对必填内容、完整日期和所选范围。当前输入已保留。',
  PROJECT_RETIRED: 'Project活跃写入已退役，请在Case中继续；原历史与操作定位已保留。',
  OUTBOUND_BLOCKED:'所选知识或原件已禁止外发。请取消勾选受限材料，或在知识管理中核对限制后重新选择。',
  MATERIAL_UNAVAILABLE:'所选准确材料暂不可读，当前选择与原件保留；核对后再准备或登记提供。',
  REQUIREMENTS_CONFIRMATION:'请核对说明书的交付与验收表达，并由负责人明确判断可理解性。',
  ACTIVE_EXECUTOR:'原有效委托仍在继续；改派须先核对原委托结束及旧资格处置。',
  MAIL_IN_FLIGHT:'上一次邮件外发结果待核，请先核对原发送记录。',
  HANDOFF_CONFLICT:'当前交接阶段或准确要求已有变化，请核对原交接与当前事实。',
  INVALID_REFERENCE:'所选准确资料暂不可核，原定位保留，未用新版替换。',
  REVISION_CONFLICT:'保存基准已有变化，请核对当前记录与本次原稿，未自动覆盖。',
  RESELECT_FILE:'尚未找到原文件保全回执；请重新选择同名、同大小与相同内容的原文件。',
  CONTENT_NOT_READY:'原文件尚未完成保全；可重选相同原文件继续同一次操作。',
  CONTENT_TOO_LARGE:'文件超过当前 25 MiB 保全上限，请保留原文件。',
  CONTENT_MISMATCH:'所选文件与原请求内容不同，未替换原文件或原操作。',
  ABORTED:'本次读取或后续采纳已取消；已发出的请求仍需核对原结果。',
  LOCAL_STORAGE:'当前设备无法保全原请求，新的写入尚未发送。',
  LOCAL_DATA_INVALID:'本机草稿或原请求暂不可读，原数据保留，未自动重放。',
  NETWORK_ERROR: '暂时无法连接本地服务。已有内容和当前输入已保留，可以重试。',
  INVALID_RESPONSE: '暂时无法读取有效内容。已有内容已保留，请重试。',
  NOT_FOUND: '此对象不存在。请保留原定位并返回目录核对。',
  PARENT_CLOSED: '所属 Case 已结束。新工作需先恢复；既有事实与留痕纠错可继续处理。',
  INVALID_STATE: '对象状态已变化，请刷新并核对当前状态。当前输入已保留。',
  BODY_TOO_LARGE: '本次内容超过单次保存上限，尚未保存。请先复制保留原稿，再缩短内容重试。',
  FORBIDDEN: '当前范围不能完成此操作。当前输入已保留。',
  OPERATION_CONFLICT: '本次保存的输入与原请求不一致，请核对原保存结果。',
  OUTCOME_UNKNOWN: '上次保存结果待核对。当前输入已保留，请核对原结果后继续。',
};

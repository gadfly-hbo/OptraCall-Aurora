import type {PrepareHandoffInput} from './collaboration-contracts.ts';
// Only explicit, standalone declarations in the saved brief constrain mail selection.
export function requiredMailItems(body:string){
 return [...body.matchAll(/^[ \t]*(?:[-*][ \t]+)?必需(文件|材料)[ \t]*[:：]([^\r\n]*)$/gmu)]
  .map(([,kind,name])=>({file:kind==='文件',name:name!.trim().normalize('NFC')}));
}
export function missingMailItems(body:string,files:string[],materials:string[]){
 const filenames=new Set(files.map(name=>name.normalize('NFC')));
 const titles=new Set(materials.map(name=>name.normalize('NFC')));
 return requiredMailItems(body).filter(need=>!filenames.has(need.name)&&(need.file||!titles.has(need.name)));
}
export function sameMailRecipient(a:MailContact,b:MailContact){
 return a.key===b.key&&a.type===b.type&&a.email===b.email&&a.github.toLowerCase()===b.github.toLowerCase();
}
export type MailContact={key:string;name:string;email:string;github:string;type:'person'|'agent';enabled:boolean;preferred:boolean;rev:number};
export type MailFile={name:string;size:number;sha256:string;contentId:string|null;text:string|null};
export type MailPreview={token:string;to:string;from:string;subject:string;body:string;files:MailFile[];warnings:string[]};
export const replyMeanings=['承接','婉拒','提问','进展','阶段交付','交付','补交'] as const;
export type MailEntry={
 reply?:{text:string;references:string[];attachments:{name:string;size:number}[]};
 fingerprint?:string;sourceId?:string;rfc?:string;disposition?:string;
 deliveryId?:string;version?:number;key:string;kind:string;at:string;from:string;subject:string;body:string;status:'pending'|'unknown'|'failed'|'sent'|'check'|'excluded'|'applied'|'partial';reason:string;files:MailFile[];actions:('gap'|'cancel'|'retry'|'resolve'|'exclude'|'confirm'|'reply'|'recover')[]};
export type MailThread={hosting?:{aliases?:string[];access?:import('./agent-mail-access.ts').Access;authorization?:string;expiresAt:number;minutes:number;priority:string;stage:string;timed:boolean};key:string;mode:'direct'|'invite'|'notice';handoffId:string|null;contact:MailContact;code:string;sync:boolean;lastSync:string|null;status:string;entries:MailEntry[]};
export type MailView={executionHeld?:boolean;contacts:MailContact[];from:string|null;threads:MailThread[];notice:string};
export type MailDraft={mode:'direct'|'invite'|'notice';contact:string;rev:number;sync:boolean;line:string;input?:PrepareHandoffInput;handoffId?:string};
export type MailCommand=
 |{action:'check'|'disconnect'}
 |{action:'save';value:MailContact}
 |{action:'preview'|'send';draft:MailDraft;token?:string}
 |{action:'sync'|'cancel'|'toggle'|'retry'|'resolve'|'exclude'|'confirm'|'reply'|'recover'|'stop';thread:string;entry?:string;message?:string;enabled?:boolean;meaning?:string;start?:boolean;bodyVerified?:boolean;fingerprint?:string};

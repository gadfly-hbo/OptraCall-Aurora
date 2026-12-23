export type Provider='qq'|'gmail';
export type AccountEdit={workspaceId:string;operationId:string;expectedRevision:number};
export type Account={id:string;provider:Provider;email:string;read:boolean;active:boolean;primary:boolean};
export type AccountView={revision:number;accounts:Account[]};
export type Contact={key:string;rev:number;name:string;email:string;note:string;enabled:boolean};

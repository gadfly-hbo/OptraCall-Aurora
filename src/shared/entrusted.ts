export type Letter={from:string;to:string;subject:string;folder:'inbox'|'spam'|'unknown';requirements:string};
export type Assignment={key:string;code:string;version:number;letter:Letter|null;task:string;digest:string};
export type Entrusted=Assignment & {
 contract:'aurora.entrusted/1';revision:number;stage:'draft'|'working'|'pending'|'recorded';
 sender?:string;verdict?:'通过并完成'|'仅通过本份'|'不接受'|'要求补交';opinion?:string;
 kind:'take'|'question'|'decline'|'result';body:string;edition:number;gap:string;
};
export type EntrustedInput={
 operation?:string;revision?:number;checked?:boolean;step?:string;from?:string;to?:string;body?:string;gap?:string;
};

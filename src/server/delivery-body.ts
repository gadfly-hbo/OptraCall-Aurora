import {Marked} from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';
import {bodyHasResult} from '../shared/delivery-verification.ts';

const markdown=new Marked({gfm:true,breaks:true},markedCjkFriendly());
export function substantiveBody(value:string){
 return bodyHasResult(value,input=>markdown.lexer(input));
}

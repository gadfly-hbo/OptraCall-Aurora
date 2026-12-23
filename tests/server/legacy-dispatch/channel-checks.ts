import {channel} from 'node:diagnostics_channel';

// Local timing only. No account, packet, prompt or task data.
const events=channel('aurora.mail.check');
export const checkInterval=60_000;

// Keep one outstanding opportunity, not a queue of commands to replay. The
// current Host rechecks credentials, leases and the live queue on every tick.
export function mailChecks(blocked:()=> 'maintenance'|'mail'|null,check:()=>Promise<void>){
 let last=-Infinity,due:number|undefined,waiting=0,closed=false;
 let active:Promise<void>|undefined;
 function resume(){
  if(closed||active||due===undefined||blocked())return;
  const planned=due;
  due=undefined;
  events.publish({path:'host',phase:'start',planned,at:performance.now(),waiting});
  waiting=0;
  active=check().then(()=>true,()=>false).then(ok=>{
   events.publish({path:'host',phase:'end',planned,at:performance.now(),ok});
   active=undefined;
   resume();
  });
 }
 function wake(at=performance.now(),message=false){
  if(closed||!message&&at-last<30_000)return;
  last=at;
  due??=at;
  const reason=active?'running':blocked();
  if(reason)waiting++;
  events.publish({path:'host',phase:'due',at,reason,waiting});
  resume();
 }
 return {wake,resume,async stop(){closed=true;due=undefined;await active;}};
}

// No dispatch function here. Keep scanning during a long execution without
// overlapping another scan, and drain the outstanding read before releasing A.
export function watchExecution(current:()=>boolean,scan:()=>Promise<void>,failed:()=>void){
 let active:Promise<void>|undefined;
 const timer=setInterval(()=>{
  const at=performance.now(),reason=active?'scanning':current()?null:'inactive';
  events.publish({path:'execution',phase:'due',at,reason});
  if(reason)return;
  events.publish({path:'execution',phase:'start',at});
  active=scan().catch(failed).finally(()=>{
   active=undefined;events.publish({path:'execution',phase:'end',at:performance.now()});
  });
 },checkInterval);
 return async()=>{clearInterval(timer);await active;};
}

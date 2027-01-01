import assert from 'node:assert/strict';
export async function stopSecond(page){
 const install=()=>{
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(k.startsWith('aurora.wh.personal:')&&!sessionStorage.getItem('stopped')&&
     JSON.parse(v).days?.flatMap(d=>d.items).filter(i=>/^(self|prepare):/.test(i.action)).length===2){
    sessionStorage.setItem('stopped','1');throw new DOMException('Synthetic limit','QuotaExceededError');
   }
   set.call(this,k,v);
  };
 };
 await page.addInitScript(install);
 await page.evaluate(install);
}
export async function repairCalendar({page,receipt,click,snap,wait,host,result}){
 const [a,b]=receipt.intents;
 assert.equal(receipt.intents.length,2);
 const actions=()=>page.evaluate(()=>{
  const key=Object.keys(localStorage).find(k=>k.startsWith('aurora.wh.personal:'));
  return JSON.parse(localStorage.getItem(key)).days.flatMap(d=>d.items.map(i=>[d.date,i.task,i.action]));
 });
 const item=(intent,date=intent.day)=>[date,intent.taskId,[intent.action,receipt.operationId,intent.nodeId].join(':')];
 const due=async()=> (await result('mail')).threads.find(t=>t.task.item.id===b.taskId).task.item.dueDate;
 const origin=host.origin+'/cases/'+receipt.caseId+'#gsa';
 const calendar=(day,lens='日')=>page.goto(host.origin+'/?view=calendar&date='+day+'&lens='+encodeURIComponent(lens));
 const chip=(day,intent)=>page.locator('[data-task="'+day+':'+intent.taskId+'"]');
 await wait('1 项安排待恢复');await snap('calendar-partial');
 const deadline=await due();assert(deadline&&deadline!==b.day);
 assert.deepEqual(await actions(),[item(a)]);
 await page.reload();await wait('1 项安排待恢复');await snap('calendar-reopen');
 assert.deepEqual(await actions(),[item(a)]);
 const other=await page.context().browser().newContext();
 try{
  const tab=await other.newPage();await tab.goto(origin);
  await tab.getByRole('button',{name:'重新核对本机安排'}).waitFor({timeout:6000});
  assert.equal(await tab.getByText('只补缺项').count(),0);
  assert.equal(await tab.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('aurora.wh.personal:')&&JSON.parse(localStorage[k]).days?.length)),false);
 }finally{await other.close()}
 await click('查看日历');
 await page.waitForURL(/view=calendar/);await calendar(a.day,'周');
 const source=chip(a.day,a);
 await source.waitFor();assert.match(await source.innerText(),/本人自做/);
 const dates=await page.locator('.vslot[data-date]').evaluateAll(slots=>slots.map(s=>s.dataset.date));
 const target=dates.find(d=>d>a.day)??dates.at(-2);
 await source.dragTo(page.locator('.vslot[data-date="'+target+'"]'));await chip(target,a).waitFor();
 assert.deepEqual(await actions(),[item(a,target)]);await snap('calendar-drag');
 await click('撤销');await source.waitFor();assert.deepEqual(await actions(),[item(a)]);
 await source.click();await click('移出安排');await source.waitFor({state:'hidden'});
 assert.deepEqual(await actions(),[]);await click('撤销');await source.waitFor();
 const later=new Date(a.day+'T12:00:00Z');later.setUTCDate(later.getUTCDate()+35);
 const shifted=later.toISOString().slice(0,10);
 await source.click();await page.getByLabel('个人安排日期',{exact:true}).fill(shifted);
 await snap('calendar-adjust');await click('保存安排');await source.waitFor({state:'hidden'});
 await page.goto(origin);await wait('1 项安排待恢复');
 assert((await page.locator('.gi-receipt').innerText()).includes(shifted));
 await click('只补缺项');await wait('已安排 2 项');await snap('calendar-repaired');
 assert.deepEqual((await actions()).sort(),[item(a,shifted),item(b)].sort());
 await calendar(b.day);const second=chip(b.day,b);await second.waitFor();
 assert.match(await second.innerText(),/准备交接/);await snap('calendar-prepare');
 await calendar(shifted);await chip(shifted,a).waitFor();await snap('calendar-moved');
 assert.equal(await due(),deadline);
}

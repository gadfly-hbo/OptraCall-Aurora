// Navigate through the same visible choices as a user. Never set the draft directly.
export async function chooseDispatch(page,channel){
 const button=name=>page.getByRole('button',{name,exact:true});
 const current=page.locator('dialog[open] form[data-channel]');
 const mode=await current.getAttribute('data-channel');
 if(mode===channel)return;
 if(channel==='direct'){
  await button(mode==='invite'?'返回直发':'发给邮箱').click();
 }else{
  const market=c=>['directed','open'].includes(c);
  if(market(mode)!==market(channel)||['direct','invite'].includes(mode)){
   await button(['direct','invite'].includes(mode)?'更多方式':'更换方式').click();
   await button(market(channel)?'GitHub 任务市场':'手工交接').click();
  }
  const target=button({open:'开放领取',directed:'定向安排',copy:'复制／导出',manual:'准备交接'}[channel]);
  if(await target.getAttribute('aria-pressed')!=='true')await target.click();
 }
 await page.locator('dialog[open] form[data-channel="'+channel+'"]').waitFor();
}

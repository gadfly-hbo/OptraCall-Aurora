import assert from 'node:assert/strict';

// Use the visible controls so no test can silently fall back to a retired channel.
export async function chooseDispatch(page,channel){
 const label={manual:'人工交接',email:'邮件外发'}[channel];
 assert.ok(label,channel);
 const group=page.getByRole('group',{name:'外发方式'});
 const button=group.getByRole('button',{name:label,exact:true});
 if(await button.getAttribute('aria-pressed')!=='true')await button.click();
 await group.getByRole('button',{name:label,pressed:true}).waitFor();
}
export async function preparePacket(page,zip=false){
 const sheet=page.locator('dialog.dispatch-sheet[open]').first();
 const [file]=await Promise.all([page.waitForEvent('download'),
  sheet.getByRole('button',{name:zip?'导出交接包':'仅下载说明书',exact:true}).click()]);
 assert.equal(await file.failure(),null);
 assert.match(file.suggestedFilename(),zip?/\.zip$/:/\.md$/);
 await sheet.getByRole('button',{name:'登记交接',exact:true}).waitFor();
 return file;
}
export async function registerPrepared(page,recipient){
 await page.locator('dialog.dispatch-sheet[open]').first().getByRole('button',{name:'登记交接',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'登记交接',exact:true});
 const person=dialog.getByLabel('实际交给谁');
 if(await person.isEditable())await person.fill(recipient);
 else assert.equal(await person.inputValue(),recipient);
 await dialog.getByRole('button',{name:'确认登记',exact:true}).click();
 await page.locator('dialog[open]').first().waitFor({state:'hidden'});
}
export async function transfer(page,recipient='周宁 · 外部研究协作者'){
 await preparePacket(page,await page.getByText('复制只带文字，文件请用交接包',{exact:true}).isVisible());
 await registerPrepared(page,recipient);
}

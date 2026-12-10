from pathlib import Path
import json
p=Path('docs/v0.1.0-coverage.json'); x=json.loads(p.read_text())
facts=json.loads(Path('/workspace/artifacts/i04a/delivery-facts.json').read_text())
assert facts['main_ci_success'] and facts['head_ci_success'] and facts['pr_ci_success']
evidence=['openspec/changes/cpt-i04a-acceptance/result.md', 'https://github.com/gadfly-hbo/OptraCall-Aurora/pull/49', facts['receipt_url']]
for r in x['packages']:
 if r['id']=='I04A':r['status']='delivered';r['evidence']=list(dict.fromkeys(r['evidence']+evidence))
delivered=set('P05-4 T03-1 T03-3 T03-5 T03-6 T03-7 T06-6 R07'.split())
for prefix,n in [('C09',3),('C14',5),('C15',3),('P06',4),('T10',4),('E12',5),('E13',4)]:
 delivered.update(f'{prefix}-{i}' for i in range(1,n+1))
delivered.difference_update({'C09-2','C14-2','T06-6'})
remaining={
 'C09-2':('WH','状态/负责人/关键词筛选已交付，Case任务按外部执行者轻筛尚未证明完整；WH承接剩余消费，不以显示执行者字段当筛选已实现。'),
 'C14-2':('WH','未完Task/节点警告与带理由结束已交付，Case待处理当前仍明确暂不可得；完整待处理提醒消费由WH接续。'),
 'T06-6':('REFS','已能准备关联旧Task的独立后续草稿且不复制交接/验收/完成；通用后续Task显式选择准确旧Brief要求尚未实现，由REFS接准确引用消费者。')
}
changes=[]
for r in x['requirements']:
 c=r['current']
 if 'I04A' not in c['packages']:continue
 old=c['status']
 if r['id'] in remaining:
  owner,note=remaining[r['id']]
  if owner not in c['packages']:c['packages'].append(owner)
  c['note']+=' '+note
 c['evidence']=list(dict.fromkeys(c['evidence']+evidence))
 if r['id'] in delivered:
  c['status']='delivered'; c['note']+=' I04A及既有包真实manual/Case关系/准确原件/验收纠错已由PR49与实际head/PR/mainCI交付；按当前覆盖含退役边界核定，不恢复Project或旧专业执行链。'
 else:
  c['status']='partial' if old!='delivered' else old
  c['note']+=' I04A已交付本地manual准确原件、验收/补充/纠错及同源投影部分；其余WH/PIA/REFS/KC/市场/云等仅按本行尚未交付责任包继续，未把manual交付算全行或真实外部服务完成。'
 changes.append((r['id'],old,c['status']))
for r in x['alignment']['requirements']:
 if r['id'] in ['CA11','CA15']:
  old=r['status'];r['status']='delivered';r['evidence']=list(dict.fromkeys(r['evidence']+evidence));r['note']=r.get('note','')+' PR49已落实最后准确交付版节点/验收与closed原要求收尾消费者，实际CI/独立复核与历史保全齐。';changes.append((r['id'],old,r['status']))
 elif 'I04A' in r['packages']:
  r['status']='partial';r['evidence']=list(dict.fromkeys(r['evidence']+evidence));r['note']=r.get('note','')+(' 本地manual已交付；G及剩余跨域消费者仍独立核定，不以本包代全域验证。' if r['id']=='CA13' else ' 本地manual已交付；MARKET真实渠道接线仍独立，不以合成manual事实代外部服务。');changes.append((r['id'],'pending','partial'))
p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(changes,ensure_ascii=False,indent=2))

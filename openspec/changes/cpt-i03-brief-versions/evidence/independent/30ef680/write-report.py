from pathlib import Path
import json,hashlib,subprocess,datetime,collections,os
r=Path('/workspace/scratch/i03b-independent/30ef680');repo=r/'repo';old=Path('/workspace/scratch/i03b-independent/eb3396a');sha='30ef68058ea437e3cbc63367d00f2b40a1a34e96';now=datetime.datetime.now(datetime.timezone.utc).isoformat()
def git(*a):return subprocess.check_output(['git',*a],cwd=repo,text=True).strip()
assert git('rev-parse','HEAD')==sha
before=json.loads((r/'hashBefore.json').read_text());after={p:hashlib.sha256((repo/p).read_bytes()).hexdigest()for p in before};changed=[p for p in before if before[p]!=after[p]];assert not changed
(r/'hashAfter.json').write_text(json.dumps(after,indent=2));(r/'source-mutation-receipt.json').write_text(json.dumps({'candidate':sha,'at':now,'files':len(before),'changed':changed,'allEqual':True,'gitStatus':git('status','--porcelain'),'origin':git('remote','get-url','origin'),'detached':subprocess.run(['git','symbolic-ref','-q','HEAD'],cwd=repo,capture_output=True).returncode!=0},indent=2))
assert len(before)==3842 and not git('status','--porcelain')
base=json.loads((old/'b40-matrix.json').read_text());updates={
'B02-3':('PASS local','私有自动稿与明确保存分开；新schema6完整丢稿及原副本通过。C2取消五路径/late POST原pending逐字节保全，121/62及独立探针。'),
'B02-5':('PASS local','完整外部原文只入同稿；冻结打开基准，fresh变化拒绝覆盖，保存未采用候选；离开/弹窗卸载后撤销采用资格。dialog-scroll实际三宽长文采用通过。'),
'B02-7':('PARTIAL','C/P/input准确refs与来源变化不改用户稿；R2与R4均独立重验修复。正式知识/文件仍KLOCAL/I06F/REFS后续。'),
'B02-8':('PASS local / AI partial','三基准与内容代际显式核对，fresh不同只更新比较；readonly重试不采用。取消及迟到旧GET不改新实例稿/基准/备份；未接真实AI。'),
'B04-4':('PASS local','旧版只入编辑稿再明确保存新序号，原history不动；冻结打开输入/基准，旧版准确GET与fresh GET取消均不会写新稿。'),
'B03-5':('PASS local','121核心/62 bundled及本轮independent-probes真实SQLite trigger故障整体回滚、同operation重试原回执、异载荷409、lostACK跨Host重开只有1次save。'),
'B06-1':('PASS local','本轮exact-reader独立操作准确预览、合成403/断网重试，关闭回原焦点与未保存稿；62浏览器原位置断言和三视口实物有效。')}
for row in base:
 if row['id']in updates:row['result'],row['evidenceAndBoundary']=updates[row['id']]
 else:row['evidenceAndBoundary']=row['evidenceAndBoundary'].replace('55浏览器','62浏览器').replace('c1三视口','C2三视口')
assert len(base)==40 and len({x['id']for x in base})==40
(r/'b40-matrix.json').write_text(json.dumps(base,ensure_ascii=False,indent=2))
contract=(old/'report.md').read_text().split('## 适用CPT、KC、T/C/P与职责矩阵')[1].split('## B40逐项矩阵')[0]
replacements={
'DM11':'草稿actor/Task/base/draft revision独立；R1/R2/R4和同revision旧GET单调接收均独立通过，取消保新稿/准确基准/备份。',
'SB07':'server CAS及client三基准/内容代际/存活资格均通过；fresh更新不偷换核对基准。',
'CPT-V03':'不可变/原子/no-op/准确refs、私稿/导入/旧版回稿及取消保全均在C2实际通过；正式K/E仍后续。',
'CPT-V06':'本地权限/Host actor/原子与client三基准/取消资格通过；真实外部授权未验证。',
'CPT-V09':'T/C/P同eventId、冻结v13正文/资料布局、真实选版与准确返回通过；完整WH/E后续。',
'KC37':'本地server CAS/client显式核对和导航取消均通过；正式知识importer尚无真实消费者。',
'T06-5':'来源变版不改原正文/准确refs；三基准显式复核、取消/UNKNOWN和原输入保全通过。',
'职责/复用':'Host仅提供环境、actor、持久回执/短事务和领域不变量；Pi/Semantica仍官方后续接缝未运行，Agent方法/专业执行未内置；FE06仅安全lexer→React叶组件；R1–R4已重验，未造全局Runtime。'}
lines=[]
for line in contract.splitlines():
 if line.startswith('| '):
  key=line.split('|')[1].strip()
  if key in replacements:line=f'| {key} | {replacements[key]} |'
 lines.append(line.replace('55浏览器','62浏览器'))
contract='\n'.join(lines)
own=['manual/'+p.name for p in sorted((r/'manual').glob('*.png')) if p.name!='frozen-compare.png']+['manual/frozen-compare.png','dialog-scroll-1440-immediate.png','dialog-scroll-1440-stable.png','dialog-scroll-390-stable.png','cancel-import.png','cancel-restore-read.png','late-draft-recovered.png','late-save-recovered.png','r1-retains-old-baseline.png','r2-legacy-cleared-and-backup.png','exact-reader-forbidden.png','exact-reader-recovered.png','exact-reader-unavailable.png']
author=Path('/workspace/OptraCall-Aurora/openspec/changes/cpt-i03-brief-versions/evidence/author-30ef680/author-final');authorfiles=sorted(author.glob('*.png'));assert len(authorfiles)==16
viewed={'at':now,'reviewer':'Codex /root/i03b_full_independent_review (non-author)','candidate':sha,'method':'Actual original view_image output personally inspected; no contact-sheet or image edits. All 12 product read/edit width/theme images and the listed dialogs/errors/UNKNOWN viewed.','own':[{'path':p,'sha256':hashlib.sha256((r/p).read_bytes()).hexdigest()}for p in own],'author':[{'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in authorfiles],'limits':'Only listed files personally viewed. Frozen file bytes remain unchanged. Fullpage fixed/native dialog layers can retain scroll-relative capture placement; raw images preserved; dedicated stable viewport dialog probe used for geometry. Author04 blank-top phenomenon was observed, not independently reproduced, cause undetermined.'}
(r/'viewed-images.json').write_text(json.dumps(viewed,ensure_ascii=False,indent=2))
closes=[]
for p in sorted(r.glob('*-close.json'))+sorted(r.glob('probe-close-*.json')):
 x=json.loads(p.read_text());assert x['code']==0 and x['signal']is None;closes.append({'path':p.name,**x})
live=[]
for p in Path('/proc').glob('[0-9]*'):
 try:
  env=(p/'environ').read_bytes()
  if b'AURORA_DATA_DIR='+str(r).encode()+b'/' in env:live.append({'pid':p.name,'cmd':(p/'cmdline').read_bytes().replace(b'\0',b' ').decode(errors='replace')})
 except (PermissionError,FileNotFoundError,ProcessLookupError):pass
assert not live
(r/'host-close-receipt.json').write_text(json.dumps({'at':now,'allNormal':True,'closes':closes,'remainingOwnHosts':live,'scope':'Only independent scratch Hosts closed; root author/frozen services untouched.'},ensure_ascii=False,indent=2))
report='''# I03B C2 完整候选独立非作者复核

结论：**PASS local，未发现当前候选新增或未修复的可行动问题；R1–R4均已独立确认修复。** 这仅适用于本单已实现的本地范围，B40后续真实消费者仍为PARTIAL。用户明确候选实物确认、PR/PR CI、合并/main CI和结案仍待，不能由本报告代替。

复核者为Codex `/root/i03b_full_independent_review`，未参与实现。批准预期由AGENTS、完整工程规范、B v7已确认40目标列、CPT38模型/服务、KC48准确版本/来源合同、冻结v13＋品牌增量独立导出；不是以作者摘要或测试总PASS为预期。C0/C1原FAIL不追溯改写。

## 候选与只读身份

- 固定完整C2 `30ef68058ea437e3cbc63367d00f2b40a1a34e96`，main基线 `15cdee3725201da623d213d14e270822f9e232d6`。新shared临时clone固定detached，origin唯一真实GitHub URL；未复用C1事后cwd事故目录，独立dist/dataDir/port0，未写根dist/源码。
- Node26.14.0/Linux x64，真实Chromium156.0.8078.79/Playwright1.57。node_modules/.local只读共享现有精确安装，自身git exclude于首次build前排除环境symlink。生产build dirty=false。每个fixture都先核自身源码commit、health/runtime及JS/CSS精确hash；见*-identity.json和dist/build.json。
- 本clone3842 tracked逐文件hashBefore/After相等、git clean，回执source-mutation-receipt.json。独立服务均正常SIGTERM、浏览器关闭；host-close-receipt.json记录14 fixture（含一次harness失败）和2次同端口重启关闭，无自己的残留Host。无Mac/真实Pi/Semantica/模型/MCP/市场/云/文件业务/GitHub写入。
- 全相对main差异650文件：26 runtime、14 tests、2 dependency、1 static boundary、4工程docs、8任务spec/map/result、595原始evidence。C1→C2共182文件，产品仅brief-state.ts/brief.tsx，测试仅新增BF06–08，余result/原证据；逐文件blob/hash/sameAsC0/C1见candidate-diff-inventory.json。没有把本次源码未变的后端证据误标为新UI证据。

## R1–R3重验

独立recheck-r1-r3重走原R1真实时序：用户已比较v2，hold“已核对”GET，另一路保存v3，再放行。当前比较更新到v3，编辑稿仍basev1、保存禁用，Host C不被覆盖；“核对最新基准”仍只读。第二次明确核对实际所见C才允许A保存成v4。input-timing另在等待中继续输入A2，迟到读取不换代、不覆盖A2/HostB。BF02/04/05完整实跑，导入/回稿冻结打开时三基准，变化或暂败保未采用候选与原活动稿；同Task revision的draft revision单调接收，旧GET不倒退新ACK，自己的同内容autosave ACK不造假冲突。

独立legacy-discard以当前公开DDL构造真实schema6隔离库，再由正常Host升级7；旧Task没有current，明确丢稿后body/refs/reason/provider四项全空，current仍null；原首稿及临时ref通过只读backup实际可达。22旧表10原行逐字节值保持，原root_operations行不变（仅允许本次正常操作追加），见legacy-discard-result.json。未用真实旧项目JSON/Task指针迁移冒充新仓兼容。

实际重新操作冻结3014并保存v2查看双select；C2实际history API分页双select桌面并列、prev/current默认，独立3→4及BF01真实26版跨页v1比较均通过。R3不用静态伪列表或手输不存在版替代。

## R4取消路径与迟到POST

cancel-matrix.mjs亲自控制五条真实浏览器路径：import、restore、准确version GET、discard、rebase。正常任务列表SPA进入、hold实际GET响应、后退卸载、同Task新实例写B并退出编辑保本机稿、放行旧响应；每条本机editor与backups字符串均前后一致，基准不变，重载B仍在，Host保存版不变。读请求可以abort，但结论依据迟到continuation无本机副作用，而非假定网络已取消。原C1覆稿复现已在C2消除。

late-post.mjs另外独立核draft和formal save两种已提交POST：route.fetch已真实提交后hold ACK，离开Task后放行。原pending完整input/operationId/thenSave和editor逐字节保留；旧draft ACK不链发新save（仍v1），formal已提交仍准确v2。返回后先GET原operation回执，再恢复；同型原POST只发1次，最终准确v2，无重复版。取消UI资格不把已发POST当作未发生。源码仅局部mounted/lifetime/guard Abort与await后资格，不增加全局Runtime。

## 完整核心检查

自身wrapper执行npm run check退出0：typecheck、静态边界、121/121核心、production build、隔离smoke全部通过，check.log。核心保留全部旧断言与真实原子/无效输入/权限/回执/旧表/容量测试；没有用早期WIP118替代本轮121。npm audit --omit=dev另实跑退出0、0漏洞（audit.json）；该本地audit范围不等同CI全audit。

## 完整生产浏览器检查

AURORA_BROWSER_BUNDLED=1、自己的suite-shots目录执行npm run test:browser退出0，62/62、0fail/0skip/0cancel，browser-suite.log。BF01–08、BF04两场景、BF06四场景均实际执行；原C/P/T回归、真实多窗口CAS/双方副本、准确refs/键盘/主题与UNKNOWN保留。未删除等待后原正文/版本断言或把75/85原RED改PASS；79/84错误wrapper实际作者WIP不算C1 RED。

## 独立故障、重开与容量

independent-probes在C2自己的Host：真实SQLite trigger令v2 INSERT失败，HTTP500，整个Brief view含Task/current/draft保持故障前；撤trigger后同operation成功v2，重试返回原准确回执，异载荷409。lost save ACK在真实提交后断响应，正常关闭/同端口重开Host再重载，先核原结果、原version/actor/time/content相等，save POST仅1次。200000 UTF16字符（599998 UTF8 bytes，末尾emoji）保全；过1MiB JSON413、孤立代理项400后原稿精确保留。见independent-probes-result.json。

## 三视口亮暗、准确reader与实际看图

visual-review用真实生产React/HTTP/SQLite合成数据，正常主题控件切换；1440/1024/390亮暗读/编辑12图全部本人实际查看，正文主列/单列资料，390在正文后，表格/目录/自定义Markdown可读，无水平溢出。实际编辑、明确保存/重载、历史/比较/旧版入稿及创建渐进表单共享Picker已操作。新图身份为C2，未借C0/C1或dirty WIP图批准。

exact-reader独立正常API建真实C/P约定v1，编辑未提交稿时查看准确版，注入一次合成403和一次中断读取，错误分明并保原身份；显式retry恢复准确v1，关闭/ESC回原“查看准确版”焦点、原稿全文与保存v1保持。原图实际查看，合成403仅证明UI/DTO处理，不是真实ACL。首次独立脚本误写/history路径且错误envelope使路由未命中，超时失败；exact-reader-first.*原样保留，修正harness实际路由/envelope后PASS，未改产品。

viewed-images.json逐文件记录本人真正查看的原图hash，包括12图、比较/历史/创建、取消/迟到POST、R1/R2、准确reader错误及UNKNOWN。原生fullPage fixed/dialog层可能保滚动坐标，本轮原图未改；稳定视口判断另用下述实跑。

## 单独检查：已有scroll时导入长文

作者原04-import-draft-only确见顶部约200px空带及底部越界，原字节保留，现象未假装不存在。独立dialog-scroll从实际已有scroll处开导入，输入80节长文/provider并勾替换，1440/1024/390实跑。稳定后1440/1024 dialog top177 bottom823，按钮770–806；390 top162.19 bottom837.81，按钮786.81–822.81；viewport高1000，所有按钮可达、采用实际成功只入稿，正式v1不变，immediate/stable视口图本人实际看均正常。未注入DOM/CSS、未修图。**本轮未复现原04；光栅/滚动现象原因未定，不声称发现或修复了Chromium原因。** 目前无稳定可复现的产品不可操作证据，作为限制保留，不编造代码问题。

## 依赖、静态边界、表权与职责复用

package/lock/Markdown叶组件/静态边界与已完整独立审查C0逐文件不变。再次将实际installed Marked18.0.11的12文件、CJK0.1.2的5文件逐字节比原官方npm tar，全相等，dependency-review.json存每文件hash。FE06固定旧源418a8f8的原6205bytes/Gitblob/hash来源在C0已通过GitHub实际base64回读；本轮不重复声称又获取了新旧源。仅迁lexer→React/table/安全链接，HTML按文本、image只alt，无dangerous HTML/自动图片/URL抓取，未带旧Strategy/Session/附件/Store/Runtime。121 SSR和62实际请求断言再跑；静态正负例仍只markdown.tsx可导入两个精确包，其他文件/子路径/Node/Host/计算导入不放宽。

schema7仅加法6→7，Brief独占actor私稿/不可变version/manifest/当前指针，Task仍单一身份/属性/状态写权，经受限Task port同root_operations/Host actor/SQLite短事务联动；保存+Task revision+准确事件+回执原子。DB不可变/current+1守卫、无网络/模型在事务、保存无外发/发布/授权含义。跨过程T/C/P同eventId/发生时项目，项目约定使用者查询只真实保存manifest。Owner负责本地计划，外部执行者独立未知。Host管环境/领域边界，Agent自主方法/专业执行未复制；官方Pi1.4/Semantica0.7目标未变且未接线。

## 747总账、前序交付及原失败证据

独立check-v010-coverage.py --self-test通过：542产品＋38CPT＋9CPT验收＋48KC＋8KC验收＋7接入＋15退役＋9架构＋71复用=747，34包无环、106冻结输入原字节不变。docs四文件在C1/C2无变；此前改动仅按既有批准分工追加前序I03T真实交付、未完owner及再生索引，不删B40或把未完成消费者全归已完成包。I03B仍未delivered，KLOCAL/I06F/REFS/I04H/PIA/WH责任保留。

前序I03T PR20合并head ec26259/main15cdee3、Issue17 completed回执7451525160、PR CI47607641105/main CI47607907087及精确jobs在C0已由本人正式GitHub连接器实际只读核定，原readback封存；相关输入本轮未变，报告不以旧阶段“待PR”原文覆盖后追加真实交付。没有把I03T完成推导完整T44/I03/B40/产品完成。

C0公开245/原250项，C1公开159/原165项逐hash/bytes全匹配。排除分别5项（3合成SQLite+2可重建npm tar）及6合成SQLite，保原身份/理由；原FAIL报告hash分别10f5107c…和be1767bd…未改。C1 cwd事后作者事故80原diff/说明保留，当前3664 tracked与原hashAfter逐字节相等，c1-restoration-receipt.json记录；未重用该目录构建C2。

## 单独检查：作者16图、当前纯证据增量与实际push CI

author-evidence-review.json独立核作者author-30ef680 manifest90项字节/hash全一致，16图的candidate/build/health/assets均等于本人的clean C2构建；01–16原图全部本人实际查看，04上述现象照实保留。作者attempt1/2与其harness边界保留，不被改名为完整成功图。根当前仅result/tasks纯进度tracked差异，余本单证据/ui-candidate；src/tests/scripts/CI/dependency等相对C2为空。记录仅是当前阶段快照，最终纯证据head须另做C2→head映射，不能提前把尚未固定head说已审核。

本人另由GitHub连接器按完整C2 SHA＋event=push查询得到47617236517 completed success，两jobs145980049038(Node26)/145980049301(Node25) check与audit均success，Node25 browser按原矩阵skip。再实际获取Node26原日志，checkout完整C2、121核心和62浏览器0fail/0skip可见；github-c2-readback.json/github-node26-job-log.json为独立回读，不仅采用作者摘要。**这是分支push CI，不是尚未创建的PR/main CI。**

## BV01–12矩阵

| ID | C2结论 | 独立依据及边界 |
| --- | --- | --- |
| BV01 | PASS local | 单一Task写权/Brief领域表/Host actor/root_operations短事务；121/独立故障。 |
| BV02 | PASS local | 新Task+可不完整v1原子，schema6加法升级22旧表10原行保全。 |
| BV03 | PASS local | 自动私稿/统一采用入口，R2/R4完整快照与取消新稿保全通过。 |
| BV04 | PASS local | 明确保存、不可变/no-op/原子/回执，121/62及独立重开/容量/500。 |
| BV05 | PASS local | 三基准/内容代际/旧GET单调、多窗口CAS、取消及late draft/formal POST原pending。 |
| BV06 | PASS local | 本人实际三视口亮暗阅读/编辑、安全Markdown与单列资料；原04限制单列。 |
| BV07 | PASS local / K partial | 真实C/P/input、同创建编辑Picker；正式K/ACL/文件后续。 |
| BV08 | PASS local / adoption partial | 任意保存版、真实分页select、准确reader/错误/回稿/返回焦点通过；真实handoff未接。 |
| BV09 | PASS local / external partial | closed/ended纠错/理由和外态不回退；受控fixture不代表真实E运行。 |
| BV10 | PASS local / future partial | 同eventId T/C/P与准确约定使用者；E/WH完整消费者后续。 |
| BV11 | PASS scope | 叶组件来源/精确依赖/职责复用核定，无真实SDK/模型/云操作。 |
| BV12 | PASS independent review / delivery pending | 121/62/故障/实物/逐项独立已完成；用户候选确认、PR/PR CI/merge/mainCI/结案仍待。 |

## 适用CPT、KC、T/C/P与职责矩阵
'''+contract+'''
## B40逐项矩阵

PASS只表示本地适用路径；PARTIAL保真实未来消费者，不宣称全B40或完整产品完成。批准目标仍原40项，逐项机器版b40-matrix.json。

| ID | 批准预期 | C2结论 | 独立证据与限制 |
| --- | --- | --- | --- |
'''
for row in base:report+=f"| {row['id']} | {row['expected']} | {row['result']} | {row['evidenceAndBoundary']} |\n"
report+='''
## 未覆盖限制与交接

真实Pi/Semantica/provider/模型费用、MCP、云、市场、正式知识资产和ACL/撤权/依赖闭包、文件bytes/上传/安装、I04准确交接/采用/交付验收、完整WH、两台Mac采用与真实用户数据均NOT_RUN或PARTIAL。测试数据为隔离合成，受控外态/403不当作实际外部协作或权限验证。只测试Chromium/Linux及正常SIGTERM重开，未宣称Safari/Mac/突然断电已验证。

原04异常未独立复现且原因未定；原图保留。独立精确reader首轮harness未命中路由的超时原件保留。未回写产品/规范/测试、未开PR或发送外部消息。源码与批准输入哈希前后相同。报告、脚本、日志、原图、数据库、manifest只留独立scratch；父接收方须实际读取并按原字节封存，本报告提供路径不等同持久接收完成。
'''
(r/'report.md').write_text(report)
receipt={'candidate':sha,'base':'15cdee3725201da623d213d14e270822f9e232d6','at':now,'reviewer':'Codex /root/i03b_full_independent_review (non-author)','result':'PASS_LOCAL_NO_ACTIONABLE_FINDINGS','fullB40OrProductComplete':False,'userPrePRConfirmation':'PENDING','PRMainDelivery':'PENDING','core':{'command':'bash scripts/run-with-node.sh npm run check','exitCode':0,'tests':121,'passed':121},'browser':{'command':'AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=<scratch>/suite-shots bash scripts/run-with-node.sh npm run test:browser','exitCode':0,'tests':62,'passed':62,'skipped':0},'priorFindings':{'R1':'FIXED_INDEPENDENTLY_REPRODUCED','R2':'FIXED_INDEPENDENT_SCHEMA6','R3':'FIXED_REAL_SELECTS','R4':'FIXED_FIVE_CANCEL_PATHS_AND_LATE_DRAFT_FORMAL_POST'},'trackedFiles':len(before),'sourceChanged':changed,'ownHostCloses':len(closes),'ownHostsRemaining':live,'reportSha256':hashlib.sha256((r/'report.md').read_bytes()).hexdigest(),'viewedOwnImages':len(own),'viewedAuthorImages':len(authorfiles),'authorManifest':{'items':90,'mismatches':0},'original04':'OBSERVED_NOT_INDEPENDENTLY_REPRODUCED_CAUSE_UNDETERMINED','C1RestoredSource':'3664 exact original hashAfter','limits':['real K/ACL/files/Pi/Semantica/model/cloud/MCP/market/handoff/WH/Mac not run','synthetic HTTP403 and controlled external states only','author pure evidence final HEAD mapping pending','original FAIL reports preserved']}
(r/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2))
artifacts=[]
for p in sorted(r.rglob('*')):
 rel=p.relative_to(r)
 if rel.parts[0]=='repo'or p.is_symlink()or not p.is_file()or rel.as_posix()=='evidence-manifest.json':continue
 data=p.read_bytes();artifacts.append({'path':rel.as_posix(),'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'publication':'synthetic-db-hash-only'if p.suffix in ['.sqlite','.sqlite-shm','.sqlite-wal']else'npm-cache-hash-only'if rel.parts[0]=='npm-cache'else'public-original'})
(r/'evidence-manifest.json').write_text(json.dumps({'candidate':sha,'at':now,'scope':'All independent scratch files excluding repo clone/reproducible dist/shared symlinks and this manifest itself; database/npm-cache bytes hashed, publication policy explicit; no source or fixed evidence edited.','artifacts':artifacts},ensure_ascii=False,indent=2))
print(json.dumps({'result':receipt['result'],'sourceFiles':len(before),'artifacts':len(artifacts),'publication':dict(collections.Counter(a['publication']for a in artifacts)),'reportSha256':receipt['reportSha256'],'ownImagesViewed':len(own),'hostCloses':len(closes),'b40Statuses':dict(collections.Counter(x['result']for x in base))},ensure_ascii=False))

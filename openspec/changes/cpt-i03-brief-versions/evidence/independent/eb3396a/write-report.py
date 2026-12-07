import pathlib,json,hashlib,subprocess,re,datetime
r=pathlib.Path('/workspace/scratch/i03b-independent/eb3396a');repo=r/'repo';old=pathlib.Path('/workspace/scratch/i03b-independent/c0ecb28');sha='eb3396aad60c9cc9b08f58b99e8610de48949e9a'
base=json.loads((old/'b40-matrix.json').read_text());updates={
'B02-3':('FAIL R4 boundary','明确保存才成版及自动私稿有效；schema6丢稿完整清理已独立修复，但导航取消的晚到采用覆盖新输入，见cancel-navigation。'),
'B02-5':('FAIL R4 cancellation','完整导入/统一稿入口和外部声明有效，BF04基准变化拒绝采用；离开Task后旧导入仍改本机稿，R4。'),
'B02-7':('PARTIAL / R4','C/P准确refs与来源变化保留、旧Task丢稿R2已修；新输入导航时保全R4失败。知识来源仍KLOCAL/REFS。'),
'B02-8':('FAIL R4 lifecycle','c0原R1已独立复现修复；本组件内输入代际保护有效；卸载后的旧实例仍可覆盖同tab新实例本地稿。'),
'B04-3':('PASS local','真实双select横排、previous/current默认、分页旧版本选择；独立R3原图与BF01 26版覆盖。'),
'B04-4':('PASS normal / R4 related','旧版仅入稿再存新序号，BF04 restore新基准拒绝，原历史不改；共享replace卸载取消R4须修。')}
for row in base:
 if row['id'] in updates:row['result'],row['evidenceAndBoundary']=updates[row['id']]
 else:row['evidenceAndBoundary']=row['evidenceAndBoundary'].replace('48浏览器','55浏览器').replace('manual-review','visual-review').replace('stable-*read截图','manual/product-read-*新截图')
 if row['id']=='B03-5':row['evidenceAndBoundary']='完整121核心/55 bundled覆盖原子/no-op/双击/lostACK；c0独立后端故障/重开证据依实现逐文件未变继续适用，未混作c1新图。'
 if row['id']=='B06-1':row['evidenceAndBoundary']='55真实浏览器准确预览/关闭回稿、原焦点回归；新c1三视口正文布局已实际看图；导航取消R4另列。'
(r/'b40-matrix.json').write_text(json.dumps(base,ensure_ascii=False,indent=2))
viewed=['cancel-navigation.png','r1-retains-old-baseline.png','r2-legacy-cleared-and-backup.png','manual/product-compare.png','manual/product-create-picker.png','manual/product-edit-1440-light.png','manual/product-edit-1024-dark.png','manual/product-edit-390-light.png','manual/product-read-390-dark.png','manual/frozen-compare.png','manual/product-read-1440-dark.png','manual/product-edit-1024-light.png']
(r/'viewed-images.json').write_text(json.dumps({'reviewer':'Codex /root/i03b_full_independent_review','method':'Actual view_image original emissions and personal visual inspection','candidate':sha,'viewed':[{'path':p,'sha256':hashlib.sha256((r/p).read_bytes()).hexdigest()} for p in viewed],'limits':'Only listed images personally viewed. Source screenshots generated across all three widths and light/dark. Frozen same original bytes; fresh frozen compare rendered/operated, prior baseline visual reading remains valid. Native full-page overlay/sticky captures can retain scroll-coordinate header placement; no CSS injection.'},ensure_ascii=False,indent=2))
# No accepted baseline is rewritten; contract rows remain separately reviewable here.
contract=(old/'report.md').read_text().split('## 适用CPT、KC、T/C/P与职责矩阵')[1].split('## B40逐项矩阵')[0]
contract=contract.replace('R1/R2导致本单未全通过','本组件内R1/R2已修；导航取消R4使草稿保全未全通过').replace('client重新核对基准R1 FAIL','client原R1已修；卸载取消R4 FAIL').replace('R1/R2使完整版本草稿体验FAIL','原R1/R2已修；新增R4使导航草稿保全FAIL').replace('client基准R1 FAIL','client原基准R1已修，生命周期R4 FAIL').replace('选版R3 FAIL','选版R3已修；导航R4 FAIL').replace('client显式核对R1 FAIL','client原R1已修；卸载取消R4 FAIL').replace('R1核对边界FAIL','原R1核对边界已修；新R4导航保全FAIL').replace('48浏览器','55浏览器').replace('R1需保明确选择，R3需减少手输','原R1/R3已修；R4须撤销卸载后采用资格')
report='''# I03B c1 完整候选独立复核

结论：**FAIL，新增R4导航取消后迟到写稿须修。原c0的R1、R2、R3在c1均已独立确认修复，但c0原FAIL保持。** 完整核心121/121、生产浏览器55/55通过；不能用它们掩盖新输入保全失败。

复核者仍为非作者Codex `/root/i03b_full_independent_review`。授权/批准预期沿第一次独立读取的AGENTS、工程规范、B40目标列、CPT38、KC48、冻结v13＋品牌增量。本次依据固定完整c1重新审查全部相对main差异及c0→c1增量，未参与实现或改产品。

## 候选、差异和只读身份

- c1 `eb3396aad60c9cc9b08f58b99e8610de48949e9a`，main基线 `15cdee3725201da623d213d14e270822f9e232d6`。新建shared临时clone、detached固定SHA、独立dist；origin显式为唯一GitHubURL。根源码/根dist/根origin未写。
- 实际Node26.14.0/Linux x64、Playwright1.57与真实Chromium156，node_modules/.local仅只读共享原精确安装，clone私有git exclude在首次构建前排除两个环境symlink，整个本轮产品构建dirty=false。
- c0→c1共270改/新增文件；运行时仅brief-state.ts/brief.tsx/brief.css，测试仅永久browser回归，余为result和原证据封存。后端、schema、依赖、锁、Markdown安全叶组件、静态边界和747总账内容逐文件未变，未从后端测试推导前端时序安全。
- 本clone3664跟踪文件hashBefore/After逐文件相等。各自服务由harness创建，自己的dataDir/port0，结束均browser.close＋SIGTERM正常退出；close.json可读。无Mac/真实Pi/Semantica/模型/MCP/市场/云/URL抓取/GitHub写入。
- clean构建与每个独立探针记录的health runtime.commit及/assets/app.js/app.css hash匹配，见*-identity.json；本报告/新图均是c1，未套用c0失效批准图。

## 新增实质问题 R4

**[P1] Task卸载后，旧的异步采用仍能覆盖返回后输入的新稿。** `src/client/brief-state.ts:84–90`。

独立真实生产浏览器步骤：从任务列表进入Task，打开导入并输入候选I；点击“导入到编辑稿”后hold其fresh GET（响应已读取）；浏览器后退触发SPA离开Task，旧弹窗/旧useBrief卸载；再次进入同Task，新实例中输入尚未autosave的B；此时放行旧GET。旧replace只核旧实例的generation和三基准，仍通过90行put向同一个tab的`.editor`本机键写I。画面保持B但storage已变I，马上重载后只剩I；Host没有B稿，B不可恢复。该复现没有注入样式/改业务组件/私有内部函数，仅HTTP延迟、真实浏览器历史导航和正常输入。

cancel-navigation-result.json明确记录before=B、after=I、onscreen=B、reopened=I，host无对应draft；cancel-navigation.mjs与log及本人实际查看的cancel-navigation.png可直接复核。应在Task/弹窗取消或卸载时撤销本次采用资格，await返回后重新核存活/代际；旧onClose、备份/本机稿等副作用也不得发生。同一薄生命周期保护检查Import/Restore/Discard和rebase，不能另造全局Runtime。该问题违反BV03/05、B02-3/5/7/8和来源/输入保全目标，需新候选重核。

## R1 修复重验

独立recheck-r1-r3.mjs重走c0原复现：已比较v2后hold“已核对”GET，另一路真实保存v3，再放行。现在当前v3更新到比较区，但编辑稿仍basev1，Host稿C不被覆盖，保存禁用；“核对最新基准”只读，仍basev1；第二次明确核对所见C才允许保存A成v4。recheck-r1-r3-result.json与r1-retains-old-baseline.png证明原R1修复。永久BF02同时通过。

同一Task存活时，输入generation变化在await后阻止自动换基准；input-timing.mjs专门在重核等待中继续键入A2，原A2/HostB双方保持、仍basev1且禁存。该局部保护不能覆盖R4的新实例。

## R2 修复及旧数据重验

独立legacy-discard.mjs以当前公开schema排除Brief构造真实schema6隔离库，再让c1正常升级7。旧Task current=null；正文、临时refs、reason和providedBy均设明确值，执行丢弃后四者全部清空，current仍null。原首稿及临时材料通过完整版本记录中的只读副本可达，原文/refs可读。22旧表10原行逐行保持（允许本次明确autosave仅追加操作回执），见legacy-discard-result.json及r2-legacy-cleared-and-backup.png。永久BF03通过。

## R3 修复及真实界面重验

实际再次用真实浏览器操作冻结3014：保存v2后比较表单为leftVersion/rightVersion两个select，默认1→2。c1实际为真实history API分页的双select，桌面并列；独立默认3→4有效，BF01覆盖26保存版继续加载并选v1比较。manual/product-compare.png与frozen-compare.png已本人实际查看，R3修复，未手造版本号或注入静态列表。

## 完整核心检查

`bash scripts/run-with-node.sh npm run check`退出0；typecheck、静态边界、**121/121**核心、生产build、隔离smoke均通过，日志check.log。与c0核心同数，新增均为真实浏览器回归，未把作者WIP数当本轮结果。后端与安全渲染/权限/原子/容量旧断言完整保留。

## 完整生产浏览器检查

`AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=... bash scripts/run-with-node.sh npm run test:browser`退出0，**55/55**、0skip，日志browser-suite.log。BF01–BF05连BF04 import/restore子场景均实跑；旧测试仅等待异步表单实际完成后再做原断言，没有删除内容/版本断言。作者61/67真实RED和70等待/harness缺口原日志保留，原结果没有被追溯改PASS。

## 三视口亮暗及实际看图

visual-review.mjs直接使用c1生产bundle和合成HTTP数据，正常UI显式编辑/保存、比较、历史、创建渐进表单与主题控件；1440/1024/390各亮暗阅读/编辑原图重新生成，无水平溢出、无CSS注入。主正文＋资料单列、390资料在编辑正文后、自动保稿/明确保存/版本metadata保持；助手禁用与外部事实未知明确。本人看图清单逐hash记录viewed-images.json；这里只声明实际列出的原图已看，不把生成全部图当作全已看。

本次冻结比较重新实际渲染/操作并查看；被冻结文件与品牌要求未变化，第一次独立冻结三视口阅读保留为有效输入，不冒充本轮生产图。原生fullpage的固定层截图会保留实际滚动坐标，原始图不修改；用于比较控件/正文骨架，不把截图中固定层位置单独判产品错位。

## 文档、证据、来源与747检查

c0完整报告在c1公开封存SHA256仍为 `10f5107c3988d185212471736c4ca850a8aa0959466c668b96769dc72e781e86`，逐项核245公开文件hash/bytes全匹配；5未公开项为3合成SQLite与2可重建npm tar，保hash/原因，未声称250全公开。作者追加结果如实保c0原FAIL、BF04/05及harness限制，未改批准输入。

独立`python3 scripts/check-v010-coverage.py --self-test`通过：747仍由542产品/38CPT/9CPT验收/48KC/8KC验收/7接入/15退役/9架构/71复用组成；34包无环、106冻结输入不变。I03B未设delivered，未来KLOCAL/I06F/REFS/I04/PIA/WH责任仍在。前序I03T真实交付与精确GitHub CI证据保持c0只读核定，相关文档/总账在c1未变；未新宣称c1 PR/实际CI/合并/用户确认。

依赖/lock/Markdown叶组件/静态边界与c0逐文件无变，c0官方tar逐文件来源核验保持有效，本次121再次跑安全SSR及边界正负例。没有新组件、SDK/版本/权限扩大。Task仍单一状态写权，Brief仍自有草稿/不可变版/manifest，持久root_operations和短事务不变。新增逻辑属于保护用户管理输入，未侵入Agent方法或复制官方Runtime；R4是生命周期输入保全缺口。

## BV01–12矩阵

| ID | c1结论 | 独立依据/边界 |
| --- | --- | --- |
| BV01 | PASS local | 表写权/受限Task port/root_operations未变，121回归。 |
| BV02 | PASS local | 新Task+v1原子不变；新schema6隔离22表10旧行精确保全。 |
| BV03 | FAIL R4 | R2清理完整快照已修；导航取消后新本机输入仍可被旧采用覆盖。 |
| BV04 | PASS local | 原子/no-op/精确回执/容量/故障核心与55浏览器有效，后端实现未变。 |
| BV05 | FAIL R4 | 原R1三基准与active generation有效，卸载后的旧实例不失效。 |
| BV06 | PASS local | 新三视口亮暗/正文/资料/安全Markdown，无假K数据。 |
| BV07 | PASS local / K partial | 真实C/P/input选材边界未变，K/ACL/文件仍后续。 |
| BV08 | PASS normal / R4 lifecycle | R3双select及历史恢复普通流程有效；异步采用取消R4需修。 |
| BV09 | PASS local / external partial | 父closed纠错/状态规则未变，未将受控fixture说成E真实运行。 |
| BV10 | PASS local / future partial | T/C/P准确事件/约定使用者回归；E/WH消费者后续。 |
| BV11 | PASS scope | 依赖/官方包/职责和未来消费者归属未变，无Runtime扩张。 |
| BV12 | FAIL gate | 121/55/实物均已执行，R4待修；本候选无用户确认/PR/实际CI/交付结案。 |

## 适用CPT、KC、T/C/P与职责矩阵
'''+contract+'''
## B40逐项矩阵

PASS仅指本地适用路径；PARTIAL不抵消未来真实K/A/E消费者。

| ID | 批准预期 | c1结论 | 独立证据与限制 |
| --- | --- | --- | --- |
'''
for row in base:report+=f"| {row['id']} | {row['expected']} | {row['result']} | {row['evidenceAndBoundary']} |\n"
report+='''
## 未覆盖及交接

真实Pi/Semantica/Provider/模型费用/MCP/云/市场/正式K资产及ACL/文件bytes上传/I04交接采用交付验收/Mac采用/完整WH与产品验收仍NOT_RUN或PARTIAL。合成403只证明UI/DTO错误处理。c1已知R4修复前不得用本报告宣称交付通过；旧c0图/FAIL/本轮c1 FAIL均保原身份。所有原图/脚本/日志/manifest在独立scratch，父接收方须实际读取并封存持久证据，不因报告提供路径就推断接收完成。
'''
(r/'report.md').write_text(report)
receipt={'candidate':sha,'baseline':'15cdee3725201da623d213d14e270822f9e232d6','reviewer':'Codex /root/i03b_full_independent_review','conclusion':'FAIL','fixedOriginalFindings':['R1','R2','R3'],'newFindings':[{'id':'R4','priority':1,'file':'src/client/brief-state.ts','start':84,'end':90,'evidence':'cancel-navigation-result.json'}],'checks':{'check':{'exit':0,'tests':121,'pass':121},'bundledBrowser':{'exit':0,'tests':55,'pass':55},'ledgerSelfTest':'PASS','hashTrackedFilesEqual':3664},'limitations':'Future K/A/E/WH and real integrations/devices remain partial/NOT_RUN','reportSha256':hashlib.sha256(report.encode()).hexdigest()}
(r/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2));print('reportSha256',receipt['reportSha256']);print('bytes',len(report.encode()))

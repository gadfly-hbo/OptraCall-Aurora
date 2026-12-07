import pathlib,json,hashlib,subprocess,datetime,re
r=pathlib.Path('/workspace/scratch/i03b-independent/c0ecb28');repo=r/'repo';sha='c0ecb28ed85d0890f9db51676576ee2a613a8986'
files=subprocess.check_output(['git','ls-files','-z'],cwd=repo).decode().strip('\0').split('\0');after={f:hashlib.sha256((repo/f).read_bytes()).hexdigest() for f in files};before=json.loads((r/'root-hashBefore.json').read_text());assert before==after
(r/'hashBefore.json').write_text(json.dumps(before,indent=2));(r/'hashAfter.json').write_text(json.dumps(after,indent=2));(r/'source-mutation-receipt.json').write_text(json.dumps({'candidate':sha,'trackedFiles':len(files),'allEqual':True,'scope':'Fixed independent clone; root author continued authorized repair separately after findings. Reviewer never wrote root/source/spec/tests.','changed':[]},indent=2))
changed=subprocess.check_output(['git','diff','--name-status','15cdee3',sha],cwd=repo).decode();(r/'candidate-diff-inventory.txt').write_text(changed)
# Expectations originate in approved target column, not the author's implementation map.
spec=(repo/'reference/optracall/openspec/changes/management-hub-brief-b-v7/spec.md').read_text();targets={}
for line in spec.splitlines():
 if re.match(r'\| B\d\d-\d',line):
  x=[v.strip() for v in line.split('|')];targets[x[1]]=x[3]
assert len(targets)==40
rows={
'B01-1':('PASS local','BriefBody/Sidebar；真实手动三视口阅读，stable-*read截图；正文主列/资料单列。'),
'B01-2':('PASS local','BriefBody单body/MarkdownDocument；自定义正文与标题/列表/表格保全，manual-review与121核心。'),
'B01-3':('PARTIAL','当前vN与未保存稿分明；真实交接准确入口/差异留I04H，不能从never/unknown声称已交接。'),
'B01-4':('PASS local','Task Source及准确refs按需展开；创建与编辑不复制Case/Project正文，48浏览器C/P来源回归。'),
'B01-5':('PASS local','markdown.tsx token→React、outline；SSR＋真实产品原图可读标题/列表/表格。'),
'B02-1':('PASS local','单textarea Markdown全文，原自定义结构通过HTTP保存/重开。'),
'B02-2':('PASS local','Task内编辑卡+同列资料picker；1440/1024双列，390上下单列，实物已看。'),
'B02-3':('PASS local / R2 boundary','私稿自动保存，明确save才追加版本；schema6无current时丢弃稿的额外缺陷见R2。'),
'B02-4':('PASS local','空白/不完整v1及自定义正文可存；UI明示建议章节与不完整边界，不把未解析章节当丢段理由。'),
'B02-5':('PASS local','ImportDialog完整粘贴仅入稿、外部提供者独立；48浏览器导入/再存，文本不造refs。共享replace基准需随R1重核。'),
'B02-6':('PARTIAL','管理助手禁用，PIA尚未真实接线，未运行模拟AI替代。'),
'B02-7':('PARTIAL / R2','当前C/P原refs保留、来源新版不覆盖；正式知识默认/权限/来源变化留KLOCAL/REFS。旧无current丢弃稿R2。'),
'B02-8':('FAIL R1','三基准CAS服务端有效，但rebase能接受点击后才到来的未展示v3；race-result.json给出v2→未看v3→v4。Pi候选仍后续。'),
'B03-1':('PASS local','createTask＋Brief v1同一root operation/事务，旧Task不补造；121核心及独立schema6保全。'),
'B03-2':('PARTIAL','正文/refs-only才追加、reason-only/no-op不造版；Pi候选消费者后续。'),
'B03-3':('PARTIAL','保存版冻结body/typed C/P/input manifest；正式知识/文件尚未接线，不认作完整K manifest。'),
'B03-4':('PASS local','append新actor/准确ISO时间/reason/provider；原版不可变；同原操作重放元数据保持。'),
'B03-5':('PASS local','独立trigger故障500后原稿/原版完全保持；同载荷原回执与双击保护，lost ACK跨Host重开只save一次。'),
'B03-6':('PARTIAL','当前保存与外部交接明确分开，真实准确handoff/采用留I04H。'),
'B03-7':('PARTIAL','整稿助手尚未连接；不把格式提示说成真实歧义/冲突检查。'),
'B04-1':('PARTIAL','统一当前/历史actor/time/reason列表可读；真实采用位置未知，留I04H。'),
'B04-2':('PASS local','version读取准确不可变body/manifest；缺版不取current；任意历史与schema6未知不补造。'),
'B04-3':('FAIL R3','正文/ref差异及previous/current默认有效；冻结双select变成双number，需恢复实际版本选择而非手输记忆。'),
'B04-4':('PASS normal / recheck R1','普通旧版只回填稿，再保存v4，v1-v3保留；共享replace无条件换当前基准，随R1修复重核竞态，不给该边界PASS。'),
'B04-5':('PARTIAL','26版分页完整有序，DB current_version仅+1且历史不可删改；真实handoff关联待I04H。'),
'B05-1':('PARTIAL','真实C/P/input角色分别表达；临时链接只说明；KLOCAL/I06F正式知识与文件后续。'),
'B05-2':('PASS local','创建/编辑同BriefPicker，搜索/准确预览/版本select/可空；项目约定默认可移除，不选整Case。'),
'B05-3':('PARTIAL','C/P准确选择有效；知识本地确认默认与云可读性无真实K消费者，不冒充验证。'),
'B05-4':('PASS local','增删换版先入draft；明确save冻结新manifest，no-op保旧版本。'),
'B05-5':('PASS local','共享组件，selected缺失来源补准确占位；保旧metadata；新未核来源拒绝，既有失读引用保留。'),
'B05-6':('PARTIAL','实际选C/P新版/撤回/缺版/暂败/403 UI处理通过；403是合成注入，真实K撤回/ACL后续。'),
'B05-7':('PARTIAL','正文与refs分别冻结，不因约定更新覆盖；助手冲突建议PIA/准确执行handoff I04H后续。'),
'B06-1':('PASS local','真实准确reader关闭后仍为原编辑稿；manual-result focusReturn=查看准确版，原文本保持。'),
'B06-2':('PASS local','manifest固定所选版recordedAt/by/label，reader读取exact；未取当前根title或最新正文冒旧版。'),
'B06-3':('PASS local','BriefReferences用于当前/历史；TaskProcess→BriefVersionReader→同ExactReferenceReader；48浏览器入口回归。'),
'B06-4':('PARTIAL','空正文、NOT_FOUND、暂败、FORBIDDEN分别表达并可重试；真实K ACL与文件正文不存在，不能全量PASS。'),
'B06-5':('PASS local','C/P记录标完整正文；input标仅链接/仅说明，URL无获取，不以摘要冒全文。'),
'B07-1':('PARTIAL','当前真实C/P record全历史可读，无current/previous限制；正式K reader仍KLOCAL/REFS责任。'),
'B07-2':('PARTIAL','正式K asset/version路由尚未实现，不造假K导航；真实C/P预览返回可用。'),
'B07-3':('PARTIAL','选材未触发上传/授权/外发；真实云发布/外部权限与回执留E/K/O。')}
assert rows.keys()==targets.keys()
(r/'b40-matrix.json').write_text(json.dumps([{'id':i,'expected':targets[i],'result':rows[i][0],'evidenceAndBoundary':rows[i][1]} for i in targets],ensure_ascii=False,indent=2))
viewed=['frozen-read-1440','product-read-1440-light','product-edit-1440-light','frozen-edit-1440','frozen-ui-edit-1024-light','product-ui-edit-1024-light','frozen-ui-read-390-dark','product-ui-read-390-dark','stable-frozen-ui-edit-1440-light','stable-product-ui-edit-1440-light','stable-product-ui-edit-390-dark','stable-product-ui-read-1440-dark','stable-frozen-ui-read-1440-dark','stable-product-ui-edit-1024-dark','stable-frozen-ui-edit-1024-dark','stable-product-ui-edit-390-light','stable-frozen-ui-edit-390-light','frozen-compare-choice','product-compare-choice','product-diff','product-reference','race-rebased-unseen','legacy-discard-retains-ref','probe-unknown']
(r/'viewed-images.json').write_text(json.dumps({'reviewer':'Codex /root/i03b_full_independent_review; non-author','method':'view_image original image emission and personal visual inspection','images':[{'path':'manual/'+n+'.png','sha256':hashlib.sha256((r/'manual'/f'{n}.png').read_bytes()).hexdigest()} for n in viewed],'authorWipViewed':['brief-reading-1440-light.png','brief-history-1440-dark.png'],'limitations':'Initial frozen theme sweep used DOM theme injection and is excluded from accepted comparison; replaced by real-theme-control capture. Initial fullpage mid-scroll/header/Toast captures remain raw, stable-* reset scroll without CSS injection. Not PR approval evidence.'},ensure_ascii=False,indent=2))
report='''# I03B 固定完整候选独立复核（c0）

结论：**FAIL，需要修复 R1–R3 后固定新候选重核。** 不以121核心和48生产浏览器全绿覆盖真实竞态/旧数据边界，也不宣布全部B40、完整0.1.0、设备采用或用户产品验收完成。

复核者 Codex `/root/i03b_full_independent_review`，没有参与实现，先读 AGENTS.md 和 engineering-workflow.md，再读批准B40目标列、CPT38、KC48、冻结v13＋品牌增量导出预期。父作者只提供固定候选和允许范围；复核中作者提示的竞态经本人独立生产路径复现才列为发现。源码/测试/规范均只读，独立脚本不修改产品。

## 固定范围与身份

- 候选 `c0ecb28ed85d0890f9db51676576ee2a613a8986`；基线 `15cdee3725201da623d213d14e270822f9e232d6`；分支来源 codex/cpt-i03-brief-versions；独立 `git clone --shared` 后detached。clone origin明确设为唯一GitHubURL，根origin未改。
- 隔离目录 `/workspace/scratch/i03b-independent/c0ecb28`。源副本位于repo，构建仅写其dist，服务仅用本目录临时dataDir/port0。Node26.14.0/Linux x64，Playwright1.57/system Chromium156；依赖仅只读共享现有精确node_modules，未setup或修改安装产物。
- 完整差异207文件含产品/测试/锁/静态边界/工程文档/原FAIL与WIP证据，见candidate-diff-inventory.txt。hashBefore.json/hashAfter.json逐文件完全相同；source-mutation-receipt.json记录固定clone边界。父作者收到发现后在根目录另修下一候选，不影响本clone；不是对后来根WIP无变化的声明。
- 首次check构建dirty=true仅来自本人共享依赖/toolchain两个未跟踪symlink。将其加入clone私有.git/info/exclude后clean重构建，源码/host/client hash均一致，dist/build.json dirty=false。手动产品图/独立probes均以clean build与health/assets逐hash匹配，未混用其他产品候选。最初suite-shots仍保原metadata。

## 实质发现

**R1 [P1] 核对冲突后静默采用未展示的新基准。** `src/client/brief-state.ts:65–69`：界面已展示当前v2文本B/Host稿B/本地稿A。点击“已核对，以当前基准继续我的稿件”后暂停其refresh GET，另一真实HTTP写入v3文本C，再放行GET。代码直接把编辑稿基准改为v3，取消冲突；无需重新核对C，即可把A保存成v4。v3历史虽保留，最新业务要求被无意取代。违反BV05/B02-8/CPT SB07；应将用户实际比较过的Task revision/保存version/草稿revision固定，fresh不同仅更新比较内容并保持冲突，重新明确核对后才换基准。共享replace/Import/Restore也须受同类三基准保护。证据：race-result.json、races.log、reproduce-races.mjs、manual/race-rebased-unseen.png。

**R2 [P2] 旧Task无保存版时，明确丢弃稿仍留下选材。** `src/client/brief.tsx:22`：真实schema6隔离库升级后current=null，写首稿并添加临时输入，再明确丢弃。fallback只含body/providedBy，replace保留references；结果正文空而资料仍在UI及Host私稿。用户下一次保存会把已声明丢弃的选材写入首版。应以完整空正文/空refs/空说明/provider快照替换，保原稿副本但不能继续作为活动稿选材。证据：discard-result.json、discard.log、reproduce-discard.mjs、manual/legacy-discard-retains-ref.png。

**R3 [P2] 比较选版偏离冻结双下拉。** `src/client/brief.tsx:43`：冻结实际界面为两个列出保存版vN的select，默认previous/current；候选为两个number输入，要求用户记忆并手输版号。长历史尤其增加操作，且作者编码前映射已明确双select。恢复真实保存版本选择及继续加载，不能以手输可工作代替冻结交互。证据：manual/frozen-compare-choice.png、manual/product-compare-choice.png、manual-result.json。

## 完整核心检查

实际命令 `bash scripts/run-with-node.sh npm run check`，退出0；typecheck、边界、**121/121**核心、生产build、隔离smoke通过。源check.log保原输出，非作者WIP118计数。本人中途消息误说118，已明确更正；正式结论仅据独立121。

静态边界仅在markdown.tsx叶组件允许marked与marked-cjk-friendly精确包名；别的客户端、子路径、Node/Host/SDK与computed import负例继续失败。新增测试不删原业务断言，I03T过程数53→54对应新增真实v1 Brief事件，有同事务来源；旧准确reader定位器调整后仍核旧正文/新正文禁止替代。

## 生产浏览器检查

实际命令 `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=... bash scripts/run-with-node.sh npm run test:browser`，退出0，**48/48**、0skip；范围含原C/P/T恢复和本单7条Brief生产路径。作者旧FAIL、harness错误、dirty WIP均留原字节，不拿它们作c0批准图。

本人另用真实Chromium操作冻结v13阅读、页内单textarea编辑、保存v2、版本比较与主题控件，以及候选当前/编辑/历史/比较/准确reader与关闭返回；实际看原图清单见viewed-images.json。1440/1024主正文＋单列资料、390编辑下方资料；亮暗与品牌蓝可辨；C/P/助手/交接未接线差异明示。真实reader返回原稿、焦点回“查看准确版”。三视口截图由同源码/health/assets对应；无CSS注入替代产品。初次冻结主题扫描的DOM注入图明确排除，后用实际外观表单重拍；初始滚动/Toast图保留，stable-*为归零滚动后的对应图。

## 独立故障、重开、容量与旧数据检查

independent-probes.mjs在独立生产bundle服务执行，independent-probes-result.json给出：lost save ACK后SIGTERM正常关闭并以同端口重开，核原operation只save一次，v2正文/actor/time不变；SQLite trigger保存故障500后原版/稿/Task/操作全保，解除故障后原请求精确成功、同载荷重放返回同回执、异载荷409。200000 UTF16字符含emoji（599998 UTF8 bytes）准确保存；超1MiB 413、坏Unicode400后原稿保持。schema6→7的22原表/28旧行逐行保持，不给旧Task补Brief，只有本次明确autosave追加新回执。

独立首次probe误要求root_operations整体表完全等于迁移前，因正常autosave新增回执而失败，属于harness错误；原脚本independent-probes-first.mjs/first.log保留，修为每个原行精确存在且其他旧表计数不变，再跑通过。R1/R2为独立真实产品失败，不能用该harness说明消除。

## 依赖、来源与职责复用检查

FE06固定418a8f8源码已直接从GitHub实际读回，SHA256 `2feb23474f8447335d0740574c0c23a2bf284292d8e3e7f39876e72b95e3066f` 与批准reuse一致。只迁lexer→React、安全http(s)无credential链接、表格滚动、HTML文本/图片alt；h1–h6/目录为本单适配，旧战略Transcript/会话/附件未迁。npm官方tarball Marked18.0.11与CJK0.1.2逐文件与实际安装完全一致（12和5文件），见dependency-origin.json；锁与package均精确版本。

Host沿现有root_operations/actor/space/短事务/Task root port；Brief只写自有document/draft/version/event表，Task唯一状态经受限port维护，无第二Task状态或Runtime。DB事件/immutable trigger与+1 head成立，操作不持网络/模型事务。当前未调用Pi/Semantica/模型/MCP/云/市场/URL获取，也未操作Mac。SDK目标仍1.4/0.7，未接线不宣称真实采用。权限/预算/环境治理没有侵入Agent方法；当前AI未接线不以禁用按钮证明未来Agent自主性。R1/R3妨碍明确基准和减少操作，必须修。

## 工程文档、前序交付与747总账检查

Github连接器只读回读已封存github-readback.json：Issue19 Open及领取/编码前读取/叶边界补充；PR20实际merged，mergeSHA=15cdee3、head=ec26259；Issue17 closed/completed及7451525160原回执；PR CI47607641105对应ec26259/pull_request/success，main CI47607907087对应15cdee3/push/success，Node25/26实际job和浏览器skip边界吻合。没有GitHub写入。

ledger.log的独立`python3 scripts/check-v010-coverage.py --self-test`退出0：542产品＋38CPT＋9CPT验收＋48KC＋8KC验收＋7接入＋15退役＋9架构＋71reuse=747；34包无环，106冻结输入未改。审查103改行、2包变化、11责任补充，不把I03B设delivered；未完成条目仍有未来责任包。I03T交付追加与旧阶段说明分别保存；全部B/K/A/E未完成声明明确。原始日志空白造成全diff --check退出2，限归档原输出；排除evidence后diff --check通过，不应改原FAIL日志制造格式全绿。

## BV01–BV12矩阵

| ID | 结论 | 独立依据与边界 |
| --- | --- | --- |
| BV01 | PASS local | 自有Brief表＋受限Task port＋同一root_operations/事务；无平行状态。 |
| BV02 | PASS local | 新建v1原子；独立旧schema6逐行保全，无补造作者/时间/Brief。 |
| BV03 | FAIL R2 boundary | 私有actor/CAS/自动稿与统一import路径有效；旧无current丢弃未清refs。 |
| BV04 | PASS local | 原子故障、精确重放、no-op、容量、ACK/Host重开独立通过。 |
| BV05 | FAIL R1 | server CAS成立；client核对可静默采用未展示新基准。 |
| BV06 | PASS local | 安全Markdown/页内正文/单列资料/三视口主题原图；无自动HTML/图片执行。 |
| BV07 | PASS local / K partial | 真实C/P/input选择准确，未知保ref；正式知识/文件未接。 |
| BV08 | FAIL R3 UI / normal paths pass | 精确任意历史/分页/旧版回稿普通路径有效；比较双select偏差；replace竞态随R1重核。 |
| BV09 | PASS local / external partial | parent closed纠错理由与新工作守门；外态受控fixture保留，不冒充真实E接线。 |
| BV10 | PASS local / future partial | brief_saved同eventId进入T/C/P；准确约定保存manifest使用者可查，旧发生时项目不改；E/WH后续。 |
| BV11 | PASS scope | FE06来源/官方叶依赖/职责边界通过，K/A/E保持真实后续。 |
| BV12 | FAIL delivery gate | 121/48与独立实物已执行，R1–R3待修；本候选没有用户确认/PR/实际c0 CI/合并结案。 |

## 适用CPT、KC、T/C/P与职责矩阵

| 条目 | 当前结论与证据 |
| --- | --- |
| DM08 | Task固定身份/父级+Brief子身份，PASS本地；完整交接后续。 |
| DM10 | Task revision独立Brief version，属性不造版、no-op通过。 |
| DM11 | 草稿actor/Task/base/revision独立；R1/R2导致本单未全通过。 |
| DM12 | typed准确C/P/input manifest、范围/角色、不换latest通过；K/F后续。 |
| DM19 | Brief同事务稳定eventId/发生时项目/actor/time，T/C/P准确投影通过。 |
| DM20 | operation不作Task/Brief ID，无SessionLink或native指针混入。 |
| SB03 | 自有领域表/不变量及DB FK/不可变/+1 trigger通过。 |
| SB04 | createTask+v1、save+Task+event+receipt同一事务，故障全回滚。 |
| SB06 | UI/API同typed commands/Host actor，未给前端任意状态PATCH。Pi消费者后续。 |
| SB07 | server基准重核通过；client重新核对基准R1 FAIL。 |
| SB08 | 同键摘要/原回执/异载荷409/UNKNOWN先GET，独立重开只save一次通过。 |
| SB09 | 原表权威＋同eventId查询投影，无另一事件溯源/业务账本。 |
| SB10 | closed/ended纠错与新工作分界、理由强制/当前父检查通过。 |
| SB13 | Brief自有全文/refs/version，Task唯一状态port，未实现Collaboration真实动作。 |
| CPT-V01 | 空业务bootstrap/schema7/FK/旧行保全适用部分通过；未导旧项目JSON。 |
| CPT-V02 | 创建无需模型，同Case/Case直Task与Project可选，48浏览器回归通过。 |
| CPT-V03 | server不可变/原子/no-op/refs正确；R1/R2使完整版本草稿体验FAIL。 |
| CPT-V04 | C/P原决定/约定/lifecycle回归通过；真实交付依据后续。 |
| CPT-V06 | 本地权限/actor/原子通过，client基准R1 FAIL。 |
| CPT-V07 | 本地operation/UNKNOWN通过；远端K/E/市场不接线，NOT_RUN。 |
| CPT-V08 | 本单未实现文件/Pi/备份，NOT_RUN；不能以HTTP文本保全冒充文件保全。 |
| CPT-V09 | T/C/P同eventId、v13布局主体通过，选版R3 FAIL，WH/完整消费者后续。 |
| KC10 | C/P完整正文与input仅说明/链接分开；真实知识full/excerpt/summary仍后续。 |
| KC12 | 保存版自己的metadata；外部providedBy是声明，不充actor/授权。 |
| KC13 | 新版真实ISO at/actor，旧无Brief不补造时间或作者。 |
| KC14 | typed准确record/version/coverage固定，普通URL不声称已获原件；K来源/文件后续。 |
| KC15 | 绑定不授予外部访问，不自动发布；真实权限/rights协议NOT_RUN。 |
| KC22 | 无latest或范围引用/联网补材料；正式K依赖闭包未实现。 |
| KC28 | 新版冻结正式内容/refs；知识item/package升版尚无真实消费者。 |
| KC29 | 操作重放/冲突成立；正式知识同版同指纹/不同指纹隔离NOT_RUN。 |
| KC30 | 未造外部包→本地知识映射，不冒称交付契约导入完成。 |
| KC32 | C/P新版只提示不升级；真实上游包通知/云撤权NOT_RUN。 |
| KC37 | 保存server CAS成立，client显式核对R1 FAIL；K importer后续。 |
| KC38 | Brief全body+manifest短事务通过；真实files/批次知识原子合同NOT_RUN。 |
| T03-2 | 自动编辑稿不冒充Task draft；ready仅本地准备；不完全文可保存。 |
| T03-3 | 保存仅本地draft/ready派生，queued/running/review/changes/done/terminated不回退；真实E未验证。 |
| T03-7 | ended/closed父纠错理由与新工作先恢复规则通过。 |
| T06-1 | 名称＋Case最小创建，全文可稍后；新v1同事务。 |
| T06-2 | owner默认/明确清空、creator/at回归通过。 |
| T06-3 | 完整日期可空且不继承Project，48浏览器回归通过。 |
| T06-4 | Task ID/显示编号及原operation重试未变。 |
| T06-5 | 来源变版不改文本/原refs；R1核对边界FAIL。 |
| T07-1 | 明确Case/原选材保留，创建picker跨Case异常须明确处理，未取首Case。 |
| T07-3 | 移动保Task ID、旧manifest/发生时项目；真实在途规则仍I04。 |
| T08-1 | 属性编辑不造Brief/不任意改状态，通过。 |
| T08-4 | 属性原事件与Brief保存事件分明，保存status前后值进入同eventId，通过。 |
| T09-1 | 三页签/默认brief/原偏好保持；生产图核到。 |
| T09-3 | 当前Task/来源/refs分清，Pi未连接，未声称建议运行。 |
| T10-1 | Brief源过程及T/C/P准确同eventId通过；完整E/WH事件后续。 |
| C11-3 | Case准确决定→Task草稿，未自动Task或外发；共用picker后原浏览器覆盖保留。 |
| C17-2 | 源缺版/暂败保定位；C/P可读区继续；真实K范围后续。 |
| P03-3 | Project变更不追改旧manifest或当时项目，原事件投影通过；WH/I04后续。 |
| P04-3 | 创建当前约定可去选、owner可空；相同Task命令与共享picker。 |
| P04-4 | 移动后历史Brief约定使用者仍查旧manifest；未来外部在途保持限制。 |
| P08-1/P08-2 | 准确项目约定版本读回/默认可去选、变版不追改旧Task；真实保存manifest使用者可查。 |
| 职责/复用 | Host提供存储/actor/短事务/副作用边界，未侵入Agent方法；Pi/Semantica复用未来未运行；FE06抽离范围/官方依赖通过；R1需保明确选择，R3需减少手输。 |

## B40逐项矩阵

下列PASS仅指当前可独立实现的本地路径；PARTIAL明确保留后续消费者，不能合计成40/40。

| ID | 批准预期 | 当前结论 | 独立入口、证据和差异 |
| --- | --- | --- | --- |
'''
for i,target in targets.items():report+=f'| {i} | {target} | {rows[i][0]} | {rows[i][1]} |\n'
report+='''
## 未覆盖与证据保全

真实Pi1.4/Semantica0.7、Provider/模型费用、MCP/云/市场、KLOCAL正式资产/ACL、文件bytes与上传、I04交接/采用/交付/验收、Mac采用、W/H全部消费者及完整产品验收均未运行。合成HTTP403仅UI/DTO错误处理，不证明真实细粒度ACL。raw PNG仅保存于本次隔离scratch，父接收方应按manifest实际读取并封存持久副本后才归档环境。报告结论对c0有效；之后任何修复都需固定新候选并重核，不能将c0失败改写成PASS。
'''
(r/'report.md').write_text(report)
receipt={'reviewer':'Codex /root/i03b_full_independent_review','candidate':sha,'baseline':'15cdee3725201da623d213d14e270822f9e232d6','conclusion':'FAIL','findings':[{'id':'R1','priority':1,'file':'src/client/brief-state.ts','start':65,'end':69},{'id':'R2','priority':2,'file':'src/client/brief.tsx','start':22,'end':22},{'id':'R3','priority':2,'file':'src/client/brief.tsx','start':43,'end':43}],'checks':{'check':{'exit':0,'tests':121,'pass':121},'bundledBrowser':{'exit':0,'tests':48,'pass':48},'independentProbes':'PASS after preserved harness correction','ledgerSelfTest':'PASS','sourceTrackedHashesEqual':True},'b40Count':len(targets),'scope':'local I03B; future K/A/E/WH and real devices/integrations remain partial/NOT_RUN','reportSha256':hashlib.sha256(report.encode()).hexdigest()}
(r/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2))
print(json.dumps({'report':str(r/'report.md'),'reportBytes':len(report.encode()),'trackedFiles':len(files),'findings':receipt['findings']},ensure_ascii=False))

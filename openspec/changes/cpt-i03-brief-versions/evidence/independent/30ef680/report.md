# I03B C2 完整候选独立非作者复核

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



| 条目 | 当前结论与证据 |
| --- | --- |
| DM08 | Task固定身份/父级+Brief子身份，PASS本地；完整交接后续。 |
| DM10 | Task revision独立Brief version，属性不造版、no-op通过。 |
| DM11 | 草稿actor/Task/base/draft revision独立；R1/R2/R4和同revision旧GET单调接收均独立通过，取消保新稿/准确基准/备份。 |
| DM12 | typed准确C/P/input manifest、范围/角色、不换latest通过；K/F后续。 |
| DM19 | Brief同事务稳定eventId/发生时项目/actor/time，T/C/P准确投影通过。 |
| DM20 | operation不作Task/Brief ID，无SessionLink或native指针混入。 |
| SB03 | 自有领域表/不变量及DB FK/不可变/+1 trigger通过。 |
| SB04 | createTask+v1、save+Task+event+receipt同一事务，故障全回滚。 |
| SB06 | UI/API同typed commands/Host actor，未给前端任意状态PATCH。Pi消费者后续。 |
| SB07 | server CAS及client三基准/内容代际/存活资格均通过；fresh更新不偷换核对基准。 |
| SB08 | 同键摘要/原回执/异载荷409/UNKNOWN先GET，独立重开只save一次通过。 |
| SB09 | 原表权威＋同eventId查询投影，无另一事件溯源/业务账本。 |
| SB10 | closed/ended纠错与新工作分界、理由强制/当前父检查通过。 |
| SB13 | Brief自有全文/refs/version，Task唯一状态port，未实现Collaboration真实动作。 |
| CPT-V01 | 空业务bootstrap/schema7/FK/旧行保全适用部分通过；未导旧项目JSON。 |
| CPT-V02 | 创建无需模型，同Case/Case直Task与Project可选，62浏览器回归通过。 |
| CPT-V03 | 不可变/原子/no-op/准确refs、私稿/导入/旧版回稿及取消保全均在C2实际通过；正式K/E仍后续。 |
| CPT-V04 | C/P原决定/约定/lifecycle回归通过；真实交付依据后续。 |
| CPT-V06 | 本地权限/Host actor/原子与client三基准/取消资格通过；真实外部授权未验证。 |
| CPT-V07 | 本地operation/UNKNOWN通过；远端K/E/市场不接线，NOT_RUN。 |
| CPT-V08 | 本单未实现文件/Pi/备份，NOT_RUN；不能以HTTP文本保全冒充文件保全。 |
| CPT-V09 | T/C/P同eventId、冻结v13正文/资料布局、真实选版与准确返回通过；完整WH/E后续。 |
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
| KC37 | 本地server CAS/client显式核对和导航取消均通过；正式知识importer尚无真实消费者。 |
| KC38 | Brief全body+manifest短事务通过；真实files/批次知识原子合同NOT_RUN。 |
| T03-2 | 自动编辑稿不冒充Task draft；ready仅本地准备；不完全文可保存。 |
| T03-3 | 保存仅本地draft/ready派生，queued/running/review/changes/done/terminated不回退；真实E未验证。 |
| T03-7 | ended/closed父纠错理由与新工作先恢复规则通过。 |
| T06-1 | 名称＋Case最小创建，全文可稍后；新v1同事务。 |
| T06-2 | owner默认/明确清空、creator/at回归通过。 |
| T06-3 | 完整日期可空且不继承Project，62浏览器回归通过。 |
| T06-4 | Task ID/显示编号及原operation重试未变。 |
| T06-5 | 来源变版不改原正文/准确refs；三基准显式复核、取消/UNKNOWN和原输入保全通过。 |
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
| P07-1 | 约定可空，不强制选材；创建/编辑共享picker。 |
| P07-2 | 准确约定历史原正文/actor/time可读，不以最新正文替代。 |
| P07-3 | 新任务默认可移除准确约定，旧Task不追改；外部依据留I04。 |
| P07-4 | 实际保存manifest使用者可查、只提示实际ref新版；不自动发布。 |
| 职责/复用 | Host仅提供环境、actor、持久回执/短事务和领域不变量；Pi/Semantica仍官方后续接缝未运行，Agent方法/专业执行未内置；FE06仅安全lexer→React叶组件；R1–R4已重验，未造全局Runtime。 |


## B40逐项矩阵

PASS只表示本地适用路径；PARTIAL保真实未来消费者，不宣称全B40或完整产品完成。批准目标仍原40项，逐项机器版b40-matrix.json。

| ID | 批准预期 | C2结论 | 独立证据与限制 |
| --- | --- | --- | --- |
| B01-1 | 保留Task说明书页签，阅读以正文为主，参考资料单列。 | PASS local | BriefBody/Sidebar；真实手动三视口阅读，manual/product-read-*新截图；正文主列/资料单列。 |
| B01-2 | 保留四类信息为建议章节，允许自行增加章节，不强制四字段或四段表单。 | PASS local | BriefBody单body/MarkdownDocument；自定义正文与标题/列表/表格保全，visual-review与121核心。 |
| B01-3 | 清楚区分当前保存版、未保存修改和已交接版，均有准确入口；未保存草稿不冒充当前保存内容。 | PARTIAL | 当前vN与未保存稿分明；真实交接准确入口/差异留I04H，不能从never/unknown声称已交接。 |
| B01-4 | 精简呈现Case/Project及决定准确来源，按需展开，不将全部背景自动复制进正文。 | PASS local | Task Source及准确refs按需展开；创建与编辑不复制Case/Project正文，62浏览器C/P来源回归。 |
| B01-5 | 支持Markdown标题、列表、表格及轻目录，适合长文阅读。 | PASS local | markdown.tsx token→React、outline；SSR＋真实产品原图可读标题/列表/表格。 |
| B02-1 | 一份Markdown正文编辑，四类信息为建议章节，保留用户自定义结构。 | PASS local | 单textarea Markdown全文，原自定义结构通过HTTP保存/重开。 |
| B02-2 | 改为Task内阅读/编辑模式，大正文区可同时查看资料，替代编辑弹窗。 | PASS local | Task内编辑卡+同列资料picker；1440/1024双列，390上下单列，实物已看。 |
| B02-3 | 自动保留未提交编辑草稿，用户明确点保存才形成版本；所有来源进入同一保存入口。 | PASS local | 私有自动稿与明确保存分开；新schema6完整丢稿及原副本通过。C2取消五路径/late POST原pending逐字节保全，121/62及独立探针。 |
| B02-4 | 正文不完整也可保存，已知缺项明示；不将外发完整性作为编辑保存门槛。 | PASS local | 空白/不完整v1及自定义正文可存；UI明示建议章节与不完整边界，不把未解析章节当丢段理由。 |
| B02-5 | 支持外部人工或agent全文粘贴，原文不丢段；文本里的资料名称、链接或声称版本不自动变为可信绑定。 | PASS local | 完整外部原文只入同稿；冻结打开基准，fresh变化拒绝覆盖，保存未采用候选；离开/弹窗卸载后撤销采用资格。dialog-scroll实际三宽长文采用通过。 |
| B02-6 | Pi全文/选段建议先预览，采用只进入编辑稿，用户可继续修改再统一保存；取消直接保存的旧路径。 | PARTIAL | 管理助手禁用，PIA尚未真实接线，未运行模拟AI替代。 |
| B02-7 | 恢复正文、选材和准确refs；来源或默认版本变化不覆盖用户输入与选择。 | PARTIAL | C/P/input准确refs与来源变化不改用户稿；R2与R4均独立重验修复。正式知识/文件仍KLOCAL/I06F/REFS后续。 |
| B02-8 | 人工、导入、AI均基于准确Task、保存版和编辑稿；任一基准变化保留双方内容并提示处理，不静默覆盖或自动合并。 | PASS local / AI partial | 三基准与内容代际显式核对，fresh不同只更新比较；readonly重试不采用。取消及迟到旧GET不改新实例稿/基准/备份；未接真实AI。 |
| B03-1 | 首次Task保存可建立不完整v1；说明书版本表示保存，不额外增加发布或审批状态。 | PASS local | createTask＋Brief v1同一root operation/事务，旧Task不补造；121核心及独立schema6保全。 |
| B03-2 | 正文或准确refs变化才新建不可变版，人工/AI/导入共用no-op；Task本地属性变更不另成说明书版本。 | PARTIAL | 正文/refs-only才追加、reason-only/no-op不造版；Pi候选消费者后续。 |
| B03-3 | 每版冻结完整正文及准确ref manifest，包括知识、项目约定、相关决定和明确输入；保存的版本不靠当前Task来源回填。 | PARTIAL | 保存版冻结body/typed C/P/input manifest；正式知识/文件尚未接线，不认作完整K manifest。 |
| B03-4 | 保存人、准确时间、修改说明属于新version；外部提供者另记。修改说明可选，旧未知元数据不补造，不给旧版挂新说明。 | PASS local | append新actor/准确ISO时间/reason/provider；原版不可变；同原操作重放元数据保持。 |
| B03-5 | 整体保存成功或整体失败，双击不产生重复版；失败保留编辑稿与原保存版，不部分改正文或引用。 | PASS local | 121核心/62 bundled及本轮independent-probes真实SQLite trigger故障整体回滚、同operation重试原回执、异载荷409、lostACK跨Host重开只有1次save。 |
| B03-6 | 主阅读页提示当前新版与已交接版差异并能准确看旧版；新保存不追改既有交接，重新交接留E。 | PARTIAL | 当前保存与外部交接明确分开，真实准确handoff/采用留I04H。 |
| B03-7 | 同一助手可检查整稿缺项、歧义、冲突及引用问题并提出具体建议；不替代E外发完整性门槛。 | PARTIAL | 整稿助手尚未连接；不把格式提示说成真实歧义/冲突检查。 |
| B04-1 | 当前与历史统一列表，显示version、保存人、准确时间、修改说明和已知采用位置。 | PARTIAL | 统一当前/历史actor/time/reason列表可读；真实采用位置未知，留I04H。 |
| B04-2 | 历史读回当时正文与准确refs；旧未知明确未知，不用当前正文、元数据或refs冒充。 | PASS local | version读取准确不可变body/manifest；缺版不取current；任意历史与schema6未知不补造。 |
| B04-3 | 可选择两个保存版轻量比较正文与引用，默认与上一保存版比较。 | PASS local | 真实双select横排、previous/current默认、分页旧版本选择；独立R3原图与BF01 26版覆盖。 |
| B04-4 | 对可编辑Task，旧版只回填到编辑草稿，再保存成新版本；保准确旧refs和原history，不直接覆盖或倒拨当前版本。 | PASS local | 旧版只入编辑稿再明确保存新序号，原history不动；冻结打开输入/基准，旧版准确GET与fresh GET取消均不会写新稿。 |
| B04-5 | 版本有序、可继续加载并关联已知handoff；已被使用版本保留，不倒拨版本号。 | PARTIAL | 26版分页完整有序，DB current_version仅+1且历史不可删改；真实handoff关联待I04H。 |
| B05-1 | 区分知识、决定、项目约定和Task输入；可用临时材料说明/链接，不强迫所有资料企业知识化。附件storage/upload留K/O。 | PARTIAL | 真实C/P/input角色分别表达；临时链接只说明；KLOCAL/I06F正式知识与文件后续。 |
| B05-2 | 资料可搜索、预览、显式选材且可空，不默认勾整个Case资产；P新项目任务共约默认可移除规则保持。 | PASS local | 创建/编辑同BriefPicker，搜索/准确预览/版本select/可空；项目约定默认可移除，不选整Case。 |
| B05-3 | 新引用默认本地当前确认版，另显云端可读性；已有准确旧ref不自动升级。 | PARTIAL | C/P准确选择有效；知识本地确认默认与云可读性无真实K消费者，不冒充验证。 |
| B05-4 | 新增、移除、换版先进入编辑稿，保存时属于新说明书版本；不直接改当前保存版或已交接引用。 | PASS local | 增删换版先入draft；明确save冻结新manifest，no-op保旧版本。 |
| B05-5 | 创建与编辑共用picker；已缺失/不可读的原refs保准确占位，只有用户明确移除才移除，承接T草稿/准确来源原则。 | PASS local | 共享组件，selected缺失来源补准确占位；保旧metadata；新未核来源拒绝，既有失读引用保留。 |
| B05-6 | 仅对实际refs提示新版、缺版、撤回或读取失败，保身份且不静默升级/删除；恢复读取原准确版本。 | PARTIAL | 实际选C/P新版/撤回/缺版/暂败/403 UI处理通过；403是合成注入，真实K撤回/ACL后续。 |
| B05-7 | 资料与项目约定不无条件覆盖任务正文，冲突由助手指出、负责人澄清；当前外部执行依据准确handoff，不因本地说明书变化自动改变。 | PARTIAL | 正文与refs分别冻结，不因约定更新覆盖；助手冲突建议PIA/准确执行handoff I04H后续。 |
| B06-1 | 在Task内准确预览，关闭后继续原阅读/编辑位置及草稿。 | PASS local | 本轮exact-reader独立操作准确预览、合成403/断网重试，关闭回原焦点与未保存稿；62浏览器原位置断言和三视口实物有效。 |
| B06-2 | 展示所选版本metadata，不取当前title/category冒充；旧版缺字段明确未知。 | PASS local | manifest固定所选版recordedAt/by/label，reader读取exact；未取当前根title或最新正文冒旧版。 |
| B06-3 | 当前说明书、历史版及Task过程中的refs均可点击并打开同一准确reader。 | PASS local | BriefReferences用于当前/历史；TaskProcess→BriefVersionReader→同ExactReferenceReader；62浏览器入口回归。 |
| B06-4 | 无正文、缺版、暂时读取失败、无权分别表达，保留引用和准确定位并提供相应恢复。 | PARTIAL | 空正文、NOT_FOUND、暂败、FORBIDDEN分别表达并可重试；真实K ACL与文件正文不存在，不能全量PASS。 |
| B06-5 | 全文、节选、摘要分别标明所见范围，摘要不冒充正文。 | PASS local | C/P记录标完整正文；input标仅链接/仅说明，URL无获取，不以摘要冒全文。 |
| B07-1 | 复用K准确reader读取所有已保存准确旧版，取消Task仅current/previous的旧限制；缺失版仍如实降级。 | PARTIAL | 当前真实C/P record全历史可读，无current/previous限制；正式K reader仍KLOCAL/REFS责任。 |
| B07-2 | 跳到K的准确asset/version，并可返回原Task、页签及编辑稿。 | PARTIAL | 正式K asset/version路由尚未实现，不造假K导航；真实C/P预览返回可用。 |
| B07-3 | 本地可读、云端已发布、外部已授权分开；绑定不自动上传、发布或授予MCP访问，本地路径不表示外部拿到文件。真实交接与授权协议留E/K/O。 | PARTIAL | 选材未触发上传/授权/外发；真实云发布/外部权限与回执留E/K/O。 |

## 未覆盖限制与交接

真实Pi/Semantica/provider/模型费用、MCP、云、市场、正式知识资产和ACL/撤权/依赖闭包、文件bytes/上传/安装、I04准确交接/采用/交付验收、完整WH、两台Mac采用与真实用户数据均NOT_RUN或PARTIAL。测试数据为隔离合成，受控外态/403不当作实际外部协作或权限验证。只测试Chromium/Linux及正常SIGTERM重开，未宣称Safari/Mac/突然断电已验证。

原04异常未独立复现且原因未定；原图保留。独立精确reader首轮harness未命中路由的超时原件保留。未回写产品/规范/测试、未开PR或发送外部消息。源码与批准输入哈希前后相同。报告、脚本、日志、原图、数据库、manifest只留独立scratch；父接收方须实际读取并按原字节封存，本报告提供路径不等同持久接收完成。

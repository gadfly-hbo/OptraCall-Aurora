# I03B c1 完整候选独立复核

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


| 条目 | 当前结论与证据 |
| --- | --- |
| DM08 | Task固定身份/父级+Brief子身份，PASS本地；完整交接后续。 |
| DM10 | Task revision独立Brief version，属性不造版、no-op通过。 |
| DM11 | 草稿actor/Task/base/revision独立；本组件内R1/R2已修；导航取消R4使草稿保全未全通过。 |
| DM12 | typed准确C/P/input manifest、范围/角色、不换latest通过；K/F后续。 |
| DM19 | Brief同事务稳定eventId/发生时项目/actor/time，T/C/P准确投影通过。 |
| DM20 | operation不作Task/Brief ID，无SessionLink或native指针混入。 |
| SB03 | 自有领域表/不变量及DB FK/不可变/+1 trigger通过。 |
| SB04 | createTask+v1、save+Task+event+receipt同一事务，故障全回滚。 |
| SB06 | UI/API同typed commands/Host actor，未给前端任意状态PATCH。Pi消费者后续。 |
| SB07 | server基准重核通过；client原R1已修；卸载取消R4 FAIL。 |
| SB08 | 同键摘要/原回执/异载荷409/UNKNOWN先GET，独立重开只save一次通过。 |
| SB09 | 原表权威＋同eventId查询投影，无另一事件溯源/业务账本。 |
| SB10 | closed/ended纠错与新工作分界、理由强制/当前父检查通过。 |
| SB13 | Brief自有全文/refs/version，Task唯一状态port，未实现Collaboration真实动作。 |
| CPT-V01 | 空业务bootstrap/schema7/FK/旧行保全适用部分通过；未导旧项目JSON。 |
| CPT-V02 | 创建无需模型，同Case/Case直Task与Project可选，55浏览器回归通过。 |
| CPT-V03 | server不可变/原子/no-op/refs正确；原R1/R2已修；新增R4使导航草稿保全FAIL。 |
| CPT-V04 | C/P原决定/约定/lifecycle回归通过；真实交付依据后续。 |
| CPT-V06 | 本地权限/actor/原子通过，client原基准R1已修，生命周期R4 FAIL。 |
| CPT-V07 | 本地operation/UNKNOWN通过；远端K/E/市场不接线，NOT_RUN。 |
| CPT-V08 | 本单未实现文件/Pi/备份，NOT_RUN；不能以HTTP文本保全冒充文件保全。 |
| CPT-V09 | T/C/P同eventId、v13布局主体通过，选版R3已修；导航R4 FAIL，WH/完整消费者后续。 |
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
| KC37 | 保存server CAS成立，client原R1已修；卸载取消R4 FAIL；K importer后续。 |
| KC38 | Brief全body+manifest短事务通过；真实files/批次知识原子合同NOT_RUN。 |
| T03-2 | 自动编辑稿不冒充Task draft；ready仅本地准备；不完全文可保存。 |
| T03-3 | 保存仅本地draft/ready派生，queued/running/review/changes/done/terminated不回退；真实E未验证。 |
| T03-7 | ended/closed父纠错理由与新工作先恢复规则通过。 |
| T06-1 | 名称＋Case最小创建，全文可稍后；新v1同事务。 |
| T06-2 | owner默认/明确清空、creator/at回归通过。 |
| T06-3 | 完整日期可空且不继承Project，55浏览器回归通过。 |
| T06-4 | Task ID/显示编号及原operation重试未变。 |
| T06-5 | 来源变版不改文本/原refs；原R1核对边界已修；新R4导航保全FAIL。 |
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
| 职责/复用 | Host提供存储/actor/短事务/副作用边界，未侵入Agent方法；Pi/Semantica复用未来未运行；FE06抽离范围/官方依赖通过；原R1/R3已修；R4须撤销卸载后采用资格。 |


## B40逐项矩阵

PASS仅指本地适用路径；PARTIAL不抵消未来真实K/A/E消费者。

| ID | 批准预期 | c1结论 | 独立证据与限制 |
| --- | --- | --- | --- |
| B01-1 | 保留Task说明书页签，阅读以正文为主，参考资料单列。 | PASS local | BriefBody/Sidebar；真实手动三视口阅读，manual/product-read-*新截图；正文主列/资料单列。 |
| B01-2 | 保留四类信息为建议章节，允许自行增加章节，不强制四字段或四段表单。 | PASS local | BriefBody单body/MarkdownDocument；自定义正文与标题/列表/表格保全，visual-review与121核心。 |
| B01-3 | 清楚区分当前保存版、未保存修改和已交接版，均有准确入口；未保存草稿不冒充当前保存内容。 | PARTIAL | 当前vN与未保存稿分明；真实交接准确入口/差异留I04H，不能从never/unknown声称已交接。 |
| B01-4 | 精简呈现Case/Project及决定准确来源，按需展开，不将全部背景自动复制进正文。 | PASS local | Task Source及准确refs按需展开；创建与编辑不复制Case/Project正文，55浏览器C/P来源回归。 |
| B01-5 | 支持Markdown标题、列表、表格及轻目录，适合长文阅读。 | PASS local | markdown.tsx token→React、outline；SSR＋真实产品原图可读标题/列表/表格。 |
| B02-1 | 一份Markdown正文编辑，四类信息为建议章节，保留用户自定义结构。 | PASS local | 单textarea Markdown全文，原自定义结构通过HTTP保存/重开。 |
| B02-2 | 改为Task内阅读/编辑模式，大正文区可同时查看资料，替代编辑弹窗。 | PASS local | Task内编辑卡+同列资料picker；1440/1024双列，390上下单列，实物已看。 |
| B02-3 | 自动保留未提交编辑草稿，用户明确点保存才形成版本；所有来源进入同一保存入口。 | FAIL R4 boundary | 明确保存才成版及自动私稿有效；schema6丢稿完整清理已独立修复，但导航取消的晚到采用覆盖新输入，见cancel-navigation。 |
| B02-4 | 正文不完整也可保存，已知缺项明示；不将外发完整性作为编辑保存门槛。 | PASS local | 空白/不完整v1及自定义正文可存；UI明示建议章节与不完整边界，不把未解析章节当丢段理由。 |
| B02-5 | 支持外部人工或agent全文粘贴，原文不丢段；文本里的资料名称、链接或声称版本不自动变为可信绑定。 | FAIL R4 cancellation | 完整导入/统一稿入口和外部声明有效，BF04基准变化拒绝采用；离开Task后旧导入仍改本机稿，R4。 |
| B02-6 | Pi全文/选段建议先预览，采用只进入编辑稿，用户可继续修改再统一保存；取消直接保存的旧路径。 | PARTIAL | 管理助手禁用，PIA尚未真实接线，未运行模拟AI替代。 |
| B02-7 | 恢复正文、选材和准确refs；来源或默认版本变化不覆盖用户输入与选择。 | PARTIAL / R4 | C/P准确refs与来源变化保留、旧Task丢稿R2已修；新输入导航时保全R4失败。知识来源仍KLOCAL/REFS。 |
| B02-8 | 人工、导入、AI均基于准确Task、保存版和编辑稿；任一基准变化保留双方内容并提示处理，不静默覆盖或自动合并。 | FAIL R4 lifecycle | c0原R1已独立复现修复；本组件内输入代际保护有效；卸载后的旧实例仍可覆盖同tab新实例本地稿。 |
| B03-1 | 首次Task保存可建立不完整v1；说明书版本表示保存，不额外增加发布或审批状态。 | PASS local | createTask＋Brief v1同一root operation/事务，旧Task不补造；121核心及独立schema6保全。 |
| B03-2 | 正文或准确refs变化才新建不可变版，人工/AI/导入共用no-op；Task本地属性变更不另成说明书版本。 | PARTIAL | 正文/refs-only才追加、reason-only/no-op不造版；Pi候选消费者后续。 |
| B03-3 | 每版冻结完整正文及准确ref manifest，包括知识、项目约定、相关决定和明确输入；保存的版本不靠当前Task来源回填。 | PARTIAL | 保存版冻结body/typed C/P/input manifest；正式知识/文件尚未接线，不认作完整K manifest。 |
| B03-4 | 保存人、准确时间、修改说明属于新version；外部提供者另记。修改说明可选，旧未知元数据不补造，不给旧版挂新说明。 | PASS local | append新actor/准确ISO时间/reason/provider；原版不可变；同原操作重放元数据保持。 |
| B03-5 | 整体保存成功或整体失败，双击不产生重复版；失败保留编辑稿与原保存版，不部分改正文或引用。 | PASS local | 完整121核心/55 bundled覆盖原子/no-op/双击/lostACK；c0独立后端故障/重开证据依实现逐文件未变继续适用，未混作c1新图。 |
| B03-6 | 主阅读页提示当前新版与已交接版差异并能准确看旧版；新保存不追改既有交接，重新交接留E。 | PARTIAL | 当前保存与外部交接明确分开，真实准确handoff/采用留I04H。 |
| B03-7 | 同一助手可检查整稿缺项、歧义、冲突及引用问题并提出具体建议；不替代E外发完整性门槛。 | PARTIAL | 整稿助手尚未连接；不把格式提示说成真实歧义/冲突检查。 |
| B04-1 | 当前与历史统一列表，显示version、保存人、准确时间、修改说明和已知采用位置。 | PARTIAL | 统一当前/历史actor/time/reason列表可读；真实采用位置未知，留I04H。 |
| B04-2 | 历史读回当时正文与准确refs；旧未知明确未知，不用当前正文、元数据或refs冒充。 | PASS local | version读取准确不可变body/manifest；缺版不取current；任意历史与schema6未知不补造。 |
| B04-3 | 可选择两个保存版轻量比较正文与引用，默认与上一保存版比较。 | PASS local | 真实双select横排、previous/current默认、分页旧版本选择；独立R3原图与BF01 26版覆盖。 |
| B04-4 | 对可编辑Task，旧版只回填到编辑草稿，再保存成新版本；保准确旧refs和原history，不直接覆盖或倒拨当前版本。 | PASS normal / R4 related | 旧版仅入稿再存新序号，BF04 restore新基准拒绝，原历史不改；共享replace卸载取消R4须修。 |
| B04-5 | 版本有序、可继续加载并关联已知handoff；已被使用版本保留，不倒拨版本号。 | PARTIAL | 26版分页完整有序，DB current_version仅+1且历史不可删改；真实handoff关联待I04H。 |
| B05-1 | 区分知识、决定、项目约定和Task输入；可用临时材料说明/链接，不强迫所有资料企业知识化。附件storage/upload留K/O。 | PARTIAL | 真实C/P/input角色分别表达；临时链接只说明；KLOCAL/I06F正式知识与文件后续。 |
| B05-2 | 资料可搜索、预览、显式选材且可空，不默认勾整个Case资产；P新项目任务共约默认可移除规则保持。 | PASS local | 创建/编辑同BriefPicker，搜索/准确预览/版本select/可空；项目约定默认可移除，不选整Case。 |
| B05-3 | 新引用默认本地当前确认版，另显云端可读性；已有准确旧ref不自动升级。 | PARTIAL | C/P准确选择有效；知识本地确认默认与云可读性无真实K消费者，不冒充验证。 |
| B05-4 | 新增、移除、换版先进入编辑稿，保存时属于新说明书版本；不直接改当前保存版或已交接引用。 | PASS local | 增删换版先入draft；明确save冻结新manifest，no-op保旧版本。 |
| B05-5 | 创建与编辑共用picker；已缺失/不可读的原refs保准确占位，只有用户明确移除才移除，承接T草稿/准确来源原则。 | PASS local | 共享组件，selected缺失来源补准确占位；保旧metadata；新未核来源拒绝，既有失读引用保留。 |
| B05-6 | 仅对实际refs提示新版、缺版、撤回或读取失败，保身份且不静默升级/删除；恢复读取原准确版本。 | PARTIAL | 实际选C/P新版/撤回/缺版/暂败/403 UI处理通过；403是合成注入，真实K撤回/ACL后续。 |
| B05-7 | 资料与项目约定不无条件覆盖任务正文，冲突由助手指出、负责人澄清；当前外部执行依据准确handoff，不因本地说明书变化自动改变。 | PARTIAL | 正文与refs分别冻结，不因约定更新覆盖；助手冲突建议PIA/准确执行handoff I04H后续。 |
| B06-1 | 在Task内准确预览，关闭后继续原阅读/编辑位置及草稿。 | PASS local | 55真实浏览器准确预览/关闭回稿、原焦点回归；新c1三视口正文布局已实际看图；导航取消R4另列。 |
| B06-2 | 展示所选版本metadata，不取当前title/category冒充；旧版缺字段明确未知。 | PASS local | manifest固定所选版recordedAt/by/label，reader读取exact；未取当前根title或最新正文冒旧版。 |
| B06-3 | 当前说明书、历史版及Task过程中的refs均可点击并打开同一准确reader。 | PASS local | BriefReferences用于当前/历史；TaskProcess→BriefVersionReader→同ExactReferenceReader；55浏览器入口回归。 |
| B06-4 | 无正文、缺版、暂时读取失败、无权分别表达，保留引用和准确定位并提供相应恢复。 | PARTIAL | 空正文、NOT_FOUND、暂败、FORBIDDEN分别表达并可重试；真实K ACL与文件正文不存在，不能全量PASS。 |
| B06-5 | 全文、节选、摘要分别标明所见范围，摘要不冒充正文。 | PASS local | C/P记录标完整正文；input标仅链接/仅说明，URL无获取，不以摘要冒全文。 |
| B07-1 | 复用K准确reader读取所有已保存准确旧版，取消Task仅current/previous的旧限制；缺失版仍如实降级。 | PARTIAL | 当前真实C/P record全历史可读，无current/previous限制；正式K reader仍KLOCAL/REFS责任。 |
| B07-2 | 跳到K的准确asset/version，并可返回原Task、页签及编辑稿。 | PARTIAL | 正式K asset/version路由尚未实现，不造假K导航；真实C/P预览返回可用。 |
| B07-3 | 本地可读、云端已发布、外部已授权分开；绑定不自动上传、发布或授予MCP访问，本地路径不表示外部拿到文件。真实交接与授权协议留E/K/O。 | PARTIAL | 选材未触发上传/授权/外发；真实云发布/外部权限与回执留E/K/O。 |

## 未覆盖及交接

真实Pi/Semantica/Provider/模型费用/MCP/云/市场/正式K资产及ACL/文件bytes上传/I04交接采用交付验收/Mac采用/完整WH与产品验收仍NOT_RUN或PARTIAL。合成403只证明UI/DTO错误处理。c1已知R4修复前不得用本报告宣称交付通过；旧c0图/FAIL/本轮c1 FAIL均保原身份。所有原图/脚本/日志/manifest在独立scratch，父接收方须实际读取并封存持久证据，不因报告提供路径就推断接收完成。

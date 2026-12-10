# I04A 完整候选冷非作者复核 · 产品候选 PASS

复核者 i04a_cold_review，独立于全部作者root；本次上下文不含作者实施会话，仅正式范围及固定输入。作者源码、测试、规格均只读；未代做实施、审批、推送或PR。正式工单48 OPEN及唯一有效领取7592225924已通过显式仓库只读回读，原文见issue48-readback.json。

## 固定身份与完整范围

- 基线 main f53493acd4433400051f6bce529673588a6e635f。
- 首轮b0ffe5c5261e06345be73186df0e86f0ca9b8b9e（146 paths），随后71681369cb7f45aac08d2a52c5af228ddb839eaf（147 paths，两处旧测试mock补真实operation envelope）；均完整核身份和差异。
- 两处业务修复bd7da5108caa7ba7d9c919ec1224fb09dc7a732f；样式及冻结依据显示fdfd3f61bdfb8de9971f8e79fff6cd6eab5900f7；最终受验产品cf030b305b9359a4182e99d010202029309fab3d。
- 最终cf完整基线差异282 paths：38运行时、24测试、206证据、14元数据。candidate-cf030b3-paths.json逐路径记录实际bytes/SHA256；此前716/bd7/fdfd各自清单保留，不改成cf身份。所有增量均复核，未只审新增文件。
- 隔离clone使用--no-hardlinks，清除GIT_*环境，固定detached SHA；node_modules仅指向现有只读安装，.git/info/exclude仅排除本地依赖symlink，tracked clean。未安装依赖、改锁或CI守门。
- 依据完整工程规范、AC01–10、批准E06/E08/E10–14、CPT38、CA01–24（重点CA09/11/14–17）、KC准确原件/来源边界、当前04及AV品牌增量导出预期。冻结文件和唯一规范原字节未改。

## 独立检查与实际身份

| 检查 | 固定对象、结果与原始证据 |
| --- | --- |
| 核心全量 | 716:238/238 PASS；bd7:240/240 PASS，core-bd7da510-resource-controlled.log，92108ms。bd7→cf服务、共享业务/DDL无变化；新增客户端接线由最终类型/构建及全147真实浏览器覆盖，不将旧核心结果伪称在cf重跑。 |
| 最终typecheck / boundaries / build / smoke | cf全部独立PASS，分别同名-cf030b3.log。构建身份build-cf030b3.json，commit cf，dirty:false。 |
| fdfd完整真实bundled浏览器 |146/146 PASS，browser-fdfd3f6.log，361041ms，原I04H、AC11及所有共用Dialog消费者均覆盖。 |
| cf完整真实bundled浏览器 |147/147 PASS，0FAIL/取消/跳过，389231ms，browser-cf030b3.log；含TaskRoute全部旧消费者、第三处新AC08及失读刷新反例。 |
| 第三处因果RED/GREEN | unchanged fdfd exact bundle + 新永久AC08 test：RED1FAIL等待归档计数；cf exact bundle同断言GREEN1/1（含readMail503未知计数而保原已存结论）。分别mail-projection-fdfd3f6-red.log / mail-projection-cf030b3-green.log。 |
| 实际原件／HTTP／迁移 |核心真实SQLite/HTTP/bytes/actor/path/原operation、丢COMMIT ACK隔离/重开；真实schema15逐表行、SQL定义、内容payload、回执与精确备份、DDL中断回滚原数据库bytes均PASS。 |
| 证据完整性 |cf中I04A manifest196条、I04D manifest238条独立逐件bytes/hash全匹配；作者cf正式21PNG/identity亦逐件hash吻合。 |
| 实际source push CI |独立gh回读run48603545505，headSha精确cf，event push，completed/success，Node26.14.0与25.9.0两job成功；source-push-ci-readback.json。不是尚未发生的PR/main结果。 |

所有命令login:false，经任务aurora-subreaper只管本命令后代；Node26.14.0既有私有路径，无setup。核心及浏览器串行--test-concurrency=1；受限线程复验显式GOMAXPROCS=2、NODE_OPTIONS=--v8-pool-size=1、UV_THREADPOOL_SIZE=1。只用一个隔离headless Chromium，无共享账号/会话、正式数据或Mac。浏览器方法按选定Cloud任务技能允许的项目自动化，未冒称共享桌面操作。

最终清洁构建：Host SHA256 4b04714c0e98c84bd18fcccc530e9dfe1f6a3aa30f1a2e511f86f246b82c63e3；app.js 75c061a1094968fd04df339af3554097a3dc64339caedbeeec95c6c3bae18ad5；app.css 8a3e8686906106f45b39db4638eaee0a646f37e19ddc27b39ac26cd2dc80d16b；index.html 61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01。四者与作者cf图库实际资产精确相同。作者dirty:true为保留的无关附件WIP，不能由布尔值推断产品源码不同；本隔离构建dirty:false给出独立映射。

## 三处发现与关闭（不追改旧结论）

| 发现 | 独立因果与最终关闭 |
| --- | --- |
| P1 关键节选被辅助完整文件冒充完整验收 |716真实required正文text/excerpt + optional text/full辅助文件使canAccept/canComplete为true并done；critical-representation.ts原探针不改。修复后per-required材料必须ready且original_bytes或text/full，原探针三flag全false且INVALID_STATE；永久服务及UI反例PASS。允许明确可选节选同时保有完整关键原件，不无端阻断非关键材料。 |
| P2 旧缺口回应替换新合同成果 |独立response-scope.ts：Brief1 gap后同delivery v2/Brief2，旧gap v3/Brief1曾supersede v2。服务现同时核gap、新basis、被替换准确delivery身份和目标合同；UI合同变化默认独立接收、直接冻结依据option并保稿核关系。原探针被INVALID_STATE阻断；response-recheck真实确认独立旧回应准确回链，当前v2不supersede且仍canComplete。永久服务/UI PASS。 |
| P2 Task详情保存后全局信箱陈旧 |fdfd本人UI通过并完成Task，服务/api/mail已done/1验收，sidebar仍草稿1/归档0，SPA进入归档亦空；原图与JSON在ui-run-1796923205658及review-fdfd3f6.md。cf最小TaskRoute.onSaved→App mailbox.retry，只重新读既有权威metadata。本人原操作现草稿0/归档1、SPA归档1且准确验收信息；新永久503未知反例和全147 PASS。无本地拼counts、自动业务重放或新写权。 |

无剩余可行动代码问题。以上三处由作者修复，复核者未改产品源码。

## 独立真实UI、看图与逐项矩阵

本人通过inspect-ui.mjs实际操作冻结04原HTML：Task交付页签→准确local原件导入→验收仅本份→更正打开；在同1440×1000视口自行采图并亲看冻结与产品。正式产品本人用cf清洁bundled Host、实际SQLite与真实bytes，完成导入/通过并完成/追加更正明确恢复/人工回复/补交/专业审阅稿保留和显式创建/CA11准确v1节点/SPA归档/Host重开。最终13原始viewport PNG、DOM/text、时间/URL/视口与build/health/browser/配置身份位于/workspace/artifacts/i04a/cold-b0ffe5c/ui-run-1796923965357；ui-inspection.json无failure、0pageerror，runtime commit在运行及重开均精确cf，schema16，Pi1.4.0/Semantica0.7.0 not_connected、云知识/外部执行not_configured。

本人亲看自采1440冻结/产品验收、完成归档、390dark更正、1024system、原v1读取和Host重开图；另实际查看作者正式1440验收/明确更正恢复/UNKNOWN保留/专业Task稿/CA11节点/关键节选阻断和390/1024图。画面与DOM共同确认中央验收表单、冻结依据折叠区、三结论、通过说明空白/负面必填、仅本份与完成分开、更正原因/明确本地影响、独立人工事实、footer/内部滚动、关闭同行、蓝色和亮暗语义。键盘Tab/ShiftTab循环、Esc/返回焦点与三主题×1440/1024/390、错误/多窗/UNKNOWN由最终真实全套覆盖。未注入CSS/DOM或用静态仿制页代产品。

| 合同／来源 | 预期→实际代码/入口及证据→差异与结论 |
| --- | --- |
| AC01 / DM16/SB04/SB13 |acceptance-schema七类不可变事实表、schema16单库加法；acceptance/root_commands协调一套root_operations/事务/CAS；真实迁移/回滚/重开、原operation全核心PASS。原delivery/version/bytes/receipt不回写。PASS。 |
| AC02 / E11-1/2/3 |Task/MAIL交付卡一次验收→Host实际actor/time，三结论/可空通过说明/负面原因；Acceptance context/write真实bytes/准确依据/权限，P1关键节选强资格已关闭；失读仍可留问题。HTTP防伪actor、path/CORS及缺件/取消/CAS反例PASS。 |
| AC03 / E11-4/E13/CA14–17 |本份结论与完成显式选择；当前完整final、当前adopted handoff或无外部采用的准确当前local依据；旧轮/替换/阶段/未知/不可读/ended不冒充完成、不自动重开。无Case同链；已有外部采用local不冒充。服务+实际manual全链+本人真实完成PASS。Case/G/外部停止/知识事实不自动生成。 |
| AC04 / E12-1/2/3 |原gap固定准确delivery/version及原basis；新response原件/原验收保留，改变要求沿新Brief/明确交接。P2跨合同替换关闭，独立回应可追原gap，正文目录异步不丢冻结basis。服务/HTTP/全浏览器及本人补交PASS。 |
| AC05 / E12-4 |本地补充、copied/sent/reply追加分事实；同时登记仅同原hand-off人工已发生行为，时间未知留null，不代渠道发送/假ACK；本人实际回复/补交、UI/服务/原op恢复PASS。 |
| AC06 / E12-5/CA15 |更正链/原因/影响不可变，keep与明确reopen分开；只恢复由本准确验收实际完成的Task，closed父守门；不恢复外部执行/改原完成/Case/G。本人完成→补充更正→changes及Host重开，服务closed/归属/幂等反例PASS。 |
| AC07 / E11-5 |prepareReview只准备准确来源稿，不创建/发送/分析；标准Task command正式创建来源关系/原op/父准入；准确交付版或实际SELF意见选择、拒绝别Task/更正SELF意见。本人打开/关闭保稿/显式创建+完整实际意见浏览器/服务反例PASS。04通用空稿是已记录mock缺口，生产落实批准准确来源/意见，不复制该缺口。 |
| AC08 / CA11/CA13/CA17 |Task过程完整源，Case事件同ID/MAIL准确metadata投影，主/额外参考Task去重、局部失读非零；Case节点可选准确交付版，与Task验收/完成独立。本人节点v1在v2后仍准确；服务/HTTP事件/Case/MAIL及修复后三处信箱刷新/失败未知/原receipt均PASS。04节点无准确选择是mock缺口，生产落实CA11。 |
| AC09 /04/AV/MU |已有布局层级/导航/阅读drawer/中央验收表单/三主题与视口沿04；业务差异使用真实权限与未连接状态、来源未知不假事实。本人实际冻结及产品操作/亲看同视口图、最终147含keyboard/焦点/窄屏关闭/保稿/CAS/UNKNOWN全PASS。截图已由root按本轮连续授权展示，不能称用户已产品验收。 |
| AC10（候选工程验证部分） |完整240核心影响映射、最终147、最终types/boundaries/build/smoke、真实15→16迁移/故障/bytes/Host重开、真实manual全链、完整cold矩阵/职责复用PASS。最终metadata delta及之后真实PR/head/mainCI/merge/回执/结案仍须按实际发生另核，不提前PASS。 |

## 职责、复用及范围专项

四原则实核PASS：Host只管来源资格、原件IO/权限、可靠操作、存储、取消、状态与投影；负责人仍作验收/补充/更正/范围与人工事实判断。代码不替外部专业执行、生产意见或自动分析；无硬编码推理流程、业务运行队列、第二Runtime或会话生命周期。沿现Aurora Task/Brief/manual/Delivery/I06F内容服务、准确refs resolver、单root_operations/短CAS事务、Dialog/Markdown/TaskForm及普通稿/UNKNOWN恢复原语，未重建SDK能力。

71组复用保持RU20/SM11/FE15/BE15/EN10的逐源分类，不把全部当待迁代码；本包复用已固定旧418a8f8a2d6c627cd1984a4e87924b1349228bb2的BE02/04/10经Aurora已有适配（前序blob/hash可读），不搬旧App/业务Store/JSON/专业链，不从历史PASS推本包PASS。Pi1.4.0/Semantica0.7.0未安装、调用、改包或改版本；本包无需SDK/profile接线，未以名称伪称采用。

人的动作围绕验收判断、必要负面原因、准确选材和实际人工行为；普通读取不新增批准或技术令牌输入。稿/原请求分离、多窗保留、未知查询原operation，不让用户填机器身份；新metadata自动刷新减少额外操作。无Mac、市场、模型、云/知识发布或正式设备采用，未扩大权限。

## 原始失败和限制

- 首轮238PASS不遮盖P1/P2；三处初始反例、永久RED与作者历史UI定位FAIL保留。
- bd7首次核心235/232PASS/3FAIL及补充探针exit134为真实失败；raw core日志有OS errno11/esbuild线程创建失败和CA证书线程警告。后续资源受控完整240PASS另记，不删旧日志或声称业务本来已绿。
- 第一次本人UI脚本末尾以exact“要求补充”寻找实际“要求补充 · 已追加更正”，超时原记录inspect-ui-first.log/ui-run-1796923205658保留；只修自有定位，后续真实Host重开成功，未把定位错误归产品或删除业务断言。
- 作者原完整144中I04H及新增17中AC11超时原日志保留；最终完整fdfd146/cf147均实际通过，但未确定原超时根因，不称确定偶发。
- git diff --check仅保全历史CI原日志尾空白/EOF空行产生报告，原bytes保持，不为形式改历史日志。一次rg因线程配额失败随后以--threads1正常读取。
- 本结论为固定cf完整产品候选冷复核PASS，非用户产品验收、Mac采用、0.1.0发布或未来最终交付CI结论。后续仅静态证据/台账变更仍须核完整路径和实际产品代码与cf相同；如触产品/配置/输入则相应失效重验。

无未解决P0–P3；可继续本包已授权工程交付门禁，不需要逐候选用户确认暂停。最终metadata、实际PR/main及结案按其真实SHA/结果分别处理，完成本包后停住。

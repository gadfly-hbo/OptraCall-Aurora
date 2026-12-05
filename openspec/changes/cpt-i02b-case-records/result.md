# I02-B 实施候选结果

2026-12-05，云端 Codex/root；正式工单 [#11](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/11)，基线 main `e2ff91b10f3b60d5320619290d5f1a943e8b6377`，分支 `codex/cpt-i02b-case-records`。**实现、完整检查及独立复核已完成；用户实物截图已明确确认并授权PR/合并；PR14/head912/main bb8 CI均成功，工单11工程结案；完整I02及设备采用仍分别追踪。** 产品受验完整提交为 `bc6e7d0d285700eee715e5f0bce896245d806854`，其后纯记录交付候选映射由独立回执及工单固定。

已接通 SQLite→原 Case command→同源 HTTP→实际 React 页面的决定、反馈、准确摘要、不可变版本、历史关系及概览。schema3→4 为 additive 子表；原根、Case/Project 事件、结束依据和操作回执不改写。升级测试保全旧表字节语义，旧代码不能读取 schema4；源码回退不等于回滚业务数据。无删除接口、旧 OptraCall 业务导入、第二操作账本或 SDK 依赖。

## 范围与验证

作者逐项矩阵见[author-matrix](author-matrix.md)。冻结 v13 编码前真实浏览器证据见[ui-mapping](ui-mapping.md)和[evidence/baseline](evidence/baseline/manifest.json)；这些是原型阅读证据，不能当产品截图。真实生产产品原图及每图构建/Host/资产身份见 [product manifest](evidence/product/manifest.json)，完整独立逐项矩阵见 [matrix](evidence/independent/matrix.md)。

固定 bc6 的 `bash scripts/run-with-node.sh npm run check`：80 项核心、类型/边界、生产构建及隔离 smoke PASS；`AURORA_BROWSER_BUNDLED=1` 的真实生产 Host/Chromium 浏览器20/20 PASS，37组原始 PNG/JSON 均核源码bc6、dirty=false及实际服务的JS/CSS hash。日志在 [author manifest](evidence/author/manifest.json)，含原始 RED/中途失败，不由文件名推断PASS。Node26.14.0、Playwright1.57.0、Chromium156.0.8078.79；loopback/隔离SQLite及合成资料。

独立 `/root/i02b_full_independent_review` 在不继承作者历史的上下文先读批准基准，亲自操作冻结v13和生产产品，完整候选复核 **PASS，本包无可操作发现**；报告和范围/失败/限制见 [review-report](evidence/independent/review-report.md)。独立80核心、类型/边界、bc6生产浏览器20/20、自编冲突/失败/UNKNOWN/准确版/closed/Host重启/键盘，以及从实际旧main生成schema3后10旧表逐行保全均通过。非作者的定位/动画/Chrome原生焦点断言失败原样保留，不冒充产品修复。

真实分支 push CI：2f run [47532288794](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47532288794)、bc6 run [47532548324](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47532548324) 均success，已核实际headSha/event及Node25.9.0/26.14.0矩阵；原始回执在 [ci](evidence/ci/i02b-ci-bc6e7d0.json)。这不是尚未创建的PR head或main push CI。

视觉差异明确保留：1440两列826/285、gap21与冻结基准相同；1024原型492/255、产品502/245（gap17相同），页头/卡片起点有20–28px间距差异，未改变层级/入口。品牌蓝、默认亮、真实actor/完整年份及时区、诚实空态/后续禁用入口、摘要更替details另列；不声称逐像素或完整v13全部功能完成。真实原图已在本chat展示，用户明确回复“I02-B 已确认，可以开PR，合并”，确认完整候选b7（产品构建bc6）；2026-12-05 23:22 Asia/Shanghai记录。截图确认与独立复核分别成立，PR/head/main CI仍待。

真实保存/重开包括独立决定同时有效、更正原文、替代及撤回关系、反馈默认追加/明确设摘要、不再采用仍保原摘要版、显式采用旧准确版、closed 事实补录、新决定阻止、真实 CAS 冲突、输入保全与明确新基准、草稿轮次隔离、HTTP/SQLite 重启原回执、事件失败全事务回滚、COMMIT 丢确认连接隔离及重开查询。无模型或外部业务调用。

## 原失败与修正

| 事实 | 处理及保留 |
| --- | --- |
| 记录服务、HTTP、客户端和页面未实现时的 TDD RED | 分别实现后针对性复验；保留原输出 |
| 初次服务实现未把 action 加入允许键，合法请求被拒 | 修正字段白名单；最初名为 first-green 的文件实际 FAIL，不据文件名算通过 |
| 版本历史降序断言取错数组项 | 按准确 v1 查找，属于测试断言修正，不声称产品曾丢原文 |
| DB 直写允许错误记录种类/摘要来源 | 添加数据库级种类/有效反馈准确版本约束，独立于 command；原 RED 保留 |
| 旧 records 读投影覆盖较新 Case closed 状态 | 浏览器固定旧快照复现后，操作资格取已知最高 Case revision；原 RED 与修正后复验保留 |
| 孤立 UTF-16 代理项经 SQLite 替换原文 | 输入拒绝不完整 Unicode；合法 emoji/组合字符保持原 bytes 语义；ES2023 下使用 Unicode 正则识别孤立项，不升级编译目标 |
| 两窗口同类动作共用待核槽，第二窗口冲突会清掉首个 UNKNOWN 入口 | 真实浏览器先复现；待核槽按 operationId 独立持久，清理仅限自身操作；定向复验 PASS，保留原 RED |
| 新截图等待“当前有效决定”完全匹配忽略标题内计数 | 改真实 heading 语义定位，属于浏览器定位修正 |

初次 base64 旧源码读取脚本与冻结原型 locator 的操作错误见 reuse/ui-mapping；不与新产品缺陷混记。固定 `2f753f06d1e0cb3d5fe0975d911571536e577a83` 的 check 80 PASS，生产 bundle 浏览器19/20 PASS；唯一失败为截图 helper 在两条正常通知同时存在时使用单一 locator 触发严格模式，不是保存/长文/窄屏业务失败。改为等待全部通知自然消失，不注入样式或删除通知；修正后固定bc6完整20/20 PASS，原19/20失败保持原身份。最终纯记录候选 `21f26a3f1233810c3652ba11ef4ca46837b0e942` 的非作者映射发现：四份合成原始 explore `.log` 被通用忽略规则排除，manifest列有而Git缺失，归档映射未通过。仅对四份明确合成证据逐项强制加入Git，不改全局忽略或产品；修正后b7完整候选已由原非作者复验PASS，97份原件全部进入Git；完整映射与机器回执保存在工单11评论7440105737，原21f仍为FAIL。实际最终结果、非作者发现与返修均追加保留。

## 复用与四原则

[reuse](reuse.md)逐项区分实际复用、设计参考和不采用。BE02 原 CAS/事务/持久操作/UNKNOWN 权威经受限 port 继续使用；BE03 固定旧源已核 bytes/hash，准确定位/失读原则适配于新版记录，未整文件移入。复用 I02-A Dialog、主题、HTTP 与错误原语，不迁旧 App、业务 Store、Board/RAP 或 JSON 账本。

Host 核 actor/workspace/Case/准确基准与状态；本次纯管理命令不编排 Agent 推理。Pi1.4.0/Semantica0.7.0 仍准确未连接，无替代 Runtime、新依赖、费用或外部权限。正常保存不要求机器身份，也没有新增逐步人工审批。

## 未完成边界

- 可选交付、知识、战略/目标准确参考尚无真实领域来源，当前 refs 为空且不接受自报绑定；随 I04D/KLOCAL/REFS 接通。C11-1/DM04 后续责任补 REFS，保留未完状态。
- 决定准备 Task 草稿在 I03T；成果/待采纳稿及整理知识各归 I04D/KLOCAL，R13 增补实际后续责任，避免 I02-B 结案后遗漏。
- Project 节点/约定归 I02C，Project 所属 Case 摘要投影/分区降级等 P08 由 I02C/REFS 后续收口，台账补实际责任，仍未完成；Task/Brief/manual 外发/交付/验收及其余产品按总账推进。
- 未实现 I06 一致备份/恢复；现有异常侧文件仍拒绝并保全。未访问、更新或启停两台 Mac；合并不触发设备采用。

0.1.0 总账保持未交付状态直到真实工程门禁完成，不凭实现或测试数提高全产品完成度。截图确认是当前工程规范规定的实物门禁，不是重批既定 v13 方案。

## 用户确认及当前交付门禁

已实际展示候选 `b7da45ec62bec704d4d3faca5a069cdcb82ac3f8` 的真实产品原图、独立逐项矩阵及已知差异。用户原文：“I02-B 已确认，可以开PR，合并”。该授权覆盖同产品的纯记录最终映射及适用PR/CI/squash集成，不包含两台Mac访问/更新或服务切换。产品输入与源码未再变化；最终记录提交请非作者核映射，实际PRhead/main CI及工程结案后在工单回执，不预填PASS。

## PR14 同SHA push CI 等待竞态

11c 的实际 PR head run47536133721 两矩阵成功，但同SHA push run47535998405 的 Node26 浏览器为19/20 FAIL；原始[失败日志](evidence/ci/11c-push-node26-browser-failure.txt)保留，未因PR绿跑直接合并。失败在“待观察→结束Case”流程：测试只等按钮disabled，而保存期间busy会同时禁用两钮，尚未提交也能满足旧断言。

通过实际HTTP暂停状态POST，旧等待谓词在服务端仍active时误报完成，确定性RED保留；修正要求待观察按钮同时有实际active选中态。永久回归同时核请求未提交时不就绪、提交后才继续结束并确实closed，未放松成功/错误断言。定向2/2、完整生产bundle21/21 PASS；产品源码、构建、样式、数据合同及原图未变，构建仍为已受验bc6。用户实物确认可沿用待非作者核此测试差异；实际更新后的head CI另核，原11c失败不改写。

## 实际工程交付

PR14于2026-12-05 23:35:49 Asia/Shanghai squash合并，main `bb8d42ad64dffe2f1bafffed67707823eb1dde00` 与完整PR head `912e84068ad0e8a78cb3948909896e6278d5236d` 同树。实际PR head CI47536849275、push47536845142及main push47537121736均成功，完整SHA/event/jobs已核；Node26实际生产浏览器/审计成功，Node25浏览器按配置跳过。工单11最终回执7440633530及非作者912回执7440564317已持久可读。原FAIL及源码冻结时的待执行文字保持历史身份，以本节/工单最新回执为准。用户Mac自动打开问题独立工单15，云端合并不自动采用Mac。

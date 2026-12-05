# I02-B 完整候选独立复核

结论：**PASS（本包范围）**。未发现需修改实现的可操作问题；无 P0/P1/P2/P3 行级发现。本结论不代替 PR 前用户对明确候选真实截图的确认、实际 PR/main CI、工程结案或设备采用。

## 身份与独立性

- 复核者：独立聚焦 Agent `/root/i02b_full_independent_review`，未参与实现，未继承作者会话；只读源码、规格、测试和固定证据。临时脚本、合成数据和报告均在 `/workspace/scratch/i02b-independent-review/`，未写仓库、修改依赖/SDK、创建分支/PR或访问两台 Mac。
- 原受验候选：`2f753f06d1e0cb3d5fe0975d911571536e577a83`，相对 main `e2ff91b10f3b60d5320619290d5f1a943e8b6377` 为 101 文件。
- 最终产品受验候选：`bc6e7d0d285700eee715e5f0bce896245d806854`，相对上述 main 为 104 文件。独立核实 2f→bc6 仅改截图等待语句、结果说明及原始证据；`src/`、`scripts/`、依赖/锁和冻结输入差异为零。原 2f 的产品/核心证据可沿用，bc6 另独立重跑截图路径及实际 bundle。
- bc6 构建记录：dirty=false；Host SHA256 `8c79517fe38e42f94afd0f1829a45b1e2cb3ff0e00bb91ac69de75245ca9ca4b`；app.js `a7f05cd2564eb033cb6d10dc93baf4f70ce774fd2e942dfe31cef5de5cb28c66`；app.css `27196f94b34fb01ae34e62e66d77a3cadbf39f9a2a36b2703a0c879d5992f5de`。
- 独立进程实际 `/api/health` 回报 bc6、schema4；读取所服务 JS/CSS 并核 hash 匹配构建。环境 Node26.14.0、Playwright1.57.0、系统 Chromium156.0.8078.79、Linux，Asia/Shanghai 时区；真实 production bundle、loopback HTTP及临时 SQLite。原型是独立只读 HTTP 页面，绝未代替产品。
- 复核过程中作者另追加的归档 WIP 不属于 bc6；核 `git diff bc6 -- src scripts package.json package-lock.json reference` 为零。最终纯证据提交仍须补固定候选差异核定。

## 验收依据与方法

先读 AGENTS/工程规范、reference-index、原批准 C46/P40/CPT38（含 CPT-V01–09）、v13批准记录及冻结页面、AV01–08，从其导出「稳定身份、不可变版本、指定反馈摘要、留痕关系、closed准入、同事务及准确读」预期，再读作者 RB01–09/tasks/result/reuse/ui-mapping、完整运行时代码、测试和固定证据。冻结 106 输入由覆盖检查核未变；36 份固定作者日志逐文件 bytes/hash 匹配，并保留其中 RED/夹具失败/部分 PASS 的原身份。

亲自通过真实 Chromium 操作冻结 v13：新建 Case、决定、观察并设摘要、更正观察后原摘要保 v1、版本阅读、替代、撤回、不再采用、结束及结束后事实补录、外观切换、窄屏；操作实际产品同类路径。使用自身编写的 explore/focused 脚本增加真实第二窗口并发、明确失败、真实 COMMIT 后丢回执、重启以及缺准确版场景。另独立执行原永久测试；测试通过只作为相应路径证据，不作为整页视觉结论。

## 检查结果

| 单独检查 | 实际结果 | 证据 |
| --- | --- | --- |
| 核心测试 | 80 PASS / 0 FAIL / 0 skip | core-tests.txt；绑定2f，bc6产品/核心代码相同 |
| 类型检查 | PASS | typecheck.txt |
| 导入边界 | PASS | boundaries.txt |
| 生产 bundle 浏览器（无截图目录） | 20 PASS / 0 FAIL | bundled-browser-suite.txt；2f |
| bc6生产 bundle 浏览器（含全部截图等待及原图） | 20 PASS / 0 FAIL / 0 skip | bc6-bundled-browser-suite.txt、bc6-suite-originals/ |
| 自编真实基准/产品流程 | PASS；pageerror=[] | explore.mjs/explore.log/observations.json及baseline-/product-原图 |
| Host重启、缺准确版、窄屏键盘/无写副作用 | PASS | focused-reader-restart.mjs/.json/.txt |
| 实际旧 main 数据升级 | PASS；原10表逐行相等 | migration-and-invariants.mts/.txt |
| 计划覆盖及冻结输入 | PASS；542/38等计数、106冻结输入保持 | coverage-ledger.txt；只证明计划覆盖 |
| 固定作者证据完整性 | PASS；36份 bytes/hash匹配 | fixed-author-evidence-audit.json |
| 差异格式 | 源码等通过；原始测试日志保有18处尾随空格 | raw-diff-check.txt；原始输出保真，不改历史日志凑格式 |

未自行重建 dist（避免并发写）；使用作者生成的固定干净构建，独立核实际 bundle/health身份及资产 hash。作者完整 check 的 build/smoke结果属于作者证据；本次独立覆盖核心、类型、边界、生产bundle浏览器和自身真实路径。未以作者 check 总 PASS 替代复核。

## 视觉核定及明确差异

原图已实际查看，包括1440记录/决定与观察表单、1024明暗、390明暗、旧摘要/准确reader、替代/停用、closed、冲突、UNKNOWN、读取失败及长文状态。矩阵详见 matrix.md。1440双列均826px/285px、gap21px；390均356px单列，scrollWidth=390。宽表单730px，卡片/主次层级、五页签、行动分区及窄屏堆叠符合冻结结构。1024原型492/255、产品502/245（gap均17px）；页头/卡片起点有20–28px间距差异，未改变主次、入口或阅读范围。该轻微几何差异如实列出，不声称逐像素一致。

符合已确认范围的差异：蓝色新品牌/默认亮色；实际Host actor与完整年月日/时区替代原型人物/短时间；无正式可选引用时显示诚实空态；未接Task草稿/知识整理/助手入口明确不可用；摘要更替历史以可展开记录呈现。这些不构成新产品决定，也不将原型模拟资料或专业链搬入SQLite。提交用户确认时仍应展示bc6真实原图和这些差异。

## 职责、写权和复用

PASS。Case记录域通过受限 CaseRecordPort 复用唯一 root operation/CAS/短事务；独立表拥有记录/版本/摘要/事件写权，Case revision变更由既有Case能力完成。没有第二业务账本、任意状态PATCH、前端actor权威、外部引用自报绑定或后台业务写。原子性/回滚、COMMIT不明隔离、原请求摘要及原回执、父状态提交重核均有服务/HTTP/真实浏览器反例覆盖。

BE02实际复用已存在适配；BE03固定旧源码 SHA256 `6eb882a44ae08ba89a2ade4ca4c7f3a8461443946b12aae4a6d8bab8d5b2201a` 独立核对并读相关准确读、失读与分页/原引用逻辑。新实现只采用适用准确身份/UNKNOWN思想，未迁旧Board/RAP/Project门槛或旧全服务。文本上限有界，未为表面复用增加不必要游标。复用现有Dialog/theme/typed HTTP与可靠保存原语。

Host进行环境/actor/space/状态/原件保护，纯确定性管理命令不编排Agent方法；没有新Runtime、SDK修改/安装、新依赖、模型调用、费用或对外业务副作用。正常保存不要求人填机器身份或逐步授权。Pi1.4.0/Semantica0.7.0在实际health仍not_connected，不把“未接线”算已采用。

## 失败、限制与后续门禁

- 独立脚本首轮将原型“创建Case”写成带空格名称，后两次在导航收起动画途中点击移出视口的关闭钮，属于定位/等待问题；原日志保留。稳定等待后真实操作完成。首轮过渡/Toast/滚动状态原图保在 first-captures，不作为最终视觉一致性证据。
- 窄屏native dialog测试最初错误要求每一次Tab后activeElement均在dialog。实测边界时activeElement=BODY且document.hasFocus=false，下一Tab返回dialog（浏览器Chrome栏行为），无底层页面控件获得焦点；改为精确允许该已证实情形后15次Tab、Escape回原触发点均PASS。原断言失败与逐次焦点记录保留，不隐去失败，也不把修改断言说成产品修复。
- 失败读取与缺准确版由只替换HTTP响应的故障注入触发；UNKNOWN流程先让真实Host提交、再丢响应。截图其余内容来自真实React/Host/SQLite，无注入样式、原型mock或DB种子冒充产品。
- 本包仅I02-B决定/反馈/摘要及受影响I02-A/共享接口/schema4回归。Task草稿I03T、Project节点/约定与完整P08 I02C、交付I04D、知识KLOCAL、正式可选refs/目标战略、Pi/知识服务均留既定后续；台账保持pending/partial，不假接尚未存在消费者。
- 未验证真实模型/云/渠道、真实业务、macOS设备、安装采用或全产品体验。未创建PR、未确认PR/main CI、未代用户确认截图。公开包仅合成内容，排除临时DB、storage-state和旧源码快照。

本报告的PASS足以支持进入“展示明确候选真实截图、矩阵和差异并取得用户确认”的下一工程门禁；不能直接作为已获确认或完整0.1.0交付结论。

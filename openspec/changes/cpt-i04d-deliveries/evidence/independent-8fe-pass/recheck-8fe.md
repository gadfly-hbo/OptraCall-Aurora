# I04D 修复候选完整独立重核

复核者仍为`/root/i04d_cold_review`，独立于所有作者，未改实现/测试/规范/固定证据。首轮`report.md`是e22/b257完整FAIL原件，本报告追加新结论，不改旧FAIL。基线c84a67b49124183d7ec878f88dd2346f1bbf422e；新完整候选 **8fe0836b36329c761df1b85f40873d271bb73a05**。

**产品/源候选复核通过；两处P2闭合，未发现新的可操作缺陷。** 本地完整最终browser、实际最终head/PR/mainCI、PR/合并、结果索引及工单结案仍属交付门禁，未在本报告中宣称完成；真实设备/渠道/模型/用户产品验收仍未验证。

## 完整候选与原始证据

相对基线完整234路径，逐路径固定blob SHA256与主仓字节匹配，见`metadata-8fe.json`。禁止修改路径（冻结reference、唯一工程流程原文、package/lock、CI）无变化；原用户attachments保留。相对b257共71路径，新增主要为原FAIL/日志/独立原证据保全，其余为准确前后版本读投影/可见链接、历史动作guard及准确事件reader入口、MAIL测试的真实拦截/文档前置观测。所有非证据改动已逐差异阅读；本包D01文字仅补E10-4已有要求的明确呈现，没有放宽验收。

I04D manifest142项与STAR187项大小/hash全部匹配。新导入的首轮独立FAIL、历史原图/脚本/日志没有追溯写PASS。b257实际Node26CI127/128 FAIL及e22取消状态保留。源固定后主仓只读，隔离副本实际Git8fe；build dirty=false，真实bundled Host/app/CSS身份见`fix-8fe/results.json`。图像均真实候选组件/服务和合成业务数据。

## 两处P2修复闭合

| 原发现 | 实际修复与独立检查 | 结论 |
|---|---|---|
| 替换/被替换关系不可见，E10-4 | `superseded()`按同workspace/Task/delivery/version+1读投影；Summary/Detail单独含supersededBy，immutable DeliveryVersion/保存回执不增加mutable字段。列表/原件展示前后准确链接，当前handoff过滤被替代版本，全部历史保原版。独立真实UI导入完整v1及缺件v2；核列表标记、旧深链原v1字节、前进v2部分正文、回链v1，未用完整旧版替代新缺件；原operation JSON更正前后deepEqual，保存DeliveryVersion无supersededBy | PASS，P2闭合 |
| Task历史客户端白名单拒交付事件 | task-api只增加delivery_received/repaired既定动作；Task与Case历史提供changes.delivery.after里的原delivery/version定位。独立真实产品从Task过程接收事件→准确v2；Case历史→准确v2；Case成果→同一v2，均亲自操作 | PASS，P2闭合 |
| 修复关联的导航/失读边界 | Esc关闭带原件query的reader后URL清除原件选择，原准确链接可再次打开；v2服务503时不露v1正文、不出现下载、保准确失败与重试，无替代成功 | PASS |

独立浏览器十项结果及pageerror空见`browser-fix-8fe.log`/`fix-8fe/results.json`。四张修复原图已由复核者用图像工具亲看：replacement-list、original-v1、partial-v2、v2-failure-no-fallback。整体结构沿先前独立操作的冻结04；本次可见修复不改变三主题/布局外壳，先前1440亮/1024暗/390系统焦点/Esc/无横溢出证据仍可沿其闭合影响范围使用。

## 全D01–10及专项复核映射

首轮`report.md`的原E65逐行适用、CA/CPT、四原则/复用/副作用矩阵全部作为本轮需求预期继续适用；不是继承作者摘要。以下逐项说明新候选结论与原证据可沿用依据。

| 合同 | 本轮变化/证据及结论 |
|---|---|
| D01 | 不可变schema/receive/version未改；前后版关系现在独立读投影且可见，旧回执deepEqual实跑；PASS |
| D02 | 最小正文/文件、stage/final、actor/未知来源逻辑未改；首轮独立stage/actor负例有效；PASS |
| D03 | 原Content权限/bytes/准确reader未变；新DTO guards只同ID/直接后版；新真实旧深链读取准确bytes，503无fallback；PASS |
| D04 | repair绑定及原指纹未变；受影响全delivery核心含部分补收/错bytes/损坏/重开通过；新v2缺件不完整；PASS |
| D05 | 原operation/replay/旧轮/ended处理不变；新动态投影不写immutable回执，独立实跑前后deepEqual；PASS（真实渠道未启用） |
| D06 | baseline/无Case/closed/旧冻结逻辑不变；受影响核心旧轮/closed验证通过；PASS |
| D07 | Case投影仍同原Task，历史客户端原P2已修；Task/Case过程和成果准确v2实跑，extra reference写权无变；PASS |
| D08 | IO/CAS/可靠operation/存储稿未变；回执实跑恒定，导航原件选择关闭校正只清URL，未改冻结pending；PASS |
| D09 | 首轮冻结04真实操作有效；b257布局修复保留；两P2可见修复及失败/准确链接已独立真实产品验证；PASS |
| D10 | 本轮独立types/build/smoke退出0，受影响delivery/HTTP/迁移9/9通过，首轮完整225/225覆盖未变范围；当前完整最终browser/实际head/PR/main/元数据/工单仍待交付阶段证据；部分待完成 |

四原则复核：新增只是Host准确读投影/guard/界面导航，不引入Agent推理编排、SDK重复能力或无必要人工动作；无模型/SDK/Semantica/设备/外部渠道副作用，现有I06F/可靠operation复用保持。产品源职责/复用专项PASS，当前不代表SDK实际采用或设备采用。

## 分别请求的MAIL读取门禁调查

`mail-read-investigation.md`保留静态调查。b257实CI原FAIL原因不能仅凭本地PASS判flaky。本候选未改MailTaskReader已限定space/id/revision/epoch的verified/readonly逻辑，仅增强原测试前置：bounded等待本次Task GET、timeOrigin确为新文档、held route实际命中，仍保原disabled及无额外save断言；新refresh-held-read反例未删。这是合理地证明所断言条件实际存在，未放宽产品守门。但它不能追溯证明原远端FAIL已确定根因，最终真实CI仍须过；若新CI再FAIL需继续调查，不可改写原FAIL。

## 命令与保全

Node26.14.0，经既有subreaper回收本次后代，无安装。隔离源码8fe：`npm run typecheck`、`npm run build`、`npm run smoke`均退出0（typecheck/build/smoke-8fe.log）；`node --test --test-concurrency=1 tests/server/deliveries.test.ts tests/server/delivery-http.test.ts tests/server/delivery-migration.test.ts`为9/9、无fail/cancel/skip（core-fix-8fe.log）。独立`browser-fix-8fe.mjs`两次均PASS，第二次补独立Case历史入口，原first.log保留。全部脚本/日志/截图都在本复核获准隔离目录，不修改产品源码；浏览器已明确释放给PM。

后续仅元数据/证据保全变更时，须完整差异确认其未改验收要求、产品/构建/配置/输入，固定受验8fe到最终候选映射；否则补受影响验证。此报告允许继续既有授权内的最终验证/交付，不能代替尚未发生的实际CI/PR/main或用户产品验收。

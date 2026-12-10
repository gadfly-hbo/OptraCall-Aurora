# I04D 完整候选独立复核（第一次）

复核者：`/root/i04d_cold_review`，未参与实现。只读主仓源/规范/测试/固定证据；验证、报告与合成业务数据仅写本目录。收到任务后的预期先从工程唯一流程、UI基准、CA01–24、E65及CPT38原文和本包D01–10独立导出，未用作者总PASS替代预期。

基线 `c84a67b49124183d7ec878f88dd2346f1bbf422e`。首候选 `e22a253fd3c44b7fad603825e219b1f0e3856d0b`，完整176路径；后续受验 `b2576fe4dac7a3892bcb3556ab0960c3cfc39e7d`，仍176路径（AGENTS1/docs4/OpenSpec112/scripts1/src34/tests24）。e22→b257五路径已完整重核：两UI布局/样式、两真实异步/按钮名测试修正及原FAIL结果记录，未改后端/DTO/权限/迁移。根候选逐路径字节映射见`metadata-b257.json`，176项匹配；根仅用户attachments未跟踪，未操作。原件manifest I04D85及STAR187项大小/hash全部匹配，见`manifest-check.json`。

**初次结论：不通过，2个P2待修。** 其他已实际检查的范围见下表；D10交付门禁仍待完整最终head/PR/main实际CI及元数据闭合，不能据本报告称用户产品验收。

## 发现

P2：`src/client/deliveries.tsx:34` 成果卡及准确抽屉未呈现替换/被替换关系。独立真实SQLite反例`replacement-repro.ts`建立同一稳定delivery的v1→v2，DTO保留v2.replaces.version=1且list保两版；列表只显示kind/version/同basis，Reader也不显示replaces。旧完整v1与更正v2同列而无“已由v2更正/替换”提示。E10-4明确要求被更正原件标明；E10-3/E06-3要求新旧关系保留。用户从旧版深链或列表不能确认该版已被替代，可能按旧成果继续核对。证据`replacement-repro.json`；修复后需核新版关系、旧深链及新版不完整时不拿旧可读版替代。

P2（PM先观察，复核者随后独立确认）：`src/client/task-api.ts:36` 的历史action白名单漏 `delivery_received`/`delivery_repaired`，真实Task历史含交付事件后整页被客户端拒为INVALID_RESPONSE，任务过程显示暂不可得。本报告图片`product-task-1024-dark.png`下方正有该症状；独立`history-repro.ts`使用固定b257真实SQLite的完整history DTO送入真实createTaskClient.history，明确得到INVALID_RESPONSE，见`history-repro.log`。服务持久化未丢，但UI完整过程不能读，违反D07/D09/CPT-V09。修复后需核真实HTTP client与过程→准确交付原件入口。

## D01–10逐项矩阵

| 合同 | 独立导出预期 | 代码/真实入口及证据 | 结论 |
|---|---|---|---|
| D01 | 单库加法schema15；稳定ID、不可变提交版、原Task、准确handoff采用或明确local冻结；不补latest | delivery-schema.ts、deliveries.ts basis/version/receive；核心D01/旧轮/迁移；独立负例与replacement-repro真实保存重开 | 存储PASS；替换关系UI见P2 |
| D02 | 阶段/最终/进展分开；至少真实正文/文件；未知外部人员时间空；Host actor | parse/readMaterial/receive；独立stage无状态推进/无协作事实；真实导入及原件抽屉未知作者/时间 | PASS |
| D03 | I06F真实bytes/长度/hash；完整/节选/摘要/文件/link分明；准确Task/版和Content资格 | content-commands/files、readMaterial/detail、HTTP精确路径、DTO guards；独立foreign actor正文null且forbidden、同长度篡改不可complete；真实下载 | PASS |
| D04 | 部分保存并按原item补收，不能静默更换既有bytes；损坏不仍报完整 | binding/repair追加receipt；核心同item/不同bytes拒绝；独立真实UI部分→CSV补收，immutable originalContentId仍null；独立篡改/重开 | PASS |
| D05 | 原operation幂等、冲突拒绝；旧轮不倒退/reopen；接收不生成通过/停止/Case/G结束 | replay/operation、active/状态判断；核心旧handoff/旧local/ended/CAS/重放；独立stage外部事实为空 | PASS（当前manual；真实渠道event接线未启用） |
| D06 | 无Case同服务；仅真实主父；closed可原要求收尾，不扩新要求；旧快照不改 | baseline、basis及原Task/Brief/Collaboration guards；核心noCase/closed旧轮；完整回归父保护、组织 | PASS |
| D07 | Case同源准确Task/delivery/version去重；reference只读；失败非0；SELF/done非交付；真实痕迹阻快捷 | caseFacts、hasCollaborationTrace、CaseDeliveryFacts、self/task guards；核心trace/同event；独立Case准确原件深链 | 两处P2：替换关系及Task历史客户端拒读；其余已核PASS |
| D08 | IO无事务、最终CAS、失败无半写、COMMIT UNKNOWN隔离、先原workspace/operation；稿与冻结意图区分、多窗保稿 | baseline/prepared/operation、可靠root_operations、delivery-storage/api/Form；核心IO竞态/ROLLBACK/lostACK/Host重开；独立多窗保稿、错误原件无fallback | PASS |
| D09 | 冻结04外壳/页签/导入/来源/抽屉与Case；MAIL只元数据；缺件/空/错/重试/稿准确；响应式/主题/键盘 | 独立真实冻结MAIL→完整Task→交付→导入；真实bundled b257导入/补收/Case/失败；1440亮/1024暗/390系统、Tab留框/Esc/无横溢出；已亲看7张产品原图 | 两处P2未修，其余已核PASS |
| D10 | 全适用检查/迁移/失败回退、完整冷复核、截图展示、实际head/PR/mainCI分层 | e22独立完整225/225、types/boundaries/build/smoke；b257影响闭合后types/build/smoke；迁移两项在完整核心内；原失败保留 | 部分完成；最终完整browser/CI/PR/main/收尾未由本报告证明 |

## 原批准要求适用矩阵

| 来源 | 本包适用预期与处置 | 证据/结论 |
|---|---|---|
| E06-1 | 真实正文/文件、轻量范围字段 | parse/导入实物PASS |
| E06-2 | 准确交接ID或冻结local，非仅brief/title | basis及SQL adoption scope、旧轮核心PASS |
| E06-3 | 不可变版/替换关系、原传输幂等 | 存储PASS，关系显示P2 |
| E06-4 | 阶段不自动最终验收/完成 | 独立stage反例PASS |
| E06-5 | 任意外部人工导入、未知来源时间不造 | 真实UI及独立actor反例PASS |
| E08-1 | 同Task明确导入顺带保全，无重复审批；全局元数据 | DeliveryForm/I06F、MAIL projection不读正文PASS |
| E08-2 | bytes可核才完整；摘要/link不冒完整 | readMaterial/completeness/DTO、篡改反例PASS |
| E08-3 | 部分可读、原item补收 | 独立真实UI与核心repair PASS |
| E08-4 | 原operation/原轮归属、迟到不倒退 | 核心旧轮/重放PASS；当前无真实渠道事件接入 |
| E08-5 | 未连接/读取失败/空不同，不造实时状态 | 真实UI503不回退、disabled渠道准确；真实渠道更新N/A |
| E09-1/2/3 | 本地原件/稿可读；授权原意图冻结，先查原操作 | API resolve及lostACK核心，独立多窗稿PASS；外发流程沿I04H完整核心回归 |
| E09-4 | 关闭不等于外部停止 | 无shutdown造外部事实，核心重开PASS |
| E10-1 | 当前有效轮默认，历史/本地可筛选准确打开 | 独立来源筛选及实际原件PASS |
| E10-2 | 正文范围/原文件/link分明，I06F共用 | DTO/Reader及真实原件PASS |
| E10-3 | 原件不可变、后续更正另版关联 | SQL/bytes PASS，关系显示P2 |
| E10-4 | 被更正/缺件/不可读明确，不能旧可读冒最新 | 缺件/不可读PASS；被更正标记P2 |
| E13-1 | Task/handoff/delivery/version/准确采用分别定位 | schema/basis/HTTP/Case深链PASS |
| E13-2 | 迟到归原轮，不覆盖current或重开done | 核心旧handoff/ended PASS |
| E13-3 | 历史不完整待核，不造外发/时间/current | local basis与未知作者时间PASS；历史人工补认/正式验收另归I04A，未宣称完整E65 |
| E13-4 | 交接采用准确内容；无handoff明确local | basis冻结/Reader原文PASS；正式验收I04A未开放 |
| E14-1 | 同原操作一份结果、系统ID | operation/replay核心PASS |
| E14-2 | UNKNOWN核原请求再同键载荷续办 | core lostACK/http wrongHost/resolve guards PASS |
| E14-3 | 最终CAS，失败保稿 | 核心IO竞态/事务失败、真实多窗PASS |
| E14-4 | Host actor/双时间/原Task过程 | event/SQL、独立actor/Case投影PASS |
| E01–05/E07 | 交接/承接/运行中事实为已交I04H，本包改共享resolver/trace需回归 | 独立完整核心含collaboration-store及相关HTTP；不新增渠道/执行者 |
| E11/E12 | 正式验收/补充请求/纠错归下一包I04A；本包仅不可变替换关系 | 按未开放标签准确；非本包完成 |
| CA06/07/09/14 | 真实delivery及未明请求阻首次组织/SELF等捷径 | trace、otherTaskWrites、核心guards PASS |
| CA08/13 | 额外Case只读、同Task准确成果不复制 | caseFacts/真实Case深链PASS |
| CA15/16/17 | 真实主父/closed收尾/无Case、准确版本/权限 | 完整核心+独立负例PASS |
| CA18/19 | 信箱同Task、全局只元数据、刷新旧ready撤销 | Mail DTO/projection、readKey epoch修改；完整核心PASS，最终browser由PM补核 |
| CA22 | 三主题/1440/1024/390、焦点、独立滚动 | 本包实物检查PASS；未改STAR全屏实现 |
| CA01–05/10–12/20–21/23–24其余 | 延续现对象关系/原来源与历史，未改Goal或STAR运行链 | 完整核心、禁止路径无变更、STAR静态manifest PASS |
| CPT-V01/03/05/06/07/08/09 | 单库身份/准确版/事实/事务权限/原操作/bytes备份/同事件UI | 按D01–10对应证据；不将本包扩大成CPT38或E65完整验收 |

## 职责/复用/副作用专项

| 项 | 实际检查 | 结论 |
|---|---|---|
| Host管环境 | Host注入actor/workspace、Content权、准确基础、CAS/可靠操作/取消/只读投影 | PASS |
| Agent自主执行 | 无新增分析流程/方法配额/业务执行器；交付原件由外部，接收不自动验收/effect | PASS |
| 优先复用Pi能力 | 本包无Pi/SDK/Semantica调用和Runtime增量，复用既有业务/IO可靠原语；官方包/依赖/锁未改 | PASS（本包不安装或实采SDK） |
| 减少人的操作 | 系统算hash/ID，原Task一次导入并保全，按缺项补收；范围字段折叠，未知外部身份可空 | PASS |
| 禁止副作用 | 冻结reference、依赖/锁、CI守门、唯一工程规范原文未改；无Mac/模型/云/市场/知识发布/业务触达 | PASS |
| 精选复用 | I06F真实bytes服务、I04H准确resolver与root_operations、现Dialog/Markdown/稿存储；不搬旧JSON/Store/020/060/第二账本 | PASS |

## 实际命令与结果

均经`python3 /workspace/artifacts/aurora-subreaper.py`回收本次后代；Node实际26.14.0，未安装依赖。隔离源码从固定Git tree导出，依赖只读复用原node_modules symlink。

- `node --test --test-concurrency=1 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs`：e22 **225/225 PASS**，0fail/cancel/skip/todo，90.3秒，`core.log`。
- e22 `npm run typecheck`、`npm run check:boundaries`：退出0，`typecheck.log`/`boundaries.log`。
- 初次archive隔离副本无.git，build退出1、smoke因无dist退出1：`build.log`/`smoke.log`，非产品故障；补入同一固定Git对象后`build-2.log`/`smoke-2.log`均退出0。
- b257 `npm run typecheck`、`npm run build`、`npm run smoke`：均退出0，`*-b257.log`。初次b257 dirty仅隔离依赖symlink未匹配目录ignore；本地.git/info/exclude补node_modules后clean重建退出0，Host/app/CSS/index哈希完全相同（`build-b257-clean.log`及browser-results身份），未更改受验产品字节。
- `negative.ts`：独立7项反例PASS，`negative.log`；Stage不推进/不造协作、异actor无bytes/不可complete、原operation异actor冲突、同长度篡改不可complete、Host重开准确回执、Case同源身份。
- `read-frozen.mjs`：真实冻结04信箱→完整Task→交付→导入已操作。首次file URL被管理员策略阻断，未改策略；沿普通localhost读取原HTML字节。首个tab locator误用button而冻结为role=tab，超时原log保留；按真实DOM data-action/data-value操作成功。`read-frozen-success.log`和三张frozen PNG。
- `browser-independent.mjs`：真实b257 bundled Host，10项独立检查PASS、pageerrors空；多窗保稿/部分及按原item补收/Case原件定位/1440亮1024暗390系统/焦点/Esc/失败无替代版本或下载。`browser-results.json`、原始PNG；已亲自读取实际图像。
- `replacement-repro.ts`：独立真实v1→v2/不可变关系复现成功，证实P2涉及可达到的正常更正路径。
- `git diff --check`：退出2，均作者原始日志/STAR CI原件的尾空白/末尾空行；这些按原字节保全，不改日志伪造通过，未把它们作为产品缺陷。源代码/规范的格式差异另无发现。

## 真实视觉核对与限制

冻结04呈Task页签、交付卡、来源select、导入card header/footer内部滚动、准确原件右侧drawer，侧栏首卡为管理信息。b257同结构映射已亲看，select和侧栏排序修正有效。产品新增真实状态/未接线禁用说明反映当前服务能力；冻结模拟验收/知识/渠道不能当本包真实功能。实际原件正文、完整/部分警示、未知外部人与Host接收者分清。

本报告不证明真实模型/外部渠道/云/市场、macOS及两设备采用，不宣称用户已验收。完整本地browser与最终实际head/PR/mainCI仍由交付阶段补证；本次无对应完整成功结论。后续产品或元数据变更须固定候选并重核受影响部分；两处P2修复前不建议推进PR/工程结案。

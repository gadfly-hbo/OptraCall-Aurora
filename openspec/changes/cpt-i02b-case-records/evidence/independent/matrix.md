# I02-B 独立逐项矩阵

候选bc6e7d0d285700eee715e5f0bce896245d806854，main e2ff91b10f3b60d5320619290d5f1a943e8b6377。以下预期首先来自原批准C/P/CPT及v13+AV，再与RB对照。E=自编 explore.log/observations；F=focused-reader-restart；B=独立bc6生产浏览器套件；S=独立核心服务/客户端测试；M=actual-main升级脚本。PNG均同目录，B原图在bc6-suite-originals。PASS仅覆盖明确描述范围。

| 基准/目标 | 独立导出预期 | 实际代码/入口与状态 | 实跑/原图证据 | 差异及结论 |
| --- | --- | --- | --- | --- |
| RB01 / DM01/02/04/05 | 系统ID、空间/Case、轮次、不可变整数版；无项目模型前置 | case-records.ts identity/saveVersion；schema4；/cases/:id/records | E records-view，S records/http，F restart | PASS；真实数据全由UI/HTTP产生 |
| RB01 / C11/C12 / DM03/19 | 事实人/时间与真实保存actor/time分开；观察时间不猜现在 | RecordForm/RecordCard/Reader；Host actor | E observation initial为空、观察factAt固定、product-forms；S时间/Unicode | PASS；完整年及时区与原型短格式有已说明差异 |
| RB01 / CPT-V01 | v1–3升级保原根/历史/回执，未知库不误接 | storage/root-schema/case-record-schema | S migration/storage；M实际旧main v3完整10表逐行比较含closed事实 | PASS；旧关闭快照不回填summaryRef |
| RB02 / C11-1 | 内容/人/准确时间必需，理由可选；无评分 | create typed command/决定宽表单 | 自身baseline/product-decision-form；E实际保存；S无效输入 | PASS；可选外部refs未来接线 |
| RB02 / C11-2 | 不同议题同时有效 | records latest map；ActiveDecisions | E two-effective-decisions=2；B首项 | PASS |
| RB02 / C11-2 | 更正保原文、状态与旧准确版 | action correct /不可变INSERT | E旧v1 reader、withdraw-correct-preserves-state；S/B | PASS |
| RB02 / C11-2 | 替代原子建立新旧准确关系，不影响其他议题 | action replace；supersedes/version/replacedById | baseline-/product-replacement；E关系JSON；S事务 | PASS |
| RB02 / C11-2 | 撤回留原因，不复活旧决定/取消任务 | action withdraw/纠错 | E withdrawal→correct仍withdrawn；S | PASS；Task未接，不声称实测外部取消 |
| RB03 / C12-1 | 观察/实际时间/来源必需，Host记录人 | feedback create/detail required | baseline-/product-feedback-form；E空初始时间；S缺字段 | PASS |
| RB03 / C12-2 | 默认追加；明确双保存动作；不覆盖摘要 | form submitter/selectSummary；同事务select | E先明确采用v1、后普通观察仍保v1；B | PASS；产品双动作在footer、原型滚动body中，语义及可达保持 |
| RB03 / C12-3 | 更正/不再采用保原文/准确版，不发布知识 | correct/inactivate | baseline-/product-inactive-summary，E准确版仍v1；S | PASS |
| RB04 / C13/DM05 | 摘要由指定反馈ID/版定位，非最新记录/Task比例 | case_summary_selections/view/RecordSummary | product-summary-old/exact-v1；E；B明确新→旧采用 | PASS |
| RB04 / C13-2 | 来源更正/停用警示，旧摘要不自动升级/清空 | latestVersion/currentState warning | baseline-/product-summary-old、inactive-summary；E | PASS |
| RB04 / C13-2 | 显式换版留历史；当前停用不能新设；同版no-op | select_summary命令/触发器/history | S拒绝停用、no-op；M no-op；B准确旧版采用 | PASS |
| RB05 / SB06 / CPT-V06 | 一处Host写权，不接受伪actor/空间/refs或任意状态PATCH | HTTP body/origin；CaseRecordPort/root operation | S HTTP跨Case404、伪actor/refs400；root tests；源码 | PASS |
| RB05 / C14-3/SB10 | closed禁新增/替代经营决定，允许事实与留痕纠错 | 同事务baseline/closed guard + UI最高revision | E product-closed/fact；S closed/stale；B旧records投影/旧表单 | PASS |
| RB05 / C14-4 | 重开不改旧决定/摘要/任务，不恢复旧轮草稿新动作 | draft.round；既有reopen | B closed/round drafts、UNKNOWN跨轮；M保原Task/Project | PASS |
| RB06 / SB04/07/09 | 版本/关系/摘要/Case revision/事件/回执原子提交 | root operation短事务，受限port | S事件失败完整回滚含计数；真实第二SQLite CAS | PASS |
| RB06 / DM10 | 无正文变化不增版本/事件/业务revision | correct/select no-op | S、M旧年月日毫秒精度和no-op | PASS |
| RB06 / SB08 | 同键同载荷原结果，异载荷冲突 | root_operations digest/result | S保存关闭重开重放；HTTP；client原回执 | PASS |
| RB06 / SB08 | COMMIT不明隔离，不重号盲重放；原回执恢复 | poisoned connection；resolveRecord先GET operation | S lostCOMMIT隔离/restart；E真实提交后丢ACK exactlyOne=1，pending=0 | PASS |
| RB07 / DM02/12 | 每层空间/Case/记录/版定位，不按名/latest | history UUID、joins；client nested validators | S跨Case、嵌套错空间等；F缺v1准确reader | PASS |
| RB07 / C15/DM19/SB09 | 单eventId、准确版、actor/time，源完整/继续加载 | UNION events/root history、reader链接 | E product-history-exact-record；B C/P history；S event | PASS；本包没有Home消费者，未造假投影 |
| RB07 / C14 / DM18 | 结束快照保当时摘要ID/版，旧缺项未知 | closeRoot snapshot.summaryRef | E closure-snapshot；M旧快照无属性仍不回填 | PASS |
| RB08 / v13 C06/11–13 | 五页签、主列决定/观察、结果侧栏、行动层级 | CaseRecordSections/RecordSummary、app Detail | 自身1440基准/产品空态/记录/表单/旧摘要 | PASS；1440列826/285 gap21相同 |
| RB08 / v13响应式 | 1024双列、390单列堆叠，无横向溢出 | shared detail-grid/media rules | 自身1024/390亮暗图；E宽度；F390 | PASS；1024原型492/255、产品502/245（±10px），层级无变 |
| RB08 / AV01/02 | Aurora品牌、蓝色主按钮/导航/链接/焦点，语义警告保留 | theme CSS tokens/shared Shell | 自身亮暗PNG、product-conflict/unknown | PASS；未把警示全部改蓝 |
| RB08 / AV03–05 | 系统暗但无偏好默认亮；三选偏好独立持久 | App theme/readPreference | E默认亮/reload暗；B显式/system/invalid | PASS；未实现业务重置，未假测reset |
| RB08 / AV06 | 暗色文本控件/焦点/警告可辨 | tokens/Dialog/cards | 自身dark1440/1024/390、失败/UNKNOWN/冲突；已看图 | PASS可见检查；未宣称全产品WCAG量化审计 |
| RB08 / v13表单/reader | 宽表单、实际观察空初值、准确reader；键盘/Escape回原触发 | Dialog730px、RecordForm/Reader | E focus=true/Escape原button；F15次Tab/缺版；B长文窄屏 | PASS；native Chrome栏暂离焦详报告 |
| RB08 / C17 | 无记录/加载/读取失败明确区分，可重试不造0 | RecordReadState/sections/summary | E product-record-read-failure→重试实际恢复；F缺版 | PASS |
| RB08 / C13 | 概览有效决定与准确摘要，不按完成率代效果 | ActiveDecisions/RecordSummary | B i02b-overview原图及真实操作；S | PASS |
| RB09 / CPT-V03 | 稿按空间/对象/action/准确版/轮次隔离，不恢复正式意图 | draft keys/parseDraft | E普通稿恢复；B轮次/纠错rebase草稿 | PASS |
| RB09 / SB07 | 并发保双方内容，显式看当前基准再提交 | comparison/rebase/CAS | E真实第二窗口+product-two-window-conflict；B | PASS；原文与当前保存并列 |
| RB09 / SB08 | UNKNOWN固定原载荷/operation；跨导航/closed/轮次可找回 | per-operation pending stable keys/recovery | E product-unknown及恢复日志；B decision/feedback跨轮/多窗口 | PASS |
| RB09 / 数据保护 | 存储失败不发无法追踪的新写；读取扫描不自动业务写 | persist before POST/GET reads | B device storage failure；F revision15→15 | PASS |
| I02-A CP01/02/03 | 目录/筛选/视图分别恢复、轻创建/编辑/重复名不阻止 | unchanged shared app/forms/HTTP | B 20项中C/P、cards/list、duplicate、conflict；原图 | PASS受影响回归 |
| I02-A CP04/05/06 | C/P结束重开/父状态/历史保持，含未完工作 | root-commands生命周期/union事件 | B C/P closed/reopen；S；M旧任务保draft/项目closed | PASS |
| I02-A CP07/08 | 同源有界写、错误脱敏、深链及窄屏/键盘/长文安全 | HTTP/local-host/shared app | S全部、B长文HTML不执行/导航焦点/状态UNKNOWN | PASS |
| 四原则/复用 | Host治理、Agent自主、不造Runtime、减人工 | CaseRecordPort复用root operation、现有Dialog/theme/HTTP | 源码、依赖零变化、health not_connected、旧BE03读hash | PASS；SDK/模型/知识实际接线未发生 |
| 完整任务/证据/台账 | 本包与未来消费者分别报告，不伪完成 | tasks/result/reuse/ui-mapping/coverage ledger | 36固定日志hash核、planning计数106冻结不变 | PASS；本包交付/用户门禁仍pending |
| PR前用户截图确认 | 展示明确候选、原图/矩阵/差异后取得明确确认 | 应由PM后续办理 | 本次未代用户确认、未创建PR | 待执行；不被复核PASS替代 |
| 未来Task/refs/Project完整P08/知识/Pi | 未存在的真实消费者不假接，保后续责任 | I03T/REFS/I02C/I04D/KLOCAL/PI | 源码禁用/诚实空态；docs台账pending/partial | 有依据不适用本包；完整功能仍未完成 |

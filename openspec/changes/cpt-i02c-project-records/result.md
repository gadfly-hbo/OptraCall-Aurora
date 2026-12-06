# 实施结果（受验候选，尚未工程交付）

Refs #13 / #10。生产实现覆盖 PC01–07；适用 Task/准确交付/知识/目标消费者仍待 I03T/I04D/REFS。完整固定候选独立复核、PR 前截图展示/用户候选确认、PR/真实 CI/合并均待执行；不将本地通过当交付，不自动更新 Mac。

实现：单 SQLite schema5 从已核验 v1–4 加法升级；新表为稳定 Project record 身份、不可变版本与事件。领域模块只写自身表，经根 port 协调同一 revision/事务/root_operations；GET 无副作用。节点人工判断，取消/恢复计划/关闭分界按当前父状态事务重核。约定清空保版，no-op 不造版；原文准确读，不把模板或 latest 冒充保存。结束时保未完节点 ID/版/名称；旧闭环与回执不改写。

UI 沿冻结 v13 主/侧列与 disclosure：节点、约定、历史弹窗和所属 Case 准确反馈；默认亮/品牌蓝沿增量。Case 摘要独立读取、缺失/暂不可读降级并局部重试；Project 本身保留。普通稿按对象/版/轮次，UNKNOWN 每个原操作独立保全；先读原回执，只有本地持久幂等原载荷可安全重试。冲突显式展示双方并核对，不覆稿；旧轮不能当新轮提交。无新依赖/SDK/设备/远程访问。

已跑结果及证据：

- 基线 main5172/Node26.14.0 完整 check 86 core PASS；候选完整 check95 core/typecheck/boundaries/build/smoke PASS。
- 生产 bundle 完整浏览器首轮25/25 PASS；追加两窗口原操作跨关闭/重开、设备存储失败阻断写入、长文暗色窄屏/键盘后 I02-C6/6 PASS。完整最终候选及截图另补固定 SHA 结果。
- 新域测试6项：不可变历史/准确原回执、no-op、状态/日期/空间/CAS/轮次守门、事件失败整体回滚、COMMIT 丢 ACK 隔离及重启原结果、真实 v4 数据/全部旧行升级保全及父读取失败保旧节点事实。新增 HTTP 重启/URL作用域/拒绝伪 actor/ref；客户端嵌套作用域/准确回执校验、UNKNOWN查询先于原载荷重试。
- 规划校验/self-test PASS：747责任行、34无环包、106冻结输入未改。这是计划覆盖证据，非产品实现完成声明。

原始失败保留在 evidence/author-baseline：red-domain/red-browser 为缺实现反例；check-candidate 的 map/filter 导致 actor 字面量推断失败，补显式 RootEvent 类型后完整重验；browser-six 为新增测试误写「主题外观」按钮，产品实际为「外观」＋select＋应用，修正测试定位后6/6通过。新增准确节点历史用例第一次忘记重开刷新后默认折叠的节点区，browser-exact-link 保留该定位失败，按真实展开路径修正测试。以上测试/类型失败不冒充产品逻辑因果 RED。生产测试使用临时合成数据、真实 Chromium/HTTP/SQLite；云端非原生 Mac/Finder。

复用：继续 BE02 已适配公共原语及本仓 I02A/B Dialog/transport/准确 reader/草稿设计。旧 BE05/FE11 固定源码及摘要见工单和 ui-baseline.md，仅参考准确来源与草稿机制；旧 Store/JSON/Agent 生命周期不迁入。完整 BE05 关系分页属后续 REFS，不为当前节点强搬。

数据/回退：新版只追加 Project 表及旧表正常业务写；旧代码不支持 schema5。不能用旧库或快照覆盖新增节点/约定，源码回退与数据兼容另核；本轮没有备份/自动侧文件恢复、跨 Case 搬迁或删除 API。无真实 Pi/Semantica/云/市场调用；Task比例、已接收成果、实际引用任务尚无消费者时明确未接线，不造零/成功。

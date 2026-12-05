# I02-B 作者验收映射

基准：本包 RB01–09、原 C11–13/C14/C15/C17、CPT DM04/05/10/12/19/SB04/06–10、冻结 v13＋AV01–08。产品受验候选固定为 `bc6e7d0d285700eee715e5f0bce896245d806854`。本表是作者映射；完整非作者结论见 [独立矩阵](evidence/independent/matrix.md)，用户已确认b7实物并授权PR/合并。

| 条目／预期 | 代码与实际入口 | 实跑／截图状态 | 结论与边界 |
| --- | --- | --- | --- |
| RB01 稳定身份、版本、事实/记录分层、保存重开与升级保全 | case-record-contracts、case-record-schema、case-records；GET/POST /api/cases/:id/records；Case 决策与反馈 | server records/http/migration，旧v1/v2升级与新v3原表比较；真实 UI 建立合成记录并重开 | 作者 PASS；固定bc6完整生产路径通过 |
| RB02 多议题、更正/替代/撤回不覆写 | 同一 write action；决定卡、准确 reader 双向替代链接 | 独立议题/原文/替代事务/撤回后纠错服务测试；真实浏览器替代→旧v1→新v1→撤回→纠错 | 作者 PASS；Task 准备入口明确待 I03 |
| RB03 观察来源/事实时间必需、默认追加、显式设摘要 | feedback create/correct/inactivate；观察卡/表单 | 保存观察/保存并设摘要、实际字段、原文保全、closed 补录真实浏览器与服务 | 作者 PASS；上传解析和可选正式来源待真实领域 |
| RB04 指定准确版/更替历史，来源变更不自动升级 | case_summary_selections；view summary；侧栏/更替 details/reader | 更正v2/不再采用v3，摘要仍v1；明确选v3后再选v1；实际重开 | 作者 PASS；经营效果不按 Task 比率推断 |
| RB05 Host 唯一 actor/space/Case 基准，提交校验 closed | 原 root_commands restricted port/operation，HTTP Origin；已知最高revision控制可用动作 | 伪 actor/refs/Case 路由拒绝；closed新决定/替代失败，事实与更正可保存；强制旧records读投影浏览器反例修复 | 作者 PASS；UI 许可不替代 Host 提交重核 |
| RB06 原子性/no-op/CAS/原操作/UNKNOWN | 原 root_operations，case_record_events，同事务版本/摘要/Case revision | 真实第二连接 CAS、事件失败全回滚；COMMIT 后丢确认隔离并重开查原 compound receipt；浏览器丢ACK后closed或round2导航找回 | 作者 PASS；两窗口同类动作原请求隔离定向 PASS |
| RB07 空间/Case/记录/准确版每层核，历史原链接 | management-api nested validators；Case历史；RecordReader；close快照summaryRef | 错误嵌套身份/缺版/原操作绑定客户端负例；HTTP跨Case 404；准确旧版/替代关系 reader | 作者 PASS；当前可选外部 refs 不伪造。旧关闭快照缺summaryRef不回填 |
| RB08 v13 布局、亮暗/窄屏/键盘，真实 React/Host/SQLite | CaseRecordSections detail-grid/cards/sidebar，RecordForm/Reader，既有 Shell/Dialog/theme | 编码前 prototype 1440/1024/390 实读；产品主路径与焦点 Escape 实验；固定bc6生产bundle原图37组已归档 | 作者主路径 PASS；独立视觉复核PASS，已知几何差异见报告；用户已确认，Git/CI交付待 |
| RB09 普通草稿隔离、冲突双方、UNKNOWN 固定原载荷 | ordinary draft keys、stable pending recovery、rebase comparison | 轮次隔离、明确看双方→采用基准→关重开继续稿；存储故障不发不可追踪写；跨导航/关闭/新轮核原操作；两窗口过时保存不清另一 UNKNOWN 原操作，定向 PASS | 已验主路径 PASS；固定bc6完整20项生产浏览器PASS |

准确项目结果侧栏、Task草稿、知识整理和真实外部参考仍有后续责任包；原批准正文和冻结 Demo 未改。固定候选验证及产品原图索引见 result；两份作者/非作者矩阵分别保留，不互相冒充。

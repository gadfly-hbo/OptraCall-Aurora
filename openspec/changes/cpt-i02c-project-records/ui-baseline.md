# 实施者冻结 UI 阅读回执

2026-12-06。作者 Codex 亲自通过项目 Playwright1.57.0／真实 Chromium156.0.8078.79 在 loopback3014 操作原字节 v13；共享浏览器连接报 `the gaas-browser node_repl sandbox cannot be disabled`，按 Cloud Runtime 项目浏览器方式完成，未改浏览器权限。输入仍由批准 baseline-manifest.json 及 coverage 校验。此为原型阅读，不是生产 UI 验收。

实际操作：从 Case 目录切全部项目进入 p01；新增完整日期节点，完成→更正说明及原因→恢复未完成→取消原因→恢复计划原因，稳定同节点 v1→v6；展开约定，从模板起草（尚未保存），保存 v1→修订 v2→版本历史；结束保未完节点，再查看 closed 和 1024/390。已实际查看原图 02/03/04/07/08-390（scratch/i02c-baseline）。原型旧节点无年份仍显示旧文，生产不导入这些示例。全页截图固定导航会在长图中出现，不作为产品内容或要复制的布局。

| 冻结骨架/行为 | 生产映射及现状 |
| --- | --- |
| .pc-layout 主列+侧列，1440 下 819/289，gap22；窄屏单列侧栏排后 | 沿 I02A .detail-grid/project-layout，不另造页面壳；品牌蓝/默认亮按增量 |
| 主列范围→Task→节点→成果→约定→历史，节点/约定默认收起 | app.tsx 占位替换 ProjectRecords；成果/Task 尚无消费者保持准确未接线 |
| .pc-milestone 稳定ID/状态/版/日期/名称/说明/actor/time，底部动作；取消保行 | typed SQLite version→真实卡片，变更与准确历史弹窗 |
| 宽节点弹窗名称/可选date/note/reason，内容滚动 footer 固定；纠错带原因 | 复用 Dialog/受控 field/草稿与原操作恢复；不复制旧 JSON recordBook |
| 约定可空，显式模板草稿，版本历史/准确正文/清空，本地边界 | 不可变 agreement versions；Task 引用消费延期，不能宣称实际引用0条 |
| 侧栏 pending→所属Case，状态/准确摘要/来源/更新/警告 | 父 Case 及 Case records 独立读，不让失败淹没自身 Project；准确反馈 reader复用 |
| closed禁新计划/约定，既有节点事实/纠错保留；结束轮次依据 | 同事务 Host 共用守门，节点版+Project revision/round；UI旧草稿/提交一致 |

白名单：继续使用已适配 BE02 的 CAS/短事务/root_operations；重用本仓 I02A/B Dialog/transport/草稿保全设计。旧固定418a8f8a 的 BE05全文248行现已读完、FE11已读171行，两份文件重新 SHA256 与工单一致。仅参考精确来源/保双方/先核原操作机制；其 CaseStore/ProjectStore/JSON 与 Agent 生命周期不迁入。BE05完整关系分页属后续 REFS，非本切片代码迁入；FE11旧草稿存储不直接迁入。源码可访问与迁入完成分别报告。

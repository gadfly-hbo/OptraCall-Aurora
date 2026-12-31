# V2 · 触发与调度证据

Refs #307。立项后 #304 依赖修复和 V1 已在基线。本包不改变产品、依赖、运行授权或 UI。沿用官方 Actions、已锁 Node 和 YAML 解析器，Host 工程环境约束失败即停，无额外 Agent 编排或常规人工分级。

- 先对原工作流反测，缺手动事件、主线共享并发组和审计晚于安装，三项失败。假 npm 返回 19，初版桩错误返回 0。先测失败位置报告缺失，后实现。初版快检专项 12/12，含复制、异常与停止传播。早期快检 2.27 秒，最终耗时另测。隔离目录只放两份包清单，npm audit --audit-level=high 高危 0、中危 4，无需先安装。工程规范 IN01–07 第 74–80 行不变，台账自测通过。
- [官方并发规则](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#concurrency) 的默认等待槽会替换旧等待项。首轮同 PR、同分支允许替代，固定运行按 SHA 和运行 ID 拆开，三次 main 即使同时排队也不共享组。此为配置判定，实际跨提交取消率按自然并发样本另验。[PR 受测引用](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request) 取合并结果，核对 head/base 和 checkout。手动入口待工作流合入默认分支后可用。
- V1 首轮成功 Node 26 P90 为 29:44，#311 main 墙钟 28:34。过渡期全量 26 上限 40 分钟，25 保持 20 分钟，快检上限 6 分钟独立于 3 分钟目标。V3 依并行后实测再调。不改产品测试时限与断言。审计失败保留步骤证据，报告定位阶段但不推断根因。回放 52776541513 得 browser、cancelled、timeout、audit；二轮并发证据在 V1 注释，冻结样本未加 reason。
- 独立复核、最终本地与远端实际计时见 [#307](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/307)。PM 留存首败、复验、审计与运行原始记录。连续推送、20 PR 和 10 次合并按实际发生观察，不造样本。快检异常可手动对同一 SHA 重跑全量。永久回退用受审变更移除 quick 作业、check 的事件条件及相应分支分流测试，补全路径回归，保留独立调度及前置审计。核快检故障与全量失败均不可作为采用证明。

首轮分支 [52902208870](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52902208870) 耗时 42 秒，quick 占 39 作业秒，完整矩阵按设计未执行。复核发现 GitHub 另列 skipped 占位项，结束早于开始 1 秒。实测形态反例先失败，修复后占位另列 skippedJobs，不混入排队、沿用与计算，全跳过不进入成功耗时。占位修复后本地快检 13/13、2.19 秒，低于目标区间下界，不人为增加耗时。首轮候选和定向复核另在工单记录。

复核补充等待期无作业的取消、快检及编号失败。先见阶段缺失，再保留取消和步骤定位。最终本地快检 14/14、1.95 秒。

## V2-05 · 原主线失败保留

[fb34a151](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52906888103/job/163794725402) Node 25 成功，26 审计与工程检查通过、浏览器 542/544。原用例在隔离 Mac 默认 Headless Shell 单跑均通过。已在同树临时探针区分两个等待条件，无法断言远端精确延迟。

- S43 on publish 实际共享触发 link-host.ts 授权 epoch 更新。personal.html 的 verifyLink → linkLoad → presentLink 重建并关闭菜单。先打开管理再等真实心跳，观察刷新按钮 detached，原点击 5000ms 超时。现在先核旧管理节点移除及面板解锁，再照旧打开、点击、查验引用。管理与点击间再插入 1500ms 探针亦通过。
- P2.1 在保存异步完成前仍显示编辑器。私有探针延迟 brief/save 2400ms，原 2 秒检查失败时编辑器 1、阅读区 0，回执后焦点正确。改为同时监听真实 POST 成功响应，随后仍以原 2 秒检查焦点。相同延迟通过。无固定等待进入测试。
- 受影响 5 个 S43 模式及 P2.1 原生运行 6/6，延迟复验 2/2。原始失败、探针和运行证据由 PM 保留，独立复核、全套和新提交结果另在 #307 回填。回退仅反向应用对应测试改动，重验上述反例与全套，原时序风险随回退恢复。

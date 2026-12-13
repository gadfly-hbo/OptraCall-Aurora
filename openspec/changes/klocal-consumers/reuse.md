# 来源及采用

核对 reference/optracall 下 management-hub-semantic-reuse-assessment 和 management-hub-platform-reuse-assessment 的 evidence/source-inputs.json，实取 gadfly-hbo/OptraCall@418a8f8a2d6c627cd1984a4e87924b1349228bb2。下列 9 文件均按路径复算 SHA-256 与 Git blob，前者与原清单相符，逐文件结果见作者 prep/sources.json。

- RU05 metric-factory 的 methods/store.ts 和 library/store.ts、RU07 domain-reference-store.ts 仅参考请求指纹、原件校验与来源定位。复用本仓原权威和原 operation，不搬入旧业务 Store 或 JSON。
- FE13 StrategyWorkbench、StrategyGoalsPage，FE14 PersonalMaterialsPage、StudioPage、StrategyDiscussionSourceView 与 BE08 strategy-goals-store.ts 仅核对旧职责。目标归 G，策略归 Case，材料和影响归原业务位置，不恢复独立战略、Studio 执行或 Project。
- 本仓 material-usage、collaboration、准确版本和原任务路由已具备，沿用权限检查、快照和只读投影，不建第二个索引。无新依赖、无 SDK 接入或三仓绑定。

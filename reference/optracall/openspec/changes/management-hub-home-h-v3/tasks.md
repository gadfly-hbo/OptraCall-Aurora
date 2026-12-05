# H工作台 v3 目标清单

用户已批准H28建议及spec/demo迭代，生产改造另行安排。详细验收沿[spec](spec.md)的28个稳定ID。

| 目标 | 负责人及范围 | 状态 |
| --- | --- | --- |
| G01 固化决定 | root：spec/讨论稿修订3/功能清单修订3；W27+H28与其余96主条目区分 | DONE，见result与evidence |
| G02 工作台页面 | demo_case_views：仅views-home.js/home.css，固定轻量布局、所有首页操作及空态 | DONE，见result与evidence |
| G03 待处理同源 | execution_navigation_inventory：仅v3/w-inbox.js，共享集合/排序/行与原动作，准确空间 | DONE，共享集合与正常/异常浏览器验证通过 |
| G04 数据与接缝 | root：home-model、旧视图筛选适配、app助手/动态/演示场景、build与状态 | DONE，见result与evidence |
| G05 作者验证 | strategy_goal_inventory：H28行为/反例与明暗三宽；root：受影响W/旧业务回归、证据 | DONE，见result与evidence |
| G06 独立复核 | product_boundary_review，独立于全部实现作者；完整固定候选真实UI验证 | DONE，最终完整候选15/15独立通过 |
| G07 交付 | root：v1/v2保全、v3HTML/ZIP/README/截图、manifest/链接读回 | DONE，包与文档闭合检查见result |

## 职责与复用

- 本轮是用户授权的原型迭代；不接生产Pi/SDK，不改依赖或统一Agent接口，不新增Runtime。助手为同一管理入口的明确模拟，业务任务仍外发。
- 首页复用W05来源、筛选、排序与处理动作；创建复用C/T表单；目标/任务生命周期只采用原型既有映射，正式细节保持待讨论。
- 轻量首页、合理默认、明确源定位和未提交草稿减少重复输入。只有正式保存/外发/验收/发布沿其本身业务入口；浏览、提醒已读等不额外加确认。
- 推荐规则只演示聚合，不作为生产Agent业务裁判。任务已完成、业务反馈、目标达成、Case结束与知识发布仍各自记录。
- 先固定H28与反例，再实现原型；作者/独立浏览器结果限于模拟行为。不编造缺失的真实服务验证或TDD RED。真实发现保留修复前因果证据，夹具问题单列。

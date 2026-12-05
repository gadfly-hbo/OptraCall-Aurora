# 工作台H01–H08 spec 与 UI demo v3

2026-12-03。用户全部批准H28建议，本轮将其固化至[确认规格](spec.md)、[产品讨论稿修订3](../../../docs/OptraCall_产品讨论稿_v0.5.md)及[功能清单修订3](../../../docs/OptraCall_功能模块清单_v0.1.md)，交付[v3可交互HTML](../../../docs/prototypes/management-hub-v3/index.html)。W27继续有效，112主编号不变，其余96主条目待讨论。

## 交付

- [单文件Demo](../../../docs/prototypes/management-hub-v3/index.html)、[ZIP](../../../docs/prototypes/management-hub-v3/optracall-management-hub-v3.zip)、[体验说明](../../../docs/prototypes/management-hub-v3/README.md)。
- 首页突出本人待处理、四指标精确落地、W05同源前五摘要、可收起/隐藏的推荐、Case筛选/近期变化排序、可追溯动态、共用创建与同一管理助手。
- 无Case/无可见待办/无筛选结果/离线或局部读取失败分别展示，保留可读内容和恢复入口；Case全部结束仍可处理原任务。
- v1/v2全部原件保留，v3独立浏览器记录，不迁移旧版。生产源码、SDK/依赖、真实Pi/模型、云/MCP/GitHub/权限、数据库及部署均未改。

最终HTML SHA-256：`1dd0fde9c7c9e021cbf9b936452dd71fdf2dabdc03e26f853c711920e59009a9`。

## 验证范围

| 检查 | 范围与证据 |
| --- | --- |
| H28行为 | [19组作者检查](evidence/h-results.json)，需求并集精确覆盖28项；隔离合成反例与真实UI操作分别注明。 |
| 首页布局 | [72状态](evidence/h-layout-results.json)，1440/1024/390、浅深、首页/折叠/筛选/空态/错误/创建/助手/提醒/搜索。 |
| W回归 | [14组全局检查](evidence/w-results.json)，包括位置、关注、草稿、确认、搜索、提醒、主题和帮助。 |
| 原业务回归 | [桌面14条](evidence/regression-results.json)、[窄屏核心11条](evidence/narrow-regression-results.json)，两任务路径、说明书、外发/接收/验收、历史依据、桌面知识发布撤回等。 |
| 上轮关键反例 | [发布元数据2条](evidence/published-search-results.json)、[帮助追问1条](evidence/help-followup-results.json)，延续准确发布名称与指南主题/引用。 |
| 本轮修复反例 | [跨Case草稿](evidence/draft-context-results.json)、[定义/实绩错版](evidence/goal-observation-version-results.json)、[Case排序](evidence/case-order-results.json)。 |
| 独立非作者复核 | [完整候选报告](evidence/independent/review.md)，最终15/15 PASS；实际UI、截图、W/H边界和修复增量均以固定hash核定。 |
| 文档与文件 | [manifest](evidence/manifest.json)、[闭合检查](evidence/document-checks.json)：H28、W27、112主编号、相对链接、内嵌源/ZIP读回及v1/v2每文件hash。 |

## 修复与限制

本轮实际发现并修复三项：

1. 为推荐CaseA起草未提交任务后，再为CaseB准备，旧草稿曾把来源恢复为A。草稿键增加起始Case/项目；回A仍能恢复原内容，正式任务数不变。保留[draft-context RED](evidence/draft-context-red.json)。
2. 目标定义变为新版本/期间/单位，Case显式重关联后，旧实绩仍可能属于旧版本。首页已检查已知实绩版本/期间/单位，不匹配降级待核对；记录匹配新版实绩后恢复。未改G模块规则。保留[goal-observation RED](evidence/goal-observation-version-red.json)。
3. Case列表原先把提醒数量置于最近变化之前。修为“是否有需我处理事项”优先，再按最近业务变化；同时排除外空间动态。保留[case-order RED](evidence/case-order-red.json)。

早期夹具/定位器失败与上述真实问题分开，见[作者验证说明](evidence/author-verification-notes.md)和[集成说明](evidence/integration-notes.md)。独立运行记录0脚本异常/0第三方请求，另有本机favicon.ico 404单列。测试不证明真实模型规划、云认证、完整审计、生产无障碍或手机远程访问。Chromium的file协议受管理策略限制，本轮通过本机HTTP验收。

## 预览

- [桌面浅色首页](evidence/h-home-1440-light.png)
- [桌面深色首页](evidence/h-home-1440-dark.png)
- [窄屏深色首页](evidence/h-home-390-dark.png)
- [Case已结束但任务待处理](evidence/h-closed-with-pending-390-dark.png)
- [局部错误](evidence/h-local-error-390-dark.png)

本轮交付为已确认W/H决定的原型实现与限定工程验证；用户体验、后续各模块决定及生产实施分别继续。

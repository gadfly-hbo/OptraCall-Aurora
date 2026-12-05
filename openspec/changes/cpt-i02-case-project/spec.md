# CPT-I02-A · Case／Project 轻管理纵向切片

2026-12-05；[工单8](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/8)。基线 `e4bf57f0c5b43a22edef2f93e1a5f64598cd4b46`；分支 `codex/cpt-i02-case-project`；云端/root独占实施。用户已授权继续I02；冻结v13＋品牌视觉增量及CPT38/C46/P40/W27继续有效，无新产品决定。

本单是I02的首个纵向子切片：目录→名称最小创建→轻属性编辑→状态/结束→带原因重开→同源历史；SQLite、Host command、HTTP、React和真实浏览器贯通。决定/反馈/当前摘要、准确目标参考、项目节点/约定等为I02后续子切片，**不宣称完整I02**。Task/Brief/manual协作与SDK/云/市场不在本单，无业务seed。

| ID | 需求与可观察验收 |
| --- | --- |
| CP01 | Case/全部项目二级目录、当前空间计数/筛选结果区分、搜索、分别记忆状态/本人范围/排序/列表卡片；初始未结束/列表/最近业务变化。Case详情五页签，Project保持单页主次布局。读取失败保已读内容，不把未知数量归零；不存在与暂不可读分开。 |
| CP02 | 最少名称创建Case、Case内可选Project。owner沿I01默认，可显式清空；背景/预期/优先级或项目范围/交付/完整日期按需补充。重名不阻止、防重复提交；成功仅以真实持久回执为准，刷新/Host重启保持ID/编号/内容。 |
| CP03 | typed轻属性命令使用Host绑定actor/space和revision条件更新，重要字段前后值/actor/时间同事务事件。无变化不增revision/事件；冲突返回当前基准、保当前输入并允许明确比对后重试，无后写覆盖。任务/Brief/交接不追改。 |
| CP04 | Case推进/观察独立留痕。结束完成/终止、原因、actor/时间、当前轮次及未完工作快照保全；有未完工作可说明结束，不级联Task/Project/外部状态。重开原因必填、开新轮，保各轮结束/重开依据，不自动重开子项。 |
| CP05 | 提交事务内核父级与动作资格：关闭父Case阻新项目/项目核心编辑/项目恢复；关闭Project阻核心编辑及新工作。明确名称纠错与既有结束事实可处理；不以closed禁一切写。主Case固定、跨空间拒绝，无删除/归档/PATCH状态。 |
| CP06 | Case/Project历史读取同一eventId及发生时语境，保源事件/准确revision/逐轮依据；不维护第二套业务状态。已有Aurora v1/v2事务升级保workspace/业务根/旧事件/操作回执；未知/坏schema/侧文件失败保全。 |
| CP07 | 产品入口`/cases`及深链，静态资源白名单；GET无写副作用，JSON写要求准确Origin/Host、JSON media type、自定义同源头和有界body，actor由Host组装，不接受客户端身份。UI/API共用command，幂等键固定同一输入、unknown先查原操作；不盲重放。错误脱敏。 |
| CP08 | 冻结v13布局/交互＋Aurora蓝色/默认亮色，保亮/暗/跟随系统及设备持久偏好；1440/1024/390响应式、键盘/焦点/弹窗滚动、长文本/空态/加载/错误/冲突实跑。未实现能力不伪请求或成功，不把原型样例迁为正式数据。 |
| CP09 | 作者TDD/完整check/build/smoke/audit和浏览器真实路径；固定完整候选非作者独立功能/视觉矩阵。展示明确候选真实产品截图并取得用户确认后才开PR（含draft）；分支候选可先提交推送。实际head/main CI、合并与工单结案分别回填。 |

实际实现允许路径：src/server/client/shared、tests、scripts必要构建/浏览器检查、适用精确开发依赖/CI、docs、本目录。reference/provenance/v13只读；不访问Mac，不安装/修改Pi/Semantica或调用模型/云/市场。

UI前置实际浏览器回执与生产映射见[ui-mapping.md](ui-mapping.md)，须在UI代码前完成。具体浏览器运行方式、输入hash、截图和当前未覆盖范围保持真实记录。产品首页/W/H和未实现领域页面不在本单；根`/`继续404，不把Case入口冒充默认工作台。数据schema升级后旧代码不能直接回读；源码回退不回滚新增业务数据，不删库或用旧快照覆盖，I06一致备份/自动恢复仍未实现。

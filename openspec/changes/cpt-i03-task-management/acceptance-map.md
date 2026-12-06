# I03T 验收映射（作者，非独立结论）

逐行依据 T v6 已确认目标列；冻结 v13 及品牌增量未改。TC01–08见spec。当前实现代码统一在 task-management/task-api/task-forms/tasks 及 C/P 消费者；server Task测试、client Task测试和生产浏览器 `browser I03T` 为永久验证。其余30条生产浏览器保留并回归。下列“后续”是已有总计划责任，不是本单完成或新增规划；工程交付仍待固定候选复核、用户实物确认、PR与真实CI。

| T目标 | 当前实现/证据入口 | 后续/准确限制 |
| --- | --- | --- |
| T01-1 | TaskCenter四项真实Task根计数，查询浏览器核全空间4项/结果另计 | 外部状态由未来I04事实驱动 |
| T01-2 | metric清冲突条件；C/P count→准确case/project/status URL；列表/看板同rows | 提醒条/交付份未接线，不混计 |
| T01-3 | local-external双块、精确本地时间、失败指标“—暂不可得”及上次快照 | I04真实外部最后已知/时间 |
| T01-4 | 首次/查询空/读取失败区分；closed来源留旧Task可读并纠错 | WH需我处理未接线明确未知 |
| T02-1 | 两页签共TaskDirectory，无第二市场根 | 无交易/撮合/定价 |
| T02-2 | ready或旧外态线索进入同视图，未知交接标待核对 | I04真实交接记录消费者 |
| T02-3 | 市场空态明确不等于发布，无外发动作 | E真实发布/邀请/授权 |
| T02-4 | 以workspace命名独立all/market查询偏好；查询回归 | 单空间，非跨空间聚合 |
| T03-1 | eight typed/schema states，首次unfinished，collaborating仅聚合，逾期标记 | 不接旧JSON/非法旧状态兼容 |
| T03-2 | 正式draft与未提交稿分开，Brief无版本时如实显示 | I03B计算基本准备/真实版本 |
| T03-3 | 属性不能传status；GET/筛选不改revision/updatedAt | I04接收外部事实后才切外态 |
| T03-4 | terminate有理由/actor/时间/同ID；不删除 | 只限可信当前未交接draft/ready |
| T03-5 | 无“外部已停止”入口，未知交接禁止本地替代 | I04停止协议 |
| T03-6 | terminated有理由回draft；done准备关联后续稿，API核同Case/done | 后续用例done仅受控夹具，未冒称真实E验收；Brief参考后续I03B |
| T03-7 | newWork事务校验父Case和源/目标项目；closed/ended只带理由纠错 | E原要求内接收/交付/验收待I04 |
| T04-1 | 名称/编号/摘要/owner/Case/Project名局部搜索 | executor待I04，全文/历史检索归WH |
| T04-2 | 全部/我负责本地owner；需我处理显示未知且不造空 | WH真实W05明确Task关联 |
| T04-3 | 渐进来源/人员、状态组合；清除只改本设备视图 | 执行者真实过滤待I04 |
| T04-4 | recent/due/priority/name，缺日期后排；查询不改业务 | 未造外部业务活动 |
| T05-1 | 首次list；kanban同rows，页签各自记忆 | 浏览器相同TaskID断言 |
| T05-2 | 名称/编号/状态/priority/owner与executor/来源/完整日期/待处理层级 | executor与待处理无数据时明确未知/未指定 |
| T05-3 | 六分组显示真实八状态，无drag；新仓拒绝非法状态 | 无旧Task/JSON兼容授权 |
| T06-1 | name+明确Case即存；其余渐进；无模型前置 | Brief正文/模板在I03B |
| T06-2 | Project→Case→actor默认、显式空=null；creator另存 | 领域及真实UI清空owner回归 |
| T06-3 | full date不继承；逾期仅标记 | 无外部承诺改写 |
| T06-4 | 独立ID/空间编号/重名非阻断/started与持久op防重 | E多轮仍用同主体 |
| T06-5 | 普通draft保文本/准确refs；新版决定/归属/约定变更明示不换版 | UNKNOWN原载荷冻结；不恢复外发确认 |
| T06-6 | followupOf同Case/done验证，默认name、其余不复制 | 原交接/交付/验收/完成保留；Brief选择参考归I03B |
| T07-1 | 中心无首Case fallback；明确筛选/选择；ownerEdited不覆稿，准确refs核对 | 真实浏览器决定→draft/reader/返回 |
| T07-2 | 无Case可留稿或复用轻建Case表单，返回完整Task稿 | 不自动建杂项Case |
| T07-3 | 固定主Case；Task/Project同organize command，核可信未交接/同Case/父状态 | I04启用写入前必须替换实际handoff/attempt/delivery痕迹查询 |
| T07-4 | parent/project ready/missing/unavailable；保原ID与Task内容，不误称直属 | 真实Task父/来源分区由DTO分别表达 |
| T08-1 | update只typed轻属性，组织另入口，无任意state/executor修改 | HTTP反例与CAS原值/新值 |
| T08-2 | normal默认及high/normal/low，只本地排序 | 不改交接 |
| T08-3 | owner/executor/creator分开，属性不改派 | I04真实executor |
| T08-4 | task_events不可变、同事务/回执、前后值/理由/actor/时间 | 不追改未来B/E快照 |
| T08-5 | purpose纯轻标签，无类型工作流/Runtime | 无新SDK/模型 |
| T09-1 | brief/dispatch/delivery三页签、独立记忆；属性易达 | 当前正文/外发/交付如实未接线 |
| T09-2 | 全部Task按项；无真实进展/交付不造条/份或假0 | I04/WH接通后提供真实单位 |
| T09-3 | 主体/当前来源/创建准确ref各自可读，来源变版/撤回警告 | A统一Pi后续接线；当前助手准确禁用 |
| T10-1 | 完整Task过程、同eventId投影C/P，组织同时明确目标归入事件 | B/E/Home后续消费者；不另造过程账本 |
| T10-2 | 当前事件精确保存时间/actor/发生时项目；准确reader不换latest | 外部发生/接收/确认时间在I04分别接入 |
| T10-3 | TaskID与operationID分离，原回执查询先于原载荷安全重试 | Briefversion/handoff/delivery后续各自身份 |
| T10-4 | root/task事件合并，完整源、50分页/去重、按root revision新到旧；原归属不搬 | 同毫秒57事件因果RED→GREEN；不受C/P/Home显示上限截源 |

职责/复用：Host拥有SQLite事务/CAS/actor/安全HTTP与资源，Task模块经受限port只改自己的根与来源事件表；不存在Pi推理流程或重复Runtime。新UI复用现有Dialog、transport、ManagementForm和准确reader原语，未搬旧App/Store/嵌套JSON。BE06固定旧源仅参考并已核Gitblob/hash，不称直接迁入。没有新增普通操作逐步确认、真实SDK调用、权限/成本/设备动作。

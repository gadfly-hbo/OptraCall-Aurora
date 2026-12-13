# #80 本地消费者逐项责任

以 [现行台账](../../../docs/v0.1.0-coverage.json) 同 ID 的完整原文与 CA 覆盖共同判定。本表仅列本包接手时 KLOCAL 或 G 仍有责任的条目。依据栏指 tests/server、tests/browser 同名测试或对应源模块，以及[结果索引](result.md)。保留已有历史判定，退役部分不作为新功能通过。末列列出仍待独立验收的包。

| 原项 | 有效范围及本地结论 | 依据 | 仍待 |
| --- | --- | --- | --- |
| W04-3 | 当前空间本地优先，准确命中 | workspace-hub、case-materials、goal-management | CLOUDMCP |
| C12-1 | 反馈保留操作者、事实时间和所选准确来源 | workspace-hub、case-materials、goal-management | 无 |
| B05-1 | 临时说明与准确来源独立，附件沿原入口 | brief-materials-http、material-references RF03/05/07/09 | 无 |
| B05-2 | 可空、自选、共同约定可移除 | brief-materials-http、material-references RF03/05/07/09 | 无 |
| B05-3 | 本地当前优先且可明确选旧版，云端可读范围待核 | brief-materials-http、material-references RF03/05/07/09 | CLOUDK |
| B05-4 | 稿内换版，保存后仅新说明书采用 | brief-materials-http、material-references RF03/05/07/09 | 无 |
| B05-5 | 创建和编辑同选择器，原占位保留 | brief-materials-http、material-references RF03/05/07/09 | 无 |
| B05-6 | 原身份重试，停用不抹除，云端撤回待核 | brief-materials-http、material-references RF03/05/07/09 | CLOUDK |
| B05-7 | 本地变化不改原交接，助手提示冲突待核 | brief-materials-http、material-references RF03/05/07/09 | PIA |
| B07-1 | 版本目录不限最近两版 | material-versions、material-references | CLOUDK |
| B07-2 | 准确旧版与原稿返回 | material-versions、material-references | CLOUDK |
| B07-3 | 绑定不发布、不视为提供 | material-versions、material-references | CLOUDK |
| S01-6 | 空、错误和只读分态，独立战略目录退役 | case-strategies、goal-management | 无 |
| S03-1 | 按指定 Case 策略内容版阅读 | case-strategies、material-case-sources | 无 |
| S03-2 | 归属与正文版本分开，旧采用和云提供面板退役 | case-strategies、material-case-sources | 无 |
| S03-3 | 唯一正文归 Case，知识不能接管 | case-strategies、material-case-sources | 无 |
| S03-4 | 原记录和操作者随版，缺项不回填 | case-strategies、material-case-sources | 无 |
| S03-5 | 不自动发布，旧战略发布入口退役 | case-strategies、material-case-sources | 无 |
| S03-6 | 准确材料失读仍保留身份 | case-strategies、material-case-sources | 无 |
| S05-1 | 同 Case 子 ID 增版，独立接收稿退役 | case-strategies、material-versions、material-usage | 无 |
| S05-2 | 正式内容变更追加，停用留痕 | case-strategies、material-versions、material-usage | 无 |
| S05-4 | 按准确选材列影响，不自动换版或外发 | case-strategies、material-versions、material-usage | 无 |
| S05-5 | 校验所属 Case 和子修订，拒绝过期写 | case-strategies、material-versions、material-usage | 无 |
| S06-1 | 同 Case 主目标锁定义版，独立战略到目标关系退役 | case-strategies CS05、goal-management GG09、material-references G07-1 | 无 |
| S06-2 | Case 内策略与材料分别取源 | case-strategies CS05、goal-management GG09、material-references G07-1 | 无 |
| S06-3 | 按定义版和状态下钻，主关系内任务去重 | case-strategies CS05、goal-management GG09、material-references G07-1 | 无 |
| S06-4 | 调整回原 Case，不批量改关联 | case-strategies CS05、goal-management GG09、material-references G07-1 | 无 |
| S06-5 | Case 下可准备任务，策略组织不默认提供正文 | case-strategies CS05、goal-management GG09、material-references G07-1 | 无 |
| S06-6 | 任务和实绩分列，不推达成率 | case-strategies CS05、goal-management GG09、material-references G07-1 | 无 |
| G01-3 | 卡片分列定义、实绩及未结束主目标数 | workspace-hub、case-materials、goal-management | 无 |
| G02-7 | 保留定义版与原表单，真实助手未接入 | workspace-hub、case-materials、goal-management | PIA |
| G06-4 | 退役独立战略，来源换版不换绑或结束目标 | workspace-hub、case-materials、goal-management | 无 |
| G07-1 | 主目标与当前补充资料按定义版和状态合并，重叠只计一个 Case | goal-management GG09、case-materials、material-references G07-1/RF08 | 无 |
| G07-2 | Case 和工作台到原定义及其事实，旧版不套新值 | goal-management GG09、case-materials、material-references G07-1/RF08 | 无 |
| G07-3 | 回原 Case 调整，结束保护 | goal-management GG09、case-materials、material-references G07-1/RF08 | 无 |
| G07-4 | 原位置反查，失读不报零，交接不改版 | goal-management GG09、case-materials、material-references G07-1/RF08 | 无 |
| G07-6 | 准确定义或实绩准备原任务稿，可独立保存，交接须明确选材 | goal-management GG09、case-materials、material-references G07-1/RF08 | 无 |
| K01-1 | 本地对象、资料、草稿与知识分开 | knowledge、knowledge-management-directory、knowledge-sources | CLOUDK、SEM |
| K01-2 | 本地确认和未连接状态分开 | knowledge、knowledge-management-directory、knowledge-sources | CLOUDK、SEM |
| K01-3 | 名称、分类、负责人、版本和条件可核 | knowledge、knowledge-management-directory、knowledge-sources | CLOUDK、SEM |
| K01-4 | 默认未归档，区分总量和筛选 | knowledge、knowledge-management-directory、knowledge-sources | CLOUDK、SEM |
| K01-5 | 无云无助手可接收、阅读、修订 | knowledge、knowledge-management-directory、knowledge-sources | CLOUDMCP |
| K01-6 | 空、失败、权限、缺件与窄屏分态 | knowledge、knowledge-management-directory、knowledge-sources | CLOUDK、SEM |
| K01-7 | 保留轻量声明，派生候选另核 | knowledge、knowledge-management-directory、knowledge-sources | KC5、SEM |
| K02-1 | 七类与未分类 | knowledge-management、knowledge-management-directory | CLOUDK |
| K02-2 | 业务标签与适用条件不扩权 | knowledge-management、knowledge-management-directory | CLOUDK |
| K02-3 | 组合筛选按空间记忆、可清空 | knowledge-management、knowledge-management-directory | CLOUDK |
| K02-4 | 本地操作待核与云操作分开 | knowledge-management、knowledge-management-directory | CLOUDK |
| K02-5 | 战略分类不创建战略 | knowledge-management、knowledge-management-directory | CLOUDK |
| K03-3 | 本地当前与历史分开查询 | knowledge-management、workspace-hub | CLOUDMCP、SEM |
| K03-4 | 结果有准确版与命中依据 | knowledge-management、workspace-hub | CLOUDMCP、SEM |
| K03-6 | 保留各自版本和依据，语义冲突未核 | knowledge-management、workspace-hub | CLOUDMCP、SEM |
| K03-7 | 关键词与未接入语义分开，失败非零 | knowledge-management、workspace-hub | CLOUDMCP、SEM |
| K04-1 | 本地名称和正文轻接收 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K04-2 | 文本或原件分开接收 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K04-3 | 原件、摘要、节选和文件描述分清 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K04-4 | 选择已接收的准确交付，不连坐未选坏件 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K04-5 | 原业务事实只准备稿，另行确认 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K04-6 | 外部依据与接收操作人时间分开 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K04-7 | 轻量声明随版保留，结构化激活待核 | knowledge、knowledge-sources、knowledge-business-materials、material-references | KC5 |
| K04-9 | 按对象保稿与丢弃，重名不自动合并 | knowledge、knowledge-sources、knowledge-business-materials、material-references | PIA |
| K05-1 | 当前与准确旧版分开，失败不替代 | knowledge-sources、knowledge-management、material-references | 无 |
| K05-2 | 随版锁正文元数据与来源 | knowledge-sources、knowledge-management、material-references | 无 |
| K05-3 | 只下载当前可读且已保全范围 | knowledge-sources、knowledge-management、material-references | 无 |
| K05-4 | 逐来源核资格、范围和权限 | knowledge-sources、knowledge-management、material-references | 无 |
| K05-5 | 失效不删已确认正文 | knowledge-sources、knowledge-management、material-references | 无 |
| K05-6 | 明确复制导出准确快照，无自动授权 | knowledge-sources、knowledge-management、material-references | 无 |
| K06-1 | 正式内容和来源修改形成不可变新版 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K06-2 | 同内容不造版，同请求回读 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K06-3 | 基于旧版准备，提交形成新版本 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K06-4 | 管理说明独立，正式修订有原因 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K06-5 | 独立战略退役，Case 策略不能在知识端修订 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K06-6 | 按准确指纹查保存位置与受权交接，未选不计，重开可查 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K06-7 | 冲突保稿，丢回执核原操作，未知不重放 | knowledge、knowledge-management、material-usage、material-references | 无 |
| K07-1 | 原版本和操作历史本地分页 | knowledge-management、workspace-knowledge-activity | CLOUDK、SEM |
| K07-2 | 按两准确版比较正式字段和原文 | knowledge-management、workspace-knowledge-activity | CLOUDK、SEM |
| K07-3 | 本地操作、来源与哈希沿原记录 | knowledge-management、workspace-knowledge-activity | CLOUDK、SEM |
| K07-4 | 业务条件和停用不撤权 | knowledge-management、workspace-knowledge-activity | CLOUDK、SEM |
| K07-5 | 活动回原记录，失读保留 | knowledge-management、workspace-knowledge-activity | CLOUDK、SEM |
| K07-6 | 归档、恢复和停用分离，无硬删 | knowledge-management、workspace-knowledge-activity | CLOUDK、SEM |
| DM02 | 同空间限定，云访问另核 | storage、knowledge-migration、goal-management-migration、case-strategies | CLOUDMCP |
| SB02 | 单库 Host 写，追加不可变快照 | storage、knowledge-migration、goal-management-migration、case-strategies | 无 |
| SB11 | 领域独立终止、停用、归档，无统一硬删 | storage、knowledge-migration、goal-management-migration、case-strategies | 无 |
| KC09 | 条目身份与独立指纹 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| KC10 | 正文摘要范围与摘要值定位 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| KC11 | 七类、未知分类及映射保留 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| KC12 | 可选正式字段和外部维护人分开 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| KC13 | 有效日期精度与时区保留 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| KC14 | 稳定来源标识、表示与原件范围 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| KC15 | 声明不授权，模型与云再提供资格另核 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | CLOUDK、PIA |
| KC16 | 外部确认与本地接收分开 | knowledge-delivery-contract、knowledge-package-reader、knowledge-reception | 无 |
| R04 | 目标实绩与判断保留，不做专业产出 | goal-management、knowledge-reception、case-materials | 无 |
| R10 | 旧 Studio 执行退役，本地知识确认保留，发布与语义另核 | goal-management、knowledge-reception、case-materials | CLOUDK、SEM |
| R13 | 本地决定反馈成果保留，助手待采纳写入另核 | goal-management、knowledge-reception、case-materials | PIA |
| RU05 | 请求指纹、无变化与冲突 | reuse.md、原清单与复算 | 无 |
| RU07 | 准确来源登记和读取 | reuse.md、原清单与复算 | 无 |
| FE13 | 仅参考目标职责，旧战略工作台退役 | reuse.md、原清单与复算 | 无 |
| FE14 | 材料和来源只读，不搬 Studio | reuse.md、原清单与复算 | 无 |
| BE08 | 版本 CAS 沿本仓，不搬旧测算和账本 | reuse.md、原清单与复算 | 无 |
| CA03 | 空间内一个可选主 G，额外材料不改主关系 | case-strategies、goal-management、case-materials、material-references、acceptance、self | 无 |
| CA08 | 其他 Case 引用同一 Task，不复制状态或交付 | case-strategies、goal-management、case-materials、material-references、acceptance、self | 无 |
| CA13 | 原交付、验收、完成、结束分列，额外引用不复制成果 | case-strategies、goal-management、case-materials、material-references、acceptance、self | 无 |
| CA20 | 主目标任务按 ID 去重，仅参考不计进度，准确实绩不推达成 | case-strategies、goal-management、case-materials、material-references、acceptance、self | 无 |

# G48 / CA 验收索引与初始工作矩阵

当前逐行结论已由非作者独立建立：[48G／24CA／12GG及职责矩阵](evidence/independent-current/product-scope-matrix-08.md)。候选08本域产品源/功能/UI范围APPROVE；工程CI因测试诊断ReferenceError仍FAIL，下一固定head/PR/main与结案待执行。REFS/PIA/WH责任不注销，不称完整G48或阶段完成。

以下保留最初在研工作矩阵的历史身份，旧“在研／待验证”不是当前逐行结论；每条原验收沿原文，历史FAIL/UNKNOWN不改写。

| 原ID | 验收主题 | 当前代码/入口 | 本包状态及剩余责任 |
| --- | --- | --- | --- |
| G01-1 | 目标只支持数值吗？ | goals.tsx / goal-management.ts：目录/准确摘要 | 在研，待本包完整实跑/实物/冷复核 |
| G01-2 | 进度怎样表达才不会误导？ | goals.tsx / goal-management.ts：目录/准确摘要 | 在研，待本包完整实跑/实物/冷复核 |
| G01-3 | 卡片显示哪些信息？ | goals.tsx / goal-management.ts：目录/准确摘要 | 在研，待本包完整实跑/实物/冷复核 |
| G01-4 | 目录怎样查找与收起旧目标？ | goals.tsx / goal-management.ts：目录/准确摘要 | 在研，待本包完整实跑/实物/冷复核 |
| G01-5 | “当前目标”与“当前实绩”分别是什么？ | goals.tsx / goal-management.ts：目录/准确摘要 | 在研，待本包完整实跑/实物/冷复核 |
| G01-6 | 空、失败、不可访问和窄屏怎么办？ | goals.tsx / goal-management.ts：目录/准确摘要 | 在研，待本包完整实跑/实物/冷复核 |
| G02-1 | 最少填什么？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G02-2 | 期间、范围和负责人要多重？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G02-3 | 怎样记录外部确认和来源？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G02-4 | 接收什么形式？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G02-5 | 首次接收需要哪些动作和前置条件？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G02-6 | 取消和未定稿怎样保留？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G02-7 | Pi在目标接收里做什么？ | goal-definition-editor.tsx / goals.confirm / KnowledgeSourcesField | 在研，待本包完整实跑/实物/冷复核；PIA消费者责任继续 |
| G03-1 | 什么是修订，什么时候新建目标？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G03-2 | 哪些改动形成定义新版？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G03-3 | 是否再设置“采用版”？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G03-4 | 修订后旧实绩怎样处理？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G03-5 | 修改说明、无变化和重复接收怎么处理？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G03-6 | 旧版和比较要保留什么？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G03-7 | 旧表单、冲突、失败和未知怎样共用处理？ | goals.ts / goal-definition-editor.tsx / goal-definition-drafts.ts / gcore-recovery.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-1 | 实绩对照哪一版？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-2 | 定量和定性实绩分别记录什么？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-3 | 事实时间和记录时间怎样分开？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-4 | 来源、口径和成熟度如何表达？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-5 | 外部Task成果能自动成为实绩吗？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-6 | 默认哪份记录成为当前摘要？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-7 | 能否人工指定当前摘要？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-8 | 实绩填错、重复或需撤销怎么办？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G04-9 | 记录实绩会改变什么业务状态？ | goal-management.ts / goal-management-form.tsx / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核 |
| G05-1 | 历史分几类，是否要新工作台？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G05-2 | 从历史进入要读哪份内容？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G05-3 | 没有新数值也能跟进或记录判断吗？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G05-4 | 目标什么时候结束，如何表述结果？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G05-5 | 结束后还能补录、更正或恢复吗？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G05-6 | 归档、恢复显示和删除怎样区分？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G05-7 | 工作台和提醒从哪里取记录？ | goal-management.ts / goal-records.tsx | 在研，待本包完整实跑/实物/冷复核；WH消费者责任继续 |
| G06-1 | 一项目标怎样关联战略？ | CA03/04覆盖独立战略，Case-S同源；禁止自动知识化/授权 | 独立战略由CA03/04退役，不恢复；适用关系/来源边界仍核实，不将原48删行；REFS消费者责任继续 |
| G06-2 | 关系属于目标哪一版？ | CA03/04覆盖独立战略，Case-S同源；禁止自动知识化/授权 | 独立战略由CA03/04退役，不恢复；适用关系/来源边界仍核实，不将原48删行；REFS消费者责任继续 |
| G06-3 | 只有战略ID的旧目标怎么办？ | CA03/04覆盖独立战略，Case-S同源；禁止自动知识化/授权 | 独立战略由CA03/04退役，不恢复；适用关系/来源边界仍核实，不将原48删行；REFS消费者责任继续 |
| G06-4 | 战略换版、停用、归档或期间不同会怎样？ | CA03/04覆盖独立战略，Case-S同源；禁止自动知识化/授权 | 独立战略由CA03/04退役，不恢复；适用关系/来源边界仍核实，不将原48删行；REFS消费者责任继续 |
| G06-5 | 关联是否意味着自动入知识库或对外授权？ | CA03/04覆盖独立战略，Case-S同源；禁止自动知识化/授权 | 独立战略由CA03/04退役，不恢复；适用关系/来源边界仍核实，不将原48删行；REFS消费者责任继续 |
| G07-1 | 哪些Case算关联，数字怎么数？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |
| G07-2 | Case/Home/S跳入目标时看什么？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |
| G07-3 | 从哪里改Case关联？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |
| G07-4 | 目标修订对已有工作怎么提示？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |
| G07-5 | 能沿目标准备新Case吗？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |
| G07-6 | 目标设计、分析或复盘怎样外发？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |
| G07-7 | 关联概览是否计算贡献或达成率？ | case-strategies.ts / goals.tsx / forms.tsx / 原Case主G command | 在研，待本包完整实跑/实物/冷复核；REFS消费者责任继续 |

| 增量/专项 | 预期与本包边界 | 当前状态 |
| --- | --- | --- |
| CA01/03/04 | Case/Goal独立、Case内S、Task可无Case，不恢复P/独立战略 | 原已交付关系回归+本包新Goal待实物 |
| CA17/20 | 准确来源、主关系和正文参考分开、Task去重、完成不算目标达成 | 本域读写在研；跨域材料REFS继续 |
| CA22/23 / 品牌 | 三主题、1440/1024/390、键盘/焦点、持续做出更好的决策 | 待最终候选真实产品截图/操作矩阵 |
| GG10 | 同单库command/可靠operation/CAS/原子性/未知/取消、源IO不占SQL事务 | 定向故障/HTTP已运行，最终正常双Node+浏览器待完成 |
| GG12 | populated原21：73表DDL/211行/25文件、旧FP/回执、备份故障重试 | 原迁移黄金样本及永久测试，完整候选待复核 |
| 四原则/SDK | 普通管理不要求模型；无新Runtime/专业执行/SDK改造或升级 | 待最终调用链冷复核，不启用Pi/Semantica |

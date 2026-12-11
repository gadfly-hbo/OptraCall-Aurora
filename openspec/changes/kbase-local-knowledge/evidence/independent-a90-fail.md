# KBASE a90完整候选独立冷复核（旧候选）

固定候选：`a90a53423593347f6c0cd1bd166889b077578607`；基线：`10c2f96e038eee4ce06ec6c5ed284fa501d13a0c`。非作者复核者：`/root/kbase_cold_review`。源码/规格/冻结/依赖只读；从git archive建立隔离tree，临时产物仅在本目录；没有访问Mac、真实业务数据、模型、云、GitHub写入。

**结论：FAIL。** a90有三项已向作者回报并由作者接受的P2范围内缺口：分类关键词未检索；同名接收无提示；仅说明no-op失ACK经全局恢复删除说明稿。259项核心通过并不抵消这些实跑发现。修复候选必须重审，不能沿用本结论为PASS。用户明确候选截图确认、实际head/PR/mainCI及交付均不由本复核替代。

## 验收依据与独立预期

已读AGENTS、工程规范全文、本包spec/tasks/result/reuse/browser-reading、正式Issue54持久正文、K80/KC48正式原规格、UI基准/品牌增量、产品/计划/来源/规则继承及工程骨架。先以这些来源导出下表，再读实现和作者测试。

| 条目 | 独立预期与真实入口 | 独立证据 | a90结论 |
|---|---|---|---|
| KB01 | workspace稳定，独立知识；17只增三表及索引/触发器；16原61表DDL/行/文件/准确回执不改；DDL中断回滚/备份可验证；旧服务恢复升级前快照 | core.log知识迁移2项、root/storage全回归；自写rollback.mjs/log实际10c旧服务恢复，17降级拒绝且bytes不变 | PASS |
| KB02 | 名称+正文一次v1；七分类+未分类；可选范围/外部声明/语义；可信actor/time；重名只提示不合并 | core.log、browser-probe.json、fail-duplicate-no-warning.png；两项同名正确独立ID但接收前后无提示 | FAIL |
| KB03 | MD/TXT严格UTF8；字节/哈希/representation保全；PDF/Office不称解析全文；正文独立；提交前真实可读；后来失读不改旧回执 | core.log真实HTTP原件/owner/缺失；browser-suite及独立源码审查；content-*保持基线同字节 | PASS |
| KB04 | 唯一统一服务，新版原因/全部正式metadata不可变；完整no-op不动revision/time；准确基准CAS，IO外置、事务内重核；历史引用不升级 | core.log知识机制/事务故障；extra-probe.log 52条目分页、23版历史20+3/从v1新稿/旧正文与no-op metadata完全不变 | PASS |
| KB05 | 唯一root_operations，scope+actor+原键+digest绑定；严格JSON/同源/字段/路径/载荷；COMMIT未知隔离；原回执可查、不盲重放；恢复保全全部稿输入 | core.log、browser-probe.json：no-op丢ACK后pendingRaw包含说明，核对后afterRecoveryRaw={}，重开reason空 | FAIL |
| KB06 | RFC8785有限数/Unicode/UTF16排序/严格JSON域，不调用toJSON；本地内容指纹、请求digest及未来外部身份分开 | core.log canonical-json两组公开/非法向量；源码逐行检查，reuse-checks.json核旧canonical与严格JSON同字节迁移 | PASS |
| KB07 | 本地真实目录总数/筛选/分页/排序；名称摘要标签分类+按需正文；准确当前/历史/缺版/权限状态；安全Markdown/下载与未连接状态真实 | probe.log：category=业务规则的2项，q=业务规则 matched=0；extra-probe分页；browser-suite及源码读链 | FAIL |
| KB08 | 04目录/740表单/650reader；三主题和1440/1024/390；焦点Tab/Esc/返回；普通稿与原键pending分开；存储失败零POST/另窗不删/UNKNOWN可恢复 | 旧候选browser-probe截图实际看图；仅说明UNKNOWN恢复丢稿；全站浏览器与冻结对照补充见后 | FAIL |

## 全部128来源条目逐项范围矩阵

下表PASS仅指明确列出的本包本地切片，并非全K80/KC48完成；后续责任仍有效。NOT_RUN表示完整条目不在本包实施范围，或跨域/云/语义消费者尚未实现。任何云、市场、三仓、Pi、Semantica、Mac、真实专业质量均没有以合成PASS代替。

| 来源ID | 本包预期/检查范围与未完成责任 | 状态 |
|---|---|---|
| K01-1 | KB01独立身份与边界 | PASS |
| K01-2 | KB07仅本地/云/图未接入分态 | PASS |
| K01-3 | KB07五列真实目录 | PASS |
| K01-4 | KB07真实总数/筛选数/正式变化排序 | PASS |
| K01-5 | KB01/02本地无Task模型前置 | PASS |
| K01-6 | KB07/08状态及窄屏 | PASS |
| K01-7 | KB02可选声明、不启用图 | PASS |
| K02-1 | KB02七分类及未分类 | PASS |
| K02-2 | KB02可选标签/范围 | PASS |
| K02-3 | KB07组合筛选/URL；完整个人记忆后续 | PASS |
| K02-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K02-5 | KB01分类不造业务对象 | PASS |
| K03-1 | KB07关键词及按需正文；分类关键词遗漏 | FAIL |
| K03-2 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K03-3 | KB07默认本地当前；云未接入 | PASS |
| K03-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K03-5 | KB05可信本地workspace能力；云检索不在本包 | PASS |
| K03-6 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K03-7 | KB07真实分页、关键词失败；语义未接入 | PASS |
| K04-1 | KB02仅名称/正文必填 | PASS |
| K04-2 | KB03文本/MD/TXT/原件；已有准确来源picker后续 | PASS |
| K04-3 | KB03真实bytes/hash与正文分离 | PASS |
| K04-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K04-5 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K04-6 | KB02可信本地actor/time与外部声明分开 | PASS |
| K04-7 | KB02可选轻声明、不执行 | PASS |
| K04-8 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K04-9 | KB08保稿/隔离；重名缺提示、全局no-op恢复丢说明 | FAIL |
| K05-1 | KB07准确版本/缺版不fallback | PASS |
| K05-2 | KB01完整metadata随版 | PASS |
| K05-3 | KB03正文和原件独立 | PASS |
| K05-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K05-5 | KB03原件后来失读保确认正文 | PASS |
| K05-6 | KB07复制准确正文/字节下载；完整导出后续 | PASS |
| K06-1 | KB04正式字段新版/历史不可变 | PASS |
| K06-2 | KB04服务统一no-op/原键幂等 | PASS |
| K06-3 | KB04历史准确基准备稿再新确认 | PASS |
| K06-4 | KB04变化原因/no-op不造版；管理备注后续 | PASS |
| K06-5 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K06-6 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K06-7 | KB04/05事务/基准/UNKNOWN；全局恢复丢说明 | FAIL |
| K07-1 | KB07真实本地版本历史；云历史未接入 | PASS |
| K07-2 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K07-3 | KB03准确hash/操作/原件；外部核真未承诺 | PASS |
| K07-4 | KB02有效期/条件随版；停用后续 | PASS |
| K07-5 | KB07版本历史真实分页；WH投影后续 | PASS |
| K07-6 | KB01确认版/关联不可删除；归档停用后续 | PASS |
| K08-1 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-2 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-3 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-5 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-6 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-7 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-8 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K08-9 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-1 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-2 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-3 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-5 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-6 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-7 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K09-8 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-1 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-2 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-3 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-5 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-6 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-7 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K10-8 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-1 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-2 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-3 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-4 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-5 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-6 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-7 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| K11-8 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC01 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC02 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC03 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC04 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC05 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC06 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC07 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC08 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC09 | KB02轻接收不强制包metadata | PASS |
| KC10 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC11 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC12 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC13 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC14 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC15 | KB03本地读取与云/模型提供权分开 | PASS |
| KC16 | KB02外部声明与本地接收分开 | PASS |
| KC17 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC18 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC19 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC20 | KB02结构/公式/代码仅文本声明、不执行 | PASS |
| KC21 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC22 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC23 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC24 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC25 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC26 | KB01安全整数本地版本；外部跳号合同后续 | PASS |
| KC27 | KB06真实JCS/bytes SHA；本地namespace与未来外部指纹分开 | PASS |
| KC28 | KB04正式metadata变化造版/no-op | PASS |
| KC29 | KB04同原键异请求冲突/历史不覆盖；外部同版映射后续 | PASS |
| KC30 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC31 | KB02严格字段/未知语义只保声明、不启用 | PASS |
| KC32 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC33 | KB02一次明确接收v1；包批量后续 | PASS |
| KC34 | KB03/04冻结稿/所选原件预检/提交重核 | PASS |
| KC35 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC36 | KB04准确本地基准备修订；外部映射后续 | PASS |
| KC37 | KB04准确CAS/权利重核 | PASS |
| KC38 | KB03/04文件IO在事务外、单知识整体原子保存 | PASS |
| KC39 | KB05唯一root_operations/稳定请求身份 | PASS |
| KC40 | KB05原键查询/UNKNOWN不推断失败；恢复保稿缺口 | FAIL |
| KC41 | KB02/03原件保存/知识确认/语义未启用分态 | PASS |
| KC42 | KB01/05可信本地回执actor/time/准确版；包外部映射后续 | PASS |
| KC43 | KB05可信Host composition和同源command，不增RBAC | PASS |
| KC44 | KB03hash不冒充核真/质量/许可，云和语义未接入 | PASS |
| KC45 | KB08取消保稿与原文件意图/不删除确认史 | PASS |
| KC46 | KB01升级前可验证一致备份及隔离恢复；完整新数据备份产品后续 | PASS |
| KC47 | KLOCAL/REFS/WH/KC1–4/SEM/PIA/CLOUDK/CLOUDMCP/OLOCAL各原责任；本包未扩大权威或承诺完成 | NOT_RUN |
| KC48 | KB02本地轻接收；KC1–4包格式/映射/批量后续 | PASS |

## 全61路径与来源/边界

逐路径字节与SHA256见[paths.json](paths.json)及[paths.sha256](paths.sha256)。均以固定commit读取，非作者后续WIP。完整范围：11个治理/规格/计划与smoke文件；23个client/server/shared生产叶及接缝；27个测试/合成fixture路径（含863行schema16 SQL及两份payload）；统计以paths.json实际61路径为准。每路径源码/差异/fixture表行均纳入检查，未只审最后改动。

- `docs/engineering-workflow.md`、所有reference冻结/原747、SDK/精确依赖锁/.github CI基线零差异；规范SHA256 `d4ee757003bd9d0f84fb3a831b49c2c5591e29e2084285ddc9ca8322ac06e8f9`。coverage的sources/requirements/alignment根对象完全相等，仅KBASE package改partial/证据；没有关闭KLOCAL/KC/REFS等。
- I06F字节、下载、原件身份/owner治理与reliable-operations、Markdown/Dialog、自办稿参考全部基线同字节，见reuse-checks.json；严格JSON原server叶同字节迁到shared，server保持re-export。
- 新知识表/命令只写本域，RootCommands组合唯一root_operations；HTTP不接外部actor，可信Host composition沿现有本地workspace管理资格，不新增RBAC。原件权限仍独立按content actor核对，知识来源文字不变授权。
- 知识正式内容不运行语义/脚本、也不替业务核真；无平行Runtime/模型/固定推理流程。Host治理存储/权限/CAS/取消，现成能力能复用即复用；普通接收仅名称与正文，机器ID均自动产生。四原则边界通过，所见三项产品缺口须修。
- 原16fixture源05df与main10c的src全零差异。合成SQL严格匹配61表与准确旧验收/原件；旧fixture未回写。新版本只作添加，不承诺代码回退可携新版数据；独立恢复只针对升级前快照，不覆盖运行工作。

## 独立命令与结果

全部使用Node26.14.0绝对路径、GOMAXPROCS=2、UV_THREADPOOL_SIZE=1、NODE_OPTIONS=--v8-pool-size=1；临时目录TMPDIR指向本目录tmp。核心/浏览器由现成aurora-subreaper仅回收自己的子进程。

| 检查 | 实际命令（隔离tree cwd） | 结果 |
|---|---|---|
| 核心 | node --test --test-concurrency=1 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs | core.log，259/259，fail/cancel/skip=0 |
| 类型 | node node_modules/typescript/bin/tsc --noEmit | typecheck.log，exit0 |
| 导入 | node scripts/check-boundaries.mjs | boundaries.log，exit0 |
| 构建 | node scripts/build.mjs，隔离GIT_DIR/GIT_WORK_TREE固定a90 | build.log，exit0，四产物SHA与作者a90一致 |
| smoke | node scripts/smoke.mjs | smoke.log，exit0 |
| 独立HTTP | node ../probe.mjs | probe.log，分类漏检实际重现，未使用作者测试期望 |
| 独立分页与旧基准 | node ../extra-probe.mjs | extra-probe.log，52条目录50+2、23版历史20+3，PASS |
| 独立恢复 | node ../rollback.mjs | rollback.log，旧10c服务恢复16原准确回执/原件，PASS |
| 独立UI缺口 | AURORA_BROWSER_BUNDLED=1 node ../browser-probe.mjs | browser-probe.log/json；重名/UNKNOWN丢说明真实FAIL |
| 全浏览器 | AURORA_BROWSER_BUNDLED=1 node --test --test-concurrency=1 tests/browser/*.test.mjs | browser-suite.log，158/158，fail/cancel/skip=0 |

构建manifest：`{"commit":"a90a53423593347f6c0cd1bd166889b077578607","dirty":true,"hostSha256":"77deb4da931a0bf706a86cc711d40d0f6dd2bbf21245f025ce372e47b4ba63d9","client":{"app.js":"0bca9046a1a3040848bac8723a38056b94b3da2ed80e99490fbbde5034f973ba","app.css":"b1b2ddcd2c0a2af4dfc47a716c315f2dc03a1cd93d1db0db52c4d5191648f5a8","index.html":"61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01"}}`

## 保留的失败、权限与门禁

作者原RED/旧失败记录在已读result和preparation；本复核不改写。复核自身两次夹具/自动化准备失误亦保留：rollback-harness-initial-fail.log为安装SQL前未关FK导致建表顺序错误；browser-probe-first-harness-fail.log为刷新后reader遮住全局核对按钮，补正常关闭reader后复现成功。这些是复核脚本错误，不冒称产品RED。

三项a90产品FAIL均已实时回报root，root明确接收同单修复。当前报告不是用户产品验收，也不授权开PR；正式候选截图展示/用户确认、完整最终复核、实际head/PR/mainCI必须另发生。当前两Mac/三仓/外部模型/云/市场NOT_RUN，不能算第3步或0.1完成。

## 最终独立浏览器与同视口实物对照

独立全站bundled产品回归158/158，fail/cancel/skip=0，419612ms；知识11项在内。复核者随后亲自独立浏览器操作冻结04：目录→名称+正文接收v1→准确reader→无变化提交→v2修订→版本历史→准确旧v1→390表单；没有改冻结/注入样式/状态。`frozen-review.mjs/log/json`、实际DOM与截图均在本目录。独立产品服务由本目录a90构建启动，`product-review.json`实际`/api/health.runtime.commit=a90a53423593347f6c0cd1bd166889b077578607`，无业务种子，自己的合成数据；没有借作者服务或作者PASS替代。

| 来源/条目→预期 | 冻结与真实产品入口、证据 | 已知差异/结论 |
|---|---|---|
| KB07/08 目录纵向页、蓝色主动作、五列目录 | frozen-review-directory.png ↔ product-review-directory-1440.png；1024、390分别product-review-directory-{1024,390}.png；browser-suite/directory-{1440,1024,390}.png | 页面标题、横幅、检索与目录大骨架对应；生产使用真实空/当前数据，不复制冻结样例与假云连接。生产把目录标题放表格card上方、搜索筛选同一card，冻结标题在card内；这是可见布局细差，不声称逐像素等同。分类关键词缺口FAIL另列。 |
| KB02/08 740轻接收，名称与正文、三折叠可选区 | frozen-review-form.png ↔ product-review-form-1440.png/product-review-form-1024.png；DOM及geometry JSON | 独立实测两者桌面表单均740；初始焦点知识名称、footer可达；生产无未连接Pi的可执行入口。重名提示缺口FAIL另列。 |
| KB08 390窄屏内部滚动与footer、无水平溢出 | frozen-review-form-390.png ↔ product-review-form-390.png；browser-suite/receive-390.png | 冻结宽366，生产native Dialog实际356（浏览器默认max-width约束），约10px轻微视觉差异已向PM披露；字段及footer全部可达，无横向溢出。此次不把该非阻断差异静默称完全一致，明确候选仍须用户实物确认。 |
| KB07/08 650准确reader，正文/原件/语义分区 | frozen-review-reader.png及exact-v1.png ↔ product-review-reader.png；browser-suite/reader-{light,dark,system}-390.png | 桌面双方实测650，准确版只读；生产可信本地actor、外部未知和未连接云/语义替代冻结假人名与演示云操作；原件与正文分别核。 |
| KB04/07 真实新版本/准确旧版/历史 | frozen-review-noop.png、history.png、exact-v1.png；product-review-history.png；browser-suite.log KB01/04/07回归 | no-op不造版、历史准确版本不升级；生产真实分页记录，完整比较/管理说明/归档停用/云历史仍按后续责任。嵌套历史截图首次处于过渡动画，350ms稳定后重看并核DOM rect650/scrollLeft0/title范围正常，无新增产品缺口。 |
| KB05/08 失败、存储受阻、CAS、失ACK、多窗口、取消 | browser-suite.log知识11项真实操作；browser-probe.json和3张独立FAIL截图 | 一般路径通过；额外独立探针实际发现并保留全局no-op恢复丢说明。服务权限按可信workspace与原件owner实际命令测试；浏览器403/丢ACK是如实标明的合成故障，不冒充生产多账号系统。 |
| AV/MU主题、键盘、焦点及窄屏 | browser-suite/directory-{light,dark,system}.png、receive-390.png、reader-{light,dark,system}-390.png和158项日志 | 实际已查看代表原图：亮/暗目录、390表单、冻结目录/表单/reader/历史、产品reader/历史与三项FAIL图。Tab/ShiftTab/Esc、恢复焦点、宽窄footer/无溢出均有实跑；不以DOM文字取代实物阅读。 |

独立`npm audit --audit-level=high --json` exit0，audit.json为实际0漏洞。所有自己的Chromium/Host子进程已正常结束，已向root明确释放Chromium；原作者8769静态服务未操作。证据身份索引见`evidence.sha256`，接收方root可实际访问本目录，已获路径/原始缺口并回应接受；长期归档和对用户可访问证据的最终责任仍在PM，不凭临时目录冒称完成持久移交。

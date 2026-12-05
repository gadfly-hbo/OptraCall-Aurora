# CPT-I01 实施结果与证据

2026-12-05；[工单6](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/6)。基线 `8873b36877a4c38d36382e3b818dd1d9b177540e`。代码候选531e已独立复验PASS；本文件记录实际验证及历史失败，最终证据映射/PR/head/main CI仍按工单实际回执，不预填未来PASS。

| 范围 | 当前事实与证据 |
| --- | --- |
| 云端基线 | 原干净main eaeaf24，fetch核远端8873并仅快进；唯一origin正确。项目包装器Node26.14.0；原40项/typecheck/边界/build/smoke通过，未运行setup，无Mac操作。工单3最终Finder回执及Closed已实际读取。 |
| I01-S1 | 新schema2空业务表，已识别v1事务升级保workspace，v2重开不改bytes。异常trigger先只读拒绝；写锁导致升级失败保v1 bytes/schema，解除后显式重开升级。原损坏/高版本/侧文件/热journal/symlink反例继续通过。 |
| I01-S2/S3 | C/P/T独立根、UUID/编号、固定Case/space身份及复合FK、owner继承/显式null、手工姓名与身份、初始状态/完整日期。普通创建无模型或会话前置。 |
| I01-S4 | 两真实SQLite连接CAS冲突带当前基准、no-op无增版事件、同键原结果/异请求冲突；事件插入失败回滚根/编号/操作；真实COMMIT后模拟丢确认使连接隔离UNKNOWN，重开从原操作回读，无重复根。 |
| I01-S5 | 实际Host组合commands，创建C→P→T并重启读回；health schema2，未接线状态保持。根404/业务POST405，未开放不完整的Task创建HTTP，也无UI。 |
| I01-S6 作者检查 | `bash scripts/run-with-node.sh npm run check` exit0，55项/typecheck/静态边界/build/smoke，见[evidence/author-check.txt](evidence/author-check.txt)；`npm audit --audit-level=high --json` exit0、本轮0漏洞，见[audit.json](evidence/audit.json)。 |

适用TDD：新schema/已识别v1升级/异常trigger保全的3项在原骨架实际行为RED，见[schema-red.txt](evidence/schema-red.txt)，修正后GREEN。其余新commands测试首次记录为GREEN，不冒称额外历史RED。中间实现曾遇TS括号/泛型类型检查及DDL表约束位置语法错误，均为编译/夹具阶段错误并修正，不计产品RED。旧原文、旧FAIL、Mac结案回执均未改写。

[白名单回执](reuse.md)记录完整远端源码来源、指纹、依赖、改造和新验收；仅BE02机制适配。本切片没有Brief/组织移动/结束重开/外发/验收/文件备份/真实SDK或云市场，不代表全部CPT38或KC48实现。

UI与四原则作者核查：只有内部根存储/Host资格与短事务，无可见DOM/导航/样式/业务入口变化；不设Agent流程、不建SDK替身/Runtime、不增加用户填机器身份。UI门禁不适用待非作者独立核定。设备未访问，源码交付不更新或重启Mac。

数据影响/回退：只升级当前Aurora schema1，不读旧OptraCall；schema2新增表不更换workspace。旧schema1代码不能读取schema2，代码回退不能回滚新业务数据；保库及未明操作，禁止删库、旧快照覆盖或盲目重放。自动崩溃恢复/一致备份仍属I06，遇侧文件明确停止保全。

证据保管：本任务公开证据仅合成资料/测试输出，由云端/root维护在Git任务分支；来源源码为固定GitHub链接，不以隔离临时路径作为唯一长期证据。非作者须实际读本目录证据与完整候选。后续CI/最终候选映射和工程结案回填同工单，分别报告。

## 初轮独立FAIL与修复

受验完整候选 `4020dbc7f2aaf890d07338c59e59f66b0bf9b852` 的[非作者初轮报告](evidence/review-initial/report.md)原文保留，SHA-256 `1ca0b89bfea85ffe6710b73419adf6fbcd12f786f50ee0dff5406ab2413e927b`。独立完整55项、额外11组合反例及审计通过，仍发现两项P2：存储UNKNOWN隔离后health仍报ready；只读预检连接关闭后若RW重开失败，清理二次close掩盖原cause。作者也复现了前者，未用CI成功覆盖失败。初轮分支push双Node CI成功：[47508094279](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47508094279)，它只对应4020，不代表修复后候选或PR CI。

两项永久回归先实际[RED](evidence/review-repair-red.txt)，再[GREEN](evidence/review-repair-green.txt)。修复仅增加动态存储availability（含poisoned/closed）、health不可用时固定503错误；关闭只读连接后清引用，外层清理保护原始初始化cause。真实库文件保全及UNKNOWN回读语义不变。作者修复后完整57项/typecheck/边界/build/smoke通过，见[author-repair-check.txt](evidence/author-repair-check.txt)；修复候选非作者重验仍待执行。

初轮15份报告/脚本/输出已与隔离原件逐bytes比较后归档。原报告里的临时fixture路径仅描述当时合成实验，非必须长期业务证据。其旧完整源码隔离副本不重复搬入仓库；必要来源以本任务reuse.md的固定GitHub链接及双指纹提供，两位Agent均已实际读取。降UID真实权限探针被环境spawn EPERM阻断的NOT_PROVED保留，未冒称该特定OS路径通过。原始失败日志空白行尾空格保原字节，其他源码/文档格式独立检查。

## 独立关闭与最终映射

受验完整代码候选 **`531e59ea0c2e154b81120f8894c3c19cb423d9a5`** 的[非作者复验报告](evidence/review-closed/report.md)已PASS，两P2关闭。报告SHA-256 `d04e209ffeff0604f9dac1ed0667d7d336586b4e374dba610c561b0abb5026b8`，连同原探针/额外测试/检查输出逐bytes归档。非作者实际完整57项、两永久回归、原11组合反例、新availability/cleanup三边界及审计0漏洞通过；原探针分别health503、StorageInitializationError保真实unable-to-open cause。源码/测试/规格只读，原FAIL与NOT_PROVED保持。

本候选UI无可见影响、截图门禁不适用与四原则均经非作者核定PASS。真实分支push双Node CI：[47508927237](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47508927237)，绑定531e，锁安装/check/audit成功；PR/head及main CI仍按其实际SHA另核。

随后仅归档上述原报告/证据、更新本结果/tasks/开发进度，不改变运行源码、测试、schema/spec验收、依赖/锁、构建、配置或输入。因此产品验证仍绑定531e；最终完整候选身份和纯文档差异的非作者映射在工单6回填。真实PR/head CI/squash/main push CI、工程结案也在工单6实际执行后回执，设备及产品体验不由这些结果替代。

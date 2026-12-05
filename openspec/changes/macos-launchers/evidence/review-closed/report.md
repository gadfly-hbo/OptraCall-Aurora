# 启动器代码独立复核关闭

结论：**CLOSED PASS（代码及适用独立复验范围）**。固定代码候选 `8da42576be20d7402902cbd99eae01627187ce5b`。初轮 `006e8bf266689a6c158d467a1201f62940830145` 的FAIL、复验 `e32d8dac831b11475d77a688d32f285a62c5d4d1` 的FAIL及其原始失败日志保持历史身份，不改为PASS。

完整候选说明：受验HEAD为8da42576；开始及本轮末源码无staged/unstaged运行代码变化，但有未跟踪 `openspec/changes/macos-launchers/evidence/review-repair/`。PM确认它是正在归档的上一轮报告/日志，本复核实际读取了两文件并比较SHA256与报告目录原件一致。它们仅补充历史证据，不属于已提交8da SHA的字节；最终文档归档候选仍须做对应映射核定，不能声称8da工作树完全干净。

## 本轮独立预期

读取本轮修复前，确定：已有锁时不得夺锁/删锁，update失败必须准确报告锁仍在及路径，无法判断运行终态时unknown。停止只能向已核PID/命令/启动时间/token的原实例发一次SIGTERM；发信号后观察变化或复用PID不能导致再信号，直到确认不存在/僵尸才认退出；查询失败或超时保留receipt且不报成功。F1/F2已有效的独立结论可沿用，必要回归仍验证未倒退。

## 关闭矩阵

| 条目 | 本轮证据/代码 | 结论 |
| --- | --- | --- |
| R1 已有锁真实回执 | launcher.mjs:203–206 区分本调用是否持锁，并核未获锁时的实际锁存在；无receipt且未获锁报告unknown | PASS |
| R1 直接入口 | 对上一轮保留的精确preexisting-lock-data再运行实际根update command：currentHead=8da完整SHA、running=unknown、lockPreserved=true、lockDirectory准确；`preexisting-lock-update.log` | PASS |
| R1 永久失败能力 | concurrent-failure-red.txt保留原false!=true的RED；新增永久真实入口断言同一路径，独立本轮执行通过 | PASS |
| 停止竞态修正 | launcher.mjs:94–107 保留SIGTERM前严格身份核验与一次signal；之后只观察，未新增信号；仍经processState确认退出，查询失败仍抛错，10秒超时保留 | PASS |
| 停止观察独立实跑 | 临时clone固定8da、真实Host PID93084；仅本次停止命令preload延迟投递原SIGTERM并在真实ps结果后注入变化快照，记录4次变化观察、仅1次SIGTERM调用；stop成功且最终确认退出后删除receipt，重复停止幂等；`stop-observation.mjs/.log`、`stop-signals.jsonl` | PASS |
| F1 setup组/互斥保全 | e32独立实现复验继续有效，8da无setup-process实现变化；本轮永久回归再次覆盖真实sleep存活、setup非零/超时留锁、下一启动拒绝及正常组退出 | PASS |
| F2 未知ps保全 | e32独立结论继续有效，processState未变；本轮永久真实Host故障注入继续通过，实际Host仍活时失败且receipt保留 | PASS |
| F3 其他失败状态 | e32已通过的错origin保留原Host、setup非零/超时当前HEAD与状态、锁回执；本轮永久回归继续覆盖 | PASS |
| UI门禁 | 本轮diff只有launcher观察/失败回执、测试、原始RED证据；全候选未新增产品页面/client/导航，初轮真实root404证据仍适用 | 有依据不适用 |
| 四原则 | 变更仍为Host环境/进程/日志治理，未侵入Agent自主方法，未修改/安装SDK，不增日常无必要人工步骤 | PASS |
| 历史及记录 | 已读上轮报告/日志原字节归档、concurrent RED、正常停止竞态首次FAIL及完整40项重跑GREEN，未追溯重写失败；result/tasks现有待正式交付项继续待执行 | PASS（最终归档映射待核） |

## 实际执行

- 只读核8da完整SHA、e32..8da全部3文件变化、源码归属与未跟踪证据身份；读取已归档上一轮FAIL证据，以及Documents中的 `concurrency-final-check.txt`（40项中1项停止竞态FAIL）、`concurrency-final-check-second.txt`（修正后40项/typecheck/边界/build/smoke通过）。
- `bash scripts/run-with-node.sh node --test tests/engineering/macos-guards.test.mjs tests/engineering/macos-launcher.test.mjs`：**4/4通过**，见 `permanent-tests.log`。包含真实临时Host/数据、精简PATH、正常/重复启停、workspace重开、无关PID/端口、互斥、ps未知、setup组与超时保全。
- 实际根command已有锁负例直接重验，见 `preexisting-lock-update.log`。复用上一轮自有隔离锁，未操作正式服务或业务库；锁按证据保留。
- 独立变化快照停止验证，见 `stop-observation.mjs/.log`：保持候选源码字节不变，使用已有Node26.14.0与依赖，仅在临时fixture命令进程注入外部观察结果；自有Host已正常停止，未信号其他PID，数据/日志保留。

## 范围与后续

本PASS关闭F1/F2/F3/R1及相关停止观察代码问题。没有未关闭的代码发现，不要求重新运行已有效的全部独立实验。

本轮未安装组件、调用模型、修改SDK、访问正式Mac副本/旧产品/正式业务数据，未执行Finder或真实main成功更新。PM通知分支CI成功（run47503774982）及Mac mini同一8da完整40项check通过；本报告未独立读取该远端run或mini日志，不冒称独立验证。

PR/head CI、squash/main push CI、正式两机同一main采用、真实更新/健康/实际版本及Finder结果，仍由PM按最终交付候选分别收齐。代码PASS不代表这些事项完成，也不代表用户产品验收。后续如只补本轮报告、证据索引和任务结果，须固定最终完整候选并核与8da代码/构建/配置/输入无变化后，才可沿用本报告的运行验证及UI不适用结论。

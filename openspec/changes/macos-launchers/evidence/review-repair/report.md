# 三项修复的独立复验

结论：**FAIL（剩余F3失败回执旁路，P2）**。新固定完整候选 `e32d8dac831b11475d77a688d32f285a62c5d4d1`；对比初轮 `006e8bf266689a6c158d467a1201f62940830145`。开始时工作树干净。源码、测试、规格、作者及初轮证据只读；本轮输出仅在 review-final。初轮FAIL结论与原始证据继续有效，不追溯改写。

## 独立导出的受影响预期

在读取修复前，按初轮关闭条件确定：F1 setup须有独立进程组与可核身份；失败/超时/身份不明保留操作锁，成功须核组已结束；活子孙未排空时后续操作拒绝。F2 ps异常不能证明退出，真实Host仍活时必须失败且保留receipt，正常/重复停止仍通过。F3所有update失败报告当前HEAD、实际running/stopped/unknown及准确锁状态；未知不能写成已停。无新增业务/UI/SDK/正式设备副作用。

## 修复关闭矩阵

| 范围 | 实现及证据 | 结论 |
| --- | --- | --- |
| F1 setup独立组/身份 | setup-process.mjs:8 detached spawn；launcher.mjs:167–170 预置保锁并写setupPID/setupProcessGroup | PASS |
| F1 非零/超时/组未知保锁 | setup-process.mjs:18–35 对每种失败reject；launcher.mjs:210仅非preserveLock时释放；超时仅信号本次shell | PASS |
| F1 成功核组已退 | setup-process.mjs:19–26 只有组检查ESRCH才resolve；实际成功小fixture回归通过 | PASS |
| F1 活子孙与下一操作 | 永久真实入口短200ms超时保留setup组owner，真实sleep仍活、下一启动拒绝；独立复跑通过 | PASS |
| F2 ps未知保全 | launcher.mjs:47–53 观察失败后仅alive=false认退出，否则throw；永久测试真实Host SIGTERM被受控保留后ps失败，断言receipt仍在/Host仍活 | PASS |
| F2 正常旁路 | 永久真实入口包含正常/重复停止、重复启动、端口冲突/无关PID/workspace重开/并发，独立复跑通过 | PASS |
| F3 原始三种失败 | launcher.mjs:198–205输出currentHead，health已核running、stopped或unknown、setup锁路径；永久测试覆盖错origin且原Host保持、setup非零和超时 | PASS（上述路径） |
| F3 已有锁旁路 | 未取得锁时仍写lockPreserved=false；无receipt直接报stopped，见下方R1 | FAIL |
| UI门禁 | 全新差异仅launcher/setup治理、测试与证据/说明，未变client/页面/导航/产品UI，初轮真实root404证据继续适用 | 有依据不适用 |
| 四原则 | 仍属Host环境治理；未侵入Agent方法/SDK，未增加日常普通确认或业务操作 | PASS |
| 记录一致性 | result明确初轮FAIL/受控环境身份，tasks未预填M7/Finder/main采用；author-repair-check真实40项等通过，ps-unknown-red保留失败 | PASS（最终复验须仍记本次FAIL） |

## R1 [P2] 已有操作锁的失败回执与实际状态不一致

位置：`scripts/macos/launcher.mjs:188–189,201–205`。

当其他操作/异常遗留锁导致mkdir EEXIST，本调用尚未获得互斥，preserveLock默认false。catch却将该内部标志作为实际锁状态输出，得到 `lockPreserved:false`，实际锁目录仍存在，且不输出结构化lockDirectory。无receipt则输出stopped，未考虑持锁启动操作尚未写receipt的合法窗口。

直接实际入口独立复现（无需模型、构建、外网或伪装CI）：

```
AURORA_DATA_DIR=/Users/huangbo/Documents/Codex/2026-12-05/Aurora-launchers/review-final/preexisting-lock-data /bin/bash '更新并启动 OptraCall-Aurora.command'
```

预先只建立这个隔离数据目录下的 `launcher/operation.lock`；实际输出见 `preexisting-lock-update.log`：

```
currentHead: e32d8dac831b11475d77a688d32f285a62c5d4d1
running: {event: stopped}
lockPreserved: false
```

同次命令后 `test -d .../operation.lock` 成功。message自身也说interrupted lock was preserved，与结构化字段冲突。这个直接实验没有建立服务，因此它直接证明的是锁字段错误；“其他启动中receipt尚未生成时可能误报stopped”来自start spawn到instance receipt写入及独占失败路径的源码时序，未冒称本实验有运行中的Host。

影响：故障处置或后续Agent可能依据结构化字段误认为锁已释放/服务确认停止，违反M4准确报告状态与UNKNOWN保全。互斥本身仍拒绝，未发现因此实际删他人锁或信号其他PID。

关闭条件：失败回执准确核已存在锁及其路径，区分本调用是否拥有锁；未取得锁且无法证明运行终态时用unknown。补已有锁真实command回归，同时保留既有F1/F2/F3回归通过。

## 已执行及未执行

- 独立阅读完整11文件修复diff、setup实现、永久回归、result/tasks/docs、author-repair-check和ps-unknown-red，核初轮证据历史身份。
- `bash scripts/run-with-node.sh node --test tests/engineering/macos-guards.test.mjs tests/engineering/macos-launcher.test.mjs`：**4/4通过**，`permanent-tests.log`；实际临时fixture包含Host、受控ps未知、setup非零/超时与自有sleep。测试使用已有本机Node26.14.0/依赖，未安装。
- 直接根command的已有锁负例与锁仍存在核验，`preexisting-lock-update.log`。隔离锁现场按证据保留。
- 已读作者完整40项/typecheck/边界/build/smoke通过日志；本轮未重跑不受影响全套，也未伪装外部环境扩大审查。
- 未操作正式两Mac副本/旧产品/正式数据，未执行Finder、真实main成功update、PR/squash/head或main push CI。这些留PM按正式交付候选后续完成；不属于本次代码复验的已完成声明。

固定候选三项主缺陷已修，R1仍须修复并固定新完整候选后作定向重验，才可将代码独立复验改为PASS。

# macOS 启动器初轮独立复核

结论：**FAIL**。固定完整候选 `006e8bf266689a6c158d467a1201f62940830145`，基线 `eaeaf2402221bd66bb6e4de6fbe717e0a7e0e32d`。源码工作区 `/Users/huangbo/Dev/OptraCall-Aurora-launchers` 开始和结束时均干净，候选未改写。审查覆盖全部18个变化文件。复核独立于全部作者；规范轴与规格轴另由两个只读子 Agent 交叉检查。

## 独立验收预期

先读 AGENTS.md、docs/engineering-workflow.md 与 openspec/changes/macos-launchers/spec.md，从 M1–M7 导出：

- 正向：原生精确 Node；三个真实 command 任意 cwd/精简 PATH 可启动真实后台 Host；health/workspace/构建 SHA 对齐；重复启停幂等；workspace 重开不变；更新只采用已核 main SHA。
- 反向：错误 origin、脏树、分叉、错误/缺失 CI、端口占用、陌生 PID、损坏回执均失败保全；不得停止无关或旧产品进程；预检失败保持原运行实例。
- 边界/失败：并发只允许一操作；PID/完整命令/启动时间/token 均核对；未知进程状态和中断锁保留；setup 超时不能把未结束子孙当安全收尾；更新失败明确当前 HEAD 与运行状态。
- 禁止副作用：不安装 SDK/调用模型/实现业务或产品页面，不迁旧库，不回滚业务数据，不强杀其他 Node，不因云 main 合并自动切两机服务。

## 发现

### F1 [P1] setup 超时后过早释放互斥锁

代码：`scripts/macos/launcher.mjs:161` 的同步 bash setup 超时仅终止直接子进程；`:188–189` 无条件删除 owner 和 operation.lock。其 npm/check 子孙可能仍运行，下一操作已可进入，可能同时写 node_modules/dist。违反 M5「异常锁保全」和工程规范 UNKNOWN/副作用保全。

独立真实入口受控复现：保持候选脚本原字节；在隔离 fixture 用 Node preload 仅将该 setup 调用的超时缩为300ms，使用工具链中的测试 npm 替身启动独立 sleep，未执行安装。`probe.log` 记录子 PID `85099`、状态 `S`、锁缺失，随后实际启动 command 成功并运行 PID `85121`。新操作进入时 setup 子孙仍未退出，证据不是只读测试推断。实验只清理本次自有 Host/sleep，不碰正式副本或旧产品。

重验条件：setup 失败/超时/中断须保全可定位 owner/setup 身份及锁，不能在未核子孙结束时开放新操作；补永久回归，验证下一操作拒绝及正常成功时释放。

### F2 [P2] ps 观察失败被当成正常停止，删除回执

代码：`scripts/macos/launcher.mjs:44–49` 对任意 ps 异常返回 null，`:95–98` 将 null 当确认退出，删除 instance.json 并报 stopped。违反 M3「身份未知保留」及工程规范 UNKNOWN 保全。

独立真实入口复现：真实 Host `84886` 暂停后，preload 只令停止路径第二次 stat 查询失败；command 返回0并报 stopped，Host 实际仍为 `Ts`，instance.json 已被删除（`probe.log`）。对照正常重复停止通过。复核随后恢复精确原回执、继续该自有 Host 并清理，未向无关 PID 发信号。

重验条件：区分确认不存在与观察失败；后者保留回执并失败。永久回归须让实际 Host 保持活着，断言查询失败不能报已停/删回执；正常 SIGTERM 与幂等停止仍通过。

### F3 [P2] 更新失败缺少当前 HEAD 与实际服务状态

代码：`scripts/macos/launcher.mjs:185–187` 仅输出异常 message，未输出 M4 明确要求的当前 HEAD/状态。预检 target 不代表失败后 HEAD，也不能由 stopped 旧事件推断最终运行状态。

独立真实入口受控复现：本地 bare remote + 测试 gh 成功 CI 数据及 origin 回读替身，只控制外部依赖，不更改候选；让 npm 在安装前以42失败。输出依次 preflight_passed、stopped、failed，最后 failed 无 current HEAD/运行状态（`probe.log`）。日志里有预检 target，因此 probe 的 stdoutIncludesHEAD=true 只表示目标 SHA 曾出现，不能据此判定符合 M4。

重验条件：失败回执独立核当前 HEAD 和可判定的运行状态；无法核定须明确 unknown，保留日志/数据，不自动回滚/重放。覆盖预检前后、合并后/setup后/start失败。

## 逐项矩阵

| 基准 | 预期及实现/真实入口 | 证据 | 结论 |
| --- | --- | --- | --- |
| M1 | 两机原生 setup/精确 Node/check，各自安装，无复制产物 | 已读作者 author-final-check.txt、author-audit.txt 及 mini-candidate-check.txt：39测试/typecheck/边界/build/smoke成功；audit 0。复核使用已有本机26.14.0与依赖，未安装 | 作者证据支持；正式两机采用仍待验 |
| M2 | 根 command 可执行、自定位、Finder精简PATH；启动不pull/install/build，真实后台Host与版本 | 三文件mode100755；command.sh/run-with-node实际链路；独立从报告cwd运行fixture command、PATH=/usr/bin:/bin；重复启动PID相同，health版本=候选 | PASS（Finder真实操作除外） |
| M3 | 正常SIGTERM、重复停止、陌生PID不动、未知保全 | 独立正常/重复停止成功；既有真实入口测试含占用端口与陌生PID；F2直接复现 | FAIL |
| M4 预检 | origin/干净main/完整SHA/仅快进/最新ci.yml main push精确SHA与两个矩阵成功，失败保持原实例 | 全链路静态检查51–58、140–160与guards；独立错origin负例见probe-second.log，分叉负例见probe.log；原PID存活；guards正反测试通过 | PASS（实测负例）；真实目标main CI与成功更新待验 |
| M4 更新/失败 | 停止后只快进目标、setup/check/build、健康workspace/版本核验；失败报告HEAD与状态 | 静态确认顺序和身份；受控真实入口setup失败；F3 | FAIL；真实成功更新待验 |
| M5 互斥 | 按数据目录互斥，异常锁保留，日志/回执持久，不按锁龄强清 | 既有真实入口测试验证预存锁和并发；静态目录/状态文件防链接检查；F1实际复现 | FAIL |
| M6 | 两机首次/重复启停、更新、端口冲突、无关进程、重开，Finder实际操作单独记录 | 本机隔离真实Host重开workspace不变、root404；既有端口/陌生PID负例通过。正式两机未操作 | 局部PASS；正式采用/Finder待验 |
| M7 | 固定候选独立复核，PR head CI/squash/main push CI，两机同一main | 本报告固定候选，有三项未修问题。分支CI成功由PM通知，不将其冒充main push CI | FAIL；Git交付/两机采用待执行 |
| UI门禁 | 无可见产品影响须非作者核定 | diff无client/产品页面变更；server只加health.runtime可选身份；独立真实root404，无浏览器打开行为 | 有依据不适用（本候选范围） |
| 四原则 | Host环境治理，不侵入Agent自主性、不重造SDK、不增不必要人工动作 | 全diff核对；仅进程/环境/构建治理，无Pi/Semantica安装调用或修改、无业务推理流程；日常三command既定动作 | PASS |
| 数据/旧产品 | 业务库/侧文件与旧产品隔离，禁止误停或迁旧库 | 默认独立Aurora数据目录/端口4319、回执归属核对、无迁移/旧库路径；独立只用报告目录的isolated-data；源码storage已有侧文件保全规则未改 | PASS（范围检查及隔离实跑） |

## 已运行检查与证据

- `git diff eaeaf2402221bd66bb6e4de6fbe717e0a7e0e32d...HEAD` 全18文件；完整 SHA/干净状态/command mode 核验。
- `bash scripts/run-with-node.sh node --test tests/engineering/macos-guards.test.mjs tests/engineering/macos-launcher.test.mjs`：3/3通过，日志 `existing-tests.log`。既有测试通过不覆盖F1–F3。
- 独立 `probe.mjs`：精确候选本地 clone、构建、真实command/HTTP、停启/重开、负例与故障注入；完整日志 `probe.log`，此前日志 `probe-first-fixture-failure.log`、`probe-second.log`、`probe-third.log` 均保留。首次因node_modules符号链接被Git视为未跟踪文件而未能启动；只在fixture的.git/info/exclude增加本地忽略后重跑，未修改候选。
- `git diff --check` 报 guards-red.txt 原始失败日志中4处空白行尾随空格（17/19/36/38）；不改写原始证据。本项为格式检查非全绿，不构成运行时发现。
- 阅读作者完整check/audit及三轮测试原始日志，保留早期SyntaxError与重复停止失败历史；不追溯将历史FAIL改为PASS。

## 限制与后续

未运行新的依赖安装、模型/SDK调用；未访问或切换正式两机副本/正式数据/旧产品；未执行Finder点击、真实成功更新、PR/squash/main push CI或正式设备采用。受控CI数据只为失败路径实验，绝不证明真实GitHub CI成功。两机采用与Finder结果须在修复后按正式main候选单独记录。

本轮只写 review-initial 下临时fixture/证据/报告。源码、测试、规格与固定作者证据保持只读。受控实验的自有Host均经精确receipt正常停止；自有sleep仅按本轮记录PID清理，隔离数据/日志保留。三项修复后须固定新完整候选，对受影响代码、永久回归和上述真实失败路径重验，原候选不得以3项测试通过替代修复。

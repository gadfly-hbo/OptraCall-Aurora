# macOS 手动启动器

**MAIL候选入口更新（工单36）：** 仓库固定产品URL演进为`/mail`，以下使用说明随候选同步。两Mac原生安装与验收已由工单3完成，不重复安装；当前实际采用SHA/进程状态未知，本任务不访问或切换设备。MAIL的完整检查/实物确认/Git交付仍以工单36为准。

仓库根三个文件可直接从 Finder 双击，也能从任意工作目录执行。无需预激活 Node；仅使用本仓库 `.local/toolchain` 的精确 Node。两台各自运行一次 `bash scripts/codex-setup.sh`，不复制安装产物。

| 文件 | 行为 |
| --- | --- |
| `启动 OptraCall-Aurora.command` | 后台启动本机已构建版本，核真实 health/workspace/构建提交。重复启动报告实际 PID、提交、端口、workspace。不 pull、不安装、不构建；健康核验后请求默认浏览器打开实际端口的 `/mail`，并在回执给出 URL。 |
| `停止 OptraCall-Aurora.command` | 按当前数据目录的实例回执核仓库、PID、启动时间、完整命令及随机实例标识，再发 SIGTERM，等待正常退出。重复停止幂等；未知身份或超时保全，不强杀。 |
| `更新并启动 OptraCall-Aurora.command` | 先核唯一 origin、干净 main、无未完成 Git 操作、远端完整 SHA、快进关系，以及该 SHA 最新 ci.yml/main/push run 与两个既定 Node 矩阵作业真实成功。之后才停本实例，仅快进已核目标、按锁 setup/check/build、启动并核运行版本、请求默认浏览器打开 `/mail`。 |

更新需要已有 GitHub CLI `gh` 和有效认证、GitHub/Node/npm 网络访问。入口补充 macOS 常见已有 Homebrew 路径，不安装 gh、不读取或显示凭据。GitHub CLI 不可用、目标 CI 未通过、脏树、分叉、远端变化或认证失败时，原服务保持。网络请求有超时，不无限等待。后续工作流/矩阵如有获准变化须同步更新核验合同。

更新通过预检之后若安装、构建或启动失败，会报告失败，保留新旧状态及数据，不宣称采用成功、不自动回退业务数据、不盲目重放。可先检查 HEAD、日志、CI 和配置，再明确重试。没有定时更新、自动部署或登录自启。云端合并不会触发两机切换。

默认 `127.0.0.1:4319`；真实前端入口为 **http://127.0.0.1:4319/mail**（默认端口）；保留 `/api/health` 和 `/api/workspace`，MAIL候选根路径 `/` 进入任务信箱并可恢复合法上次位置。I02-B 已随 PR14 合入main，Case/Project与决定/反馈/摘要可在本机服务使用，完整产品仍按后续切片。Pi/Semantica 的 not_connected、云/外部执行的 not_configured 是真实未接线状态，不是 Host 启动失败。health.runtime.commit 是构建时固化的完整 Git SHA；dist/build.json 同时绑定 Host 文件 SHA256，实例回执与 HTTP 身份共同核验。

## 数据、配置与故障现场

默认数据是当前用户的 `~/Library/Application Support/OptraCall-Aurora`，沿用 Aurora 骨架规则，不使用旧库。其 `launcher/` 保存 `host.log`、`instance.json`、`operation.lock/owner.json`，不进入 Git。可选仓库本地 `.local/macos/config.json`（忽略文件）只接受 JSON，不执行 shell：

```json
{"dataDir":"/absolute/path/to/Aurora-data","port":4319}
```

不需要为两台填写默认配置。测试可用 `AURORA_DATA_DIR`／`AURORA_PORT` 覆盖；Finder 不继承普通交互终端变量，日常自定义应写本地 JSON。每个数据目录是一个实例，同一数据的另一个仓库拒绝操作现有实例。不同配置的实例也须使用不同端口与数据目录。数据目录拒绝自定义符号链接。停止按运行回执端口判断，不因配置改端口去停止其他服务。

并发双击立即报告已有操作，不争抢锁。若操作被强行中断，异常锁保留：先查看 owner.json，核该 PID 的启动时间及命令、确认没有安装/更新/启停正在进行，再由工程 Agent 清理**该精确锁目录**。不要按锁龄判断安全，不要删除数据库或 SQLite 侧文件，不要 pkill node。端口占用时不杀占用者；身份回执损坏或不匹配时停止并检查。

终端窗口保留操作结果，按回车关闭。权限可用 `test -x "启动 OptraCall-Aurora.command"` 检查；Git 保留三文件的 executable mode。Finder 真实双击结果必须在实际设备单独记录，SSH 和终端运行不能代替。

setup 使用独立进程组，owner.json 记录 setupPID/setupProcessGroup；成功后还核该组已退出。setup 非零退出、超时或身份无法确认时保留操作锁，即使启动器进程已退出也不能据此认为子孙已停。超时只对本次 setup shell 发 SIGTERM，不强杀子孙；后续操作拒绝进入。由工程 Agent 核日志、owner、精确进程组及其子进程结束后，再清理该锁。更新失败回执同时输出 currentHead、实际 health 已核 running／确认 stopped／无法确认 unknown，以及锁是否保留。

两台日常只维护各自正式路径中的一个main仓库；`OptraCall-Aurora-launchers`曾是本次工程的临时worktree，交付保全后移除，不是第二套长期安装。后续云端主开发，两台按需手动采用。

进程身份中的ps启动时间采用固定C语言和系统默认时区，创建/读取使用同一环境；只对子进程ps设置，不修改终端、全局locale/TZ或Host环境。调用者的中文语言/时区不会改变匹配结果，完整命令、实例标记及时间仍须精确一致。

## 自动打开前端

新实例由最新 `instance.mjs` 在Host启动、版本与HTML入口核验后请求一次默认浏览器；因此即使第一次更新由旧launcher进程发起，新实例仍会打开前端。已有实例再次点启动时沿其真实回执端口重新打开页面，不另启Host；停止或更新预检失败不打开。

macOS使用系统 `/usr/bin/open`，只接固定loopback `/mail` URL，有5秒调用超时。浏览器失败不停止健康服务、不回滚业务数据；回执或 `launcher/host.log` 输出手动URL与原因。系统接受打开请求不等于已证明用户浏览器加载成功。首次更新时旧launcher终端输出可能仍为旧格式，自动打开由新instance负责；若未弹出可按host.log中的实际地址手动访问。Linux检查不真正启动系统浏览器。

本修复只在云端开发验证；实际Mac/Finder采用及反馈由用户手动完成。历史“不打开浏览器”是API骨架阶段行为，原Issue3/历史验收不改写。

## 个人模型与隔离体验

手动更新并启动到支持此入口的构建后，正式实例可使用当前用户已配置的 Aurora 专用文件 `~/.config/optracall-aurora/credentials/openai.key`。仅限 OpenAI 官方线路。文件须为当前用户所有的单链接普通文件，权限 0600，直接上级目录仅当前用户可访问，路径无符号链接。显式 `AURORA_OPENAI_CREDENTIAL_FILE` 优先，即使为空或不可用也不回退。普通 `npm start` 和开发入口仍须显式配置。现有进程不会自动切换。

在设置的「AI 辅助」选择 OpenAI 和账号可用的模型，核对「本机专用凭据已配置」，保存后点「校验已保存配置」。本次体验用 `gpt-6-luna`。保存配置或刷新不会发送模型请求。校验会向服务商发送短测试指令，助手会发送获准的上下文，均可能计费。校验结果仅代表该次操作，重启后按需重新校验。不要把密钥放进页面、命令行、项目或试用包。

独立体验包在包根目录运行 `bash scripts/run-with-node.sh npm run start:model-trial`，从 listening 回执中的本机地址打开 `/mail`。每次创建新的私有临时目录和随机回环端口，仅使用上述专用文件，忽略日常数据目录、端口、模型覆盖、兼容服务、云与市场连接。只用合成资料。同次试用可刷新重开，退出用本终端 Ctrl+C，重启进入新空间。临时资料不会自动删除，需要留证时先将 TMPDIR 设为本次专属的私有目录。缺少凭据或权限不符时仍可本地使用。移除专用文件后下次读取会拒绝，已发送的请求不会因此撤回。

## GitHub 任务市场

在本机图形登录用户下使用已登录的 GitHub CLI。正式服务在实例数据根的 `launcher/market.json` 读取市场连接。文件由该用户持有，权限 0600，使用普通单链接文件，禁止符号链接，目录不能允许其他用户写入。仅填 [市场协议](../openspec/changes/task-market/operations.md) 的 repo、repositoryId、login、publisher、anchor 五个字段，使用本人实际私有仓的身份与已核实签名根。不要填令牌。两台设备分别配置，同一账号仍是一个身份。

启动时显式 `AURORA_MARKET_CONNECTION` 优先，空值断开。文件缺失时可继续人工交接，错误配置需在本机修正后重启。断开时先备存并移走该文件，清除显式配置再启动，旧记录保留。普通开发入口和模型试用不会自动读取它。通过 SSH 操作时钥匙串可能不可用，先检查桌面会话登录、私有仓写权限和网络。

进入「设置 → 外部协作 → 检查市场连接」。只有实际核对成功才证明本次连接可用。可保存定向安排或开放领取作为偏好，仅预填新的交接。打开任务的「外发任务」，核对账号、目标仓、受限范围、说明书与材料，再明确发布。私有仓成员都可读，定向仅限制领取。结果未明先核原操作。

数据库 32→33 扩展个人交接偏好。首次升级自动在当前数据代备份后迁移。32 的完整备份仍可经过原有预检和明确确认恢复，按原结构核实后再升级。设备连接文件不进备份。回退须停机保全当前完整数据，在隔离目录用旧版与对应升级前备份核对，不能对新版库直接降级。

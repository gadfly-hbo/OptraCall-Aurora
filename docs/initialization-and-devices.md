# 远端、云端与双 Mac 初始化计划

2026-12-05。以下保留用户给出的顺序。文档入仓已完成，用户现已授权工程骨架初始化及推送；当前阶段以[骨架任务](../openspec/changes/engineering-skeleton/tasks.md)为准。**云环境创建和两台Mac采用仍是后续步骤，本轮不访问Mac或切换其服务。**

## 固定目标

| 用途 | 目标 |
| --- | --- |
| 新远端 | `https://github.com/gadfly-hbo/OptraCall-Aurora.git` |
| 云端 | 后续创建新的 Codex 云环境，连接 `gadfly-hbo/OptraCall-Aurora`；本任务环境不自动变成新仓环境 |
| MacBook | `/Users/huangbo/Dev/OptraCall-Aurora` |
| Mac mini | `/Users/bendandebaba/DevWorkSpace/OptraCall-Aurora` |

准备包编制时观察到空仓，随后用户确认并完成文档main推送；原空仓观察保持历史身份。当前新仓已进入骨架实施，Git提交、真实CI/运行配置及设备采用仍各自核验，不能把云checkout当两Mac已初始化。新环境的[手动创建及setup清单](cloud-environment-setup.md)已准备。

## 用户安排的后续步骤

| 步骤 | 要做的工作 | 完成回执 |
| --- | --- | --- |
| 0 本地资料包确认 | 用户查看本次固定候选 | 明确确认版本；未确认前不推送 |
| 1 文档入远端并初始化 | 确认后将包内有效资料放入指定仓，核远端实际提交；按新骨架建立工程结构、依赖、检查及运行入口 | 文档提交与工程初始化分开记录；文档首次提交不虚构既有 CI／Issue／PR |
| 2 创建云端环境 | 用户创建／配合新的 Codex 云环境连接新仓 | 实际 repo／branch／SHA、环境启动与工具链回执；不沿用旧仓环境状态 |
| 3 双 Mac 配合初始化 | 用户手动配合新 session，核目标路径及 origin，建立各自独立工作副本、依赖、配置、数据位置和三项 command | 两台分别给首次启动／停止／更新路径结果，保留本地现场，不覆盖旧 OptraCall |
| 4 云端全面开发 | 按[五步开发顺序](development-plan.md#五步施工与依赖)推进，后续两台 Mac 手动更新 | 云端工程、远端交付和设备实际采用分别回执 |

步骤 1 的「初始化」先完成适合环境接入的工程准备；需要实际云环境或 macOS 的安装／运行验证在后续对应步骤完成。不要为满足顺序在本次安装旧运行时或伪造服务。

## 三项 command 的目标合同

拟采用以下清晰名称（尚未生成可执行文件）：

| 文件 | 用户行为与边界 |
| --- | --- |
| `启动 OptraCall-Aurora.command` | 使用本机已采用版本启动 Aurora；检查当前实例和必要依赖，不默默拉取远端或升级官方组件 |
| `停止 OptraCall-Aurora.command` | 正常停止本产品实例及子资源，保留业务数据；不能误停旧 OptraCall 或其他服务 |
| `更新并启动 OptraCall-Aurora.command` | 用户显式运行后，停止本实例、核 origin／工作树／获准 main 候选与 CI，再快进更新、使用本机依赖构建并启动；本地有改动或未知失败时保留现场并明确结果 |

旧模式可复用的是交互和治理原语，不直接复制硬编码旧 remote、旧目录、旧 CI 名称、旧端口、`~/.optracall`、锁／PID 或日志位置。新产品持久数据、配置、端口、实例身份及凭据应独立于旧产品，具体位置由初始化工程固定；代码仓与持久业务数据分离。旧命令内容不作为本包可运行入口。

Mac mini 为正式服务设备、MacBook 为接收上游 main 的试用副本，延续旧设备分工；后续用户手动更新，云端合并不自动触发两台设备升级或重启。macOS 安装产物不从 Linux 搬运，三项命令必须实际在目标设备验证后才算交付。

## 2026-12-05 双 Mac 初始化任务

用户现已明确授权本轮 MacBook 必要 macOS 实施与 SSH Mac mini 初始化、三个 command 及适用 PR/main 交付和两机采用；上文「本轮不访问 Mac」仅指原骨架任务。用户确认新云环境已创建并验证；此任务不重新创建或改动云环境。后续全面开发仍以新云环境为主，两机单向手动采用 main。

当前任务：[工单3](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/3)、[规格与验收](../openspec/changes/macos-launchers/spec.md)、[操作说明](macos-launchers.md)。实际验证、候选、复核、CI、设备采用和 Finder 结果按任务/工单分别记录，不预填完成。

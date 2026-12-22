# 开放派单可行性研究 · R2 引用底稿

2026-12-22，独立端 main [4d09982](https://github.com/gadfly-hbo/OptraCall-Aurora/tree/4d099829ed6afc2b2833d06f00f90e24b617342a)。沿用本会话 R1 查证资料。产品范围以 [R2](spec.md) 为准。官方资料证明可以使用的接口，未证明特定账号、版本或平台已经跑通。

## 结论

1. **外部可行。** 对方可安装接单助手，已有完整 Aurora 者用内置接单，也可以由现有平台实现相同协议。你只选「青禾数据 → 交给对方」。对方管理员决定允许哪位发单人、哪类任务及使用什么执行环境。双方各用自己的账户，轻量接单方无需 Aurora 应用、业务数据库、Pi、Aurora 云或 GitHub。
2. **通用有条件。** 可以开放到任何能遵循合同的执行者。只安装一份 Skill 的聊天窗口没有可靠的后台收件、自动唤醒、受控执行和回传保证。只有 GUI、无可调用入口的工具继续走邮件直发。即使能够调用，也必须能限制材料与副作用、识别退出和回收任务，才能宣称支持自动接单。
3. **本机可行，纳入 R2。** MacBook 直接把任务交给本机新的受控执行会话。无邮件收发、配对、SSH 或局域网依赖。使用在线模型时材料仍会传给模型服务，可能使用账号额度。默认不接管正在使用的 Codex 桌面对话，不读取它的历史。尚未实施。

## 已核实的限制

| 观察 | 影响 |
|---|---|
| [外发入口](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/client/collaboration.tsx) 目前有邮件自主、直发、邀请、市场、手工和导出等分流。没有指向本机进程的独立路由。 | 继续从原外发弹窗选目标。外部只增加一种对象能力，本机另占一个明确入口，避免把材料发给错误设备。 |
| [收发与对象](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/mail-native.ts)、[邮件封装](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/mail-native-wire.ts)、[任务校验](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/device-transfer.ts) 将工具限制为 codex / qoder，签名覆盖双方身份，排除相同邮箱或公钥，已有 AM1 主题及两代签名范围。 | 现场内存探针以相同合成订单只改工具，两款已知工具通过，partner 被拒。两张独立测试名片能签收测试事件，同地址异钥和自投均被拒。没有发送邮件。不能把自研执行器冒充 Codex，也不应放宽旧校验。 |
| [邮箱循环](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/agent-mail-http.ts) 无发件邮箱时提前返回。[执行器](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/device-execute.ts) 已将工具会话、报告、核权与实际调用分开。[回传原语](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/mail-native-tools.ts) 可限制进展及单一文件。 | 本机队列唤醒移到与邮箱无关的层，复用相同名额、取消和交付，不复制一个邮箱循环或轮询模型。只抽取必要依赖，保留旧行为和签名。 |
| 只读核实 MacBook 为 arm64，Aurora 源码 4d09982。Codex 包 0.149.0 在用户 Homebrew，二进制摘要不匹配。Qoder CN 入口指向 1.1.113。现有 [Mac 适配器](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/src/server/agent-mail-runner-mac.ts) 和 [试点说明](https://github.com/gadfly-hbo/OptraCall-Aurora/blob/4d09982/docs/agent-mail.md) 要求指定路径及固定摘要，对应 0.171.0、1.1.108。 | 两款都不能照搬 Mini 的核准结果。优先对现有版本做版本、官方来源、非交互、权限、停止和回传验证。分别通过才启用。未访问登录文件、未检查费用、未升级或调用模型。 |
| 现有两只腾讯邮箱已用于正式关系。本轮未新增第三方邮箱，之前两项隔离传输不能替代新协议实收。 | 先用隔离信箱做互操作；之后经单独授权用两只专用邮箱和新试用身份实测，保证日常接单器不会消费试验信。外域仍另证。 |

## 外部生态与取舍

| 官方依据 | 对 Aurora 的具体意义 |
|---|---|
| [腾讯 Agently Mail](https://github.com/Tencent/AgentlyMail) 和 [邮件 Skill](https://github.com/Tencent/AgentlyMail/blob/main/skills/SKILL.md) 提供授权、收发、搜索和附件。Mini 在装 1.0.19 的 message +watch --help 说明支持长轮询与事件模式。 | 组件复用已登录官方 CLI。事件只唤醒，随后读取完整原件。启动、重连和周期补查使用列表及持久游标。避免混用多个监听器。腾讯 Skill 能操作整箱，给执行模型只暴露本单三类工具，隔离邮箱权限。首个传输适配为腾讯，两端均需独立可收发的专用地址。 |
| [Agent Skills 规范](https://agentskills.io/specification) 和 [Codex Skills](https://developers.openai.com/codex/skills/) 定义元数据、说明、可选脚本和按需加载。 | 用一份可移植说明解释何时澄清、交什么。组件显式提供本单契约；宿主不自动发现 Skill 时可内联同一版指引。缺少唤醒能力不宣告在线。 |
| [Codex 非交互](https://developers.openai.com/codex/noninteractive/)、[Qoder 脚本模式](https://docs.qoder.com/cli/run-in-scripts)、[Claude Code 非交互](https://code.claude.com/docs/en/headless) 均有程序化入口。 | 首批先验证现有两款。Codex exec、Qoder 脚本和 Claude 的 -p / 结构化输出可分别作为候选。需逐版本确认本地登录、许可、无交互失败、退出码与结果内容。国际版文档不能证明 Qoder CN 等价。Claude 未实测，不随审核自动接入。 |
| [OpenClaw agent](https://docs.openclaw.ai/cli/agent) 可针对特定 Agent 或会话调用，具有网关、会话和交付选项。 | 仅考察专用隔离会话。不得默认复用个人会话或再次通过宿主发送成果。需先验证网关权限、停止与会话隔离。WorkBuddy 等尚无本轮可核接单实证，不宣称兼容。 |
| [A2A 规范](https://a2a-protocol.org/latest/specification/) 区分能力、任务状态、消息与成果。[MCP 工具](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) 支持声明能力和工具调用。 | 借用状态与成果分离。A2A 可作为以后已有平台的网关，MCP 可在单次执行中传递工具。首版不要求公网服务或 A2A 服务器，不把邮件封装称作 A2A 兼容实现。MCP 工具自身不能唤醒关闭的聊天应用。 |

## 三条路线

- **只发 Skill + 邮箱规则**。安装少，适合有人盯着的收件箱。缺少持久去重和可验证的执行确认，普通信件容易与任务混淆。保留作直发协作指引，不承诺全自动。
- **独立组件 + 开放合同（推荐）**。用户层面一次登录邮箱、选执行环境、交换名片并授权。后台只维护一个收信进程和按需子进程。成本是维护签名兼容、队列与适配测试。对方已有常驻系统时可按协议自行接入，省掉重复安装。
- **直接回调外部服务**。适合已有网关的企业，需处理地址暴露、鉴权、访问控制、稳定运行等。首版不要求，不替换邮件。外部地址不从任务正文取得。

## 最短验证顺序

先做两个互不依赖的收发实现，证明接单端可以在找不到 Aurora 仓库和数据目录的环境解析任务、交回原件。再跑两个实际 CLI。随后选一款非现有品牌的 CLI 或自研常驻 Agent 验证跨实现。若只有两款可用，发布说明必须写清已测名单。组件的独立安装体积、冷启动、空闲资源、断网追信、收到至启动耗时、费用与重试次数均需测量，不预填收益。

本机优先做不联网的拒收与恢复测试，再在单独批准的合成空间里执行。即使没有可用腾讯邮箱，本机路径也应成立。两条路线均纳入 R2，分别验证、分别回退。

## R2 的包装选择

[Claude Code 官方插件说明](https://code.claude.com/docs/en/plugins) 提供组合分发 Skill、MCP 等组件的先例。[MCP 架构](https://modelcontextprotocol.io/docs/learn/architecture) 描述宿主、客户端与服务端的连接。建议把接单组件放在插件中，后台收信与唤醒按宿主能力单独核验。此依据不证明其他宿主支持相同清单、退出后仍能接单或当前已通过安装测试。

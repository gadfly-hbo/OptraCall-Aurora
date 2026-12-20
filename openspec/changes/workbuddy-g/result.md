# Aurora for WorkBuddy · WB-G 工程记录 · #163

2026-12-20，Mac mini。主线及 WB-F 继承点见 spec.md。授权工程范围使用本地暂存候选 E，树 `a9bc6a888c78d08fa30b0415b48b98511e991586`。本记录与任务勾选最后补入。产品整体尚未验收。未进入 WB-H，未发布、安装到日常环境、创建 PR、跑远端 CI 或声称已合并。

私有原始证据在同一视觉评审目录的 Aurora-WorkBuddy-WB-G-163。文件按 A–E 保留原始失败与核定，旧版同名证据在相应字母目录。固定包为 Aurora for WorkBuddy.zip（macOS arm64，Node 26.14.0，SHA-256 `01cd27c8bf905c36f69036d8a871969e1d806e263a72930d411411ecdbcbaf5e`）。见 frozen.log、dom.log、baseline.log、narrow.log、demo 原图、candidate-E、tree-E、zip-D.log、zip.sha256。仅工程包，未做签名、公证和外部分发验证。

## 原条目、实际入口与差异

| v1.1 基准及预期 | 实现、实跑与截图 | 结果与范围 |
| --- | --- | --- |
| WB02-01 · A 安装、信任、首次打开 | package-workbuddy、Aurora.command、setup、installer → 本机授权页 → 任务信箱。install、waiting、zip-connected、zip-empty、zip-reopen | 清洁 HOME 通过。包内有 Node、连接器、面板、可选 Skill、语义适配、worker 和契约。无独立端、Pi、密钥或推理自检。未内置独立 Python 语义运行环境，缺少时仍可用关键词。 |
| WB02-02 · failure 失败后续办 | workbuddy-host、install 及 setup.js，workbuddy-install.test、ziptest-6。仅声明支持 Apps 且完成初始化的在用进程提供连接证据。重新检查、重连、首次握手无 Apps、协议不兼容均有区分 | R6 引导式。打开解压目录内的 Aurora.command，在 WorkBuddy 添加和信任单项配置，返回检查连接。保留其他连接器。连接器之外的安装、账号、登录状态不能推断。未改日常注册或代操作宿主信任。 |
| WB02-03、WB08-01 · B 识别原空间、同主体、两种顺序 | workbuddy-panel、browser、portability。choose、zip-custom、ziptest-7，实际独立 Host 首建 → 退出 → 安装版按宿主提供的 AURORA_DATA_DIR 识别，也支持默认路径。反向由独立 Host 选择 WorkBuddy 的个人空间目录。独立空间拒绝复用测试 | 同机本人、已核实同一目录的服务和记录通过。自定义目录须由启动环境明确提供，无法发现未告知的目录。工作台更多选项给出目录。无原端一键接入。不等同任意账号和任意位置通用。 |
| WB08-02 · switch 等待原入口安全释放 | inspectWorkBuddySpace、选择记录、Core 租约。busy、changed、settings、workbuddy-portability.test、check.log 中 WB-B 的 pending、mail、maintenance、copy 等 | R1 安全轮流通过。占用时保留原操作，不杀任务、不复制。释放后重试，核实数据库文件身份、代次和归属，失效时重新选择。两个独立可写 Host 同时在线不支持。 |
| WB08-03 · mixed 核对备份、恢复和混合拒绝 | 更多选项 → 备份空间 → 选择文件 → 预览恢复 → 确认替换。preview、restored、mixed。backup-http 的内部可选预览回调在 Core 解包核验后用只读连接和本人原件回执列出个人知识草稿、修订和基线，同时列说明书草稿数 | 纯空间通过。预览过期或期间写入拒绝。恢复保留原目录，撤销旧页面、操作卡片、使用范围、迟到请求。含 Pi 历史拒绝，返回独立应用核验。不合并、不转移聊天和连接凭据。 |
| WB08-04 · 升级、回退、移除 | 安装页 → 更新与卸载，workbuddy-install.test、review/C/probe.log。运行中拒绝，校验后切换，损坏输入包拒绝，有可信上版且当前安装身份可核实时可从程序文件损坏回退，保留损坏目录 | 在同协议同 schema 工程包上通过，未证明未来任意版本兼容。卸载前手动从 WorkBuddy 移除连接器。卸载保留业务目录，原端可重开。重装不接受旧注册，不把握手当作业务身份。 |
| WB10-01 · 杭州至南京 | workbuddy-portability.test、workbuddy-cases、desk、standard、case。三任务、建议比较后采用、选标准交接、V1 缺项、补交 V2 通过并完成、客流报告及自办完成、暂缓签约与复看、V4 南京复用 | 合成业务及 UI 分段通过。决定可附本人明确选定的本 Case 任务正式版标准，服务端复核版本、归属和引用资格，拒绝伪换。旧交接与决定均保留 V3。没有向模型提供本机依据。 |
| WB10-02 · 南京双端接续 | workbuddy-continuation.test，独立端 → WorkBuddy 本机工作台登记报告、附件并提炼为选址标准修订草稿 → 关闭后在独立端原任务「交付与验收」查看阶段报告、下载原件、继续空间草稿、核对并确认 V5、记录决定 → 返回工作台查同一决定。wb-saved、desktop-report、desktop-original、desktop-compare、desktop-narrow、desktop-references、desktop-confirmed、desktop-decision、wb-decision | 隔离两端页面通过，附件逐字节一致，旧任务仍引用 V4。重复提交同一确认只取回原版本。同名任务无串读，错主体参数、错空间、错任务、错报告、错修订、过期任务版本和错误比较凭证均拒绝。页面不传入任意草稿正文。 |

## 独立端入口追加授权

依 Checklist「开工和变更控制」第 26 行，已记录影响、兼容和回退（私有 desktop-scope.md），取得用户追加授权并在 #163 记录。对照冻结 B 的本人报告、修订预览、确认与决定，见 desktop-demo2.log 和 C/desktop-demo 原图。采用独立端现有 Panel、Dialog、记录决定表单，报告仅在有相关记录的原任务展示。个人草稿直接进入对照，新增范围仅含查看、保留和确认，修改仍在 WorkBuddy。独立端原有交付列表和验收动作保留，无报告的任务不增加常驻卡片。没有新增独立端全局入口或一键切换。

WB06-02 核对受影响引用。私有 saved-reports-http 从 Host 获取本人和真实目录，固定到任务、报告和个人草稿版本，重新读取原件并复用 space-knowledge 中的资格、比较和确认。独立端和 WorkBuddy 共用 space-reports 原件回执及 knowledge-notebook，独立端不装载连接器。确认列出旧新正文、范围、适用条件、摘要、别名等变化、新增或沿用原件、引用对象和版本。只走既有知识确认命令，不改表、SDK、后台、模型授权。撤回入口及私有路由可回到原交互，已保存资料和确认记录保留。

## 保护与验证

- IN01–02 沿用 B 的 stdio 和 Apps 白名单、本机 UID 与本人确认边界。连接状态只来自存活握手和故障码。未将真实宿主账号当作已验证身份。普通卡片仅携带提案。本机能力令牌不进入工具返回。IN03–05 程序与连接分别持锁，工作空间在办理期间独占，重新进入重验身份和版本。分开业务记录、安装身份、临时授权、个人状态和外部建议。IN06 无第三方变动。IN07 以隔离实跑和非作者独立核验约束结论。
- Host 管环境和执行资格。Agent 自主起草，沿 F 仅用当前对话明确提供的内容。复用既有 Core 命令及原生备份能力。默认引导、自动检出、手工选择和一次确认，避免反复配置。未新增模型调用或授权，未操作日常 WorkBuddy、真实业务或远端设备。
- E 的 npm run check 含类型、导入边界、881/881、生产构建与 smoke。含 BACKUP actual SDK 原生消息与草稿、B08、后台占用及无模型检查。D 的 Node 25.9.0 WorkBuddy 工程 61/61，包内运行时选可独立搬运的 Node 26。package.log 和 package-offline.log 分别确认目录外运行、有语义和无语义降级。ziptest-6、7 实跑解压后的内置 Node、安装、MCP 握手、打开、写入、重开、卸载。仅拦截系统浏览器打开动作接入隔离 Chromium，未测试 Finder 双击、真实 WorkBuddy 登录和系统信任弹窗。
- B 完整浏览器 368/368。C 重跑 WorkBuddy 7/7 和受影响原端 122/122。D 新增生产接续入口和双端浏览器测试，完整浏览器 369/369。E 补全对照内容后重跑双端接续、原端交付验收和恢复 21/21，见 browser-D.log 和 browser.log。D、E 之间只变动独立端私有路由、其 UI 及对照断言，WorkBuddy 分发包不变。原版七项摘要在 B 均一致。C 的 original.log 记录预览回调导致服务摘要变化。追加授权后 original.log 对原版服务 main.mjs、客户端 app.js 保留两项 FAILED，归因于原端新增本人报告入口和私有路由，其余五项仍相同，未改原基线。
- 保留 A 的模块加载边界失败、Homebrew Node 25 动态库问题、标准选择弹窗失败。B 首轮独立复核不通过。原始失败见 A、continuation1–2（夹具缺协作版本、入口尚未实现时返回 405）、review/B、g*.log、red、ziptest-2。C 修复实际目录传递、变更后重选、预览列项、损坏回退和握手错误提示。ziptest-4 在收件箱等待草稿任务失败，ziptest-5 经“全部任务”验证原记录。基准脚本首次遮罩定位及窄屏旧 04 导航差异保留。C 范围复核通过后用户追加批准入口。D 双端通过，独立复核因未展示受影响引用及部分字段不通过。red/continuation-red.log 复现，E 复验与非作者核定通过。见 review/B、C、D、E 的独立报告。

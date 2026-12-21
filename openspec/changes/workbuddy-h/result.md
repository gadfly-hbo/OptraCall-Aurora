# WB-H · 工程集成前回执

[#164](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/164) · [范围](spec.md) · [清单](tasks.md) · [39 项对照](matrix.md)。2026-12-20，Mac mini，本地分支 codex/workbuddy-h-164。**受控工程范围复核通过，21 项通过、17 项限定通过、WB10-03 待验证。** 范围审批与排除项已核。明确候选截图确认、工程集成、实际 CI 和结案未执行。无发布、日常设备采用、模型质量或用户产品验收结论。

## 受验身份及增量

相对 main 2adb911e1779ff2d3afd14313b7dd3e228b3ffad。#163 完整暂存树 b2b301e6bf846076c220d209831a561c723b6443 的 67 项先逐文件核验。私有目录 Aurora-WorkBuddy-WB-H-164 含 frozen.log、inherited.log、tree-*、candidate-*.sha256 及二进制差异。下列为树对象，不是提交。

| 树 | 状态与变化 |
| --- | --- |
| A 2d830b870092fe30a62f6536836bc418208ddf4c | 完整 A–G 与 H 初始范围和清单。WB06-04 复核失败 |
| B ec74681f45eba2b3413bb171048bd23246fb7e61 | 加 WB09-03 同名复看测试。语义缺陷仍在 |
| C 3d27990375504b571bbdd2ba345e130ec925ad4e | 修正本人页启动环境、补回归及清单，69 个文件。独立复核以此为产品候选 |
| final | 仅更新 H 清单及新增矩阵、回执。用 tree-final、candidate-final.sha256 和工单索引映射，须另核记录差异 |

## 复现与验证

- Node 26.14.0，macOS arm64，Chromium headless shell 1200。合成数据，未访问日常业务，未调用模型。A 的 npm run check 881/881、npm run build:workbuddy、全量浏览器 369/369。见 check.log、build.log、browser.log。以独立 HOME、TMPDIR 和 AURORA_BROWSER_BUNDLED=1 执行 node --test --test-concurrency=5 tests/browser/*.test.mjs。WB_C_SHOTS 至 WB_G_SHOTS 分目录留原图。B 最初定向命令的文件变量被 shell 循环清空，空参数进程已停止，退出 137，无结果，保留 portability.log。明确指定 tests/engineering/workbuddy-portability.test.mjs 后 5/5，见 portability-B.log。
- WB09-03。两个同名到期节点，工作台办完一项后独立 Host 只剩另一项。独立 Host 办完另一项后，工作台重开无到期，旧稍后提醒被拒绝。只核业务节点，个人已读和延后不改变完成事实。未测系统通知投递。
- WB06-04。直接 Runtime 的别名查询曾命中，面板启动的子进程缺少已有配置，只查关键词。见 review/sem.log、red.log。C 的 requestLocalView 仅透传进程已配置的绝对 AURORA_SEMANTICA_PYTHON 路径。沿用已有可信运行环境前提，不从工具选解释器，不传整套环境，不修改依赖或 SDK。见 green.log、review/sem-C*.log。撤回该增量将恢复面板仅关键词的缺陷，无数据回滚。
- C 重新 npm run check，类型、边界、883/883、构建及 smoke 通过。npm run build:workbuddy 后对 G 的 17 个产物仅 dist/server/workbuddy.mjs 在包内变化，摘要 cc3007be14162ec021b42eaadd4b393fd8c3f8d03061afb5701f97def33519d6。独立端等 7 个产物与 G 完全一致，G 已获准入口导致的原始两项差异仍保留。见 check-C.log、build-C.log、bundle-C.sha256、dist-C.log。C 重新跑 tests/browser/workbuddy-*.test.mjs 8/8，browser-C.log。无页面、独立端、公共契约或存储变化，其他 361 项沿用 A，不把 A 记成 C 重跑。
- C 经 scripts/package-workbuddy.mjs 打包、解压。online 与 offline 两套干净 HOME 使用包内 Node，运行安装页、模拟 MCP Apps 客户端握手、实际连接器与本机子进程、保存、重开、检索、卸载保留数据。仅将系统打开动作导向隔离浏览器，未从 Finder 双击、签名或真实登录。已配置 Semantica 0.7.0 时“周转频率”命中“周转口径”一项，缺配置时别名零项、正文“库存”可找到。见 package.sha256、两目录 check.mjs、open.mjs、test.log 及 zip-* 原图。单包不含 Python 语义运行环境，需由可信环境另行提供，基础记录与关键词可独立使用。
- 非作者 wb_h_review 独立从冻结材料导出预期，检查 A 全量、B/C 增量及真实入口。见 review/review-C.md、review/SHA256SUMS，复制后 197 项校验。独立浏览器 8/8、C host 20/20、同名节点和配置正反例另列。A/B 失败保留。

## 界面与保护边界

1. v1.1 九项输入校验，12 项演示、24 项局部、3 项按规格。baseline/ 内浏览器实操 20 个场景两种视口和候选 04。见 demo.log、narrow.log、dom.log、desktop.log。首次 04 窄屏点隐藏导航超时，保留失败。加载窄屏原图后改从可见入口检查，非作者复核见 review/04-2.log。安装区宽 520，主按钮约 42。原型的模拟宿主与底栏不进入产品。宿主面板实测夹具宽 390，发起后在受控浏览器办理，默认单列最大 760。1440×900 展开三栏，810×800 两栏，390×780 逐层返回。原端接续在原任务「交付与验收」。原图 C 至 G 来自 A，C 产品界面资源未变，启动路径以 online、offline 新图为准。截图确认仍待后续。
2. IN01/06 沿用 MCP stdio、Apps、官方 SDK 与既有语义适配。IN02/05 Host 管安装、本人、租约、代次、来源、原件与版本。连接器存活不代表账号身份。聊天仅提议，正式命令走本人页，使用系统本人独占的本机环境。切换账号应单独关闭本人页。未证明宿主其他工具、终端或记忆隔离。IN03/04 外部 Agent 自主组织用户本次提供的内容，不传本机资料或新增 Pi 会话。本人页起草仍需手动发送，操作码仅定位，提示及执行可见。一次确认、仅补失败项和已存草稿接续减少重复操作。IN07 见 39 项的拒绝、停止、冲突和恢复证据。
3. 实机历史限 WorkBuddy 5.13.2 的 B 信任与枚举、C 五次含首次 429、F 四次含首次未发现工具及后续真实起草。未重验最新包真实客户端、跨会话自动绑定、宿主持续授权、双写或端到端模型质量。未扩大 B–G 身份或资料权限。两端按安全轮流，反向使用需独立端明确指定原空间目录。

## 旧证据保留

参见 [A 租约](../workbuddy-a/result.md)、[B 接入](../workbuddy-b/result.md)、[C 丢稿与重复提醒](../workbuddy-c/result.md)、[D 交接及验收](../workbuddy-d/result.md)、[E 来源继承](../workbuddy-e/result.md)、[F 续报及补办](../workbuddy-f/result.md)、[G 安装、备份与独立端接续](../workbuddy-g/result.md)。各阶段原始日志、反例、纠正及未证实事项仍在对应私有目录。历史实机不替代新候选验证。未创建 PR、推送或修改主线。

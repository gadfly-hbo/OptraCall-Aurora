# OptraCall-Aurora

**当前：** 用户已授权MAIL（[工单36](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/36)）；CASE-TRANSFER由PR35/#34最终回执交付。MAIL按[ML01–09](openspec/changes/mail/spec.md)接新信箱与现有业务，候选尚待完整复核/截图确认及Git交付，两Mac不操作；下列旧阶段文字按历史阅读。

**TASK-ALIGN当前执行覆盖：** 用户已明确继续[工单32切片](openspec/changes/task-align/spec.md)，前置工单30已实际交付（main86259f4，回执7520514499）。本包只实现独立Task整链／首次关联／最小UI，状态与实际CI／产品截图门禁以工单32最新回执为准；完整MAIL、G/S、自办完成、I04D及两Mac不在本包。下列第一步／原阶段文字按历史身份保留。

**持续做出更好的决策**

2026-12-08 · 产品方案与候选04已确认，现执行[第一步：正式增量与工程衔接](openspec/changes/case-gsa-alignment/spec.md)。完整阶段与交付见[总计划](docs/v0.1.0-execution-plan.md)；[原准备确认](docs/preparation-acceptance.md)保历史身份，不重复初始化。

OptraCall-Aurora的双核心是Case任务管理与知识资产。已确认新方案：G目标可独立管理，Case可选准确主G和Case内轻策略S，A就是同一Task；Task可无Case，之后按资格首次关联一个主Case，其他Case只读参考。独立Project和独立战略管理退役，节点／约定／成果由Case／Task承接并保准确历史。专业执行与知识内容生产交外部，Pi统一支撑管理辅助。以下生产状态与目标方案分别记录。

| 项目 | 当前决定 |
| --- | --- |
| 新产品 | **OptraCall-Aurora** |
| GitHub | [gadfly-hbo/OptraCall-Aurora](https://github.com/gadfly-hbo/OptraCall-Aurora)；Git remote `https://github.com/gadfly-hbo/OptraCall-Aurora.git` |
| MacBook | `/Users/huangbo/Dev/OptraCall-Aurora` |
| Mac mini | `/Users/bendandebaba/DevWorkSpace/OptraCall-Aurora` |
| 品牌与外观 | 品牌理念不变；蓝色系，亮／暗可切换，首次使用默认亮色 |
| 开发方式 | 沿既有Aurora工程＋旧OptraCall白名单精选复用；云端主开发，两台Mac由用户手动采用上游main |

**当前UI输入：** [已确认04及正式覆盖](docs/ui-baseline.md)、[随仓离线Demo](reference/ui/case-gsa-04/README.md)。用户已授权先做正式合同／覆盖与工程衔接；本步不实施产品改造／数据转换／真实产品回归和截图／I04D，也不操作两台Mac。未来产品截图门禁按工程规范执行。

从[资料包总览](docs/DEVELOPMENT-PACKAGE.md)开始阅读，开发 Agent 先读 [AGENTS.md](AGENTS.md) 及[工程规范](docs/engineering-workflow.md)。

工程检查先运行 `bash scripts/run-with-node.sh node --version` 和 `bash scripts/run-with-node.sh npm run check`；仅缺当前要求的工具链／依赖时才运行 `bash scripts/codex-setup.sh`。首选隔离Node26.14.0（最低25）。当前产品构建及启动见[已交付产品入口](docs/macos-launchers.md)和[工程底座](docs/engineering-foundation.md)，不按准备阶段措辞重装环境或设备。

- [产品与品牌](docs/product-and-brand.md)：双核心、职责和品牌身份。
- [整套开发计划](docs/development-plan.md)：前端、后端、知识、复用及阶段依赖。
- [完整方案索引](docs/reference-index.md)：12 组 Spec、112 主模块、542 子决定、CPT38、KC48、v13 及历史原件。
- [复用评估固化](docs/reuse-baseline.md)：RU20、Semantica SM11、FE15／BE15／EN10 的确认身份与原字节。
- [品牌视觉增量](docs/brand-visual-delta.md)：蓝色及默认亮色覆盖条款；原 v13 保持原字节。
- [初始化与双设备计划](docs/initialization-and-devices.md)：推送、初始化、云端环境、三项 command 及设备采用顺序。
- [规则继承说明](docs/rule-inheritance.md)：核心理念延续、新旧规则边界。
- [Codex云环境清单](docs/cloud-environment-setup.md)：原创建说明保留；当前云环境已验证，不重复创建。

当前已交付Host／SQLite／workspace、macOS启动器、I01、I02A/B/C、I03T/B、I06F与I04H；生产已有旧关系下的Case／Project／Task轻管理、Brief、文件和manual交接，默认产品入口仍为 `http://127.0.0.1:4319/cases`，根路径仍404。新关系／04邮箱UI、G／Case-S／星图、I04D交付及I04A验收、知识／Pi／Semantica／云／市场仍按后续切片实现；not_connected不冒作Host失败。实际Git／CI、设备采用和产品验收分别看正式回执，旧原型／PASS不代表新方案已落生产。

本包的当前规范在根目录与 `docs/`；`reference/optracall/` 保存旧资料原文，不能作为第二套工程规则。身份／外观冲突按本次明确用户决定和增量规范处理，其余已确认决定沿用。来源与完整性见 [provenance](provenance/README.md)。

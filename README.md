# OptraCall-Aurora

**持续做出更好的决策**

[Aurora 产品矩阵与架构边界](docs/product-matrix.md) · 产品族最高层架构依据与修订记录

[版本管理与发布管理](docs/version-management.md) · 独立端与各宿主插件独立编号、分别发行。规划目标、工程候选、已发行版本和设备实际运行版本分别记录。 [第二阶段操作与恢复](openspec/changes/version-phase2-f/operator.md)

[历史 0.1.0 工程候选](docs/release-0.1.0.md) · [安装、隔离运行与回退](docs/release-0.1.0.md#隔离运行) · [工程回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/102)

Aurora 用 Case 管理决策和行动，用知识资产保存可回查的依据。从首页或任务入口可独立撰写 Task，也可从 Case 的目标与策略安排 Task。决策星图显示已有关系。历史 Project 只读保全。知识、说明书、外发、交付和验收保留各自的准确版本。

本地管理可离线运行。需要时再配置统一管理助手、语义检索、云知识或私有任务市场。外部协作者承担专业执行与内容生产。工程候选、实际服务、设备采用与最终产品验收分开记录。

| 项目 | 当前决定 |
| --- | --- |
| 新产品 | **OptraCall-Aurora** |
| GitHub | [gadfly-hbo/OptraCall-Aurora](https://github.com/gadfly-hbo/OptraCall-Aurora)；Git remote `https://github.com/gadfly-hbo/OptraCall-Aurora.git` |
| MacBook | `/Users/huangbo/Dev/OptraCall-Aurora` |
| Mac mini | `/Users/bendandebaba/DevWorkSpace/OptraCall-Aurora` |
| 品牌与外观 | 品牌理念不变；蓝色系，亮／暗可切换，首次使用默认亮色 |
| 开发方式 | 任务分支经 PR 和 CI 集成到 main，设备采用由用户另行安排 |

**当前 UI** 见[实机、已批准规格及增量 Demo 的适用范围](docs/ui-baseline.md)。独立端从实际监听地址进入，默认端口 4319。

从[资料包总览](docs/DEVELOPMENT-PACKAGE.md)开始阅读，开发 Agent 先读 [AGENTS.md](AGENTS.md) 及[工程规范](docs/engineering-workflow.md)。

工程检查使用 `bash scripts/run-with-node.sh node --version` 与 `bash scripts/run-with-node.sh npm run check`。固定候选构建后再运行 `bash scripts/run-with-node.sh node scripts/verify-candidate.mjs`。浏览器检查与可选运行环境见[版本说明](docs/release-0.1.0.md)。

- [产品与品牌](docs/product-and-brand.md)：双核心、职责和品牌身份。
- [整套开发计划](docs/development-plan.md)：前端、后端、知识、复用及阶段依赖。
- [完整方案索引](docs/reference-index.md)：12 组 Spec、112 主模块、542 子决定、CPT38、KC48、v13 及历史原件。
- [复用评估固化](docs/reuse-baseline.md)：RU20、Semantica SM11、FE15／BE15／EN10 的确认身份与原字节。
- [品牌视觉增量](docs/brand-visual-delta.md)：蓝色及默认亮色覆盖条款；原 v13 保持原字节。
- [初始化与双设备计划](docs/initialization-and-devices.md)：推送、初始化、云端环境、三项 command 及设备采用顺序。
- [规则继承说明](docs/rule-inheritance.md)：核心理念延续、新旧规则边界。
- [Codex云环境清单](docs/cloud-environment-setup.md)：原创建说明保留；当前云环境已验证，不重复创建。

本包的当前规范在根目录与 `docs/`；`reference/optracall/` 保存旧资料原文，不能作为第二套工程规则。身份／外观冲突按本次明确用户决定和增量规范处理，其余已确认决定沿用。来源与完整性见 [provenance](provenance/README.md)。

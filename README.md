# OptraCall-Aurora

**持续做出更好的决策**

开发前准备资料包 v0.1 · 2026-12-05 · **用户已确认，当前进入工程骨架初始化**。原批准基线见[确认记录](docs/preparation-acceptance.md)，本轮实现与交付见[工程任务](openspec/changes/engineering-skeleton/tasks.md)。

OptraCall-Aurora 是以 Decision Case 为核心的任务管理与知识资产中枢。支持「Case → Task」和「Case → Project → Task」两种组织路径；专业执行与知识内容生产交给外部 Agent 和人工，产品负责上下文、任务说明书、外发、交付验收及知识治理。Pi 保留并支撑管理辅助。

| 项目 | 当前决定 |
| --- | --- |
| 新产品 | **OptraCall-Aurora** |
| GitHub | [gadfly-hbo/OptraCall-Aurora](https://github.com/gadfly-hbo/OptraCall-Aurora)；Git remote `https://github.com/gadfly-hbo/OptraCall-Aurora.git` |
| MacBook | `/Users/huangbo/Dev/OptraCall-Aurora` |
| Mac mini | `/Users/bendandebaba/DevWorkSpace/OptraCall-Aurora` |
| 品牌与外观 | 品牌理念不变；蓝色系，亮／暗可切换，首次使用默认亮色 |
| 开发方式 | 新仓新骨架＋白名单复用旧 OptraCall；云端主开发，两台 Mac 后续手动更新 |

**当前 UI 输入：** [邮箱式新版基准与最小增量](docs/ui-baseline.md)。现只固定该输入与规格，产品代码对齐、真实回归和截图验收、I04D 暂缓；开发方案还将由用户调整。以下准备阶段说明保留历史身份，实际交付见当前工单。

从[资料包总览](docs/DEVELOPMENT-PACKAGE.md)开始阅读，开发 Agent 先读 [AGENTS.md](AGENTS.md) 及[工程规范](docs/engineering-workflow.md)。

工程安装与检查：在仓库根运行 `bash scripts/codex-setup.sh`。之后可运行 `bash scripts/run-with-node.sh npm run dev` 启动本地API，或 `bash scripts/run-with-node.sh npm run check` 验证。首选Node26.14.0 LTS（最低25），安装在项目隔离目录。详细命令、数据与范围见[工程底座](docs/engineering-foundation.md)。

- [产品与品牌](docs/product-and-brand.md)：双核心、职责和品牌身份。
- [整套开发计划](docs/development-plan.md)：前端、后端、知识、复用及阶段依赖。
- [完整方案索引](docs/reference-index.md)：12 组 Spec、112 主模块、542 子决定、CPT38、KC48、v13 及历史原件。
- [复用评估固化](docs/reuse-baseline.md)：RU20、Semantica SM11、FE15／BE15／EN10 的确认身份与原字节。
- [品牌视觉增量](docs/brand-visual-delta.md)：蓝色及默认亮色覆盖条款；原 v13 保持原字节。
- [初始化与双设备计划](docs/initialization-and-devices.md)：推送、初始化、云端环境、三项 command 及设备采用顺序。
- [规则继承说明](docs/rule-inheritance.md)：核心理念延续、新旧规则边界。
- [新Codex云环境创建清单](docs/cloud-environment-setup.md)：本轮入仓后由用户手动创建，setup与核验已备好。

本轮骨架提供独立SQLite/workspace、只读本地API、React/类型化客户端接缝及工程检查/CI定义。默认仅监听127.0.0.1:4319，尚无产品首页或业务CRUD；正式v13界面、Pi/语义引擎/云/市场及完整业务切片仍待实施。实际检查与CI状态以本轮任务结果为准，不从配置文件存在推断通过。随后连接新云环境、配合两Mac及三项command，推进全面开发。资料包编制时的旧阶段文字按确认记录及本轮工程记录解释，旧原型/旧PASS不变成新产品成绩。

本包的当前规范在根目录与 `docs/`；`reference/optracall/` 保存旧资料原文，不能作为第二套工程规则。身份／外观冲突按本次明确用户决定和增量规范处理，其余已确认决定沿用。来源与完整性见 [provenance](provenance/README.md)。

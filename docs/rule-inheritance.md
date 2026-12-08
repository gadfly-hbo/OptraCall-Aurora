# 工程规则继承说明

2026-12-05。新入口为根 [AGENTS.md](../AGENTS.md)，详细规则唯一来源是[工程规范](engineering-workflow.md)。旧原文在参考目录完整保存，来源 SHA 见 provenance。

| 旧核心 | Aurora 处理 |
| --- | --- |
| Host 管环境、Agent 自主执行、优先复用 Pi、减少人的操作 | 完整保留，并按「管理中枢＋外部专业执行／生产」界定职责；不减少 Pi 管理辅助能力 |
| 统一会话 Interface v3、IN01–07 | 保留生命周期、owner、权限、取消、native、UNKNOWN、导入约束及真实接入验证；旧实现仅为白名单来源，不声称新仓已有接口 |
| 官方 Pi／Semantica 原包与用户精确版本 | 保留 Pi 1.4.0／Semantica 0.7.0 初始基线、不改包／不自建平行 Runtime、升级及回退验证规则 |
| 连续 SDD、适用 TDD、目标清单和实际路径 | 保留；文档只做相称核验，本包不安装无关依赖或伪造测试 |
| 冻结 Demo 阅读、生产组件映射和逐项 UI 对照 | 保留；当前基准及明确覆盖见[UI 基准](ui-baseline.md)，原批准文件不回写 |
| 全部作者之外的独立复核、PR 前真实产品截图确认 | 保留适用门禁；本包无产品 UI 变更，不要求重演旧产品截图 |
| 发单／领取／候选交接／返工／PM 集成 | 保留实际授权、明确写入归属与完整 SHA；目标仓改 Aurora，首次文档入仓不要求不存在的既有工单／CI |
| Git／CI、设备采用和用户产品验收分开 | 保留；新仓尚无运行检查，未来按新骨架落实，旧 PASS 不接续 |
| 数据权限、敏感出口、副作用、证据保全 | 保留；不从开发授权推导私密资料公开、访问正式设备或服务切换 |
| 新名称、仓库、两台 Mac 路径和视觉 | 按本次用户明确值替换活动规则；旧规范及原稿保留历史身份 |
| 旧 JSON／项目内 Task／三目录／分析与核算消费者 | 不作为新版前提；新仓不承担旧业务迁移或 legacy 模式，旧能力按复用／外移／退役矩阵处理 |
| 旧 Qoder 工作区、反馈目录、工具加载证据 | 不虚构 Aurora 路径或已加载；后续需要时按真实环境指定与验证 |

规则文件存在、工具支持入口、实际读取规则、工程交付、设备已运行和用户验收是不同事实。原事故、FAIL／UNKNOWN、例外和更正继续保留；旧授权仅说明原任务，不自动授予新外部动作。

原文：[旧 AGENTS](../reference/optracall/AGENTS.md)、[旧工程规范](../reference/optracall/docs/engineering-workflow.md)、[历史](../reference/optracall/docs/engineering-workflow-history.md)、[旧会话接入](../reference/optracall/docs/agent-session-integration.md)。

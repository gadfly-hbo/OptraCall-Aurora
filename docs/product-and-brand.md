# 产品、仓库与品牌基线

2026-12-05。依据用户本次明确决定；此前确认的产品职责保持。

| 字段 | 固定值 |
| --- | --- |
| 产品名称 | `OptraCall-Aurora` |
| 唯一新产品 remote | `https://github.com/gadfly-hbo/OptraCall-Aurora.git` |
| 仓库标识 | `gadfly-hbo/OptraCall-Aurora` |
| MacBook 代码目录 | `/Users/huangbo/Dev/OptraCall-Aurora` |
| Mac mini 代码目录 | `/Users/bendandebaba/DevWorkSpace/OptraCall-Aurora` |
| 品牌理念 | **持续做出更好的决策** |
| 品牌色与主题 | 蓝色系；亮／暗切换；首次使用默认亮色 |

旧路径方案中「产品仍叫 OptraCall／名称和新仓待定」仅为当时记录，现由上表替代。旧原文及文件名保留，不全局替换已批准文件。包内仍出现 OptraCall 的原稿、原型、符号、旧 Issue 或路径，均按来源身份理解。

## 产品职责

双核心是 **以 Decision Case 为中心的任务管理＋知识资产**。战略与目标是可引用的确认内容，不阻塞 Case 建立或推进；项目是可选组织层，允许 Case 直接建 Task，也允许经 Project 组织 Task。

Task 是业务管理对象，Pi 会话是管理辅助交互，二者独立。产品负责写好任务说明书、准确上下文引用、外发协作、交付保全与验收；专业战略制定、目标内容生产、分析和专业任务执行由外部 Agent 与人工承担。外部通用 Agent 可独立使用知识 MCP，不要求先建立 Task。

Pi 保留，支撑说明书、摘要、管理建议等已授权辅助场景；不退化为只读历史，也不恢复旧内置专业分析执行链。Semantica 保留为知识语义支撑组件，其派生图不成为正式原件、准确版本或发布授权的权威。

知识生产侧和应用侧双向独立，通过知识交付契约衔接。本地负责接收、确认、版本和治理；云端负责选定的发布副本、授权、撤回及只读知识 MCP。云端不自动同步整个本地库或全量 Case／Task，不替生产侧做专业生产。正式接收不等于云端发布。

## 工程方向

采用新仓新产品骨架，按已批准矩阵精选复用旧实现，避免把旧 App、旧业务模型或完整运行时搬进新仓。旧版未投入实际使用且已由用户封存，不承担 legacy 模式、旧 JSON／Task、旧会话指针迁移。旧仓继续作为只读参考来源。

本地优先，React／TypeScript 前端、Node／TypeScript 模块化管理核心、一份新版 SQLite＋文件，Pi 统一接入；云知识服务单独部署。四点工程理念仍是 Host 管环境、Agent 自主执行、优先复用 Pi、减少人的操作。具体职责、版本、权限和交付规则以[工程规范](engineering-workflow.md)为准。

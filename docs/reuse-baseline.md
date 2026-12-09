# 代码复用评估确认固化 v0.1

CASE-TRANSFER复用当前Aurora main42aeb8e已有operation/CAS、不可变版本／事件、准确reader、草稿／UNKNOWN和I06F文件原语；节点表单／版本读取从原Project局部组件按Case权威改接，并以已确认04重新对照。未迁入旧OptraCall App、业务Store或JSON账本；本包没有读取Mac旧源码，第三方SDK无新增安装／改造。


2026-12-05。依据用户「将复用评估方案固化」。以下三份最新报告以原字节复制，当前确认覆盖其建议及边界，不代表已迁代码、重跑测试或证明新产品可用。

| 评估 | 固化范围 | SHA-256 |
| --- | --- | --- |
| [语义与分析资产](../reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md) | RU01–RU20；保留旧 v0.1 原稿和前次固化记录 | `65d06ebf42188e765682033b6436e1c2f7188d99a43fde46b26e167478eb7f3b` |
| [Semantica 系统能力补评](../reference/optracall/docs/OptraCall_Semantica系统能力与复用补充评估_v0.1.md) | SM01–SM11，确认保留官方 Semantica 0.7.0；系统能力、旧接缝、实际验证和新去向分开 | `f4e4c63406ce6bacc3dd5a48dacff52891707ce97e744ae0898006ee01fd47af` |
| [前后端与工程底座](../reference/optracall/docs/OptraCall_前后端与工程底座_代码复用评估_v0.1.md) | FE01–15／BE01–15／EN01–10，共 40 组 | `d41f6c02c4a908847f5ed5c04af478a026fb6dbe4d4455b6e4b4693045b74a73` |

对应此次批准副本、用户来源及输入指纹见 [aurora-development-preparation](../reference/optracall/openspec/changes/aurora-development-preparation/spec.md)。上述报告不回写原结果；下一轮如调整，新增版本或增量记录。

## 施工约束

复用分为可取用的小原语、需抽离改造、仅参考设计后重建、交给外部生产侧及退役五类。逐候选迁入时固定旧路径和源身份、接缝与依赖、新权威／权限差异、改造及真实验证；未过新验收不标「复用完成」。

前端复用小组件、准确阅读、Markdown、SSE、草稿和交互原语；按[当前 UI 基准及明确增量](ui-baseline.md)重建 App／页面／全局样式与 DTO 接线。后端复用 CAS、原子文件、来源映射、事件、Pi 接入等基础能力；按[新关系增量](../openspec/changes/case-gsa-alignment/spec.md)演进单库Case／Task／Goal与Case-S、事务及服务权限，保已交付原语与历史Project准确定位，不搬旧嵌套JSON账本。

Semantica 不只等于旧六查询接缝；其 ContextGraph、GraphBuilder、持久化、PathFinder、SHACL 等按报告范围承接。RAG／时间能力、官方 MCP 写工具、Studio 专业抽取／推理及其他入口不能因组件存在就全部启用，尤其不能把官方 MCP 直接暴露为产品只读知识 MCP。图是可重建派生物，原件、准确引用和发布资格由本产品治理。

旧 DomainReferenceStore 可补正文／合并路由的同版本行为不能沿用为 KC48 的同版不可变指纹；旧目的／项目任务权限不能直接当云发布授权；旧 Case 备份不等于新版完整备份。旧 esbuild／CI／command 只取治理原语，不冒称已选新工具链或已兼容新路径。

## 证据限制

RU20 所引四组旧测试 41 项通过，发生于旧候选和 Node 24；它不是目标 Node ≥25、新仓、云 MCP 或完整 Semantica 的验收。两份补充评估主要是源码／官方资料静态核对，本次未运行组件、安装依赖、迁移代码或重跑旧测试。旧原始测试输出与复核报告按原任务身份保存；未随包携带的历史证据在 provenance 登记，不能将不可访问的历史输出宣称为新仓 PASS。


MAIL（工单36）复用现Aurora Task/Brief/Collaboration领域服务、command/CAS/可靠operation、稿与准确reader及Dialog/Markdown叶，不另迁旧App/Store/JSON或Runtime。04仅作为已确认呈现来源，CSS骨架按browser-reading映射重建；首次新增只读信箱投影无业务根/表/写权。MAIL联调发现Case约定引用被Brief本地校验误拒，保真实RED并修自有校验，不改变SDK/依赖。具体候选验证和复核沿MAIL结果记录。

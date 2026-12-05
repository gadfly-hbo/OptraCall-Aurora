# 独立非作者有限复核

2026-12-05 · `/root/platform_reuse_independent` · **CLOSED / PASS（限本轮文档与代表源码事实）**。本复核者未参与候选编写；源只读，临时核对使用`/tmp/platform-reuse-review-*`，仅写本报告。

先读AGENTS、工程规范的官方组件/独立复核规则、[用户原文](../user-source.md)及[PR01–PR05](../../spec.md)，再核固定候选。最终源读取关闭于2026-12-05T06:01:34Z；[候选清单](../candidate.json)SHA-256为`30a73c2cae39124e49e520b72eef2196115d5615bb783afbc75c604031082e1b`。受验15文件按该清单识别，后续spec/result仅限已声明的纯进度和报告入口更新，原受验文本须保留。

| 条目 | 独立核对的预期与实际 | 结论 |
| --- | --- | --- |
| PR01 | 固化上一版RU20，保旧验证范围。approved与before原字节相同：18,069 bytes，SHA-256 `d16b24de9b17ce720e4304373ebd2beb9ec4d0a2dff2ab744392653928a4ac67`；当前稿仅加提示，去提示与原稿相同；Node24/41旧测试边界保留。 | PASS |
| PR02 | 系统能力须分发行静态研究、旧调用、历史实跑和新用途。SM01–SM11齐全；0.7.0与旧main声明0.8.0分开，六操作确为自有query接缝。对照ContextGraph/GraphBuilder/provider/Reasoner/SHACL源码及S2/S3/S4/D17/Studio记录，未把RAG、完整OWL、双时间或Explorer列为已采用；v2叙述FAIL保留。 | PASS |
| PR03 | 补齐前后端/工程模块及依赖、粒度、目标、改造和测试线索。FE01–15、BE01–15、EN01–10连续且不重复，共40组。代表源码支持小组件/准确读/SSE/draft可抽，以及App/CSS/DTO/Task、旧存储和Pi整链需要重组的判断。 | PASS |
| PR04 | 与已确认v13/12Spec、CPT38、KC48、解耦方案及五步路径一致。抽核Case独库、Project内嵌Task JSON、S/G/Feedback旧账本、case-structure-only备份、Pi入口/进程/会话依赖、esbuild及CI，未将旧权威、mock、macOS arm64锁或旧云权限提升为新实现。官方原包/精确版本边界保留。 | PASS |
| PR05 | 固化记录、两份补评及目录导航已提供；目录差异仅修订6→7与三条评估导航。候选均为文档/证据；源与保护指纹不变，无产品代码、构建、配置或运行输入变化，浏览器及真实产品截图门禁有依据不适用。 | PASS |

实际有限核对：[源清单](../source-inputs.json)中369源码/参考项及278保护项全部摘要一致，候选15/15一致；7份当前文档共195本地链接有效，其中92源码行锚在文件行数内、2个Markdown片段命中，缺失/越界/片段错误均0。作者191链接是result新增4链接之前的时点，未混记为本次计数。15文件UTF-8/尾随空白核对无异常。

代码抽核包括BrandMark、dialog/响应面板、Markdown渲染、runtime-client读取/观察、草稿hook及直接imports，Case事务/操作回读、Project创建/Task、Feedback和备份、统一Pi及project-entry/project-session、文件IO、配置、构建/CI与测试fixture。另读旧`fourbase-l2-temporal-projection/research.md`核双时间/来源静态依据，其SHA-256为`1df4183638c94140261f7628ef2e8ccea29caa1e7634c5fb739cfd6831bc1b12`。未发现需修正的实质矛盾或阻断项。

本结论不是369项逐行审核、安全审计、迁入白名单验收或目标系统运行证明。未重跑任何产品测试，未扩大前轮Node24/41条观察；没有安装/导入/运行Semantica，未定位到可供重新核原包的现成安装/源码快照。未启动模型、浏览器、Host、云或其他服务，未执行Git、建仓或依赖升级。历史运行数字只按原记录有限转述；新平台依赖闭包、实际权限、兼容、UI与专业质量仍须在实施中验证。

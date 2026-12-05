# 独立有限复核记录

2026-12-05 · 复核者：`/root/semantic_reuse_independent`，非候选作者；未参与报告编写，未派生子复核者。**结论：PASS，限本轮代码复用评估文档及所述证据范围。未发现须返工的实质问题。** 这不是代码迁入批准、旧工程完整审计或KC48／新仓／云服务验收。

依据为根AGENTS及[工程规范](../../../../../docs/engineering-workflow.md)第2–4、8节，先从[RA01–RA05](../../spec.md)导出预期，再核候选、代表源码及作者证据。候选固定于[11文件清单](../candidate.json)，该清单SHA-256为`a63436a185b317238e99d832e311bb26c9c451ee180d2567afde7c473e0704f2`；本评估文件摘要为`d16b24de9b17ce720e4304373ebd2beb9ec4d0a2dff2ab744392653928a4ac67`。HEAD取来源记录，不执行Git，不以HEAD替代工作区摘要。

**readset CLOSED：完成下列读取与最终指纹检查后关闭读取集合，随后只写本报告。** 源码、测试、规格与固定证据保持只读；复核未重跑产品测试、启动Host／模型／云、安装依赖或写运行资料。只读核对脚本从独立`/tmp` cwd执行，不导入产品模块。

| 条款 | 独立导出的预期与实际检查 | 结论 |
| --- | --- | --- |
| RA01 | 评估应建立在实际函数与依赖上，区分实现和能力上限。抽核了下列源码接缝及直接imports，关键事实与RU清单一致。 | PASS（有限抽核） |
| RA02 | 具体候选须有代码位置、去向、粒度、耦合、改造量与测试映射。RU01–RU20恰20个唯一ID；A–E分档、S/M/L相对范围及各组限制明确，没有无依据复用百分比。 | PASS |
| RA03 | 继承已批准KC48／CPT38及新仓五步，准确身份、正式SQLite、外部专业执行和独立云权威不得被旧实现取代。对照正式Spec和路径文档，报告明确列出尚需新建／重写的接收、存储、发布、授权与投影。 | PASS |
| RA04 | 有限旧测试只证明所测旧行为，须披露环境、隔离与未运行项。命令回执、TAP、测试源码与Node声明核对一致，详见下文。 | PASS（证据核对，未重跑） |
| RA05 | 只输出评估并补总目录；固定输入与源码不变，引用和范围可核。11候选、78源、264保护输入摘要均吻合；目录仅修订5→6及新增评估导航。 | PASS |

实际代码抽核覆盖以下代表函数／接缝，未对78个指纹文件逐行审计：

- `domain-reference-store.ts:327–441`的`register`以sourceId、字符串version及企业范围查重；允许pending_source同版补正文、合并routes／限制，正文hash不同时保冲突。这与KC整数版及完整snapshot指纹有实质差异，RU07判参考重建合理。
- `enterprise-pack-store.ts:954–1238`的prepare／preconditions／confirm沿旧purpose、经营取舍、SAP依赖及authority模块回执；prepare会保存decisions／preview。`studio/store.ts:324`另有旧资产发布准备。报告没有将其当KC逐项材料／知识／语义接收器。
- `studio/validation.ts`、`sap/validate.ts`、`methods/types.ts`、`methods/validate.ts`及`methods/store.ts:151`：旧sourceRef字符串版、自定义排序canonical、canonical YAML和JSON.stringify摘要各有输入域；方法IR主要为conditions／logic／judgment／limits文字及来源类型。SAP验证直接依赖crypto＋yaml，方法Store运行依赖为本目录与Node标准库。报告没有宣称KC27 JCS或通用Compiler已经实现。
- `enterprise-materials-store.ts:67,264`的safeRead、bytes/hash与freezeExact，`studio-operations.ts:25`的先unknown／请求冲突／结果回读，及`studio-extractions.ts`的候选回执，支持机制抽取判断；旧文件／JSON存储仍需按新权威重建。
- `readmodel.py:65,418`、`identity.py`、`query.py:21,88`及`semantic-graph-service.ts:111`：重复键／NaN与Infinity常量拒绝、安全读、输入hash、独占新快照及末写回执可见；查询只有六操作，find为小写子串，遍历有深度／节点／边界。未证明完整KC解析器／JCS、通用自然语言RAG或双时间引擎。
- `semantic-graph-authority.ts:31`、`semantic-context-service.ts`、`semantic-context-port.ts`：旧Project／Task／启用Store与runToken／session准入真实存在，port还有M2记录写分支；不能作为独立云主体鉴权或原样只读MCP。报告的重绑／重建限定恰当。
- `graph_constraints.py:258`实际调用`OntologyEngine.validate_graph`的SHACL路径，范围明示结构与来源／依赖完整性、inference=none；`studio_build.py:27`为选定来源结构投影。结构基础与`studio_extract.py`模型抽取、`studio_reason.py:275`专业规则推理分开归类，未把后者自动恢复到管理运行链。
- `personal-context-reader.ts`、`case-sources-service.ts`、`enterprise-materials-context.ts`、`personal-source-governance.ts`、`studio-original-sources.ts`：准确旧版／hash、分页预算、取消及来源治理可见，同时依赖旧Retention／Case／Project／Task。来源治理自身不读候选正文，不证明可信或云授权。
- `agent-sessions.ts:2`直接导入`src/agent/project-runtime.ts`；runtime在L327启动`scripts/project-entry.mjs`，后者动态导入`src/agent/project-session.ts`。读取session的实际imports可见旧Studio／分析／模拟等专业工具装配；`config-store.ts:287`及`native-session-snapshot.ts:20`支持配置／原生历史机制判断，不能据此原样搬整链。另核calc.py标准库计算、matching／coverage领域结构及sap-method-sessions旧提炼profile，D／E分类有依据。

上述额外闭包读取的`scripts/project-entry.mjs`不在78指纹集合，其SHA-256为`b746997f77be1e7ded151bf68f175c809caa5bfa6f6907c65d07f6fb40eb267d`；`src/host/sap-method-sessions.ts`为`d34ca892dca32a0b3d2b5c94920bac008fd9db0325079cc5b185950432a2711d`。代码图工具未提供，使用cat／sed／rg及只读Python检查；这不构成完整依赖闭包或安全证明。

测试证据核对：读取[命令／环境回执](../selected-tests.json)、[TAP](../selected-tests.tap)及四份测试源码。源码测试数为metric-sap 15、sap-methods-store 14、studio-foundation-content 9、enterprise-materials-freeze-exact 3；TAP恰41条ok、0 not ok，汇总41通过／0失败／0取消／0跳过，与exitCode=0一致。源码使用合成fixture、OS临时根，freezeExact的相对`.local`由回执中的独立临时cwd承接；未见Host／模型／云启动入口。此处核对既有运行证据，未独立重现执行过程。`node --version`实际为v24.22.1，package声明>=25.0.0，限定已正确披露。其余列出的旧测试、全量check、支持Node环境、Python／Semantica、真实SDK／模型、云权限及新仓／KC验收均未由本轮运行证明。旧S2原生MCP缺口与D17模拟Provider／专业收益未证的限制仍保留。

引用与身份检查：只读Python对11候选、78源、264保护输入逐文件SHA-256复算，均无差异；按工作区内容扫描4份当前Markdown共99个本地链接，路径、Markdown片段和源码`#L`界限均有效。作者自查早时点94，随后result增加5个链接，计数相符；不追改旧证据。before目录快照的38个旧链接按原`docs/`上下文解析有效，快照不是新导航。目录对比只出现两处已说明差异。UTF-8／BOM／尾空白核对无异常。

原[self-check-initial](../self-check-initial.json)的“不增加／不新增”断言口径错误及[source-inputs](../source-inputs.json)的两次旧路径定位更正仍保留；它们是检查准备／断言问题，没有据此改源码或伪造产品RED→GREEN。作者当前自查结论未替代本次独立抽核。

本轮只有评估与导航，无产品UI／运行输入变化，浏览器／截图验收有依据不适用。四点原则核对范围限文档建议：保留Host环境治理、统一Pi及Agent自主方法选择；专业生产外部完成；普通K读取不强加Task／逐次人工审批；不新增第二Runtime或云权威。未据此认证旧运行时全链合规。

受验spec／result原文由作者保留；后续仅RA-A03纯进度和本报告入口可更新，并核对最终差异及身份对应。任何实质结论、代码或输入变化均须重核受影响范围。未覆盖项继续保持未验证，本PASS不随导航更新升级为迁入或产品验收。

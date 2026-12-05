# OptraCall旧语义与分析资产代码复用评估

v0.1 · 2026-12-05 · PM-agent：Codex · 状态：**代码级评估与复用建议，未迁入新仓**。

> **当前状态：本版评估已按用户要求固化。** [固化记录](OptraCall_旧语义与分析资产_代码复用评估_v0.1_固化记录_2026-12-05.md)保留原字节及验证边界；新增[Semantica系统补评](OptraCall_Semantica系统能力与复用补充评估_v0.1.md)和[全前后端/工程补评](OptraCall_前后端与工程底座_代码复用评估_v0.1.md)分别维护，不把补评当代码已迁入或目标系统验收。

**结论：旧产品已有值得精选复用的底层实现，最有价值的是文件/准确版本、来源保全、可靠操作、有限图查询与进程治理。旧Studio、参考包和SAP的整体存储/权限/执行流程不能直接承接KC48；新知识领域与云供给边界仍需按已确认模型建设。**

本评估在之前能力盘点上进一步读实际函数、imports、模型和测试，以[已确认KC48](../openspec/changes/management-hub-knowledge-contract/spec.md)、[CPT38](../openspec/changes/management-hub-cpt-model-services/spec.md)及[新仓路径](OptraCall_新仓实施路径与云知识MCP专题_v0.1.md)为取舍依据。没有以代码量估复用百分比，也没有将旧测试PASS继承为新产品验收。

## 1. 评估方法与复用分档

| 档位 | 含义 |
| --- | --- |
| A 原语优先迁用 | 低耦合纯函数/标准库组件，可在限定闭包内迁用；仍须适配参数、错误码并在目标环境重验，不等于整个模块即插即用。 |
| B 抽取改造 | 机制已有价值，但需解除旧模型/消费者依赖或重绑接口。 |
| C 参考重建 | 旧数据权威/账本/业务语义与新版不同，复用设计和反例，重建正式实现。 |
| D 外部生产候选 | 专业生成/计算/研究工具可供独立生产侧评估，不进入新版管理/云MCP默认执行链。 |
| E 退出新运行 | 旧业务路由、页面、执行编排等退出默认产品，不承担迁移兼容。 |

S/M/L为相对改造范围：S主要是小函数/薄接口；M需抽取与改消费者；L涉及存储、权威或领域/API重建。它们不是工期承诺，尚未完成新仓原型迁入验证。

读取依据为HEAD `418a8f8a2d6c627cd1984a4e87924b1349228bb2`的工作区；实际文件摘要另记在[源指纹清单](../openspec/changes/management-hub-semantic-reuse-assessment/evidence/source-inputs.json)，HEAD不代替工作区身份。指纹集合用于定位与保全，不代表每一行均已审计。4个分域审阅者只读检查，汇总见[分域发现](../openspec/changes/management-hub-semantic-reuse-assessment/evidence/domain-findings.json)。代码图工具本轮不可用，采用受限rg及源码读取。

## 2. 具体复用清单

### 2.1 本地知识与交付基础

| 编号 | 已有代码及具体价值 | 建议去向/分档/量级 | 必须改造与KC映射 |
| --- | --- | --- | --- |
| RU01 | [studio/validation.ts](../extensions/business-plugins/studio/validation.ts#L18)：text/object/positive等；[methods/validate.ts](../extensions/business-plugins/metric-factory/methods/validate.ts#L9)的安全整数/基础类型检查，低运行依赖。 | 本地/云共享原语，A/S。 | 迁小函数而非旧DTO；UUID格式、字符串上限和错误码按KC改。`sourceRef`仍为旧authority+字符串版本；现有canonical/digest不能直接当已证明的KC27 JCS。KC04–16/26/27/31。 |
| RU02 | [readmodel.py](../scripts/fourbase_l2/readmodel.py#L65)的严格JSON、重复键/非有限数检查、安全读与bytes/hash核对。 | 文件/输入层，A→B/S–M。 | 抽标准库原语；不要带旧Ref或整套引擎。KC严格JSON、路径、原件和指纹是独立合同，解析成功不等于来源可靠。KC03/08/14/27。 |
| RU03 | [enterprise-materials-store.ts](../src/host/enterprise-materials-store.ts#L67)：safeRead、正文bytes/hash核对、freezeExact（L264）准确原稿保全与同载荷续办。 | 本地文件与不可变内容，B/M；存储C/L。 | 当前为index/catalog JSON、bodies/files/cases目录；抽文件可靠保存，正式账本按新SQLite重建。旧字段数组JSON摘要不等于KC条目JCS。KC10/14/27/29/38/46。 |
| RU04 | [SAP validate.ts](../extensions/business-plugins/metric-factory/sap/validate.ts#L84)：指标定义/维度/粒度/引用检查；[methods/types.ts](../extensions/business-plugins/metric-factory/methods/types.ts#L2)的条件、逻辑、判断、局限和来源关系。 | 本地知识校验/独立生产，B/M。 | SAP闭包为crypto＋yaml，方法类型无运行依赖；迁业务含义和校验规则。旧YAML/semver/mf身份、审核字段、IR来源要求不转成KC入库门槛。所谓IR主要是文字方法内容/来源分类，未实现通用Compiler或DSL运行系统。KC09–22/25/31。 |
| RU05 | [methods/store.ts](../extensions/business-plugins/metric-factory/methods/store.ts#L151)的准确基准、无变化、请求冲突、问题治理与操作回读；[library/store.ts](../extensions/business-plugins/metric-factory/library/store.ts#L85)安全发布版读取。 | 本地command规则B/M；持久层C/L。 | 方法Store闭包仅本目录与Node fs/path/crypto，可脱离执行器抽取；旧JSON账本/版本文件改SQLite事务和文件仓，补workspace、request_digest、逐条回执/外部映射。旧本机published不是云发布实例/授权。KC29/30/36–46。 |
| RU06 | [studio-operations.ts](../src/host/studio-operations.ts#L25)：先写unknown、同ID异请求冲突、重复查原结果、可靠落盘；[studio-extractions.ts](../src/host/studio-extractions.ts#L52)候选回执/最终资格复核。 | 本地可靠操作，B/M。 | 当前是整体Studio请求/图effect、JSON文件和旧digest；按KC冻结选择/基准与三维逐项结果，接新事务/查询恢复。抽取候选回执不能冒充知识已接收，不能另造第二套操作权威。KC34–42/45/46。 |
| RU07 | [domain-reference-store.ts](../src/host/domain-reference-store.ts#L327)：参考登记、正文保存、准确读取、冲突结果。 | 参考设计C/L，不整Store迁入。 | 旧键为sourceId＋字符串version＋企业；必填领域/双路由/维护者等，允许同版补正文/合并routes，冲突主要比较正文hash。KC生产身份/整数版/完整snapshot指纹、轻接收与来源映射均不同；移除内置T01–T04路径依赖。KC01–16/26–30。 |
| RU08 | [enterprise-pack-store.ts](../src/host/enterprise-pack-store.ts#L954)：冻结预览、提交前漂移检查（L1112）、重复确认读回执（L1206）、模块unknown；[StudioStore](../extensions/business-plugins/studio/store.ts#L324)也有预览/确认。 | 复用机制B/M–L；新接收器C/L。 | 旧prepare会写decisions/previews，确认针对企业用途/SAP与authority/purpose模块，不是KC逐条接收。重建材料/知识/语义三维、准确本地基准和单项部分成功，不继承整包资格/专业就绪门槛。KC33–42。 |
| RU09 | [personal-context-reader.ts](../src/host/personal-context-reader.ts#L31)、[case-sources-service.ts](../src/host/case-sources-service.ts#L37)：准确旧版、分页、hash绑定、预算/取消、失读保UNKNOWN；[enterprise-materials-context.ts](../src/host/enterprise-materials-context.ts#L41)记录实际提供范围。 | 本地查询/来源读取B/M–L；云只参考机制。 | 当前依赖Project/Task、Retention、Case和native目录；换新repository/资格port，普通K读取不要求Task。旧enabled与当前Task资格不能成为外部云授权。KC10/14/22/30/43/44。 |
| RU10 | [personal-source-governance.ts](../src/host/personal-source-governance.ts#L15)：单操作快照、准确候选引用、排除/冲突/UNKNOWN进入模型可见正文。 | 本地来源治理B/M。 | 现仅有限候选引用和旧AgentControls，不读取候选正文，也不证明内容可信；换准确知识ref与新治理repository，不能冒充云发布/撤回Store。KC14–16/21/43/44。 |

### 2.2 语义底座、统一Pi与生产侧工具

| 编号 | 已有代码及具体价值 | 建议去向/分档/量级 | 必须改造与能力上限 |
| --- | --- | --- | --- |
| RU11 | [semantic-graph-process.ts](../src/host/semantic-graph-process.ts#L22)：Node标准库stdio作业、取消/进程组收尾、失败保UNKNOWN。 | 派生语义worker基础A→B/S–M。 | 适配解释器/包路径和部署方式，验证POSIX进程组；不复制第二套Pi生命周期，不因此执行外部包。它是作业基础设施，不是现成云MCP。 |
| RU12 | [readmodel.py](../scripts/fourbase_l2/readmodel.py#L418)：不可变新快照、末写回执、原生往返/重载核验；[identity.py](../scripts/fourbase_l2/identity.py#L26)身份结构。 | 云派生快照B/M–L。 | v1构建硬编码三指标一方法，v2仍有旧Ref/claimKind及Semantica0.7.0协议；需改为已发布准确知识来源。不得当本地正式知识账本，旧canonical不继承为KC JCS。 |
| RU13 | [query.py](../scripts/fourbase_l2/query.py#L88)、[semantic-graph-service.ts](../src/host/semantic-graph-service.ts#L111)：有限图遍历、关系路径、scope绑定cursor/来源handle、有界分页。 | 云派生查询B/M。 | query为find/definition/neighbors/dependencies/impact/source六操作，find仅小写子串；旧图查询限制深度/节点/边，非通用自然语言RAG或时态推理。服务的project/task/session/runToken要换外部主体＋准确发布范围，保分页/回源结构。 |
| RU14 | [semantic-graph-authority.ts](../src/host/semantic-graph-authority.ts#L31)、[semantic-context-service.ts](../src/host/semantic-context-service.ts#L20)：读前/后复核、准确来源及变更拒绝。 | 机制B；本地/云authority适配C/L。 | 直接耦合Project/Data/Enterprise/Case/个人/M2/SAP启用。按新知识版/云发布实例/当前授权重建；L1 recordedBefore仅留存截点，不能当双时间引擎。旧semantic-context-port有M2写分支，不能原样开放只读MCP。 |
| RU15 | [graph_constraints.py](../scripts/fourbase_l2/graph_constraints.py#L258)：实际Semantica→SHACL结构检查；[studio_build.py](../scripts/fourbase_l2/studio_build.py#L27)选定结构投影。 | 必要结构/来源校验B/M。 | 纯结构与确定性投影可留平台基础层，须替换旧SC01/SAP Shape及Ref，核目标命中与负例。结构通过不证明业务真值、完整OWL或权限；专业规则推理另归RU18。 |
| RU16 | [studio/foundation.ts](../extensions/business-plugins/studio/foundation.ts#L49)、[studio-original-sources.ts](../src/host/studio-original-sources.ts#L36)：类型/不支持/未知分开、来源分页/完整性。 | 结构思想B/M；旧DTO/Store C/L。 | foundation强绑旧sourceRef/SAP/规则profile；StudioStore聚合system/project/task/topic、SAP/采用/图于index.json。重建KC语义DTO/statement_id/依赖及新知识repository，不迁整套业务状态。 |
| RU17 | [config-store.ts](../src/host/config-store.ts#L287)、[native-session-snapshot.ts](../src/host/native-session-snapshot.ts#L20)、[agent-sessions.ts](../src/host/agent-sessions.ts#L85)：配置快照、受限SDK原生历史、owner/profile与取消清理。 | 本地统一Pi接缝B/S–M。 | agent-sessions直接import的是`src/agent/project-runtime.ts`；其仍装配旧专业工具并使用project-session。须核闭包、重绑新profile/权限，不能两文件直接搬入。凭据只留Host，native读取不等于迁旧会话，官方Pi保持已锁定版本。 |
| RU18 | [calc.py](../extensions/analysis-assets/data-analysis/scripts/calc.py#L111)的Decimal/期间/对比等纯标准库计算；[studio_extract.py](../scripts/fourbase_l2/studio_extract.py#L52)、[studio_reason.py](../scripts/fourbase_l2/studio_reason.py#L275)、[sap-method-sessions.ts](../src/host/sap-method-sessions.ts#L32)专业提炼/推理。 | 独立生产/外部执行工具候选D/S–L。 | 可以分别评估专业工具复用，但不自动迁入生产仓或恢复产品内专业执行；模型抽取/推理需适配独立生产流程与明确输入/验证，不能作为KC导入动作。 |
| RU19 | [enterprise-pack-matching.ts](../extensions/business-plugins/studio/enterprise-pack-matching.ts#L39)、[coverage.ts](../extensions/business-plugins/studio/coverage.ts#L14)、旧Studio/SAP routes/UI、trial/adoption。 | 领域启发式D，旧应用链E。 | 门店别名/窗口匹配、用途续建、36格诊断、固定五源物化/发布/建项目是旧专业场景。可留外部研究或测试，不能用启发式做KC准确身份，也不保旧专业入口/创建门槛/迁移模式。 |
| RU20 | [metric-sap.test.ts](../tests/metric-sap.test.ts)、[sap-methods-store.test.ts](../tests/sap-methods-store.test.ts)、[member-operations-pack-store.test.ts](../tests/member-operations-pack-store.test.ts)、[s4-graph-service.test.ts](../tests/s4-graph-service.test.ts)等正常/反例。 | 回归素材A→B/S–M。 | 迁能检出bytes/同版冲突/漂移/准确读/unknown的用例；旧必填project、模型、领域资格、同版补正文、旧发布语义等断言必须按新合同替换。测试文件数量和旧PASS不能当目标系统证明。 |

## 3. 四个最容易误判的复用点

1. **旧参考包登记不等于KC48接收器。** 旧sourceId/字符串版、同版补正文/合并路由与新生产身份/条目整数版/完整snapshot指纹存在实质差异；不能包一层HTTP就称兼容。
2. **旧预览/发布不等于新版确认与云发布。** 预览冻结/CAS/重复回读可借，旧模块authority回执不能替代逐条材料/知识/语义状态，旧published/enabled不替代云发布实例与当前授权。
3. **旧图引擎接线不等于独立云知识服务。** 六操作、来源handle、快照/进程能力可借；project/task/runToken、旧Store准入和原生MCP需要重构。原生MCP的来源metadata/平行边、撤回仍返回、坏图误报ready曾有真实缺口，见[历史S2结果](../openspec/changes/fourbase-l2-rollout/s2-validation.md)。不能将后续Host薄适配当作上游已修复。
4. **旧指纹不能直接替代KC27。** SAP canonical YAML会规范化/改写bytes；方法使用JSON.stringify摘要；Studio有自定义排序canonical。它们的输入域/覆盖范围与KC文件bytes SHA及RFC8785条目JCS不同，需按新合同验证或实现，旧hash仅作准确原来源记录。

## 4. 仍需按新版新建或重写的部分

- KC48固定机器Schema、语义字段字典、精确依赖/兼容/错误码与正常反例包；现有业务校验不代替新合同。
- 新Knowledge正式SQLite模型、repository、单项事务和外部版→本地准确版映射；不把旧JSON继续作正式账本。
- 规范ZIP/目录清单校验、命名空间与来源核验隔离、完整snapshot JCS及统一轻接收；不是现有SAP YAML或领域包格式。
- 三维逐项回执、冻结请求、幂等/unknown查询和一致备份；旧机制可抽，权威与事务按KC/CPT落实。
- 独立云发布/授权/撤回、当前资格过滤、索引/缓存/来源回读和外部MCP接口；当前旧Host authority不可直接承担。
- 从选定准确发布源到通用语义读取模型的投影；去掉SC01/SAP硬编码及旧Task前置，明确实际支持的语义范围。

以上为既有已确认目标的实施缺口，不新增产品能力或重开KC选择；真实试点、云供应商与SDK变更仍未由本评估决定。

## 5. 建议迁入顺序与节省开发量的判断

既定五步保持。实际建仓后，建议按以下依赖筛选白名单：

1. 先迁小型校验/安全bytes原语和相关反例，围绕KC最小正文包验证输入与存储；实现正确的JCS和新身份。
2. 建新SQLite知识领域，抽取RU03/05/06的准确版、no-op、冲突、unknown机制；重做原件/接收/确认接口。
3. 再接准确来源读取、预览与逐条回执，建立最小真实知识交付闭环；专业内容生产与内部管理辅助保持分工。
4. 在真实云接入阶段，迁进程/不可变快照/有界图查询与结构检查，重建发布源和授权adapter，再核外部MCP。
5. 需要专业生产工具时，再独立评估calc/提炼/抽取/规则工具；不为知识治理携带旧专业运行链。

最能省的是可靠性细节、边界反例、已有组件适配经验。新存储、生产身份与交付协议、云权限/服务和新领域接线仍是主要建设量。没有新仓迁入试验和准确工作拆分前，不给复用百分比或人日承诺。

## 6. 本轮验证与局限

4名分域审阅者分别核语义底座、Studio/参考包、指标/方法、来源/Pi依赖；这属于代码事实核对，不等于完整安全审计或迁入验收。源指纹集合固定78份源码/依赖/所选测试与fixture文件，另有264份保护输入；实际读取与本报告所列函数/依赖为分析范围，不以指纹数量声称逐行覆盖。

根Agent实际运行4份现有纯逻辑/合成文件测试：`metric-sap`、`sap-methods-store`、`studio-foundation-content`、`enterprise-materials-freeze-exact`，**41通过、0失败、0跳过**。在独立OS临时工作目录运行，旧测试中的`.local`路径留在该临时根，未向源码/正式业务根写材料，未启动Host/模型/云。

实际环境Node **v24.22.1**，项目声明 **Node≥25**。本结果只证明这些旧测试在此环境的有限观察，不证明支持的运行环境、全量check、Python/Semantica、云权限、KC48或新仓已通过。没有安装依赖或升级SDK。原始[TAP](../openspec/changes/management-hub-semantic-reuse-assessment/evidence/selected-tests.tap)与[命令/范围/结果](../openspec/changes/management-hub-semantic-reuse-assessment/evidence/selected-tests.json)已保存；其余列明测试仅为映射，未运行。

旧L2合成/模拟Provider工程结果与专业收益分别读取，见[旧工程采用边界](../openspec/changes/fourbase-l2-rollout/formal-adoption-result.md)；真实专业可靠性与收益未证明部分继续保留，不由本轮41条局部通过覆盖。

本轮只输出评估并加入总目录，未迁代码/数据、建仓、删除旧模块、迭代UI或改变KC48/CPT38/v13。建议供后续工程白名单使用，实际选取/依赖裁剪与适用验收在目标仓实施时记录。[任务及交付证据](../openspec/changes/management-hub-semantic-reuse-assessment/result.md)。

# OptraCall Semantica系统能力与复用补充评估

v0.1 · 2026-12-05 · 状态：静态/历史证据补评，未启用新能力。

**Semantica继续作为新版已确认的语义支撑组件，本轮按系统整体补评其能力与实际采用范围。旧OptraCall的六种查询是自有受限读取接缝，不能代表Semantica整个系统的能力上限。** 上一份RU评估覆盖了适配层，本稿补齐系统层；[原RU20已固化](OptraCall_旧语义与分析资产_代码复用评估_v0.1_固化记录_2026-12-05.md)，不覆写原证据。

## 1. 固定版本与证据口径

以旧工程采用的官方 **Semantica 0.7.0** 为对象，不声称是最新版本。固定发行研究记录源码`2a9afec…`、wheel SHA-256 `faf27d6259ae813ddb44c5213e2f8867592f27e6e3d6b47cea10f1844513799f`。来源为[固定发行使用研究](../openspec/changes/fourbase-l2-temporal-projection/semantica-usage-research.md)、[Pi/入口研究](../openspec/changes/fourbase-l2-temporal-projection/semantica-pi-integration-research.md)、实际自有wrapper及后续验证记录。

本轮没有定位到可用的官方安装/源码快照供重新逐文件核验，没有安装、导入或运行组件；“官方可见能力”列来自上述固定版本静态研究，不能当成本轮运行结果。研究早于S2/S3/S4和Studio后续实现，其当时NOT_RUN不覆盖后续已有实跑；后续实跑也不反向证明研究中的全部模块已可用。

## 2. 系统能力矩阵

| 标识/能力 | 固定版本研究可见 | 旧产品实际采用与历史验证 | 新版复用建议及缺口 |
| --- | --- | --- | --- |
| SM01 本体组织与导出 | OntologyEngine的from_data/from_text、OWL/RDF/SHACL导出、外部本体复用/alignment入口。 | S2/S3实际从结构化材料生成候选类/属性；并未证明任意企业本体可直接兼容。 | 复用表示/导出/固定schema映射；本体设计、文本自动生成及专业取舍由独立生产侧完成，确定性加载/映射可留平台。 |
| SM02 图构建与ContextGraph | GraphBuilder、节点/边、ContextGraph等图组织。 | S3实际建54节点/63边，保存重开；后期Studio继续用结构化投影。 | 作为云端可重建派生图底座；替换旧Ref/业务类型、保证正式源与准确发布范围，不把图当知识账本。 |
| SM03 实体/关系抽取 | NER、pattern、LLM等路径及provider机制。 | Studio实际经官方registry接Host统一Pi，输出带源候选；普通查询未因此运行模型。 | 专业抽取工具可供独立生产侧复用；不把知识接收强制变为LLM生产，不自动将候选变正式事实。 |
| SM04 对齐/冲突处理 | 实体解析、fuzzy、冲突模块及ontology alignment。 | 旧构建显式关闭实体合并/冲突覆盖；未证明通用自动对齐质量。 | 保留精确身份、冲突并存与可选候选比对；不凭同名合并、不自动裁定企业规则。需针对业务范围验证。 |
| SM05 存储/序列化 | ContextGraph JSON、GraphStore/TripletStore等模块。 | 原生保存/重开实跑；OptraCall另实现不可变快照和末写回执，也遇到metadata/properties同键有损问题。 | 复用已验证保存/往返路径及自有保护；存储后端按实际需求选，不默认Neo4j/向量库，也不复制旧venv或原生格式作KC合同。 |
| SM06 关系与路径查询 | 节点/边API及PathFinder等能力。 | S3有限依赖图两条完整路径；S4自有六操作、分页、来源handle/取消接线。 | 复用图/路径算法与有界读取；新云主体/发布授权替换project/task/runToken，不把图路径说成因果或全部路径枚举。 |
| SM07 检索/GraphRAG | ContextRetriever有local/global/drift/hybrid，依赖选定图、向量或模型；query_with_reasoning为LLM回答路径。 | 当前产品wrapper未调用ContextRetriever，未证明完整RAG理解/收益；静态研究还记录truth_filter只支持local。 | 有明确检索缺口时做同题验证，核准确来源、权限、成本和数据出口；不默认开启第二推理循环，也不据模块存在承诺自然语言RAG。 |
| SM08 SHACL结构约束 | OntologyEngine.validate_graph实际接pyshacl；另有不同层次的结构validator。 | S2小RDF探针；S3将54/63全图投影后正例及缺来源/依赖/角色反例实际检测。 | 平台基础处理可复用，替换旧业务Shapes、核target命中/负例；结构符合不证明事实真实、权限充分或经营正确。 |
| SM09 规则推理与OWL | Reasoner有前向推导；OntologyValidator的完整OWL相关分支在固定版本研究中为占位/模拟。 | Studio实际调用有限无环合取规则和内存SHACL；有SDK回归及真实模型限定结果，v2叙述仍FAIL。 | 有限推理可列独立生产/外部执行工具候选；导入不执行规则，不承诺完整OWL/HermiT/Pellet或通用经营推理。 |
| SM10 时态/来源/版本 | 研究可见BiTemporalFact、TemporalGraphQuery、Provenance及快照相关模块。 | 主要为静态研究；旧wrapper保留时间声明/留存截点与快照，未见调用这些模块的完整双时间路径。 | 当前先保准确版本/来源/业务时间；需要双时间查询时再验证实际模块，不能因旧快照存在就宣称已具备双时间引擎。 |
| SM11 CLI/Explorer/REST/MCP/skills | wheel有CLI、Explorer/Ontology Hub、REST和15工具stdio MCP；repo另有17项Pi skills，不在wheel内。 | S2实际测原生MCP；产品后续走Python薄适配。Explorer/REST未由此获得运行/维护/保存证明；skills装载不等于已接入嵌入式Pi。 | 优先核现成维护工具，避免重造完整本体控制台；云只读MCP仍由OptraCall管理资格，不直接开放官方写/删工具。 |

## 3. 旧工程已证明什么

- [S2](../openspec/changes/fourbase-l2-rollout/s2-validation.md)：固定包安装/原件核验、受限结构化构图/查询、保存重开和最小SHACL真实路径；同时发现原生MCP来源投影、平行边、撤回后仍返回及坏图ready等问题。
- [S3](../openspec/changes/fourbase-l2-rollout/s3-validation.md)：实际GraphBuilder/ContextGraph、原Store准确来源筛选、54/63全图往返和SHACL、有限依赖PathFinder与明确两代重建。业务时间未知没有被提升为条件成立。
- [S4](../openspec/changes/fourbase-l2-rollout/s4-validation.md)：Host/Pi接缝、六操作、分页、准确来源和取消等限定工程路径；不是组件全部能力或新云鉴权证明。
- [D17](../openspec/changes/fourbase-l2-rollout/formal-adoption-result.md)：候选发行与依赖闭包、原Store/Host/Pi/图的合成/模拟Provider路径；正式采用/真实专业收益保其未完成边界。
- [Studio规则阶段](../openspec/changes/studio-rule-reasoning/result.md)：实际官方Reasoner/SHACL及26项SDK回归；真实模型v1限定通过、v2核心计算与全文叙述结果分开，叙述FAIL仍保留。它比早期研究采用更多能力，也不等于通用规则系统已被证明。

代码锚点：[ContextGraph装载](../scripts/fourbase_l2/readmodel.py#L78)、[GraphBuilder结构投影](../scripts/fourbase_l2/studio_build.py#L119)、[抽取provider](../scripts/fourbase_l2/studio_extract.py#L63)、[Reasoner](../scripts/fourbase_l2/studio_reason.py#L298)、[SHACL](../scripts/fourbase_l2/graph_constraints.py#L258)、[旧六查询](../scripts/fourbase_l2/query.py#L13)。

## 4. 系统入口不是现成云知识服务

固定版本研究记录：Explorer独立GraphSession且变更需导出，MCP以SEMANTICA_KG_PATH装载JSON，REST默认另建ContextGraph；它们不天然共享在线状态。REST `/build`的accepted曾不代表真实建库调用；原生MCP含写图/删节点，且实际工具清单不同于README中的文档记忆接口。

因此，新版可以复用Semantica模块和已验证薄适配，但仍要建设：本地正式知识→选择准确云发布副本→当前授权→确定性图/索引→受保护读取。请求前后、路径/邻居/来源/缓存均守当前资格，撤回与unknown沿KC/K合同；不能用官方MCP或旧enabled替代。

建议优先保留的组合是：**ContextGraph/GraphBuilder、原生往返与自有不可变快照、必要OntologyEngine/SHACL、有界关系查询，以及受控Python worker。** 接收KC17已支持语义时做确定性映射；专业内容生产独立。检索/对齐/时态/Explorer等未验证部分列候选，不在本轮自动启用。

## 5. 固定版本、平台与迁入要求

旧锁面向CPython3.12.14、macOS14+ arm64、Semantica0.7.0，见[平台锁](../scripts/fourbase_l2/requirements-semantic-py312-macos-arm64.lock)；不能当Linux云锁或复制venv。历史S2核446原包文件，D17另核70发行/10643个wheel文件，它们是当时环境证据，不是本轮安装核验。

继续遵守[官方组件规则](engineering-workflow.md#semantica-官方组件来源与版本约束)：官方原包、用户指定精确版本，适配在自有代码；不自动升级、不改包、不建第二Runtime。新云平台安装闭包、真实装载/取消/重建/权限和专业质量在实施阶段验证。本补评不选择新的数据库、模型或SDK版本。

配套：[整套前后端/工程评估](OptraCall_前后端与工程底座_代码复用评估_v0.1.md)、[本轮范围及结果](../openspec/changes/management-hub-platform-reuse-assessment/result.md)。

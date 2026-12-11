# 来源与复用计划

优先复用当前main8427732的src/shared/canonical-json.ts（RFC8785有界规范化）、src/shared/json-input.ts（UTF8无BOM/重复解码键严格JSON）及既有bytes/hash与错误边界；当前同权威原语已有，不为迁移数量重拷贝旧仓。reference-index/reuse-baseline指示旧DomainReferenceStore同版可补正文/合并路由不适用KC48不可变外部指纹，旧App/业务Store/JSON账本不迁，也不假设Mac旧源可达。

标准JSON Schema2020-12优先官方Ajv8.20.0＋其官方标准格式辅包ajv-formats3.0.1（full模式），只有本产品固定可信schema可编译；外部包metadata/语义/公式/IR/URL一律数据，不将任意包内schema交给引擎执行/下载。新增库的精确包/锁/实际版本/闭包/边界与测试审计要实际核，不将metadata读取当采用完成。Pi/Semantica精确官方组合仍留对应后续包，不在KC1安装或改造。

实际采用：官方Ajv8.20.0＋ajv-formats3.0.1及其6项总新增闭包；evidence/author/dependency-provenance.json记官方源/实际tarball与lock SRI比对，实际audit0。现有canonicalJson/parseStrictJson真实复用，当前validator与shared声明仅被本包长期测试消费，无生产UI/route/composition接线；最终无可见影响须独立核定。没有迁旧可变账本或SDK，已有锁对象逐一不变。

RU01原复用评估报告（reference/optracall/docs/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md第31行）已读；指向的studio/validation.ts及metric-factory methods/validate.ts未在当前reference源快照找到，未访问Mac或臆称已核旧实现。本切片已有真实当前strictJSON/JCS与官方Schema基础校验，因此无需迁旧text/object/positive或DTO/sourceRef/digest。该条完成的是职责/复用选择与当前原语采用证明，不是宣称旧函数已迁入；原索引顶层source_access/pending保持历史身份，current仅用本KC1实际实现/复核回执说明当前完成。

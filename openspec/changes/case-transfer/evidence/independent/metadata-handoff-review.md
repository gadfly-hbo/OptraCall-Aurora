# CASE-TRANSFER 交付元数据最终核定

2026-12-09，独立非作者 `/root/case_transfer_cold_review`。结论：**PASS，可沿用7e8c357已核产品检查、逐项矩阵与本次真实产品截图。** 本核定只新增本报告，没有修改源码、展示页、固定证据或原独立报告。

## 身份与范围

受验产品提交 `7e8c3574d3c57672886d6d35dbdfed66b3e86541`；71文件候选manifest SHA256 `f7917d6335b976fc9f5d5eb5baaeb7a0fbfe540f1046d7a2d5d2662fa39b359a`。逐文件核对当前源码、提交Git对象和manifest，零差异；`git diff HEAD --name-only`为空。新增范围仅`ui-acceptance.md`及`evidence/`，原有attachments仍未跟踪且未纳入证据。产品代码、配置、依赖、构建输入、验收要求与冻结04未改；04摘要仍为`d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`。

展示页SHA256：`64d7f59dc88f93f8152b1e1a5fc16c7500c2a3b0c474ef0a3e0c0c9b59c89470`。44文件证据清单`evidence-files-pre-user.json` SHA256：`6e1c2a2b448991df9a7eb23bbd8f3257576ba44e45b5b837e8fc304e7a4d9267`。本核定绑定以上字节；后续元数据修改须按实际差异另核。

## 独立实际读取与比对

- 展示页全部相对链接实际可解析，工程规范锚点存在；产品提交/manifest/范围及已知差异与原独立矩阵一致。用户截图确认仍写pending，PR尚未创建；集成88项明确由真实分支CI继续执行，未把85项及R4定向结果写成88项已通过。
- `evidence/`实际44文件、1,929,941 bytes，与清单逐路径/hash/大小全部一致，无遗漏或额外文件。
- 11张PNG及同名JSON均实际读取，逐图PNG hash正确；metadata的build commit、health runtime commit均为7e8c357，schema11、production bundle、合成数据声明一致。各图build对象完全等于product-identity.json，也等于实际dist/build.json；客户端/Host摘要一致。与`candidate-7e8c357-shots/`原文件逐字节相同。已亲看全部11张展示图，包含1440、1024堆叠、390明/暗、准确旧版、manual和历史来源；长页截图的fullPage:true已如实记录，不冒称单屏。
- 固定`evidence/independent/review.md`与原独立报告逐字节相同，SHA256确为`0d67a7d91167af8989ab3e6f882c16d9714464aed3efb7709eacd5d0ba44a870`；无重写既有FAIL或最终结论。
- raw-history.tar.gz与raw-history-index.json均实际读取；161项归档成员与索引逐路径/hash/大小完全一致，且与原artifacts中的161个log/script/json逐字节相同。没有缺失、额外成员、绝对/上溯路径或链接条目。原始FAIL、R1–R4失败探针及后续修复证据保留；归档未引入attachments。常见凭据格式扫描没有命中（不作为所有潜在敏感内容的穷尽证明）。

归档SHA256：`63200e4d0ed9b26df948d02db7407942de1cdd6c1685dfbbebc5e892b55e1c51`；逐项索引SHA256：`89aec01948343ae70787668ac73ee526f1be1d0d76a5dfc1dc892870f2fd6629`。接收方（本独立复核实例）已实际读取这些随仓副本，当前可访问。

## 沿用与未完成门禁

依据工程规范“进度、结果及证据索引更新”条款，本批只有固定证据/展示元数据，不改变已核产品及要求，可沿用原检查和截图，不必因这些新增文件重复产品测试。受验运行时仍准确标识7e8c357；未来元数据提交不能冒充新的产品运行提交。

此核定不产生用户对明确候选的截图确认，也不证明分支/PR/main CI已经全部通过、PR已创建、合并、关单、Mac采用或全产品验收。上述状态按后续实际结果分别记录。

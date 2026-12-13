# 复用输入

实际逐文件读 gadfly-hbo/OptraCall@418a8f8a2d6c627cd1984a4e87924b1349228bb2。RU11–15 的 9 个代码文件及旧 macOS 锁，复算 SHA-256 与 Git blob，对照 reference/optracall/openspec/changes/management-hub-{semantic,platform}-reuse-assessment/evidence/source-inputs.json。复算清单见作者 prep/source-checks.json。

- semantic-graph-process.ts 的 stdio、限界和关闭，readmodel.py 与 identity.py 的原生重开、稳定身份和末写提交。沿新版 Host 与知识权威重接。
- query.py、semantic-graph-service.ts、semantic-graph-authority.ts、semantic-context-service.ts 的先核来源再匹配和计数。拒绝旧 project、task、企业账本和 runToken 作为新前置。
- graph_constraints.py 的真实 OntologyEngine.validate_graph 与 studio_build.py 关闭实体合并、冲突覆盖与自动抽取的 GraphBuilder。仅采用确定性图原语，无旧 Studio 或执行链。
- 旧 requirements-semantic-py312-macos-arm64.lock SHA256 2fe580f56791ba06b1a40ac7b8d30dededc43a53d7c8f3b4df8587070977db00。逐一核 70 个发行版本的 PyPI 文件元数据，另取 Linux 轮子，核 Linux 环境标记，不能代替实际安装和执行。

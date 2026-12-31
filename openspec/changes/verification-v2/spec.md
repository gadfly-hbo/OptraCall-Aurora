# V2 · 分支反馈与完整验证调度

Refs #307，承接 #305 E1–E6、V1 和 96fec7ef8913a6dd6ecd471092dd40842ecf8e6d。PM 01a2ca18 独占本目录、.github/workflows/ci.yml、scripts/verification/quick.mjs、tests/engineering/verification-ci.test.mjs 及工程规范 CI 章节与来源摘要。两端共用，无产品、UI、依赖或设备变更，截图不适用。

- V2-01 仅非 main 的 codex 分支 push 跑快速作业。PR、每次 main push 和手动 workflow_dispatch 保留双 Node 与全套。记录 event、SHA、PR 父项和 checkout。快检复用现有本地命令，实际耗时按 V1。
- V2-02 PR 按编号、分支按 ref 替代旧运行。main、手动全套及重跑按 SHA 和 run ID 隔离，避免同组默认只保留一个等待项。测试实际 YAML 事件、调度和权限合同。真实连续 push 取自然样本。
- V2-03 每个执行环境先做锁审计，门槛 high。失败不继续长测，保留步骤及首败，按规范分类，无自动重跑。按实际时长留有限余量。
- V2-04 本地实跑与失败注入、独立完整复核、分支与 PR、准确 main 逐项回填。快检仅反馈，不赋予采用或发行资格。可手动全量，回退移除快检及完整作业的事件过滤，保留主线调度隔离。

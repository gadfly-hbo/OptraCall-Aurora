# 文档核验

2026-12-08，基线 `81122b8e25114263a8964864266f5dab51effa67`。

- 原 ZIP SHA256／长度与上传相同，95 个有效文件逐一与 ZIP member bytes／manifest 一致；12 份 CONTRACT 与旧 v13 一致。
- `reference/optracall` 无工作差异，原 Git tree `2c31deec35755b7c1a9fb61b4b486699dc5ed765`；原批准资料不改写。
- 初轮作者当前文档 UTF-8 14 文件、152 个相对链接可解析；`git diff --check` 通过（只覆盖已跟踪变更；固定源文件保留原字节，另由逐项摘要核验）。
- `python3 scripts/check-v010-coverage.py` 初次 FAIL：`source changed: docs/engineering-workflow.md`，因当前 UI 指针更新导致其整体来源摘要变化。只同步 coverage.json 该一个 SHA256 后重跑 PASS；IN01–07、747 行需求／包／状态／依赖和生成索引未变。此为文档来源一致性修正，非产品 RED 或产品修复。
- 无产品源代码、依赖、构建、配置、CI／设备操作；未重跑产品真实回归或发起截图验收。GitHub 自动 CI 的既有检查只作交付核验。

完整候选差异、链接／摘要／范围及截图门禁适用性仍须非作者独立核定；最终身份和实际 Git／CI 见工单27工程回执。

## 初审修正

非作者初审发现 rule-inheritance 和 reuse-baseline 两处当前 UI 指针未同步（UIB02 FAIL）。已仅替换为同源当前链接；DEVELOPMENT-PACKAGE 顶部只增当前指针／暂停及历史身份说明。原报告保留，完整终审另记。新输入、原业务 Spec、总账内容与生产链均未因修正改变。

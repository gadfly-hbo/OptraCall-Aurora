# 版本与发布管理第一阶段

[工单 #294](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/294) · 基线 `4cb705984423192915c876f0549393b7c6c8838c`。2026-12-30 产品负责人确认审阅稿 v0.1 的 D1–D6，要求正式纳入工程规范，仅授权本阶段文档交付。原稿 SHA-256 为 `8ea2594ad1d99c7cf069aebc1f6428cb9dae8a48bd671c162e5f9cbaea10f473`，保留原稿。正式阅读件自包含，沿用原决定，区分生效规则、历史基线、建议样式和未实施能力。

- V1 从根入口、README、来源索引与工程规范找到同一份[正式规则](../../../docs/version-management.md)。开发流程仍以工程规范为准，保留历史候选记录。
- V2 核对 D1–D6、定级、职责、候选身份、发行条件、双端兼容、通道、回退、异常和记录。用户可判断两端下一目标、什么已获授权、哪些事实要另核。
- V3 只改 AGENTS.md、README.md、docs 下 engineering-workflow.md、version-management.md、reference-index.md、v0.1.0-coverage.json 的规范摘要及本目录。保持 IN01–07 原行号与内容。检查范围、UTF-8、引用、公开边界、差异及台账自检。
- V4 固定完整候选作非作者独立复核，确认无可见产品影响。按工程规范核实际 PR head 和 main push CI，回填工单。

不改运行时代码、依赖、交互、安装、构建、工作流或版本常量。不建立发行标签、产品包或设备回执，不开始第二、三阶段。回退限本单文档及关联摘要，按原流程保留决定与结论。

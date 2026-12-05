# 外部协作与交付验收 E65 · v8 迭代提案

2026-12-04。用户确认E01–E14完整65项并授权更新spec和UI demo；批准原文与摘要已保存为[evidence/approved-e65-original.md](evidence/approved-e65-original.md)及[approval-source.json](evidence/approval-source.json)。本变更将v7单一模拟派发/拉取/验收扩展为可辨认的准确交接链，不等于生产服务接入。

## 目标与现状差异

v7已统一Markdown保存版与准确refs，支持模拟GitHub/人工选项、承接、提交、拉取和通过/补充；仍缺明确handoff归属、人工独立路径、授权原请求、开始事实、停止确认、接收/保全分层、local-assessment、旧轮迟到及验收纠错。部分旧流程依赖briefVersion、last dispatch或delivery.id局部去重，不能作为可信多轮协议。

v8按[E65规格](spec.md)固定一条单有效执行者的管理链：市场与manual并存，正文/资料/对象范围准确冻结，准备/发送/收到/采用分清，queued承接待开始与running开始事实分开，本地UTF8正文及每份≤200KB浏览器小文件可实际保存bytes、核对长度/SHA256及准确本地下载，交付与验收有准确依据和轮次。未承接撤回、请求停止、本地终止/外部确认分别表达；主动暂停/继续、多人并行执行、竞标、复杂审批和执行环境控制暂缓。

## 范围与治理

- 新原型 `docs/prototypes/management-hub-v8/`，继承W27/H28/C46/P40/T44/B40，新增E65；累计290子决定、74主确认、38待讨论、112总主ID不变。
- 文档作者仅写本变更proposal/spec/tasks、canonical修订8及原待决策稿开头确认指针；原65行保原文。root安排e-model/e-outgoing/e-delivery/e-views/e-seams合同及实现、README/构建/验证/交付。
- root已保存219份v1–v7原型文件hash；旧source/spec/evidence及原RED/FAIL/UNKNOWN不改。不改生产源码、SDK/依赖，不接真实Pi/模型/云MCP/GitHub外发或其他外部服务，不部署/PR。
- 原型支持UTF8正文及浏览器选定的每份≤200KB小文件实际保存原件bytes、核对长度/SHA256并准确本地下载；远端上传/保存、生产文件库、可信外部manifest/回执与MCP权限仍未接通。远端发送、发布、principal/权限、领取和stop ACK明确模拟，本地校验不证明外部来源真实性或远端成功。K/O生产文件云服务与A通用会话仅必要接缝，不另选第二云权威。

## 验收与交付

目标见[tasks](tasks.md)：65ID分类和验收冻结先落盘，随后实现与作者回归、固定完整候选非作者真实浏览器复核、历史与文件包身份闭合。授权、文档固化、原型工程验证、用户体验和生产采用分别记录；无证据不填写通过。

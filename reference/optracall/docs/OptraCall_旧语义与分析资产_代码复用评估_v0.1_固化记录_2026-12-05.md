# 旧语义与分析资产代码复用评估v0.1固化记录

2026-12-05 · 用户允许固化上一版，同时要求补充Semantica系统能力和完整前后端复用评估。

本次固化[RU01–RU20评估v0.1](OptraCall_旧语义与分析资产_代码复用评估_v0.1.md)为讨论/工程规划依据。冻结原稿18,069 bytes，SHA-256 `d16b24de9b17ce720e4304373ebd2beb9ec4d0a2dff2ab744392653928a4ac67`，见[原字节](../openspec/changes/management-hub-platform-reuse-assessment/approved/OptraCall_旧语义与分析资产_代码复用评估_v0.1.md)与[manifest](../openspec/changes/management-hub-platform-reuse-assessment/baseline-manifest.json)。原文不因补评而追改。

固化的是评估结论、复用建议及其证据边界，不等于代码已迁入、新仓已验收、全部旧代码安全合规或新功能获批。上轮41条旧测试在Node24下的局部观察与Node≥25目标差异保持；本轮没有重复运行或扩大其覆盖。

上一版已经涉及Semantica进程、快照、查询、authority和SHACL接缝，但没有完整呈现Semantica0.7.0系统能力。此前新仓路径只列基础复用方向，RU20又聚焦语义/分析资产，尚不足以代表整套前后端白名单。本次分别补充：

- [Semantica系统能力与复用补充评估](OptraCall_Semantica系统能力与复用补充评估_v0.1.md)：官方固定版本可见能力、旧调用、历史验证、新版复用去向分列。
- [前后端与工程底座代码复用评估](OptraCall_前后端与工程底座_代码复用评估_v0.1.md)：前端15组、后端15组、工程10组，共40组候选及依赖/目标/测试线索。

新增补评是当前调查建议，不自动启用组件全部能力、升级版本、复制旧页面/数据库或迁入代码。已确认v13/12Spec、CPT38、KC48及新仓五步继续有效。[本轮结果](../openspec/changes/management-hub-platform-reuse-assessment/result.md)。

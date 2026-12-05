# 工程骨架实现与候选验证

2026-12-05。用户已授权本轮初始化并推送，正式[工单1](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/1)。受验代码eeea22d已完成[完整非作者CLOSED PASS](evidence/review-final/report.md)，三发现全部关闭，双Node push CI通过。本文件记录该代码及本地/复核结果；实际最终PR/head/main CI、合并与远端读回在工单交付回执维护，不在源文件预填未来结果。

## 实现结果

- React/TypeScript/esbuild和精确依赖锁，`src/server/client/shared`，统一npm check/build/test/start/dev、源导入边界、CI矩阵与独立Node/setup脚本。
- 单SQLite仅schema版本及唯一workspace，独立持久目录；真实保存/重开身份不变，无Case/Task/Demo业务数据；高版本/损坏/外来/无效元数据及符号链接保全拒绝。
- 默认127.0.0.1:4319；只读health/workspace、Host/Origin/方法限制、固定脱敏错误、正常关闭与未完成客户端回收；GET不创建资源。
- typed client支持合同/字段/未接线状态、HTTP/协议/网络/取消区分；React provider/bootstrap显式创建，无DOM、页面、自动联网、模型或写操作。真实Node HTTP及React服务端渲染验证不称浏览器/v13验收。
- Pi1.4.0、Semantica0.7.0目标保持，真实安装/接线/调用未进行；Case业务根表、manual闭环、KC导入、I07 UI、云/市场及设备command仍后续。

## 本地验证与证据

见[evidence/author-checks.json](evidence/author-checks.json)。官方Node26.14.0 LTS和最低25.9.0均跑统一检查；初轮32项GREEN，但随后独立复核发现3个未覆盖边界，初轮结果不当最终验收。修正后的36项（后端20/客户端12/工程边界4）、构建CLI启动/HTTP/SIGTERM/重开均在两版Node通过。初轮默认Node24的cold setup及已安装Node的warm setup均完成锁安装与检查；包装器返回26.14.0，原默认Node仍24.22.1，未改全局配置。

RED为新功能可运行基线的行为失败：持久化/保全5项、HTTP限制3项、客户端合同/畸形/取消4项、静态导入控制3项；不把缺文件/导入器失败当产品RED。TypeScript7旧compiler API不再导出的中间工具失败单列原因，改用公开Babel parser；未修改官方包或隐藏失败。原始选择性输出保存在本任务evidence。

`npm audit --audit-level=high`实际0漏洞，官方归档与锁完整性按本次结果记录；不承诺未来无漏洞。新CI采用无凭据临时数据，仅定义存在不代表远端已通过，须看工单中的实际候选run。

## 独立初轮发现与修正

固定初轮cc1fd8587758ec048b198973bce009a64b58a2a5的[完整FAIL报告](evidence/review-initial/report.md)原字节保留：F-S01外来hot journal在校验前被SQLite恢复改写；F-S02祖先symlink重定向写入；F-T01绝对/URL模块路径绕过静态边界。没有因旧CI通过而忽略这些问题，也没有创建PR或合并该候选。

新增永久反例先实际RED，再做最小修正：打开任何SQLite前保全侧文件、既有库只读、mkdir前核祖先并限制macOS系统别名；源导入拒绝绝对与非Node URL路径。hot journal由Node子进程生成合成数据并自SIGKILL构造，不依赖Python、私密数据库或初轮一次性fixture。[受影响完整复核](evidence/review-final/report.md)已用原始hot fixture两版Node独立重测并核全部文件，CLOSED PASS；[修正代码CI](evidence/ci-reviewed-code.json)另行通过。原初轮FAIL及不同受验SHA均保留。

## UI、云和设备边界

本轮没有产品DOM/HTML/导航/主题/业务页，根路由只有JSON错误；不是把诊断面板改名为后端来免验。正式v13＋蓝色增量保留，本轮不声称实际浏览器阅读或I07完成；最终非作者已以源码、SSR和真实HTTP路径核定本候选有依据不适用UI门禁，后续可见UI照常适用原门禁。

新云环境需用户在本轮骨架入仓后手动创建，当前工具没有创建/发布保存配置的能力。已提供[可直接照做的配置及setup](../../../docs/cloud-environment-setup.md)；没有修改旧云配置或代建新环境。Linux真实验证、Mac配置分支单测、两Mac实际采用和用户产品验收分记，本轮未访问Mac或启动其服务。

回退可定位本轮基线main40227516d7a7b09e794f3acaf7394b53518ecb96；本轮无旧数据迁移和正式设备切换。不要删除用户新workspace或用旧快照覆盖新增资料；本轮没有自动备份/恢复实现。

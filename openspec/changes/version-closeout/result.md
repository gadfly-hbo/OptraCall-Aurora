# 版本管理专项收口记录

2026-12-31，产品负责人认可第二阶段工程结案，决定版本管理专项到第二阶段正式收口。原第三阶段「软件更新与恢复」作为独立项目储备，暂不开发。首次实际内部发行时，再根据实际需要补齐必要能力。保留审阅稿供参考，不据此启动项目。

[规格](spec.md) · [清单](tasks.md) · [工程规范](../../../docs/engineering-workflow.md#产品版本与发布管理) · [版本专题 v1.1](../../../docs/version-management.md#实施状态)

| 项目 | 核对依据及结果 |
| --- | --- |
| V1 | [第一阶段](../version-governance-phase1/result.md)建立 D1–D6。第二阶段依次完成 [A 可行性](../version-phase2-a/result.md)、[B 自动编号](../version-phase2-b/result.md)、[C 实物核验](../version-phase2-c/result.md)、[D 发行工具](../version-phase2-d/result.md)、[E 版本展示](../version-phase2-e/result.md)、[F 组合演练](../version-phase2-f/result.md)。[F 结案回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/329#issuecomment-8255138512)保留原生宿主、系统剪贴板、真实首发和设备采用边界。 |
| V2 | 版本专题 v1.1 更新首版实施状态，保留原六项决定和历史基点。现行“更新并启动”仍面向经核验的 main。首次实际内部发行沿用第 9 节清单，产品验收、发行与设备采用分别决定。 |
| V3 | 工程规范的改动位于发行衔接段。第 74–80 行 IN01–IN07 未动，覆盖台账仅同步该文件 SHA-256。修改前后运行 `python3 -B scripts/check-v010-coverage.py --self-test`，均保留 747 条来源与 24 条独立 CA 映射。无产品或界面变化。 |
| V4 | 完整候选、非作者复核、实际 CI、合并及清理回执按执行结果记入[工单 #331](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/331)。 |

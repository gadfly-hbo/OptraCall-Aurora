# 工程衔接评估独立只读复核

2026-12-08。复核者未参与 assessment 及三份分项审计撰写。本次只读核查，唯一输出为本文；未修改仓库、正式 Spec、数据库、服务、GitHub 或设备，未运行产品或扩大测试。

## 候选与结论

- 所审：`assessment.md`，SHA-256 `f4efbd0b92ac826e0bf926ea2ac44e606e4ffca014a881c38e598126c7cb4215`。
- 仓库：`/workspace/OptraCall-Aurora`，HEAD `3c5fa0914a853d1fc698d1dbfb5150e127b9344c`，实际工作树仍仅 `?? attachments/`。
- **无阻断。** 评估的核心判断、既有能力复用、新合同缺口和实施依赖有正式文件及代码支撑；未将 Demo 确认、旧工程 PASS 或本轮 baseline check 冒充新模型、生产 UI、I04D/A、设备采用或完整产品验收完成。
- **需两处交付文字澄清（P3）**：首包与后续 Case-S 的验收边界，以及下一 Spec 包的输入持久化出口，见下文。它们不要求重开产品决定或 Demo 确认。

## 范围与证据

已先读根 AGENTS.md 及工程规范，重点核最新用户决定优先、普通工程细化不逐次批准、独立复核、适用真实产品截图门禁和历史保全。核读 assessment 全文、backend-audit、frontend-plan-audit、contract-audit；以 AD01–08、CT01–24、SG01–16、LC01–07 抽查其产品依据；抽查实际 root/Brief/collaboration/content schema、root DTO、Task 父级资格、生产 UI 路由及 development-plan 当前执行覆盖。核读已有 baseline-check.log，没有重复运行测试。

关键吻合：

1. AD04/05、CT05–12 与 `src/shared/root-contracts.ts:23–35`、`src/server/root-schema.ts:44–52,94–101` 明确显示独立 Task 尚未实现；需要关系和历史语境改造，不能只隐藏 Project 导航。Brief 与 handoff 的非空 Case 及复合 FK 可在 `brief-schema.ts:3–8,17–29`、`collaboration-schema.ts:11–22,55–63` 复核，因此无 Case Task→Brief→manual 必须一起验证，结论成立。
2. AD08、CT15–18 及 Project 准确版机制支持 Case 承接节点／约定、保留旧 reader／原件／事件／回执。评估没有把 Project 关闭、范围或负责人伪造为 Case 事实，也未要求旧 OptraCall JSON 迁移。
3. `content-schema.ts:2–26` 绑定 workspace/actor/operation/content，未绑定 Case/Project；直接复用文件机制且不据此声称完整备份恢复已交付，判断准确。`ui-assets.ts:8` 仍只服务 C/P/T 路径，新邮箱、G、Case-S、星图及全屏未实现的判断准确。
4. AD06/07、SG03/05/11/15/16 支持同源关系、准确版、可读范围、去重及完成不等于达成；只读业务星图不以 Pi/Semantica 为前置。I04D/A 可在新 Task/manual 链稳定后与 G/星图并行，未虚设完整 G48 或语义图前置。
5. development-plan 第5行已明确 I04H 交付且原 I04D 暂缓。报告区分旧 pending 与实际交付，不重做 I04H，也未通过推荐路线自行解除暂停。真实产品截图确认仍放在未来实际产品 PR 前，未要求再次批准已确认 Demo。
6. baseline-check.log 可见 typecheck、边界检查、169/169 测试、build、smoke 通过。复核仅确认报告与日志相符，没有独立重验该运行环境、远端 main、GitHub 回执、候选04 hash 或 CI；候选04已确认按本次任务提供的已核事实采用，不将其重新记为本复核实测。

## 首包大小与后续边界

第1包同时涉及跨表可空父改造、历史准确读取、首次主 Case 关联、Case 节点／约定，范围偏大；但报告已经明确可拆实施子任务，并以完整集成链作为验收出口，**不构成必须再缩减产品范围的阻断**。建议发单时拆成明确允许路径、负责人和集成顺序；不能让“可拆”变成独立 Task 已交付而 Brief/manual 仍失败。第1包并不需要先实现 G、Case-S 或额外 Task 引用。

需澄清 `assessment.md:63` 的“第一条实现链最低回归……跨 Case／失配 S 请求拒绝”，而第58行将 Case-S 和 Task-S 的正式持久化安排在3a。当前文字可能使首包验收暗含完整 S 能力，也没有直说首次关联成功与已有外部痕迹拒绝使用不同样例。建议改为：

> 首包关联成功例使用可核无外部痕迹、S为空的独立 Task；已有外部痕迹或资格未知时关联拒绝，原准确 Brief／交接不变。首包尚未开放 S 的入口与请求不接受；3a再验证同 Case S 正向关联、跨 Case／失配 S 拒绝、只读引用与去重。

首包保留 Case 节点／约定可以避免 Project 退役后丢失真实已开发入口，并为新 Brief 提供准确 Case 约定 reader；这与3a的轻策略、G、额外引用不同，不是重复实现。自办完成独立补正式资格、八状态与纠错合同也有 CT14 依据，不能据其已确认 UI 推导已开放通用状态写权。

## 下一 Spec 包输入的持久化出口

父任务追加核查后，直接读取 `docs/ui-baseline.md:9–12`、`docs/reference-index.md:37` 及 Git 已跟踪文件清单：正式当前指针仍只指向已入仓的原 `management-hub-v13-redesign-2`。04 的正式可随仓输入尚待承接。assessment 第55行“将确认输入入正式活动链”方向正确，建议把出口写成：将已确认04及必要继承输入的 HTML、必要源码、规格／决定、manifest／hash 和确认回执索引，按原字节形成**仓内新的冻结目录**并更新活动指针；保留原邮箱冻结输入和旧 FAIL，不改写原件。仅记录 `/workspace/artifacts` 路径、hash 或 GitHub 确认链接不足以保证后续实施者在新检出中实际读取基准。该补充落实工程规范“证据与进度”中的持久副本和接收方可读取要求，不授权本评估现在修改仓库，也不要求重做 Demo。

复核已结束，停止写入；本文仅确认评估质量和上述文字修订点，不是正式 Spec 同步、生产实现、迁移或产品截图验收。

## 修订候选复核追加

2026-12-08。新候选 `assessment.md` 实测 SHA-256 `a64abc1eacfb7ba2ef3f997014268981b0cfb83003b548a906218b9499503387`。原意见和原候选结论保留，以下只记录两项处理结果。

- **首包／3a边界：已处理。** 第63行明确另用可核无外部痕迹的独立 Task 验首次关联、S 为 null；有外部痕迹／资格未知拒绝，已有主 Case 的跨 Case 改挂拒绝；同 Case S、失配 S 与只读引用明确放到3a，首包不提前要求完整 Case-S。不存在由 manual 外部痕迹样例直接转作关联成功例的歧义。
- **确认输入持久化：已处理。** 第55行明确已确认04 HTML、必要源码、规格／决定、manifest、确认回执索引以原字节纳入仓内新冻结目录，更新活动指针，保旧基准与原 FAIL。该文字是下一包出口，不冒充本轮已经入仓。
- **完整文档无意外改动：已核。** 全文重读；以只读脚本将上述两处新文字在内存逆替换为原文字，重算得到原 SHA-256 `f4efbd0b92ac826e0bf926ea2ac44e606e4ffca014a881c38e598126c7cb4215`，证明除这两处外原字节一致。脚本断言及执行均通过，未落盘改写 assessment。仓库工作树仍仅原有 `?? attachments/`。

**结论：两项均已关闭，无新增阻断或待改意见。** 本轮仅追加本文，没有改仓库或正式 Spec，没有重跑无关测试、接触业务库、服务、GitHub 或设备。追加复核完成，停止写入。

## 启动入口接缝补充的最终复核

2026-12-08。最终 `assessment.md` 实测 SHA-256 `6fde9d631bde124e3ce1d3dc330e576b5fe06b80be89b4dc3fa855520d5d84c5`。

直接只读核 `scripts/macos/open-product.mjs:5–7`：固定返回 localhost 的 `/cases`；`:14–19` 先核健康身份／commit及 HTML 页面，`:23–28` 再按平台请求打开或保手动入口。`scripts/smoke.mjs:66–69` 确实请求 `/cases` 并核产品页／CSP／资产入口。因此，将新默认信箱与仓库启动器固定 URL、构建 smoke 同步，保旧深链和启动安全守门，属于实际需要的接缝。新增文字明确不在设备执行，不扩大 Mac 采用授权，也未宣称已修实现。

全文重读；只读脚本在内存删除第2包新增一句及交付边界后的源证据段，重算精确得到上一候选 SHA-256 `a64abc1eacfb7ba2ef3f997014268981b0cfb83003b548a906218b9499503387`。断言通过，证明仅这两点增补、无其他字节改动。仓库工作树仍仅原有 `?? attachments/`。

**最终结论：补充有代码证据，无新增阻断或待改意见；原两项处理结论继续有效。** 本轮只追加复核记录，未改 assessment、仓库、正式 Spec 或设备，未执行启动器或测试。最终复核完成，停止写入。

# B · 开发编号与目标校验结果

[工单 #298 与交付回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/298) · [验收规格](spec.md) · [清单](tasks.md) · [版本规则](../../../docs/version-management.md)

## 使用与边界

[versions.json](../../../versions.json) 的 format 1 只声明两个目标。独立端规划 0.2.0，WorkBuddy 个人插件规划 2.1.0。只改插件目标时不动工程包。调整独立端目标时同一变更对齐 package.json、package-lock.json 顶层与 packages[""] 的 version。某端未定填 null，保留上次独立端工程包元数据。校验器能证明该快照内三处一致，跨变更是否保留原值仍核工程差异。

在仓库根目录用项目 Node 运行 `npm run --silent versions:dev`。两条 npm 构建入口 `build` 和 `build:workbuddy` 自动打印同一份两端 JSON 后执行原构建。分别读取 products.aurora 和 products.workbuddy。target 是计划，version 是本次开发标识。commit 为完整提交，dirty 为工作区状态，sequence 为源码点在 main 第一父链的序号。reasons 说明降级原因，目标未定仅影响该端。非法输入阻止构建，命令不修复声明。

本地以官方 HTTPS origin 及本次检出已有的 origin/main 为依据，允许 main 或可核实的分离 HEAD。不会刷新远端或凭本地引用证明远端最新状态。只信任受控工作区，改写本地引用或伪造环境变量可模拟主线，不能据此认定已合入、CI 通过或获准发行。正式 CI 仅官方 main push 为当前 SHA 补取提交历史并强制核算，两版作业均保留。PR、普通分支不补取。开发身份仅输出到工程命令，未注入产物或运行界面。未分配 RC、建立标签、分发或更新设备。

## 验证记录

实施点 `a3208909286e5331d4266b383f1b2237ec06529b`，macOS arm64，Git 2.50.1，Node 26.14.0、npm 11.21.3。下列为隔离工程结果。最终完整候选、非作者复核、PR 与 main 实际 SHA 和 CI、清理情况以原工单核对。

- **T02**　两份独立工作目录检出实施点 S，分别使用本地完整历史与深度 2 快照。仅在这两个临时库把 origin/main 指向 S 模拟合入。浅快照裸计数 2，工具返回 shallow 和空序号。对固定父提交 14e2378 从官方远端执行 `git fetch --no-tags --no-recurse-submodules --unshallow --filter=tree:0 origin <完整父 SHA>`，实测 0.745 秒，新增 pack 140,394 字节，.git 增 156 KiB。单次本地测量不含网络协议开销，实际 CI 从推送 SHA 补取。
- 两处分别按锁安装、构建两端并执行 `node scripts/verify-candidate.mjs`。开发编号为 `0.2.0-dev.140+ga320890` 与 `2.1.0-dev.140+ga320890`，独立端候选输出含五项摘要逐字节一致。临时主线向前一提交再读 S，两处输出保持不变，构建前后工作树干净。上述编号只用于实验。永久测试另含根提交、合并、第二父支与固定旧点。
- **T03**　任务分支、模拟 PR 事件、错误仓库／SHA、其他来源、缺主线引用、浅检出、已暂存与未跟踪改动均降级。模拟主线改动受跟踪文件，严格检查失败。输出不含私有文件名或远端地址。独立端未定时插件仍可编号。来源不足或工作区不净不授予任何发行资格。
- **T04**　旧入口在独立端目标 0.2.0、工程包和锁根均为 0.1.0 的反例中错误返回成功。基线构建也没有开发编号。首次新模块尚缺的加载错误未计作有效 RED。新校验拒绝漂移、非法三段号、未知或重复字段、锁根不一致。插件单改 2.10.0 保留独立端。仅在隔离副本把面板 appInfo 改为 2.1.0，新增断言如期失败。生产面板和服务握手保留 2.0.0，数据契约、历史台账及 SDK 未改。

## 检查与交付

按锁 npm ci、项目私有 Python 3.12.14 与 Semantica 0.7.0 验证成功。工作区工具运行 check，含类型与边界检查、1,502 项测试全部通过，无跳过，完成生产构建及隔离 smoke。干净任务分支两端 npm 构建均显示开发构建及 branch，旧候选检查的五文件与依赖仍通过。npm audit --audit-level=high 退出 0，基线和本次均报告 3 项中危，未擅自升级依赖。

职责核对覆盖 npm、共用脚本、候选检查和 CI。Host 读取本地 Git 事实，不给模型增加工具或人工编号步骤。未改业务、数据、权限、UI 及 SDK，截图确认不适用。可整体回退本包，不涉及数据恢复。C 包未启动。

与实施点仅相差本目录记录的完整候选单独固定。浏览器回归、复核与最终工程门禁逐项在 [#298](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/298) 续记，以实际结果为准。PM 私有保管 #298 的原始日志与校验索引，含初始反例、协议误改实验、两库构建和历史补取、完整检查及失效记录。获准的复核者通过本任务隔离证据目录读取，公开区仅保留脱敏结论。

## 2026-12-31 · 主线复验与补充修复

[#299](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/299) 的 [PR CI](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52772690195) 双版本通过。原合并点 `ac5b9124bbeba1586108968eafeefdbcfd32c33e` 与复核候选树一致。主线前进到 142 后固定旧点仍为 140，两个隔离检出的版本身份及五项摘要一致。

[原 main 作业](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52776541513) 未通过。首轮 F17a 等待说明书 V2 超时，合成宿主延迟可复现面板未解锁即输入的风险。第二轮被后续推送取消。第三轮浏览器已输出 539/539，但触及 30 分钟上限。第四轮按当时审计数据，锁定的 ws 8.23.2 命中两项高危公告，详见 [GHSA-8862-65x6-997w](https://github.com/advisories/GHSA-8862-65x6-997w) 和 [GHSA-25qv-j4h4-x525](https://github.com/advisories/GHSA-25qv-j4h4-x525)。这是传递依赖审计结果，未据此认定产品运行时可被利用。

按[补充授权](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/298#issuecomment-8242113139)，在 d38945b 上确认相同锁定值与失败，只将 node_modules/ws 的版本、官方归档地址、完整性摘要改到 8.23.4。npm ci 后重跑原高危门槛，退出 0，高危由 1 项降至 0，另有 4 项中危。锁与官方归档 SHA-512 一致，19 个安装文件逐字节一致。Pi 1.10.0 及其余依赖不变。@google/genai 3.6.1 与 openai 7.59.0 依各自解析路径均使用 ws 8.23.4，回环验证压缩、文本、二进制和正常关闭。未调用真实模型。

补充候选的完整检查、独立复核、PR 与修复后 main 的精确提交、双版本结果及收尾以 [#298 最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/298) 为准。原失败不改写，未改变测试、超时、权限、产品目标或发行状态。

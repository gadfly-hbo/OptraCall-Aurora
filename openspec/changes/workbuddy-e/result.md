# WB-E · 知识资产阶段回执

[#161](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/161) · [实施前契约](spec.md) · [执行清单](tasks.md)。2026-12-20，Mac mini，codex/workbuddy-e-161。承接 #160 完整树 18e7cca0a28c8a47d5ca3ef1c39621bfe26b7552。WB-E 的产品受验树 D 为 e6e3a6d044d528fafdc9a832ad0543816645f989。最终只补本回执及清单，工单记录最终树。私有证据 Aurora-WorkBuddy-WB-E-161 中 tree-*、candidate-*.sha256／patch 分别固定全过程，frozen.log 九份冻结输入一致。

## 产品入口与逐项核对

本机「在本机继续 → 打开本机空间」。基准为 04、WorkBuddy v1.1 Spec／Checklist／Review／Demo，作者编码前操作见 baseline.log 与 demo-*.png。下表图名均指真实工作台 PNG，无注入样式。合成数据，Chromium shell 1200，1440×900 和 390×780。重现用 tests/browser/workbuddy-e.test.mjs 设置 WB_E_SHOTS 输出原图，业务反例见 tests/engineering/workbuddy-knowledge.test.mjs。

| 条目及预期 | 实际路径、证据与差异 |
| --- | --- |
| WB01-01/03 独立起点、关系不丢失 | desk、records 与 cases。空空间独立记事及接收知识，重开不互挂。Case 总览查目标与共同约定，知识包记录只读。node25.log、review/D/evidence.log、origin、exact。无批量接收及复杂星图。 |
| WB06-01 成果与单独接收 | knowledge.js 编辑页 → workbuddy-knowledge 的 kSeed、kSave → knowledge-notebook。直接输入、手动选定的片段、未解析文件、阶段报告、有效自办、验收通过交付。receive、extract、drafts、origin。原件可取回，无正文只存草稿。来源不明标注，按来源修订现有或另存。未确认不入目录统计、发现或正式使用。不生成验收或完成。 |
| WB06-02 版本追溯 | kCompare 对比正文、范围、限制与具体引用，kConfirm 重验，过期拒绝，原操作可重取回执。diff4、history、usage、exact、review/conflict、review/recovery。同文不造版，V4 不更新 V3 的任务和知识，旧确认无权覆盖新事实。 |
| WB06-03 双向复用 | 用于当前工作 → 本次本机查阅、加入已有编辑稿或新建独立任务。use、usage、exact。背景仅出处、依据全文或摘要、直接引用按唯一原文定位。正式保存后才计入，杭州选址说明书 V2 仍取 V3「按时段」。实际限制按历史约定和来源逐级复核，D 预览、准备及取用同走限制检查。 |
| WB06-04 查阅与治理 | kSearch、kView、kManage。knowledge、list、manage、hits。查版本、命中片段、来源、限制并回访。仅标题命中且无摘要时，从标题点入查看正文。归档可收起，停用阻止新增引用，旧版仍可读。可选本机 Semantica 0.7.0 用既有索引适配，缺运行环境时关键词仍可用。 |
| WB07-01 在 E 的部分 | desk 的 allowLocal／discoverLocal，仅本人、空间及当前代次的本机选用。discovery、review/D/discovery、node25.log。单次查阅不授权，两份按版本选用，显示标题匹配依据，撤销或换版不再推荐，新资料不自动加入。上游暂时停用使派生项不可用，恢复后本人未撤销且未换版的本机选择仍可能适用。不会恢复外部授权。 |

## 权限、接续与职责

- WB-B/C 无可信聊天身份，聊天侧无知识读写命令。Demo 内嵌阅读和临时讨论收紧到本人本机工作台。选定对话片段由本人输入，不读取聊天记录。没有为模型授权、外发或后台自动发现，未验证真实 WorkBuddy 会话。资料限制只能沿有记录的来源核查，无法判定用户手输的无来源文本是否保密。
- 个人草稿按 Core 本人原件保存修订，随原件备份，独立端看作原件。备份恢复实测用独立端 startLocalHost 的现有备份和恢复接口，读回草稿、报告和原件，通过共享读取函数及管理命令确认，再从 WorkBuddy 重开，旧代次拒绝。仅服务与数据层轮流接续。未改独立端界面，未验双端安装、同时在线或独立端可视化续编。浏览器未存输入、本机选用偏好不随原件备份。
- IN01–02、05 本机 Host 决定空间、身份、原件及准入。按租约内有效代次只读调用 Core outcomeFact、readPolicy。IN03–04 复用原生命周期、命令和回执，不建 Pi 会话、不约束 Agent 方法。IN06–07 新增私有消费路径与正反例，未改宿主公开契约或第三方 SDK。原工具链和官方适配复用，已有来源直接预填，减少重复录入。无模型配置切换、SDK 升级或新增 Provider 验收。

## 验证与更正

- A 启动意外加载子进程模块并多出分发顶层目录，原断言失败。B 按需加载后隔离包语义入口缺契约。C 补齐契约与影响清单，修正自办依据变化后旧预览仍能确认、经共同约定的限制未传到交接预览。C 仍漏掉独立端存量知识经约定间接受限时的展示及选用。D 统一复核历史来源，重验原件、另存、检索、详情、目录与选用。review/review.md 保留逐版发现，review/D/original.log 记录旧版及另存均受限、选用与交接被拒绝。最初红例及夹具更正保留在 k*.log、ui*.log、A、B、C。
- D 的 npm run check 通过，含类型、边界、870 项、构建及冒烟。original.log 核对 WB-A 七项独立端产物摘要一致。Node 25.9.0 下 WorkBuddy 工程 50/50，build.log、bundle.sha256、package-smoke.mjs、package.log 和 package-offline.log 验证独立目录确认期间关闭、重启、来源、原件及查找。无新增安装。
- 首次全浏览器早于独立端构建，因缺 dist/server/main.mjs 中止，原始记录 A/browser.log。构建后 B/browser.log 365/365。C 和 D 增量只影响 WorkBuddy，分别复跑真实本机工作台及连接面板 wb-ui3.log、wb-ui4.log，各 4/4。未把 B 的全浏览器结果记作 D 全跑。
- 非作者按冻结输入独立复核 D，工程 10/10，390 与 1440 实操，重验三组反例及截图，限上述本机范围通过。详见 review/review.md 和 review/D/evidence.log。
- 仅本地阶段候选。未发起 PR、CI、合并、设备采用、产品验收或 WB-F。真实候选截图确认仍在 PR 前执行。

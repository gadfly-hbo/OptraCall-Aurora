# CPT-I01 独立非作者复核 · 初轮 FAIL

复核者：Codex 独立 Agent `/root/i01_independent_review`。本上下文不继承作者实施历史，源码、测试、规格和固定证据只读；没有 Git 写入、推送、Mac 访问、依赖安装、SDK/模型/云/市场调用。命令及实验输出仅留 `/workspace/scratch/aurora-i01-review/`，完整 check 按已有定义重建忽略的 `dist/`。

受验完整候选：`4020dbc7f2aaf890d07338c59e59f66b0bf9b852`；基线：`8873b36877a4c38d36382e3b818dd1d9b177540e`。开始和结束均核 HEAD 一致，tracked/staged/unstaged/untracked 工作树为空。本次范围为全部 21 个差异文件；逐文件 bytes/SHA-256 见 [candidate-manifest.json](candidate-manifest.json)。此报告只适用于该固定候选，修复后的候选必须重新核定受影响证据，不能将本次 FAIL 改写为 PASS。

## 结论与发现

**总体 FAIL，发现两项 P2；不建议将本候选记为 I01 工程完成。** 两项均已发给作者，作者收到初轮报告后修复。常规完整检查和额外正常反例通过，不能替代本报告的失败证据。

1. **P2：数据库已隔离未知，健康接口仍报 ready。** `src/server/local-host.ts:22–27,87–88` 使用常量 health。在真实 Host 中让真实 COMMIT 成功后模拟丢失确认，管理命令及随后读取均返回 `STORAGE_UNKNOWN`，但 `/api/health` 仍 HTTP 200、`status:ok`、`storage.state:ready`。这会把已关闭、不可用的存储告知调用者为可用，违背 I01-S4 的 UNKNOWN 保全与 S5 的健康真实性。应由实际存储 availability（包含隔离、已关闭）生成健康响应，在未知状态报不可用且不重放命令。独立最小复现：[health-probe.ts](health-probe.ts)，原始结果 [health-probe.txt](health-probe.txt)。探针只在隔离进程临时包装 Node SQLite 的 exec，真实 Host/SQLite/HTTP 均未替代，未改受控源码。
2. **P2：读连接已关闭后重开失败，清理二次 close 掩盖原错误。** `src/server/storage.ts:124–128` 关闭只读预检连接后，`database` 仍指向它；若下一次真实 RW 构造失败，外层 `catch` 的 `database?.close()`（175 行）抛原生 `ERR_INVALID_STATE`，替代应保存 cause 的 `StorageInitializationError`。独立实验在只读连接原生 close 返回后，将隔离库临时保存为 `.saved` 并在原路径放目录，使下一次真实构造失败，最终错误为 `Error/database is not open/ERR_INVALID_STATE`，没有包装错误或原 cause；实验最终恢复原库并逐 bytes 核对。应清空已关闭引用并保护清理，始终保原异常。复现：[reopen-failure-probe.ts](reopen-failure-probe.ts)，结果 [reopen-failure-probe.txt](reopen-failure-probe.txt)。

## 已读输入及差异范围

先读取实际根 `AGENTS.md` 和 `docs/engineering-workflow.md`（含任务范围、独立复核、UI 门禁、四原则、Git/共享流程、数据副作用、证据规则），再读取当前 I01 `spec/tasks/result/reuse` 及全部三份 evidence。读取 `engineering-skeleton/spec.md`、`engineering-foundation.md`、`product-and-brand.md`、`development-plan.md`、`reference-index.md`、`reuse-baseline.md`、`rule-inheritance.md`。先从固定 CPT38 `spec/tasks` 的 I01、DM01–04/07–10/17–20、SB01–04/06–10/16–18 适用部分导出预期，再核实现；亦读取 KC48 spec 的准确身份/不可变内容版/权限/UNKNOWN/备份边界。

GitHub 连接器实际读取 [Issue #6](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/6) 正文及全部现有评论：Open，基线/范围/禁止事项与本次相符，唯一有效领取为 `/root` / `codex/cpt-i01-root-models`。本复核没有对外留言或变更 Issue。

全部差异已检查：`docs/development-plan.md`、`docs/engineering-foundation.md`；I01 任务目录 7 文件；`src/client/api.ts`、`src/server/local-host.ts`、`root-commands.ts`、`root-schema.ts`、`storage.ts`、`src/shared/contracts.ts`、`root-contracts.ts`；`tests/client/api.test.ts`、`tests/server/local-host.test.ts`、`root-commands.test.ts`、`root-schema.test.ts`、`storage.test.ts`。同时核现有 client context/bootstrap、构建脚本、统一 check 与 CI 定义。依赖清单、锁、构建/CI定义、冻结 reference/provenance 均不在差异内。

## 独立完整检查

环境为 Linux 云端，项目包装器实际 Node `v26.14.0`；唯一 origin 为 `https://github.com/gadfly-hbo/OptraCall-Aurora.git`。无真实业务输入，所有实验为合成数据。

| 命令/检查 | 实际结果 | 证据 |
| --- | --- | --- |
| `bash scripts/run-with-node.sh npm run check` | exit 0；typecheck、静态导入边界、55/55 测试、build、隔离 smoke 全 PASS；无 skip/cancel/todo | [full-check.txt](full-check.txt) |
| `bash scripts/run-with-node.sh npm audit --audit-level=high --json` | exit 0，0 漏洞 | [audit.json](audit.json) |
| `bash scripts/run-with-node.sh node --test /workspace/scratch/aurora-i01-review/independent.test.ts` | exit 0，11/11 额外组合反例 PASS；无 skip/cancel/todo | [independent.test.ts](independent.test.ts)、[independent-tests.txt](independent-tests.txt) |
| health-probe | exit 0，成功复现不应出现的 ready；产品断言 FAIL | [health-probe.txt](health-probe.txt) |
| reopen-failure-probe | exit 0，成功复现错误掩盖；产品断言 FAIL，库 bytes 保全 | [reopen-failure-probe.txt](reopen-failure-probe.txt) |
| 尝试降 UID 的真实只读权限启动 | 子进程 spawn 被环境以 EPERM 阻断，未执行目标路径；该特定 OS 权限反例 NOT_PROVED | [open-readonly-probe.ts](open-readonly-probe.ts)、[open-readonly-probe.txt](open-readonly-probe.txt) |
| UTF-8 / 当前 Markdown 相对文件引用 / 完整候选 | 21 文件严格 UTF-8 PASS；改动 Markdown 相对路径均存在；完整 SHA/干净状态 PASS；reference/provenance 对基线无变化 | [verify-candidate.py](verify-candidate.py)、[candidate-manifest.json](candidate-manifest.json) |
| 完整 `git diff --check baseline candidate` | exit 2，仅保留的原始 schema-red.txt 第18/20/37/39行空白行尾空格；原 FAIL 未改写 | [format-full.txt](format-full.txt) |
| 同命令排除该一份原始 FAIL 日志 | exit 0，其他文件 PASS | [format-filtered.txt](format-filtered.txt) |

独立生产构建 `dist/build.json` 实际为 commit `4020dbc7f2aaf890d07338c59e59f66b0bf9b852`、dirty=false，Host SHA-256 `23c60ea042c9adfac1178e81136d10c4a0fb0d3c1ca515e0143e117feb4690e3`。构建产物隔离 CLI 实跑、真实 HTTP、SIGTERM 与持久 workspace 重开已由本次 smoke 成功执行。源码方式的独立 Host 探针 runtime commit 正确为 development，未冒称该探针是 bundled 运行身份。

## 逐项验收矩阵

| 基准条目 → 预期 | 实现及真实入口/状态 | 独立证据、差异 | 结论 |
| --- | --- | --- | --- |
| S1 / CPT-V01：单 schema2、新空间业务为空，无旧数据/seed | storage + root-schema；单 workspace；六业务表初始空 | 完整 root-schema/storage 测试；默认独立路径及 sibling legacy 不读 | PASS |
| S1：仅完整识别 Aurora v1 事务升级，稳定 workspace/metadata 保持 | 先只读 schema/application/integrity，锁内重验，ROOT_SCHEMA事务创建 | 原 v1 升级、写锁失败 bytes 保全；额外自定义中文 workspace/原创建时间升级及有数据 v2 重开 bytes 相同 | PASS |
| S1：外来/坏库/高版本/非预期结构/侧文件/symlink 保全拒绝 | storage检查 + 可执行 schema 完整签名 | 原完整 tests 包括外来热 journal、三侧文件、symlink祖先、异常 trigger、损坏 metadata，均本次实际执行 | PASS；RW重开失败的错误清理另见发现2 |
| S2 / DM01/02/07/08：三独立根、ID和显示编号分开，重名合法，Task直属Case或同Case项目 | 三根表、类型独立计数、UUID、复合FK | 原根测试；额外三根独立身份/跨CaseFK/同空间拒绝/直接Task，事件和编号完整 | PASS |
| S2：固定 workspace/id/code/creator/createdAt/主Case，正式根无删除接口 | BEFORE UPDATE身份trigger、no_delete、commands无delete/归属改写 | 额外对全部三根每个固定字段实际SQL UPDATE，即使同值也拒绝；跨Case项目FK拒绝；正式delete拒绝 | PASS |
| S3 / DM03/04：普通创建名称＋必需Case，无模型/执行者前置，Host actor不可从请求冒充 | Host由userInfo组actor；store.forActor内部可信组合；command白名单字段 | 额外实际Host actor为local身份；actor/creator/id/code/revision/status/executor/sessionFile注入拒绝；mutable actor传入后变化不影响能力快照 | PASS（可信同进程能力，不宣称进程沙箱） |
| S3：owner Project→Case→actor；显式null保null；手工姓名不当授权身份 | parsed owner local/person；父级fallback；creator另存 | 原层级测试＋额外父级null fallback、手工同名人身份区别、显式null、创建人快照 | PASS |
| S3：完整日期及固定初始枚举，字段正常默认值 | date回转校验；priority/status白名单；表CHECK | 正常2028-02-29；月/日溢出与短日期拒绝；三根缺省文本/日期/状态逐项核；原全部日期反例 | PASS |
| S4 / SB07：revision从1，精确CAS，冲突含当前基准且保原输入，无变化不增版/事件 | 名称条件UPDATE + 同事务读取 | 原Case双连接＋额外Project/Task双连接竞争；冻结stale输入不变；no-op不增event/revision；新名字revision3后旧操作仍回原revision2 | PASS |
| S4 / SB04/08/09：根/事件/编号/operation短事务；失败全部回滚；同键原结果/异请求冲突，重开有效 | BEGIN IMMEDIATE；immutable operation/result；递延event FK | 原创建失败rollback根/计数/操作；额外三根rename事件失败完全回滚名称/revision/time/操作；跨kind/owner/actor冲突，读取不增写；保存重开 | PASS |
| S4：COMMIT未明隔离并保持UNKNOWN，无自动重放 | rollback失败把DB加入poisoned并关闭，所有已发能力守scope | 原持久COMMIT丢确认＋额外真实rename COMMIT丢确认，所有读写UNKNOWN；重开同请求回持久原结果；COMMIT和ROLLBACK均失败时关闭回滚、显式重开本身不造任何工作 | PASS（管理命令）；对外健康仍误报，发现1 FAIL |
| S5 / SB06/10：Host typed seam、显式workspace/类型/准确基准；提交内核父级；结束父级下仅纠错可继续 | RootCommands，父级锁内parents；无任意PATCH | 原closed父级guard/纠错；额外即使显式owner仍拒绝closed Project下新工作；跨workspace所有读写拒绝 | PASS |
| S5 / DM19/SB09：稳定事件ID及发生时Case/Project | appendEvent复制当时归属；事件不可变；events按Case读取 | 原读回＋额外模拟之后同Case组织变化，先前事件仍原Project，后续rename事件新Project，event ID不重建 | PASS（本地根事件范围） |
| S5：HTTP仅health/workspace，根404，不开放缺Brief的完整Task创建；健康真实 | local-host路由及client schema2 | 额外真实HTTP `/`及三类根GET404、POST/PATCH/DELETE405，GET字节不改；health schema2/未接线组件正确；存储未知时ready错误 | 部分 PASS；健康故障态 FAIL |
| S6：完整check、额外真实路径、来源、完整非作者复核和门禁 | 本报告、manifest、运行原始记录 | 检查PASS，独立复核发现两项待修；实际PR/head/main CI/merge/issue结案未在本复核执行或确认 | 未完成；本候选 FAIL |
| KC48准确版本/权限边界 | root revision只代表编辑基准；root operation摘要明确非RFC8785内容指纹 | 无知识内容版/导入/发布、无latest引用、无泛型正式JSON账本；owner名不授权云/外部；未复用旧同版补正文或权限逻辑 | 本切片边界 PASS；KC-I01–I06实现 NOT_PROVED/本单不适用 |

## 复用来源专项

经 GitHub 连接器实际读取完整固定旧源：`gadfly-hbo/OptraCall` / `418a8f8a2d6c627cd1984a4e87924b1349228bb2` / `src/host/case-store.ts`。返回 Git blob `ff9396fdabe6d5a6702a03311bca7a26083f0c8e`，独立本地 bytes 核得相同 blob，SHA-256 `6fad3d3599ac3426f782f45fb216f635443f6924fbf717f99bf8d3e7bac38b3e`，与 reference source-inputs 及 reuse 回执一致。隔离副本：[source-case-store.ts](source-case-store.ts)。工具写副本时额外尾换行曾得到 `710c95...`；仅纠正隔离核验副本增加的一个 LF 后双指纹一致，没有把不一致当PASS或修改旧源/报告。

独立检查旧 `transaction` L306、`getOperation` L329、`operation` L344 及 CAS 相关机制，与新 root-commands 短事务、原请求摘要/结果回读、条件revision更新对照。复用是已批准 BE02 的机制适配：没有整搬多领域CaseStore、旧多Project关系、private旧表/JSON账本、旧兼容重放、native指针或专业执行链。新依赖仅Node内置crypto/sqlite和自有类型；package/lock无变化。作者旧来源实际可读，作者新测试原始日志实际可读，旧测试PASS未作为本次验收。复用选择及本切片权限改造合理，**PASS（受两项新实现缺陷约束，不等于全产品复用完成）**。

## UI 门禁及四原则

**UI可见影响：本候选无，PR前截图门禁对本切片不适用，独立核定 PASS。** 依据是全部差异及实际链路：唯一client改动为health schema1→2校验；shared仅DTO；React context/bootstrap无DOM输出、无mount或自动请求；构建无HTML/产品页；真实Host根和业务根GET仍404，业务非GET405。未改DOM、CSS、布局、导航、v13或主题，也没有把内部缺Brief Task根当产品创建。本复核没有运行浏览器、截图或声称v13视觉一致；I02/I03/I07绑定UI时仍须真实浏览器读冻结基准和生产映射，适用截图确认照常执行。

| 原则 | 实际检查 | 核定 |
| --- | --- | --- |
| Host管环境 | OS操作者组合、单SQLite/路径/权限、短事务、revision、事件、能力隔离属于环境治理；健康失败真实性有缺陷 | 结构边界PASS；发现1须修 |
| Agent自主执行 | 无模型推理流程、固定专业方法或内容生产编排；只实现显式管理command | PASS |
| 优先复用Pi已有能力 | 无新增SDK依赖/导入、native消息库、第二Runtime、全局Agent队列或session生命周期 | PASS；Pi1.4.0/Semantica0.7.0实际采用本单不适用 |
| 减少人的操作 | UUID/编号/operationId由工程生成；名称及明确Case为普通业务输入；owner合理默认；无普通读取逐步批准 | PASS；当前内部接缝不代表完整用户流程已完成 |

## 风险、限制与交接

schema1升级到schema2后旧代码不兼容；未实现I06一致备份/恢复，不能用旧代码或快照覆盖新增根/回执。遇SQLite侧文件保全拒绝的限制仍有效，自动崩溃恢复未证明。COMMIT与rollback异常为隔离合成注入，真实磁盘断电/硬件故障未测试；已经实测的事务和HTTP不据此外推设备采用。

本次没有核实时PR/head CI/main push CI或合并，作者通知的push CI不作为独立结论；这些交付门禁保持 NOT_PROVED/待对应阶段。Mac采用、产品UI、manual完整闭环、Brief、组织command、状态变更、结束重开、外发/验收、Pi/Semantica/云/市场及KC真实实现均未验，不能从本轮PASS部分推导完成。

原始作者 schema-red 3 FAIL 保留，本次完整格式的4个尾空白仅是保留原始日志事实，不要求清洗它。两项发现及本报告原始FAIL必须保留；修复应另给固定完整候选、受影响重验和新报告。报告、脚本、日志和合成fixture交给PM/root读取并持久收录适当脱敏证据，本临时目录本身不是长期交付的唯一来源；本复核不销毁现场。

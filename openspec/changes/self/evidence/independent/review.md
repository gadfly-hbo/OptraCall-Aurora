# SELF 完整候选非作者独立复核

复核者：Codex `/root/self_review`；未参与任何产品、测试或规范实现，源仓只读；临时 clone、运行数据、脚本与证据仅写本目录。工程依据：AGENTS、engineering-workflow、CA09/13/14/15/17、ui-baseline、brand-visual-delta、SELF spec/tasks/browser-reading/result/test-mapping。先从正式合同导出下列预期，再检查差异与测试。没有以作者摘要或测试数量代替完整差异或实物复核。

## 身份及范围

- 基线：`d8eed1d30d8772d6a97582ad4cf6f6fb1f4aeb28`。
- 完整初候选：`dd6a3707ea902004bc369173d7d5f8d1aedd5ef2`，54路径；`manifest.json`、`candidate.diff`。
- 最终增量候选：`e63459cc484c059d6c7469a169eda3dedd22f9ca`，完整54路径，dd6a后仅2文件：真实ready恢复测试断言及RecordBody按需展开来源。`final-manifest.json`。这是测试和可见产品增量，不是metadata-only。
- 隔离clone先移除全部`GIT_*`环境变量，再固定detached提交；仅将既有node_modules作为符号链接，未安装依赖。clone本地git info/exclude忽略该符号链接，clean build记录`dirty:false`；无源文件改写。
- Node26.14.0，真实bundled Host和生产React组件，合成隔离SQLite14。Pi1.4.0、Semantica0.7.0未连接，云/外部执行未配置；未操作Mac、模型、SDK、依赖/锁、CI或冻结输入。

## 独立推导的验收矩阵

| 基准及条目 | 预期 | 实现及真实入口 | 独立证据 | 差异与结论 |
|---|---|---|---|---|
| CA09/SF01 | Host核完整已知来源、handoff/执行/事实/请求；draft/ready且明确本地完成，未知不放行 | self-completions qualification来自task_origins+hasCollaborationTrace+handoffs；Task/Case读取同一权威，CAS事务内复查 | full-tests SF trace/unknown/terminated、final-delta-tests；ui-review Case S与no-S均见实际完成入口；extra资格读取503后普通元数据可读、自办按钮不出现，重试恢复 | PASS。没有手填“从未外发证明”，没有通用done PATCH |
| CA14/SF02 | 完成事实/actor/time/immutable record/operation/event/done原子、幂等；失败无部分写，UNKNOWN查原请求 | runOperation可靠事务、append-only task_self_completions、同源Task/Case event投影；HTTP绑定path/workspace/Origin | 独立211全量内SQL失败rollback、COMMIT丢ACK、HTTP重开及重放；真实Case完成→原记录reader→reload；other built workspace GET envelope实测 | PASS。无假外部交付/验收/停止/Case结束/Goal达成；历史request/receipt未被重写 |
| CA14/15/SF03 | 明确指原当前完成，追加原因与关系；恢复准确原draft/ready；closed恢复拒绝 | write correct核current id、Task revision、完整资格；原status存于不可变完成行 | ui-review完成/纠错/reload回draft；extra真实Brief UI保存成ready→完成→纠错→reload准确回ready且Brief原文深相等；final-delta-tests加强ready生命周期 | PASS。新需求走原有后续Task，原完成记录保留；final-ui实际closed先完成不重开、纠错入口受阻，重开后追加纠错通过 |
| CA13/SF04 | Case S/no-S与Task详情有真实入口；本地事实与外部成果分开，准确源记录/历史可读，只读参考不复制成果 | CaseGSA canSelfComplete在read snapshot内调用同SELF权威；Task sidebar；CaseSelfFacts按当前直属Task投影；completion URI精确reader | ui-review S/noS实际2入口、Case outcomes保外部未开放说明且单列local facts、原reader准确id；代码核caseFacts仅主Case任务；final reader来源折叠补验 | PASS。final-ui实测source默认折叠/准确展开，correct后原记录reader仍读原id；参考Case聚合不复制原Task事实。现有UI层级与Task/Brief/owner/准确引用保全；不将未接收外部成果伪报0 |
| CA17/SF05 草稿/CAS | per-window原稿、原operation索引及文本可恢复；保双稿、显式rebase；quota保稿不POST | SelfForm copyKey+canonical稿、holdSelf/settleSelf按原operation；storage失败禁止新写/安全关闭 | ui-review两个真实Page窗口A/B分别保稿；extra实际CAS拒绝后原文保留、显式rebase保更高metadata；quota无POST且Esc仍留文本 | PASS。旧操作结算不删另一窗口新稿；多operation源码及client用例核独立索引 |
| CA17/SF05 UNKNOWN/late | 原GET失败或foreign workspace not_found均不是本请求未应用；迟到不回滚新Task/不重复完成 | GET envelope additive workspaceId/operationId；resolve精确绑定；mounted/AbortController及Task receipt单调采纳 | extra A已提交失ACK→真实Host B返回not_found→不重放/不删pending→GET503仍UNKNOWN→A原回执仅1fact；ui-review实际导航后迟到已提交响应→恢复仅1POST/1fact；静态Task monotonic接收路径 | PASS。旧stored request和receipt字节不变；普通读取不新加用户授权 |
| SF06/CA17 迁移 | 真实schema13→14 additive、先可验证backup、所有旧行/SQL/Refs/原operations保全 | storage版本14及SELF新增表/约束；hasExpectedSchema保历史签名 | full-tests独立迁移显式v13 populated Goal/S/ref/receipt、每旧表行/SQL与verified13备份；独立typecheck/boundaries/build/smoke；final targeted8 | PASS。其他旧测试仅当前schema期望13→14；storage原inventory/no-seed断言增加新表，未降低断言 |
| AV/CA22/UI04 | 同冻结04完成modal的层级、字段和本地事实边界；1440/1024/390、三主题/键盘、失败恢复真实可用 | 复用shared Dialog/主题令牌；新动作位于真实Task、CaseGSA，未替换生产页面 | 亲自操作真实04 modal提交；demo-form1440/1024/390与product同视口原图亲看；product light1440、system且emulateddark1024、dark390；Tab/ShiftTab及按钮/字段范围、draft重开、exact reader/correction实际检查 | PASS。生产textarea更高，增加必要草稿恢复信息和closed/UNKNOWN说明；这是实现合同要求的治理差异，未改冻结输入 |

## 检查及原始结果

独立在dd6a执行`node --v8-pool-size=1 --test --test-concurrency=1 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs`：211/211，fail/cancel/skip均0，`full-tests.log`。另执行tsc、check-boundaries、build、smoke全部exit0（`quality-build.log`）；独立clean重建与runtime身份/实际HTTP app.js/css hash深相等见`ui-evidence.json`、`extra-evidence.json`。e634两文件增量静态核查后独立8/8针对性通过（`final-delta-tests.log`），clean final build见`final-build.log`。未将dd6a的构建/截图身份冒充e634，未为两文件闭合增量再宣称跑过完整211。

独立实际浏览器脚本`ui-review.mjs`：04及实际候选、三视口/主题、keyboard、Case/Task入口、完成/准确reader/纠错/reload、双真实窗口草稿、真实路由切页后迟到回执保一份事实；全部通过，9张原图均亲看。`extra-review.mjs`额外实际ready/CAS/foreign workspace/failed GET/qualification503/quota链，第二轮六项全部通过。首轮`extra-review.log`保留原FAIL：脚本等待整个pending region消失，但前面CAS已按合同保留unapplied归档，同区域继续可见；修正为等待该原结果按钮消失，不改产品。`extra-review-second.log`及实际JSON保留重跑证据。

作者原full first check210/211的inventory失败及中间类型/fixture失败仍由作者原日志保留；独立核`check-second.log`确为211/211+build/smoke成功。本报告不把历史FAIL追改PASS。云旧PID1僵尸限制存在，所有本次命令经限定自身后代的subreaper且浏览器串行；本次独立全量无取消。未重复本地完整116 browser suite；实际remote final head/PR/main CI尚须PM逐项核实，不能由本地验证推定。

## 完整差异与职责复用专项

全部54路径逐文件复核。新增领域层只做Host资格、持久化、CAS/UNKNOWN和事实投影；不替Agent分析、不约束方法步骤、不创建Runtime/SDK调用或多余人工证明。复用Aurora可靠操作、SQLite、task_origins、协作权威、Task/Brief/current sources、transport/validation、Dialog/tokens/themes；无旧App/Store/JSON移植，无独立成果ledger或第二验收权威。必要的说明/纠错原因、CAS核对、UNKNOWN核原请求均服务真实数据保全，正常metadata/history读取可继续。

台账另核：19个旧source rows的原字段/源合同全部未改，原747计数不变；仅current状态partial、证据和RELEASE既有收口责任补齐。RELEASE原合同本已拥有542逐项验收，仍pending；未从单包关系通过推全行PASS。CA02/04/06从CASE-S范围的具体已审交付回填，CA07/09/13/14/其余包仍按范围未越界。CASE-S结案回填有明确原候选/main/CI/receipt映射，不改历史原文。生成task-index与coverage一致由检查验证。

## 逐路径复核记录

| 路径 | 核查要点与结论 |
|---|---|
| `AGENTS.md` | 当前授权/CASE-S准确交付与SELF42指针；保历史身份，未扩设备或产品验收。PASS |
| `docs/development-plan.md` | 当前授权/CASE-S准确交付与SELF42指针；保历史身份，未扩设备或产品验收。PASS |
| `docs/ui-baseline.md` | 当前授权/CASE-S准确交付与SELF42指针；保历史身份，未扩设备或产品验收。PASS |
| `docs/v0.1.0-coverage.json` | 19旧行原字段不改、747不变、partial+既有RELEASE收口；CA02/04/06及CASE-S证据有具体归属。PASS |
| `docs/v0.1.0-execution-plan.md` | 当前授权/CASE-S准确交付与SELF42指针；保历史身份，未扩设备或产品验收。PASS |
| `docs/v0.1.0-task-index.md` | 生成状态与coverage同源，SELF仍待交付，CASE-S准确结案。PASS |
| `openspec/changes/case-s/result.md` | 仅补PR41/main/最终CI/Issue40 receipt与tasks结案，不追改原失败。PASS |
| `openspec/changes/case-s/tasks.md` | 仅补PR41/main/最终CI/Issue40 receipt与tasks结案，不追改原失败。PASS |
| `openspec/changes/self/browser-reading.md` | SF01–06范围、前读04、预期/测试映射与当前进度区分；Git/CI/最终验收未假记完成。PASS |
| `openspec/changes/self/result.md` | SF01–06范围、前读04、预期/测试映射与当前进度区分；Git/CI/最终验收未假记完成。PASS |
| `openspec/changes/self/spec.md` | SF01–06范围、前读04、预期/测试映射与当前进度区分；Git/CI/最终验收未假记完成。PASS |
| `openspec/changes/self/tasks.md` | SF01–06范围、前读04、预期/测试映射与当前进度区分；Git/CI/最终验收未假记完成。PASS |
| `openspec/changes/self/test-mapping.md` | SF01–06范围、前读04、预期/测试映射与当前进度区分；Git/CI/最终验收未假记完成。PASS |
| `scripts/smoke.mjs` | 仅当前schema健康预期14；实际smoke与UI健康通过。PASS |
| `src/client/api.ts` | 仅当前schema健康预期14；实际smoke与UI健康通过。PASS |
| `src/client/app.tsx` | Case local facts独立区、Task/Case准确history链接和global recovery；原外部成果不可用语义保留。PASS |
| `src/client/case-strategies.css` | S/noS Task行真实资格动作，复用布局/令牌，移动端modal实际检查。PASS |
| `src/client/case-strategies.tsx` | S/noS Task行真实资格动作，复用布局/令牌，移动端modal实际检查。PASS |
| `src/client/case-strategy-api.ts` | 共享合同/客户端验证只扩SELF action/资格或兼容字段，旧消费者与历史字节不改。PASS |
| `src/client/management-api.ts` | 共享合同/客户端验证只扩SELF action/资格或兼容字段，旧消费者与历史字节不改。PASS |
| `src/client/self-completion-api.ts` | 准确receipt/envelope/操作索引/多窗原稿/迟到响应/资格与恢复、最终RecordBody来源按需展开。PASS |
| `src/client/self-completion-storage.ts` | 准确receipt/envelope/操作索引/多窗原稿/迟到响应/资格与恢复、最终RecordBody来源按需展开。PASS |
| `src/client/self-completions.tsx` | 准确receipt/envelope/操作索引/多窗原稿/迟到响应/资格与恢复、最终RecordBody来源按需展开。PASS |
| `src/client/task-api.ts` | 共享合同/客户端验证只扩SELF action/资格或兼容字段，旧消费者与历史字节不改。PASS |
| `src/client/tasks.tsx` | Task原sidebar层级、history reader入口与单调receipt采纳；原metadata/Brief保全。PASS |
| `src/server/case-strategies.ts` | CaseGSA读取snapshot内同SELF qualification，旧关系与业务命令不变。PASS |
| `src/server/management-http.ts` | 新Task/Case routes及path拒覆盖、共享写安全；operation envelope仅新增identity字段。PASS |
| `src/server/root-commands.ts` | 同可靠事务接缝、same authority Case只读资格、SELF同源event projection，不重写旧event/receipt。PASS |
| `src/server/root-schema.ts` | additive14、原签名与backup/migration守门；实际populated13迁移核全部旧行。PASS |
| `src/server/self-completion-schema.ts` | 资格/父级/CAS/append-only relation/SQL约束/atomic completion+correction与case原事实来源。PASS |
| `src/server/self-completions.ts` | 资格/父级/CAS/append-only relation/SQL约束/atomic completion+correction与case原事实来源。PASS |
| `src/server/storage.ts` | additive14、原签名与backup/migration守门；实际populated13迁移核全部旧行。PASS |
| `src/server/task-management.ts` | SELF同源投影进入Task history、原修订/父上下文/分页稳定。PASS |
| `src/shared/case-strategy-contracts.ts` | 共享合同/客户端验证只扩SELF action/资格或兼容字段，旧消费者与历史字节不改。PASS |
| `src/shared/contracts.ts` | 仅当前schema健康预期14；实际smoke与UI健康通过。PASS |
| `src/shared/root-contracts.ts` | 共享合同/客户端验证只扩SELF action/资格或兼容字段，旧消费者与历史字节不改。PASS |
| `src/shared/self-completion-contracts.ts` | 共享合同/客户端验证只扩SELF action/资格或兼容字段，旧消费者与历史字节不改。PASS |
| `tests/browser/self-completions.test.mjs` | 核各正常/反例断言、事务/失ACK/重开/migration/client envelope/browser路径；独立验证另列。PASS |
| `tests/client/api.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/client/self-completion-api.test.ts` | 核各正常/反例断言、事务/失ACK/重开/migration/client envelope/browser路径；独立验证另列。PASS |
| `tests/server/brief-versions.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/case-project-migration.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/case-records-migration.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/case-strategies.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/case-transfer.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/collaboration-store.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/content-store.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/local-host.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/root-schema.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/self-completion-http.test.ts` | 核各正常/反例断言、事务/失ACK/重开/migration/client envelope/browser路径；独立验证另列。PASS |
| `tests/server/self-completions.test.ts` | 核各正常/反例断言、事务/失ACK/重开/migration/client envelope/browser路径；独立验证另列。PASS |
| `tests/server/storage.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/task-align-migration.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |
| `tests/server/task-management.test.ts` | 逐差异核仅当前schema13→14；storage保完整inventory/no-seed并加新表；历史fixture不变。PASS |

## 最终结论

**PASS：完整产品候选 e63459cc484c059d6c7469a169eda3dedd22f9ca 的 SELF SF01–06 及受影响 CA09/13/14/15/17 复核通过；无未解决的产品阻断问题，无 actionable inline finding。**

最终`final-ui.mjs`五项实物补验全部PASS（`final-ui.log`、`final-ui-evidence.json`）：closed Case原工作完成不重开父级；Case outcomes仍由原Task事实投影、source默认折叠后可读准确id/revision；准确reader保原文、closed不开放恢复；Case重开后append纠错，dark390原完成准确reader可读；额外只读参考Case不复制local fact。三张最终截图及CAS/quota两图均亲自查看，字段、来源、按钮及手机换行无遗漏。独立final clean build、health.runtime.commit及实际HTTP assets hash全部一致，0pageerror。最终UI受验身份为e634；前述dd6a实物证据只沿代码未改变的资格、表单、恢复、主题及浏览器行为范围有效。

本报告只评价SELF工程候选与其完整差异；不证明尚未发生的远程最终head/PR/main CI、合并、设备采用或用户产品验收。PR前真实产品截图须由PM按当前明确连续六包授权展示，不能称用户已验收产品。作者随后新增结果/截图索引/证据归档属于另一个完整候选，须对固定最终delta复核后才能将本结论映射到交付SHA。

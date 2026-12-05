# CPT-I01 修复候选独立复核 · PASS

复核者：Codex 独立非作者 Agent `/root/i01_independent_review`。修复受验完整候选 **`531e59ea0c2e154b81120f8894c3c19cb423d9a5`**；原始基线 `8873b36877a4c38d36382e3b818dd1d9b177540e`；初轮受验候选 `4020dbc7f2aaf890d07338c59e59f66b0bf9b852`。开始、构建和结束均核对固定 HEAD，工作树无 staged/unstaged/untracked。环境仍为 Linux 云端、项目包装器 Node `v26.14.0`。

**本切片非作者复核 PASS，两项原 P2 均可关闭，无新增可执行发现。** 初轮 FAIL 及原始证据不改写。此结论仅关闭本次源码复核发现，不替代 PR/head CI/main push CI、合并、Issue 工程结案、设备采用或用户产品验收。

## 范围与输入

重读实际 AGENTS.md 和工程规范的独立复核、截图门禁、四原则、工程完成/Git/检查选择要求；读取完整修复差异、结果增量、作者 RED/GREEN/完整检查及初轮归档 README。沿初轮已独立建立的 CPT38 I01、KC48边界和逐项预期，不改变验收。

从初轮到新候选全部26个差异文件已核对：3个产品源码文件（root-commands/storage/local-host）、2个永久测试文件、result进度增量、4份作者修复证据及初轮15份原证据/README。从原始基线到当前共41文件的 bytes/SHA-256 清单见 [candidate-manifest.json](candidate-manifest.json)。初轮未改变的根schema/合同/验证/来源评估按内容身份保持有效；受影响实际路径已重新运行，未以作者或CI结论代替。

源码、测试、规格及固定证据只读；无Git写入/推送、无Mac访问、无依赖安装、无SDK/模型/云/市场调用。新输出只写 `/workspace/scratch/aurora-i01-review-repair/`；统一build照定义重建忽略的dist。所有fixture为合成数据。旧探针/组合测试复制到新目录后只替换临时输出路径，产品导入和实验行为保持。

## 两项修复关闭矩阵

| 原发现与预期 | 实际修复 | 独立重验及结果 | 结论 |
| --- | --- | --- | --- |
| P2-1：存储UNKNOWN隔离后不再对外报ready，不重放原操作 | `rootStorageAvailable`查询同一DB的poisoned与isOpen；store.available动态结合closed；health不可用时固定503脱敏错误 | 原真实Host/COMMIT后丢确认探针现为command/read `STORAGE_UNKNOWN`、health503/aurora.error/1，无ready或内部错误泄露；原持久操作回读及11组合反例仍通过 | **关闭/PASS** |
| P2-2：只读预检后RW重开失败保原初始化错误及cause，清理不掩盖异常 | 关闭只读连接后清空database引用；外层清理核isOpen并捕获清理失败，原error优先 | 原同名目录造成真实RW构造失败探针现为 `StorageInitializationError`，cause=`unable to open database file`；原库bytes恢复/核对；另测cleanup close本身失败仍保原schema验证错误和库bytes | **关闭/PASS** |

补测availability的三条新边界：正常打开true/关闭false，查询本身不写库；原生close故障导致句柄仍开时，poisoned仍令availability=false及health503；另一独立Host不受影响，仍200/ready。全部PASS，说明修复没有把未知结果清成成功、没有依赖单一isOpen或建立全局故障状态。

## 独立完整检查

| 命令/范围 | 实际结果 | 原始证据 |
| --- | --- | --- |
| `bash scripts/run-with-node.sh npm run check` | exit0；typecheck/边界、**57/57**永久测试、生产build、隔离CLI/真实HTTP/SIGTERM/workspace重开smoke；无skip/cancel/todo | [full-check.txt](full-check.txt) |
| `node --test --test-name-pattern='health never reports\|failed writable reopen' tests/server/local-host.test.ts tests/server/root-schema.test.ts`（经项目Node包装器） | exit0，2/2两项永久回归PASS | [permanent-regressions.txt](permanent-regressions.txt) |
| 原两项独立探针（经项目Node包装器） | 均exit0；分别观察health503及保原cause，见关闭矩阵 | [health-probe.ts](health-probe.ts)、[health-probe.txt](health-probe.txt)、[reopen-failure-probe.ts](reopen-failure-probe.ts)、[reopen-failure-probe.txt](reopen-failure-probe.txt) |
| 原11项独立组合反例重新运行 | exit0，11/11 PASS，无skip/cancel/todo | [independent.test.ts](independent.test.ts)、[independent-tests.txt](independent-tests.txt) |
| 新availability/cleanup三项边界 | exit0，3/3 PASS，无skip/cancel/todo | [repair-edge.test.ts](repair-edge.test.ts)、[repair-edge-tests.txt](repair-edge-tests.txt) |
| `npm audit --audit-level=high --json`（经项目Node包装器） | exit0，0漏洞；依赖清单/锁未变 | [audit.json](audit.json) |
| 初轮15份证据逐bytes比较 | 15/15完全一致，原报告SHA-256仍 `1ca0b89bfea85ffe6710b73419adf6fbcd12f786f50ee0dff5406ab2413e927b` | [initial-archive-check.json](initial-archive-check.json) |
| 当前完整差异格式/UTF-8/引用/保护输入 | 41文件UTF-8 PASS；仅有已说明的历史原报告旧源相对链接；reference/provenance不变；修复未改依赖/构建/CI/client/shared/root-schema | [verify-candidate.py](verify-candidate.py)、[candidate-manifest.json](candidate-manifest.json) |

生产构建实际身份：commit=`531e59ea0c2e154b81120f8894c3c19cb423d9a5`，dirty=false，Host SHA-256=`155a82058190e263a602a8fcbc97e94a44103207ffc156ed719aeadb1da628af`。源码探针runtime为development，未将其当bundled身份。

## I01逐项矩阵更新

详细基准/预期/路径/反例矩阵仍见保全的初轮报告；以下在固定新候选核定其有效性与关闭情况。

| 条目 | 新候选核验 | 当前核定 |
| --- | --- | --- |
| S1：schema2空业务、已识别v1升级、metadata/bytes保全、外来/损坏/高版本/schema/侧文件/symlink拒绝 | schema未改；所有永久相关测试本次重跑；11组合中自定义metadata升级、有数据v2重开再次通过；RW重开/cleanup两异常已补证 | PASS |
| S2：三独立根/UUID与显示编号、重名、直属Case或同Case Project、固定身份/主Case、无正式删除 | 数据结构及command业务规则未改；完整及额外三根身份/复合FK/不可变字段反例重新通过 | PASS |
| S3：Host actor、名称普通必填、owner继承/显式null、手工身份、完整日期/初始状态、无模型前置 | Host组合及字段验证未改；原11组合及完整永久验证重新通过 | PASS |
| S4：精确CAS/no-op/原输入、三根rollback、持久幂等/原结果、UNKNOWN隔离不重放 | 原11组合再次通过；新增availability只是读查询，不改事务和原请求回读；健康UNKNOWN映射修复 | PASS |
| S5：内部typed seam、显式workspace/actor/类型/revision、事务父级检查、事件当时归属 | 真实Host及所有组合反例重新通过；HTTP根仍404，业务POST/PATCH/DELETE405，无不完整Task创建入口；健康成功schema2/未接线如实，故障503 | PASS |
| S6：检查/真实路径/完整非作者、四原则/UI核定 | 本轮完整检查和复核PASS；Git/实际CI/合并/工程结案由PM后续核真实身份 | 源码复核PASS；交付阶段仍待实际回执 |
| KC48：准确内容版本、来源/权限、UNKNOWN边界 | 无新增知识表/内容版/latest/JSON正式账本、导入/发布/授权动作；root revision及摘要仍非KC内容指纹，权限未扩大 | 本切片边界PASS；KC-I01–I06实际实现不在本单、NOT_PROVED |

## 初轮FAIL及来源保全

原受验4020的15份报告/脚本/日志全部逐bytes匹配归档；原报告FAIL、两项独立复现、原55/11通过及降UID探针spawn EPERM的 **NOT_PROVED** 原意均保留。作者两项永久测试原始RED（200≠503及二次close错误）和GREEN均已读取，未将原失败追改为通过。新完整57项与独立证据分别记录。

旧完整CaseStore隔离副本没有进入仓库或产品；原报告 `source-case-store.ts` 相对链接按历史原文保留，其不在归档内是README明示的已知限制。永久可达依据为reuse.md固定GitHubURL、完整commit、blob/SHA-256，以及初轮双方实际读取核验；该源码及复用部分在修复中未改，原BE02适配评估继续有效。降UID实际权限场景未重跑，也未宣称已证明。

完整 `git diff --check baseline current` 仍exit2，仅三份保留原始日志含空白行尾空格：`schema-red.txt`、`review-repair-red.txt`、初轮 `format-full.txt`。排除这三份原始记录后exit0；不清洗或掩盖旧FAIL。分别见 [format-full.txt](format-full.txt)、[format-filtered.txt](format-filtered.txt)。其余源码/测试/文档格式正常。

## UI与四原则核定

**当前无可见产品UI影响，截图门禁仍不适用。** 修复只涉及内部存储可用性与health故障响应，无client/shared/HTML/CSS/DOM/导航/主题/冻结v13变化；初轮真实根404/无产品页的依据仍有效，当前真实Host组合和构建再次确认。没有浏览器UI验收，也不声称已阅读或实现v13。未来可见切片必须按原门禁执行。

四原则在本切片均PASS：Host提供存储/actor/路径/事务/availability/故障响应，未知结果保全现已对外如实；不编排Agent专业方法、不新增Runtime/SDK替身或native库；不增加模型/SDK调用和授权；技术ID自动生成、普通业务输入/owner默认不变、不加用户逐步确认或维护任务。BE02复用来源、依赖和新权威边界未变，原核定继续有效。

## 仍未证明及交接

本复核未核当前分支push CI、PR head CI或main push CI，未合并/关闭Issue；旧4020的CI不能作为531e的执行证据。这些保持NOT_PROVED/待实际交付阶段，不能由本报告自动关工单。Mac采用、真实UI/manual完整闭环、Brief、状态/组织/结束重开、外发/验收、一致备份/恢复、Pi/Semantica/云/市场以及真实硬件断电故障均未验；原范围和回退/数据限制不变。

本报告可交PM/root实际读取并持久收录；后续纯证据/进度更新须核字节与范围，保留受验531e到最终候选的映射。若再改产品/构建/配置/输入，需重核受影响证据。本复核未销毁初轮或本轮现场。

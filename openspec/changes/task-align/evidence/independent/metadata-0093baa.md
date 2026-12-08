# TASK-ALIGN 最后元数据差异核定

复核者 /root/task_align_complete_review，仍独立于全部作者。只读仓库与固定提交，仅在`/workspace/artifacts/task-align/review-121b/`写本报告和验证输出；未改源码、测试、规格、冻结输入、原证据或分支，未重跑产品。核工作树只有原未跟踪attachments/。

**核定通过。** 受验产品源码为 **81a1c0ff7670e7722f55b4432c9a3c7f5a6fc4cf**，本次归档候选为 **0093baa08ce6c3841cc6caed965028013318dcca**。可将源81a的产品验证、实际截图和原完整非作者NA01–07矩阵沿用到0093baa；原构建、运行、截图身份仍是81a，0093baa仅为归档/元数据身份。没有将新文件hash冒充旧运行身份。

## 独立检查结果

- 实读完整delta共116文件：4份既有元数据修改，112份证据新增。修改仅`docs/v0.1.0-coverage.json`、其生成索引`docs/v0.1.0-task-index.md`、`task-align/result.md`、`tasks.md`；新增均在本任务evidence目录。产品源码、测试、scripts/构建、CI配置、依赖/锁、Task/CA规格、冻结输入和provenance在81a→0093范围均无差异。未改变验收要求、允许范围或生产行为。
- 归档的83份独立顶层md/json/mjs/log/png/txt与本复核隔离原件逐字节一致；首轮121b失败、822修复、81a视觉闭环、复核脚本/夹具/拍摄时序失败均保留，没有覆盖或改写原PASS/FAIL。
- 作者最终产品9组PNG/JSON共18文件，与`/workspace/artifacts/task-align/product-81a1c0f/`原件逐字节一致；每组PNG hash匹配JSON，build.commit和health.runtime.commit均为完整81a。新归档candidate-81a1c0f.json的build与本人已实跑/亲看的visual81-result.json完全相等。
- 新增作者原输出与final-evidence/author原件逐字节一致。candidate-81a1c0f.json的76文件清单与base86259f4→81a实际完整差异路径集合相等，逐一SHA符合git81a原字节；清单明确保留原attachments导致dirty的身份解释。
- 原输出清单47项均是evidence下的log/txt，不包含源码/规格/测试排除；逐项SHA正确，并可匹配隔离原输出字节，或匹配在81a中已保留且本次未改的同一原输出。全基线→0093 `git diff --check`仅逐一排除这47项后exit0。result已把原“仅排除check-01”的不完整表述更正为精确原输出清单，没有修剪原日志尾空白。旧非作者81a报告中四份排除描述保留当时身份，由本次核定补充最终47项清单，不追改旧报告。
- 归档CI JSON明确candidate81a、run48094048138、Node25 job147575213706和Node26 job147575214591均completed/success；check/audit步骤success，Node26浏览器success，Node25浏览器按配置skipped；原验证摘录保留178核心和75浏览器结果。此为归档的源81a分支push CI，不是0093、PR或main CI。
- TASK-ALIGN台账仍pending，仅补result证据链接；acceptance字节不变。tasks把已实际完成的check/技术与实物复核勾完成，单独保留用户明确截图确认和PR/实际head与main CI/Git交付待办，阶段区分准确。result保留旧时点文字，并用“最终产品候选81a”段补当前事实和源产品→最终元数据映射条件。
- `python3 scripts/check-v010-coverage.py --self-test` exit0：原542/CPT38/KC48/106快照、202冻结04和CA/依赖/current mapping等反例检查通过，生成索引与台账相符；未使用--write改仓库。

机器检查脚本/逐项结果：`metadata-0093-verify.py`、`metadata-0093-verify.log`、`metadata-0093-checks.json`；计划检查：`metadata-0093-coverage.log`。首次机器核对仅按原文件basename查匹配，遇历史app-context原件命名差异产生`metadata-0093-first-harness-fail.log`；已改为按原始hash匹配，并对81a既存原输出核原commit字节，最终全部47项成立。这是复核工具定位限制，不是证据缺失或产品失败，原输出保留。

## 有效结论与待门禁

完整产品结论继续沿源81a的`review-final-81a.md`与NA矩阵；首轮发现/修复沿`review-121b-822216e.md`。本次纯元数据差异已独立核定，不使源81a产品验证或截图失效，无需为该delta再跑后端或浏览器。

**用户对明确候选的最终真实产品截图确认仍PENDING；PR（含draft）、实际PR head CI、获准合并/main push CI和Issue工程结案仍待实际发生。** 本核定不代替用户确认，也不将分支CI改称PR/main CI。完整MAIL/CASE-TRANSFER/G/S/SELF/I04D、SDK/模型/市场、真实业务存量和两台Mac仍在原未验证/范围外边界，不因证据归档扩展。

归档副本已由本复核实际读取并逐字节核对，接收方可从0093baa仓库evidence读取必要报告、脚本、截图、元数据及原日志；合成SQLite夹具目录仍保留在隔离位置，不宣称其全库已入Git或允许删除唯一现场。以后新增纯结果/回执需要保源产品身份并核是否影响上述有效范围。

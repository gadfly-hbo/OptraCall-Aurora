# KC4 ab8468c 末静态非作者核定：PASS

复核者 `/root/kc4_full_cold_review`，独立于唯一作者 `/root`。固定静态候选 **ab8468c0ddeeafb72433ab9265b5647493f32163**，原产品受验候选 **9cadd10521cbb67a0f9f491c7f2a625168140eaa**，base **79bde68165b2656c696cc832f26040fab271c849**。

**PASS：可以沿用9cad完整非作者PASS及该明确产品候选的实物结论。** 本次仅静态归档/进度记录，没有改变验收、产品、构建、配置或输入；ab不是冒充原受验9cad的新产品身份。未发现可行动问题。最终ab head CI、PR/main CI、合并/精确回读/工单结案仍待，不提前称KC4工程完成、两阶段完成或用户逐包已验收。

## 范围与一致性

按当前AGENTS及唯一workflow关于末静态证据、完整候选、只读复核、UI变更重核和工程身份的要求执行。此前9cad报告包含完整KR01–12/KC48/KCT/K04–07/职责/UI矩阵，F1–F6已独立关闭。本轮对完整 **9cad..ab 148项**逐项核定，当前base..ab共 **438文件**，没有只核最后result两段。

| 核查 | 实际证据/结果 | 结论 |
| --- | --- | --- |
| 完整增量边界 | 148项全部位于本包OpenSpec；其中108项为原独立107证据+原index，38项作者归档（36原证据+准备错误元数据+SHA索引），另result/tasks两文件更新 | PASS |
| 产品/输入零差异 | Git完整增量无OpenSpec以外路径，src/tests/scripts/contracts/reference/.github/package/lock及其他构建/配置/依赖零差异；验收spec与受验输入也未变 | PASS，可沿用9cad行为/UI复核 |
| 独立证据原字节 | 全107项逐SHA/大小并与原隔离文件byte equality核对，index亦与原byte equality，零差异；无运行DB/contents/backups混入 | PASS |
| 原完整报告/索引 | report SHA `0ea4c6ec769c96e0d736448bca128ea229ffafbc5e6ccc733e779bee8caf218c`；index SHA `b654cdad6092e1d71603011b7c823dd7cb85613f007e521dc9243fb006ca1559`，均与原封存值相同 | PASS |
| 作者归档 | SHA索引37项全部匹配；其中36份原本地作者证据逐字相等；新增archive-preparation-error元数据原目录不存在，按新元数据内容和本次索引核定，没有冒作原运行日志 | PASS，来源身份准确 |
| result/tasks | 三组已完成KR01–11实现/测试/UI展示改勾；KR12最终工程出口仍未勾。新增段分清9cad产品/ab后续静态、独立定向31/13与作者389/正常CI194、原失败/限制、连续授权与非逐包验收 | PASS，无扩大验收/完成声称 |

`static-checks.json`保完整148路径、145项实际文件比较与结果（108独立含index+37作者索引内容），`static-diff.txt`保本次完整差异。源树只读，所有本轮输出在本隔离目录；没有修改源码、测试、索引、分支、参考、依赖或附件。

## 实物、CI与原失败身份

作者 `author-visual-receipt.json` 的12条 `personallyViewedWith=view_image`、图大小/SHA均与实际图相符。复核者本轮又将这12张归档图逐张通过view_image物理查看，图与9cad原独立实测状态一致，没有发现新增布局/事实问题；这不是重新运行浏览器或用作者图片替代原独立32图。

12图覆盖知识目录、所选接收、准确回执、刷新后的原v1基准/全部字段比较、新未派发稿503禁确认、窄屏、合法长确认人及原准确来源、constructor接受、实际accepted v2失ACK后基准503保持UNKNOWN、原GET恢复v2。10图的product-reading包含实际URL/视口/DOM/合成数据/build/browser、errors=[]，另pending观察包含真实已提交v2回执、原GET恢复与POST1。作者两脚本读取、断言和finally关闭自有Host/浏览器的路径已静态核，未执行归档脚本。

本次任务直接交接说明“root在当前chat实际展示全部12图及明确9cad非作者简矩阵/原报告链接”，归档回执同时记录displayedInChat=true；本核定据该明确作者动作记录和已核图/元数据接受其展示事实，不伪称复核者另外审计了父chat全部UI事件，也不推导用户逐包单独验收。连续阶段3/4授权允许展示后继续，不增加逐候选等待。

build元数据与原9cad独立封存及作者回执 **完全相同**：commit9cad、Host `73ec6da25c519c1ddb12fbce82d970b59b6c897afbcbc63354ac3dd0d94b057a`、app.js `7072c8a0d8f223c9d516e2d6c6b719036c9d5576036a6820b8b76acdf0a3ebde`、app.css `a747bdede8e9fda16d5e3d3d95690a43e1211ea64999c754bf83bc3b6c664e34`；dirty仅原保护attachments，未为伪造clean移动附件。

正常9cad CI **48832028037** 的原raw再次核：精确checkout9cad，Node25 job150148703024/Node26 job150148702719，两Node各389核心、Node26正常194浏览器，0fail/cancel/skip，type/bounds/build/smoke/audit0。raw25 SHA `c3370e98cf0b7d860a0925ea59bb86582322b1dade6c1ae250c41a4e581eacaa`，raw26 SHA `297af05acea254bc1843a93ee8ab99029be7bfa58346ac71911455b8e7eb58cb`，与前轮已独立读取及本次原件均相同。作者本地389日志无checkout输出，其身份由author-gates固定head/tree、命令及日志SHA关联，不冒为日志自行证明checkout；也不冒复核者重跑全389。详情见 `log-checks.json`。

两次旧pending capture启动/newContext pthread资源失败原日志保原，第三次仅自身及后代CPU affinity0的诊断成功另记录；限制明确不证明多进程隔离/代理/字体/性能，正常远端CI未改。旧6129/e792的REQUEST_CHANGES、P2/P3、正常CI全绿、环境失败与UNKNOWN及定位错误均在原字节证据内保历史身份。

归档准备KeyError元数据清楚标validation_preparation_error、before_any_copy、无产品/数据变化、corrected；其“复制前停止”属于作者执行记录，没有把元数据冒成产品RED或新自动运行日志。本轮只读校验脚本首次也误假定该新元数据在原作者artifact目录存在，FileNotFoundError停止；改为区分新元数据与原证据后完成核定，保 `review-preparation-error.json`，没有源/数据写入。

## 日期标签勘误

原封存9cad完整报告首段标为“2026-12-12 UTC”是日期标签错误，实际当时UTC仍为 **2026-12-11**；原e792报告相同日期标签亦按此勘误理解。父级clock回读2026-12-11 17:28:42 UTC，原CI与receipt ISO也为11日。准确运行时间以原ISO/CI UTC为准；不能把Asia/Shanghai已跨日的本地日历标签写成UTC日。该勘误不改变候选、请求、执行或运行结果，原报告及索引字节/SHA保持不动。本次仅在新静态报告追加纠正，并供最终回执/后续最小归档引用。

## 沿用边界与交接

9cad的独立双Node31、原built13、39真包、HTTP/SQL/消费者/compare/export、真实并发/F5未知恢复以及32图完整非作者矩阵保持有效；其全部局限仍原样生效，不能用静态核定变成新的全站独立跑、设备采用、真实语义或专业核真。

本次没有构建、启动Chrome/Host、重跑核心或调用真实模型/云/市场；没有读attachments或操作两Mac/上游三仓/AO。开始/结束HEAD均ab，status仅 `?? attachments/`。result/tasks diff --check退出0。

可继续既有授权内的最终head CI、PR/实际CI、合并后main CI、精确回读与正式结案；这些出口须按其实际SHA另证。若后续仍仅本包静态证据/进度归档且验收/产品/构建/配置/输入不变，可按workflow继续保原受验身份映射；若出现产品/输入变化，须重核实际影响，不能由本PASS自动豁免。

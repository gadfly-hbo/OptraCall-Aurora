# I02-A 当前结果

[工单8](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/8)；基线 `e4bf57f0c5b43a22edef2f93e1a5f64598cd4b46`，分支 `codex/cpt-i02-case-project`。云端/root实施；实现、完整非作者复核及用户真实截图确认已完成，正按流程Git交付。实际PR/head/main CI、合并及工程结案状态以工单8后续真实回执为准，不预写完成。

用户在当前chat澄清v13关系后明确回复“明白了，确认I02-A”，PR前758真实产品截图门禁完成，[确认原意与身份](approval.md)已记录。原“澄清、未确认”属于此前阶段保留；本次仅更新记录，产品代码及输入不变，后续PR/head CI和main CI分别执行。两台Mac仍不访问/采用。

**最新实现候选：`758a7c4ad37c24d78e2aa7a18d64899f209fc3c4`。** 作者core66/check/build/smoke/audit0、clean production browser12通过；完整非作者[最终报告/功能视觉矩阵](evidence/independent-final/report-final.md)PASS，原F01–F05全部闭环，57项受影响独立检查及原后端33/存储9有明确身份/影响沿用。真实branch push CI[47518540744](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47518540744)精确758、两Node job均success，Node26实际Chrome158 production browser12 PASS（[jobs](evidence/ci-758a7c4-jobs.json)、[日志](evidence/ci-758a7c4-node26-pass.txt)）。23张真实产品原图及逐张身份已归档、核hash/clean build/health提交一致，见[截图候选](screenshots.md)。后续仅证据/进度的提交须非作者核无产品/构建/配置/输入差异；产品受验身份仍为758，不把记录提交冒充重拍身份。PR前展示及用户确认已完成；PR/head/main CI、合并与工程结案仍待后续真实执行，Mac未访问/采用。

以下保留各候选实施和纠错时的原结果，“待完成”仅说明当时阶段；最新状态以上段为准，原FAIL/错误PASS不追改。

截图已于2026-12-05约20:28（Asia/Shanghai）在当前Codex chat实际展示九张758产品图、非作者矩阵及阶段差异，并发起该候选UI确认。用户随后询问“已经有已确定v13，是否重复开发/是否看过”，当前按澄清处理，不视为确认或拒绝，未开PR。已重核11份冻结输入hash全匹配，reference对基线无差异；补[v13生产对应说明](v13-production-comparison.md)。原设计批准持续有效，截图门禁只核实际生产落实。作者3013冻结只读服务已正常停止；非作者四个合成Host亦正常停止，全部原证据保留，未涉及Mac。

已实现：schema3添加C/P业务事件、不可变逐轮结束/重开记录及Project轮次；v1/v2事务升级保既有workspace、根、原事件/操作回执。原I01正式删除/归属约束及UNKNOWN保全保持。Case/Project轻属性、Case观察/推进、结束/重开和名称纠错经共享typed command，提交核revision/父级、无级联。旧rename接缝保原请求摘要/回读，关闭父级的新增名称纠错也需原因。

HTTP新增当前空间目录/详情/准确原操作结果及显式C/P命令；写要求同源Origin/Host、自定义头、JSON、128KiB上限，拒actor/space伪造。真实产品入口`/cases`及C/P深链，静态资产白名单/CSP，根`/`仍404，未开放Task创建或泛型PATCH。React按v13＋蓝色增量接SQLite，不塞Demo业务；设备主题/目录/关注/未提交稿与正式数据分离。冲突保输入、只提交用户实际改过字段；网络结果未明保原请求，刷新后先核原操作，不新造重复动作。

TDD及检查：初轮HTTP四行为在原骨架真实RED，[http-red](evidence/http-red.txt)；产品/cases在真实浏览器HTTP404的[ui-red](evidence/ui-red.txt)；客户端异常actor/归属/日期/不受信错误及嵌套记录的RED/GREEN分别保留。编译类型/最初窄屏屏外关闭按钮定位错误属于实现/测试操作错误，不冒充产品RED。旧工程及I01历史FAIL未修改。

作者核心66项/typecheck/边界/build/smoke及审计0漏洞已通过（[author-check](evidence/author-check.txt)、[audit](evidence/audit.json)）；真实浏览器首轮3路径、扩展6路径已通过（[author-browser](evidence/author-browser.txt)）。覆盖C/P创建/重开、父级不级联、并发稿件保留且不覆盖他人字段、真实commit丢响应后刷新核原结果、设备主题/系统变化/无效偏好、读取失败保可读详情及窄屏焦点，以及持久长文本/HTML字面值在窄屏不溢出。已实际查看初轮及修正后的产品截图，最终固定候选截图/运行身份/非作者矩阵仍待归档。

范围限制：本单只为I02-A轻管理切片，决定/反馈/摘要、准确目标参考、节点/约定是I02后续；Task/Brief/manual协作、W/H/助手/S/G/K页面、SDK/云/市场仍未接。UI中相应功能不可用，提醒/已接收成果无法核实时显示暂不可得，不能用0或样例冒充。无可见UI门禁豁免；须实际展示明确候选截图并取得用户确认后才开PR。

独立复核原候选`42957e269c79846af0251ce5b84f7df064245959`发现F01目录卡片/P列表字段缺失、F02合法200字符负责人导致390溢出和列表裁切，原作者CP01/CP08总PASS不成立，保留原结论及更正。作者新增真实浏览器RED分别保留[review-f01-red](evidence/review-f01-red.txt)/[review-f02-red](evidence/review-f02-red.txt)，修复卡片/列表冻结信息结构与长文本收缩断词后，core66及扩展browser7作者通过；独立复验和新固定候选截图仍待完成，旧产品截图不能用于确认修复候选。

原非作者完整[报告](evidence/independent-original/report-original.md)和[三项FAIL](evidence/independent-original/findings-original.md)已按原字节归档，含真实截图、矩阵、命令与脚本操作错误说明。另F03为C/P缺同名不阻断提示，作者[真实RED](evidence/review-f03-red.txt)后按冻结补NFKC/trim/lower提示，排除当前对象，保名称原文/独立ID/同名允许，不加提交门槛。本人重新操作并查看冻结同名提示图，归档baseline/freeze-duplicate-case-1440。修复后作者core66/check/smoke及browser8通过；独立最终复验仍待完成。

追加F04原[独立FAIL](evidence/independent-original/round-draft/finding.md)：普通结束草稿跨轮次恢复。作者[真实RED](evidence/review-f04-red.txt)后把普通稿绑定对象/自身及适用父Case轮次、保准确revision；稳定pending槽跨轮次保原operation/输入。此前轮次待核只允许核原结果，不允许采用当前revision把旧输入重提；明确未提交时保旧稿，关闭后另开当前轮次表单。无轮次普通旧稿不恢复、不删除；旧pending仍可核。作者core66及browser9通过，含已commit/未commit两种UNKNOWN跨轮、无重复写、普通旧稿隔离；独立最终复验待完成。

非作者在ffb4ea7对F01–04独立复验37项PASS，但追加F05：结束已commit/回执丢失后刷新，业务状态改变导致原表单入口消失、待核动作无法打开。该轮原字节证据在[evidence/independent-ffb4ea7](evidence/independent-ffb4ea7/results.json)，不是最终全PASS。已补workspace待核入口，按原mode/对象读当前上下文后打开原请求表单，不自动POST；父Case关闭后创建项目、关闭后编辑、结束/重开后刷新均可核。作者另真实复现原候选状态UNKNOWN导航后入口丢失并补固定恢复入口，[原RED](evidence/review-f05-status-red.txt)及JSON保留。状态测试最初两次定位文本错误单列author-status-locator-error(-2)，不冒充产品RED。最新core66/check/smoke和browser12作者通过，独立最终复验及新固定候选截图待完成。原作者CP02/CP04/CP07泛PASS的缺口同时更正，原矩阵/原记录保留。

首轮真实branch CI run[47515402353](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47515402353)：Node25 PASS；Node26核心check/audit PASS，但ubuntu-latest已转26.04、Playwright1.57.0不支持，浏览器安装FAIL/实跑未执行，保留[原日志](evidence/ci-42957e2-node26-fail.txt)。CI固定受支持ubuntu-24.04（`430af283f7c380404dc4804b8134c20b7c20bfdc`），第二run47515499180尚在执行；不以本地browser PASS代CI。

第二run[47515499180](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47515499180)：Node25 PASS；Node26核心check/audit PASS，Chromium下载100%后安装未完成直到15min job超时cancel，browser未执行，[原日志](evidence/ci-430af28-node26-timeout.txt)保留。已核runner官方软件清单，改为核验并复用已有Google Chrome、输出实际版本及运行production bundle browser suite；Playwright精确锁不变，修复候选真实CI仍待执行。

第三run[47517200870](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47517200870)，ffb4ea7：两Node核心及audit PASS，Node26 Google Chrome158.0.8127.88实际production browser9 PASS，[日志](evidence/ci-ffb4ea7-node26-pass.txt)。这不覆盖后来F05修复及browser12，最新分支CI待执行。

数据/副作用：没有Mac访问/采用、真实业务/凭据/模型调用；所有验证资料合成。schema3升级后旧代码不能回读；代码回退不回滚数据，不删库或旧快照覆盖。I06一致备份/恢复仍未实现，待恢复侧文件继续保全拒绝，不自动重放操作。

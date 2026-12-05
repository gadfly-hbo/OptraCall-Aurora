# K80 v12 目标清单

2026-12-04。用户批准K01–K11完整80项并授权更新spec/UI demo，来源见 [approval-source.json](evidence/approval-source.json)及 [原稿](evidence/approved-k80-original.md)。完成状态只按实际证据；决定确认、文档固化、离线原型验收、生产接入及用户体验分别记录，不以模拟推定真实服务已接通。

| 目标 | 负责人 / 允许写入范围 | 完成条件 | 状态 |
| --- | --- | --- | --- |
| K80-01 决定固化 | k_spec：本spec/tasks、两canonical修订12、K原稿仅确认前缀；root：批准保全/合同 | 80批准原行逐字、3UI/12spec/65两者、7/5/7/9/6/7/6/9/8/8/8；498/106/6/112、已确认目标与模拟/生产边界一致。 | DONE：80批准原行、分组/层面、112主ID/80子ID与修订12的498/106/6/112均一致；原批准字节保全，见[最终静态闭合](evidence/delivery-checks.json)。 |
| K80-02 本地知识与版本 | k_local：仅v12 k-model.js/k-records.js；root整合 | K01–07准确知识/原件/来源/语义声明，最少接收、不可变版本、no-op/去重/冲突/unknown、S唯一源、历史/比较/影响/归档及独立接收事实。 | DONE（离线原型）：同C3完整48行为组覆盖本地知识/准确版本/原件/来源/关系，no-op、冲突、unknown与失权正反通过；见[作者逐项矩阵](evidence/author/coverage-k80.md)及[独立80项](evidence/independent/c3-matrix-80.json)。 |
| K80-03 云端模型与读供给 | k_cloud：仅v12 k-cloud.js；root整合 | K08–11明确发布/主体/范围、派生索引、多操作固定意图/查询/取消/逐项结果、精确/当前/语义MCP模拟、四粒度撤回/新意图再提供、迟到ACK不复活。 | DONE（有限本地模拟）：同C3独立云33原条目、13边界与共享K03合计47/47通过；准确范围、账号/父链、索引水位、多操作及撤回屏障均核，见[独立云报告](evidence/independent/cloud-review-c3/report.md)。真实服务不在本轮。 |
| K80-04 知识界面与草稿 | k_views：仅v12 k-views.js/k.css；k_seams：动作/表单 | 轻目录/组合筛选、渐进接收/原件/准确来源、准确读/比较/历史、发布预览/主体、操作清单、外读模拟、撤回影响；1440/1024/390亮暗与键盘/焦点。 | DONE（离线原型）：同C3六组合17模板共102布局状态通过，作者实际看17代表原图与6联系表；footer真实鼠标六组合另通过，见[作者完整结果](evidence/author/c3-author-outcome.json)及[footer原图检查](evidence/views/d10-footer/visual-review-closed.json)。 |
| K80-05 跨域同源接缝 | k_seams：仅v12 k-seams.js/k-assistant.js；root协调旧文件必要改动 | A统一准确上下文仅入K原稿、S唯一写权、E已接收所选artifact/G/Case明确准备稿、B旧引用、W准确检索/H同事件、O05共用队列，原状态/权限/草稿规则保留。 | DONE（离线原型）：同C3原稿完整采用、有效/失效主体恢复、S唯一写源、E/G/Case/A/W/H及准确引用接缝通过；见[独立完整报告](evidence/independent/c3-report.md)。C1/C2原失败和全部原件保留，不追改旧结论。 |
| K80-06 作者与继承验证 | 各作者仅本change/evidence独占子目录；root汇总 | 全80ID正常/边界/失权/缺失/失败/冲突/unknown及原件实际bytes、发布范围/撤回并发；W/H/C/P/T/B/E/A/S/G不倒退，桌面/窄屏/主题/键盘实际看图。 | DONE：同C3有效48/48行为组覆盖80项、102/102布局、继承单一新批14套255/255通过；原helper失败与同候选补跑逐组可追，全部浏览器/进程/主与继承读集CLOSED，见[作者终验](evidence/author/author-report-c3.md)。 |
| K80-07 完整候选独立复核 | root安排非作者，仅evidence/independent | 按确认spec及完整候选独立导出80项预期、真实浏览器矩阵/看图/交互，前后hash与HTTP身份一致，说明模拟和未证范围。 | DONE：非作者完整C3重新检查80/80原型范围通过，0失败/未证；候选完整采用、历史完整逐页与六组合真实鼠标均动态补证，main/cloud/docs全CLOSED，见[独立终验](evidence/independent/c3-report.md)。不证明真实生产。 |
| K80-08 交付与保全 | root：HTML/ZIP/README/CONTRACT/result/manifest及最终核对 | v1–v11的486旧原型、旧spec/evidence/80原文保全；v12源码/单文件/ZIP对应、计数/编号/链接闭合，待证项不写PASS。 | DONE：C1/C2原件与失败保全，501保护项不变；54JS/17CSS、85源/86交付、单文件/ZIP逐字一致，最终仅tasks/result进度闭合，见[交付核对](evidence/delivery-checks.json)、[文档身份映射](evidence/final-document-closure.json)及[交付记录](result.md)。 |

四原则专项：Host管理准确记录、权限、资源与回执，Agent在授权范围自主理解/查找/整理/辅助；Pi复用原统一SDK与生命周期，不新建K Runtime或专业执行器。常用接收一次完成，可选来源/条件/语义渐进展开，不要求用户维护hash/操作号或逐次审批获准读取。K发布/授权/撤回仍走原业务服务；语义/云调用为明确标记的离线模拟，真实Pi/Semantica/MCP/鉴权/市场/文件库在后续生产接入验证。

# I04A 台账收尾预审与报告／CI回执核查

复核者 i04a_cold_review；只读，不执行closure脚本、不改源码/覆盖台账、不新增功能、不重跑产品测试。依据已完整审查的cf产品、f11 metadata、当前原批准覆盖条目及此前TASK-ALIGN／CASE-TRANSFER／MAIL／GCORE／CASE-S／SELF／STAR／I04H/D实际结果，复核拟定文档状态，不从owner列表机械推导完成。

## 工单报告和真实CI

- 独立GitHub回读PR49创建时open、head=f11e5d9bb0c4d0ed013e12df8dc0f6600923d6dd、base=f53493acd4433400051f6bce529673588a6e635f；随后再次回读已merged，merge_commit_sha=8a9a0fda38dec46ce28773376825e99595b5de30。
- 工单48评论7594831726包含final-review-cf030b3.md完整原文；7594878934包含finalmetadata-review-f11e5d9.md完整原文，均按原文substring逐字检查，不是摘要替代。原始API回读保存在本目录。
- 精确head push CI48606228761 completed/success，headSha=f11；Node26 job149365794878、Node25 job149365795497成功。两份原日志独立实读：checkout精确f11、各240/240核心、fail/cancel/skip0、audit0；26另147/147浏览器。未重复本地产品验证。
- PR CI48606876970亦独立回读pull_request completed/success、headSha=f11，两job149368169682／149368170341成功。PR49合并事实已读回；main push CI及收尾候选CI仍由其准确SHA与原日志另核，本预审不提前宣称它们通过。

## 旧36项列表的问题及已接受修订

旧候选把36条全部delivered会超出已有消费者证据。已与root确认只修文档归属／状态，不为结案补新产品功能：

| 条目 | 当前真实能力／保留缺口 | 收尾状态与既有责任 |
| --- | --- | --- |
| C09-2 |TaskPanel已有状态/负责人/关键词筛选，负责人和外部执行者分别显示；其person过滤只匹配owner，未实现Case任务按外部执行者轻筛。 |partial；WH续接剩余轻筛，不能以显示执行者字段代筛选完成。 |
| C14-2 |带理由结束、未完Task/节点警告及不自动停止外部已交付；本Case待处理仍明确“暂不可得”，完整待处理消费者未交付。 |partial；WH续接。 |
| T06-6 |done Task可准备关联followupOf的新Task普通稿，不复制交接/验收/完成；TaskForm并无按followupOf读/选择准确旧Brief的路径。专业审阅reviewOf预填是另一链。 |partial；REFS续接通用后续Task可选准确旧要求消费者，不以自由输入或专业审阅稿替代。 |

CA13保partial可接受，但残余责任是现有G及跨域消费者，不能统一标成MARKET；CA16的MARKET真实渠道残余应明确保partial。CA11/CA15在I04A实际Git/CI交付后可delivered：准确交付节点最后消费者、closed原要求收尾与新工作守门已在完整矩阵/真实操作与最终147覆盖。

## 修订列表核定

重新只读核脚本SHA256 e5ce25f345886a297b62c2720f34dd544f2a9dd2cb7ba7fcc4d7c3c033ce5a5a：已明确difference_update上述三条、给三条补既有WH/REFS责任和具体缺口；CA13按G/跨域注明partial，CA16注明MARKET。未执行本脚本，也未改其文件。

可在PR49真实head/PR/main CI与正式回执齐备后标delivered的原当前覆盖条目共33条，按已批准覆盖/承接/退役身份核，不恢复活跃Project或旧专业执行：

- C09-1、C09-3：主Case／同源Task与访问创建定位。
- C14-1、C14-3、C14-4、C14-5：Case结束/重开/历史与closed原工作边界；不把待处理缺口包含进来。
- C15-1～3：Case与Task关键过程、准确身份时间、来源和完整源/继续查看；首页由当前批准入口承接，不新造第二审计台。
- P05-4、P06-1～4：Case节点准确Task/交付依据、本地接收成果聚合与原Task准确reader、交付自身验收和Task/Case状态分开；资料仍来自准确来源，不把metadata当正文或真实渠道。
- T03-1、3、5、6、7：八状态、明确事实驱动、本地终止/外部停止分开、后续关系及原完成保留、closed下原要求收尾。
- T10-1～4：Task完整源、同eventId投影、准确对象及双时间、原operation/去重、旧语境保全。
- E12-1～5、E13-1～4：本次正式批准manual范围内的原要求补充/实际人工传达、准确回应与更正、交接/版本/本地核对边界、迟到历史不盖当前；不以它们代真实MARKET接线或PIA管理辅助。
- R07：旧专业执行链退役，专业审阅Task和人工验收轻路径已落实，未恢复SDK专业执行。

上述33个ID全部实际存在于当前coverage，且属于I04A当前映射，未发现空匹配或其他明确超认。其余含WH/PIA/REFS/KC/MARKET/CLOUDK等未交付责任的原行保partial，不把manual包或GCORE最小关系当完整G/知识/市场/助手交付。原历史层status/requirements原文不得追写，current层才补此次实际证据。

## 结论与执行边界

修订后的台账计划预审PASS，旧36项“全delivered”方案不应再用。本结论是对显式33条+CA11/CA15、上述partial归属的文档准确性核定，不是对任何新功能、未来消费者或未来CI的验收。

脚本仍要求delivery-facts.json的head_ci_success、pr_ci_success、main_ci_success全true；这些布尔值须在对应精确远端实际CI通过和真实回执URL已存在后填写，不能由本预审代填或提前执行。root随后固定的实际closing候选应再核完整delta、日志身份、current-only状态及生成索引／停住指针；无运行代码变化则可保原产品验证映射。完成I04A工程收尾后停住，不操作两Mac或开启下一功能包。

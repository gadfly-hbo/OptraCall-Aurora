# F04 / P2 普通生命周期草稿跨推进轮次恢复

新发现，补原候选独立报告；不改原报告/截图。固定42957e269c79846af0251ce5b84f7df064245959，后续f9eabf8的forms逻辑未改变。

P40“必须一致的接缝”明确：所有P草稿以对象/记录/准确版本/推进轮次为身份。CP04保每轮准确结束重开依据；本轮表单同样适用。

真实浏览器创建Case/Project，打开第一轮结束项目，填“仅用于第一轮的结束草稿”，取消（仅普通草稿、无pending操作）；另一窗口通过正式typed HTTP结束第一轮并重开第二轮；刷新项目后打开“结束项目”。实际第二轮标题下恢复了第一轮的结束草稿和第一轮revision。round-draft/result.json与stale-round1-close-draft-in-round2.png保留，脚本probe.mjs可复现。

代码src/client/forms.tsx:28 draftKey只含workspace/kind/mode/itemId；持久草稿只存revision，不核round。revision冲突虽然防止直接覆盖，但采用新基准后可能把旧轮结束依据作为新轮提交，不符合确认的草稿轮次身份。普通edit/createProject草稿亦应核适用轮次。

修复应隔离不匹配轮次的普通草稿，同时保留结果未明的原operation及输入并允许先核原结果，不能因换key或忽略旧稿丢失UNKNOWN回执。此项不是要求新审批或限制普通读取。

结论FAIL，须修复并真实覆盖“普通旧轮草稿不恢复＋UNKNOWN跨轮原operation仍可查询”。

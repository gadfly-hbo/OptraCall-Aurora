# I04H 051完整独立复核发现与修复

原固定051895c，源码d9e4460。原作者167/69与真实head CI47861421545：Node25job146776231707核心167/audit0、Node26job146776232453核心167/浏览器69/audit0均成功；完整非作者独立探针/实物仍发现下列问题，故原候选不准PR或视为已交付。原PASS与独立FAIL均保留，不混淆CI覆盖与完整验收。

| 原发现 | 对应批准目标 | 最小修复与实际回归 |
| --- | --- | --- |
| R1 P1 prepared先记progress/blocked/paused再关父级，首次sent绕过newWork | H07/T03-7/E01-5/SB07 | 仅state.send已sent证明原已外发要求；辅助事实不授予首次外发资格。41因果RED；43全核心169、45 Case/Project×3辅助事实都阻断。 |
| R2 P2 已采用v2在父级结束后started误拦截 | H07/T03-7/E04 | 当前已采用准确合同的started是原要求事实；新采用仍按新要求准入。41因果RED；43/45两类父级原合同收尾GREEN。 |
| R3 P2 list漏accepted，和kanban/detail不一致 | H05/H09/E05-2/T09 | 同TaskDetail.executor已知事实传给list的TaskStatus，不新增状态。42真实UI因果RED；44 list/kanban/detail一致GREEN及h17实际图。 |
| R4 P2 非法日期先记pending后校验，错误被当本机损坏永久锁写 | H08/H09/E03-5/E14-3 | 业务输入先校验，未合法不登记pending/不发HTTP；普通occurredAt字符串草稿保留可编辑（有效ISO也不误当UUID）。42实物RED；44非法/完整时间跨取消/重开保稿、一次合法POST、无storageFailure/h18 GREEN。 |
| E0 279证据manifest中一个根层基线副本未入Git | H12完整候选 | 与已入Git author/00同字节16577/SHA f486d8c14a74c541025d672ec326ea11e9f39d29874f64472219dee5605a38c8。40原FAIL保留；最终强制入根层.log并逐Git对象回读，不删manifest条目隐去遗漏。 |

作者没有移动旧HEAD或在旧全浏览器结束前重建dist；独立Agent在051 archive只读完成原报告。修复不改产品/架构/权限/成本/SDK/冻结输入或工单范围，不需重批方案。新完整候选身份、清洁构建/全71浏览器、非作者复验及新head CI必须另核；当前这些后续门禁仍待，不沿用旧成功。PR（含draft）仍需当前chat真实新候选截图展示和用户明确确认。两台Mac未操作。

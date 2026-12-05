# I02-B 复用核验

优先沿 I01 已适配 BE02 的同一 root_commands 短事务/CAS/持久回执/UNKNOWN 隔离机制，扩展 Case 聚合公开能力，不复制第二操作清单或通用大对象put。原来源及适配验证沿[I01回执](../cpt-i01-root-models/reuse.md)。本包实际以 `CaseRecordPort` 注入受限 Case 聚合能力，版本/摘要/事件同事务使用原 `root_operations`，没有第二操作权威；真实事件写失败和 COMMIT 丢确认测试分别核回滚与隔离/重开回读。

BE03 候选已从 GitHub 实际读取，不经 Mac：旧仓 [case-decision-service.ts](https://github.com/gadfly-hbo/OptraCall/blob/418a8f8a2d6c627cd1984a4e87924b1349228bb2/src/host/case-decision-service.ts)，固定提交 `418a8f8a2d6c627cd1984a4e87924b1349228bb2`，Git blob `b1ad8837389448cae174196107ba515a5ed78455`，26229 bytes，SHA-256 `6eb882a44ae08ba89a2ade4ca4c7f3a8461443946b12aae4a6d8bab8d5b2201a`，与随包 platform-reuse-assessment/evidence/source-inputs.json 一致。作者实际读取全文1–300行，文件结尾已读。初次把多行base64直接拼单引号脚本导致核验脚本SyntaxError，未生成文件/未发生hash不符；改为校验并去运输换行后，实际bytes/hash匹配，未改旧源。

| 旧机制 | 本包取舍 |
| --- | --- |
| L58 list/read、L123准确Case修订；L156 source失读保持UNKNOWN，不取latest | 参考准确定位、可读性与业务内容分离；生产按新workspace/Case/record/version读取，无旧storeId或Project资格前置 |
| L143–155 hash/identity/cursor绑定与UTF-16分页边界 | 保存复用候选；本包记录正文有界，先读准确完整版本，不为凑复用引入不需要的游标系统；后续长来源分页按实际需要抽小函数 |
| L182–213准确原引用保持/提交前资格复核 | 参考原身份保全、当前读资格另核；不迁board-task observation、RAP、个人目录或旧enabled语义；可选E/K来源等真实领域接线 |
| agentOwner/saveForAgent/choose/govern及旧Case/Project/Board/RAP/native闭包 | 不整服务迁入，不继承旧项目/模型/会话门槛、旧strategy-choice或归档状态；新版决定/反馈/摘要按DM05重建，Pi后续统一接入 |

UI 继续复用 I02-A 已有 Dialog、主题、准确传输/保稿原语；按本次真实 v13 DOM/CSS 重组，不整搬旧 App/FE12/业务Store。当前没声称新迁入FE组件或BE03整文件；「核验后参考／适配机制／源码迁入」分列，新结果不继承旧PASS。

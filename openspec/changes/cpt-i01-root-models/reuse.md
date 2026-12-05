# I01 白名单复用回执

来源按 `docs/reference-index.md` → `docs/reuse-baseline.md` → BE02 核实。云端没有 `/workspace/OptraCall` 或两台Mac源码；未访问Mac。旧源码通过GitHub连接器从以下固定提交实际读取：

- [src/host/case-store.ts](https://github.com/gadfly-hbo/OptraCall/blob/418a8f8a2d6c627cd1984a4e87924b1349228bb2/src/host/case-store.ts)，旧仓 `gadfly-hbo/OptraCall`，完整提交 `418a8f8a2d6c627cd1984a4e87924b1349228bb2`，Git blob `ff9396fdabe6d5a6702a03311bca7a26083f0c8e`。
- 完整文件 SHA-256 `6fad3d3599ac3426f782f45fb216f635443f6924fbf717f99bf8d3e7bac38b3e`，与随包 `management-hub-platform-reuse-assessment/evidence/source-inputs.json` 实际一致。初次写入隔离核验文件多一尾换行，曾得到 `710c95…`；修正核验副本的额外换行后，SHA-256与Git blob均一致。没有把不一致当通过，也未改旧源或参考报告。

| 候选 | 旧位置/依赖 | 本次采用与改造 | 新验收 |
| --- | --- | --- | --- |
| BE02 短事务 | `transaction` L306，Node SQLite；旧对象还耦合多领域 | `root-commands.ts`应用层短BEGIN IMMEDIATE/COMMIT，同事务根/事件/编号/回执。ROLLBACK失败隔离连接保UNKNOWN，重开查原请求，不迁旧store恢复/兼容链。 | 事件插入真实失败全部回滚；真实COMMIT后注入丢确认，所有原能力隔离，重开同请求只读原结果。 |
| BE02 原操作回读 | `operation` L344、`getOperation` L329，摘要/回执 | 最小不可变root_operations，固定workspace/actor/action/载荷，重开同键原结果，异载荷冲突。内部请求摘要不冒充KC48 JCS内容指纹。 | 同键/异键、actor、重开、原revision不换latest。 |
| BE02 CAS机制 | `activeCase`等expectedRevision守门 | 新根repository的SQL条件更新；主Case固定、同空间/Case复合FK、根revision独立于内容版。未复制旧私有表、状态机、迁移或整对象put。 | 两真实连接竞争、冲突当前基准、no-op、输入保留、数据库不变量独立负例。 |

复用身份是**核验后适配机制**，不是整文件迁入或旧测试沿用。新依赖闭包仅Node内置crypto/sqlite和自有shared类型；依赖清单/锁未变。旧App、ProjectStore/嵌套Task、旧JSON账本、专业执行链、Pi/native指针均未迁。

本轮仅I01所需BE02；FE、文件、统一Pi、Semantica、知识/云等其他候选未迁，不把这张回执当全部第3步完成。源码来源可经固定GitHub链接再次读取；旧历史测试输出未作为新验收依据。必要永久测试和实际输出在本任务evidence，接收复核者须实际读取。

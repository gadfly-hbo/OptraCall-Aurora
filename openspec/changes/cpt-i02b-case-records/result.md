# I02-B 实施候选结果

2026-12-05，云端 Codex/root；正式工单 [#11](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/11)，基线 main `e2ff91b10f3b60d5320619290d5f1a943e8b6377`，分支 `codex/cpt-i02b-case-records`。**当前是实现候选，尚未完成独立复核、用户实物截图确认、PR/head/main CI，不声明工程交付或整个 I02 完成。** 完整受验提交在后续固定证据记录。

已接通 SQLite→原 Case command→同源 HTTP→实际 React 页面的决定、反馈、准确摘要、不可变版本、历史关系及概览。schema3→4 为 additive 子表；原根、Case/Project 事件、结束依据和操作回执不改写。升级测试保全旧表字节语义，旧代码不能读取 schema4；源码回退不等于回滚业务数据。无删除接口、旧 OptraCall 业务导入、第二操作账本或 SDK 依赖。

## 范围与验证

作者逐项矩阵见[author-matrix](author-matrix.md)。冻结 v13 编码前真实浏览器证据见[ui-mapping](ui-mapping.md)和[evidence/baseline](evidence/baseline/manifest.json)；这些是原型阅读证据，不能当产品截图。产品原图、构建及实际 Host 身份在固定提交后另归档，不能用 dirty main 标识冒充固定候选。

现有验证阶段已执行 `bash scripts/run-with-node.sh npm run check`：80 项核心检查、类型/边界、构建与隔离 smoke PASS；真实 Chromium 回归19项 PASS。此结果绑定当时完整 WIP，新增截图路径与多窗口保全验证继续进行；最终固定候选必须使用实际生产 bundle 再验证并记录准确提交。完整日志及失败链将归档 `evidence/author/`，不追写旧失败为成功。

真实保存/重开包括独立决定同时有效、更正原文、替代及撤回关系、反馈默认追加/明确设摘要、不再采用仍保原摘要版、显式采用旧准确版、closed 事实补录、新决定阻止、真实 CAS 冲突、输入保全与明确新基准、草稿轮次隔离、HTTP/SQLite 重启原回执、事件失败全事务回滚、COMMIT 丢确认连接隔离及重开查询。无模型或外部业务调用。

## 原失败与修正

| 事实 | 处理及保留 |
| --- | --- |
| 记录服务、HTTP、客户端和页面未实现时的 TDD RED | 分别实现后针对性复验；保留原输出 |
| 初次服务实现未把 action 加入允许键，合法请求被拒 | 修正字段白名单；最初名为 first-green 的文件实际 FAIL，不据文件名算通过 |
| 版本历史降序断言取错数组项 | 按准确 v1 查找，属于测试断言修正，不声称产品曾丢原文 |
| DB 直写允许错误记录种类/摘要来源 | 添加数据库级种类/有效反馈准确版本约束，独立于 command；原 RED 保留 |
| 旧 records 读投影覆盖较新 Case closed 状态 | 浏览器固定旧快照复现后，操作资格取已知最高 Case revision；原 RED 与修正后复验保留 |
| 孤立 UTF-16 代理项经 SQLite 替换原文 | 输入拒绝不完整 Unicode；合法 emoji/组合字符保持原 bytes 语义；ES2023 下使用 Unicode 正则识别孤立项，不升级编译目标 |
| 两窗口同类动作共用待核槽，第二窗口冲突会清掉首个 UNKNOWN 入口 | 真实浏览器先复现；待核槽按 operationId 独立持久，清理仅限自身操作；定向复验 PASS，保留原 RED |
| 新截图等待“当前有效决定”完全匹配忽略标题内计数 | 改真实 heading 语义定位，属于浏览器定位修正 |

初次 base64 旧源码读取脚本与冻结原型 locator 的操作错误见 reuse/ui-mapping；不与新产品缺陷混记。固定 `2f753f06d1e0cb3d5fe0975d911571536e577a83` 的 check 80 PASS，生产 bundle 浏览器19/20 PASS；唯一失败为截图 helper 在两条正常通知同时存在时使用单一 locator 触发严格模式，不是保存/长文/窄屏业务失败。改为等待全部通知自然消失，不注入样式或删除通知；完整重验结果后附。实际最终结果、非作者发现与返修均追加保留。

## 复用与四原则

[reuse](reuse.md)逐项区分实际复用、设计参考和不采用。BE02 原 CAS/事务/持久操作/UNKNOWN 权威经受限 port 继续使用；BE03 固定旧源已核 bytes/hash，准确定位/失读原则适配于新版记录，未整文件移入。复用 I02-A Dialog、主题、HTTP 与错误原语，不迁旧 App、业务 Store、Board/RAP 或 JSON 账本。

Host 核 actor/workspace/Case/准确基准与状态；本次纯管理命令不编排 Agent 推理。Pi1.4.0/Semantica0.7.0 仍准确未连接，无替代 Runtime、新依赖、费用或外部权限。正常保存不要求机器身份，也没有新增逐步人工审批。

## 未完成边界

- 可选交付、知识、战略/目标准确参考尚无真实领域来源，当前 refs 为空且不接受自报绑定；随 I04D/KLOCAL/REFS 接通。C11-1/DM04 后续责任补 REFS，保留未完状态。
- 决定准备 Task 草稿在 I03T；成果/待采纳稿及整理知识各归 I04D/KLOCAL，R13 增补实际后续责任，避免 I02-B 结案后遗漏。
- Project 节点/约定归 I02C，Project 所属 Case 摘要投影等完整 P08 尚未收口；Task/Brief/manual 外发/交付/验收及其余产品按总账推进。
- 未实现 I06 一致备份/恢复；现有异常侧文件仍拒绝并保全。未访问、更新或启停两台 Mac；合并不触发设备采用。

0.1.0 总账保持未交付状态直到真实工程门禁完成，不凭实现或测试数提高全产品完成度。截图确认是当前工程规范规定的实物门禁，不是重批既定 v13 方案。

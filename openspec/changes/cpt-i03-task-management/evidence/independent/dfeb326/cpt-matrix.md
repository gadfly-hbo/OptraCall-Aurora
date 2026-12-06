| 条目 | 适用性/独立预期 | 实现/实际验证 | 结论/未来责任 |
| --- | --- | --- | --- |
| DM01 | 适用：不可变根ID/空间编号，重名非阻断 | root counters/UUID；105 root tests、独立duplicate UI | PASS本地，子对象完整合同按后续 |
| DM02 | 适用：每层workspace及同Case约束 | SQL复合FK、scope/DTO；105越空间反例 | PASS；不建设多空间系统 |
| DM03 | 适用：actor/creator/owner/executor分开 | parents优先级、explicit null；product保存/重开 | PASS本地；真实executor I04未接 |
| DM04 | 既有Case根被Task读取，不新增整条Case实现 | 全41既有C/P回归；Task只持caseId | PASS受影响回归 |
| DM05 | 既有准确决定被Task消费 | 全41准确决定v1→v2保原选择 | PASS当前消费者，不冒称全部新实现 |
| DM06 | 目标/战略/知识关系不属本切片 | 未新增来源或权限；REFS负责 | 有据不适用真实接线 |
| DM07 | 既有Project根及Task分区受影响 | 全41Project任务/组织/计数；105FK | PASS本地；成果I04未接 |
| DM08 | 独立Task最小字段/八状态，无model/session前置 | Task表/create；product最小保存 | PASS本地；当前Brief引用I03B未接 |
| DM09 | 同Case组织核源目标父级及可信来源 | newWork/never/SQL；105组织负例、全41C/P投影 | PASS当前封闭组合；I04须查实际外部痕迹 |
| DM10 | revision与准确版独立，无变化不增业务版 | 105 no-op/CAS；准确refs不变 | PASS本地；Brief immutable保存I03B |
| DM11 | 普通草稿与saved draft区分 | TaskForm ordinary/pending；全41恢复/独立edge | PASS轻管理稿；Brief稿修订/manifest未实施 |
| DM12 | 准确ref不取latest，缺版保定位 | task_refs/source/client guard；全41reader/105故障 | PASS创建依据；完整资料角色/manifest归I03B/REFS |
| DM13 | 交接/发送/采用身份归I04 | 未创建handoff或假ACK | 有据不适用 |
| DM14 | 有效外部要求归I04 | 无最高版推断/外部合同状态写入 | 有据不适用 |
| DM15 | delivery及补交/更正归I04 | 数量暂不可得，无成果账本 | 有据不适用 |
| DM16 | 保全/验收/完成事实归I04 | done仅受控夹具测试消费者，无验收动作 | 有据不适用 |
| DM17 | 主状态/外部事实/个人提醒分层 | 明确动作、逾期仅标、needs未知；全41与edge | PASS本地/禁止副作用；外部/提醒后续 |
| DM18 | Task终止恢复留痕且无正式删除 | 105 lifecycle/parent gate；product同ID恢复 | PASS |
| DM19 | 同eventId/准确actor时间/发生时项目 | 105同毫秒57、独立58分页及全41组织 | PASS本地；外部三时间I04 |
| DM20 | 业务ID与operation分开，不写Runtime资格 | UUID独立、root_operations；105重放 | PASS当前，无Pi SessionLink采用声明 |
| SB01 | 模块化单Host、领域公开接口 | Task服务受限port，未拆微服务 | PASS |
| SB02 | 同一SQLite、表写权，无并行JSON正式账本 | task_origins/refs/events+root_operations | PASS |
| SB03 | Task独立聚合及数据库/提交不变量 | TaskManagement+SQL immutability/constraints；105 | PASS本地；Brief/Collaboration后续 |
| SB04 | Task根/来源/事件/回执同短事务 | root operation+Task port；105 rollback/lostACK | PASS |
| SB05 | 无网络/模型I/O持有Task事务 | 同步短command；未接外部调用 | PASS现有；真实外发/文件I/O未证 |
| SB06 | UI/API同typed command，Host actor/space | HTTP白名单/strict keys；105攻击输入/全41 | PASS当前；Pi工具尚未接线 |
| SB07 | CAS、父级提交重核、冲突保输入 | baseline/newWork/qualifyCorrection；全41/edge | PASS |
| SB08 | 原操作持久摘要、同键回原结果、unknown先查 | root_operations/client.resolve；105/全41两UNKNOWN | PASS本地；远端可靠协议后续 |
| SB09 | 同事件投影而非重复过程库 | UNION源事件、C/P eventId、50分页 | PASS C/P；Home/W/Brief/协作后续 |
| SB10 | 新工作/纠错分类，关闭不一律禁写 | 105 closed reason、源目标父级；全41closed | PASS本地；原要求收尾I04 |
| SB11 | 无Task归档/删除通用API | HTTP命令白名单及schema RESTRICT | PASS禁止新增删除 |
| SB12 | 共享实际bytes文件保全不在本切片 | 未创建文件服务或假内容身份 | 有据不适用，I06/I03B/I04 |
| SB13 | Task写本地根，Brief/Collaboration未来分权 | 受限Task root port、无另一本状态账本 | PASS当前；联动消费者未证 |
| SB14 | 真实市场租约/回执未接 | UI明确未连接，无交易/派发/ACK | 有据不适用真实市场；禁止虚构通过 |
| SB15 | K/E可靠队列不在本切片 | 复用原操作基础但无全产品同步器 | 有据不适用 |
| SB16 | Host本地actor/space资格，普通读取不增确认 | strict HTTP/server guard；UI轻属性直接保存 | PASS当前单机范围，未建立团队RBAC |
| SB17 | 未引入Pi消息/第二Runtime或模型前置 | 源码/边界检查；健康准确not_connected | PASS禁止副作用；真实SDK/native采用未证 |
| SB18 | schema5→6加法保全，无旧库暗导入 | 105v5全表比较；独立edge旧表逐行相等 | PASS升级；备份/恢复I06未实施 |

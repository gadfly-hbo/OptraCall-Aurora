# CPT-I04D：真实交付接收、原件保全与 Case 成果

工单46；领取7589392479。基线 main `c84a67b49124183d7ec878f88dd2346f1bbf422e`（STAR PR45、工单44最终回执7589353702及main CI已核）。root Cloud单写，分支codex/cpt-i04d-deliveries。用户明确六包持续交付，本包后继续I04A，完成后停住；不新增逐候选确认，不操作两Mac。真实产品截图和完整非作者仍必需。

依据为 E06/E08/E10/E13/E14、相关CPT38、CA09/13/15–17、KC48准确原件边界，UI沿已确认04及品牌增量。原批准输入不改。普通进展仍沿I04H；验收通过/补充/拒绝/纠错的正式写入口归I04A，不用本包的接收冒充验收或Task完成。

| ID | 可观察结果与边界 |
| --- | --- |
| D01 | 单SQLite加法schema15：稳定delivery ID、不可变提交版、明确替换/补交关系、归属原Task。规范化提交/item/接收事实，不搬旧JSON集合或建立第二操作账本。准确handoff与其冻结要求，或明确选定保存Brief版冻结local-assessment；后者不声称对方此前采用。未知历史依据不补latest。 |
| D02 | 阶段成果与提交最终验收分开；普通进展不冒充交付。名称和至少一份实际正文/文件，摘要及已做/未做/证据/限制按需；外部作者/时间未知可空，实际登记actor/time由Host记，不拿owner或姓名标签冒充可信外部principal。 |
| D03 | 复用I06F真实bytes/长度/SHA256/准确读取，完整正文、节选、摘要、原件文件及普通链接分清；链接/通知/路径不是保全。机器校验不要求用户填哈希。读原件仍核Task、workspace、准确delivery/version/item和Content权利，不因元数据可读开放文件。 |
| D04 | 同一Task显式导入/接收可顺带保存与核对，无重复审批。部分成功保留已收内容，缺项/无权/暂败明示；按原item补收并追加事实，已有准确内容不能用不同bytes静默替换。原件损坏/丢失不能继续显示为当前可读完整成果；可读部分可查看。 |
| D05 | 重复原请求幂等，同版已有源身份冲突拒绝/另版；已知事件/提交身份不重复收取。旧轮迟到只归原轮，不倒退当前或重开done/terminated；阶段成果不自动令整Task最终验收，任何接收不产生通过、停止、Case结束或G达成事实。 |
| D06 | 无Case Task同权利、同服务；只核真实主父。closed允许原要求事实/收尾，拒新Task/组织/扩大要求/新委托。既有准确交接及保存版不因新Case/G/S或读取变更而改写。必要父/来源资格未知不冒充通过。 |
| D07 | Case成果投影原Task的同一准确交付；主属与额外Case参考分清，Task/delivery/version去重，只读引用不能直接改Task。分区失败/未知不造0；不拿SELF事实或Task done当外部交付。组织/首次关联/SELF等所有资格加入真实delivery/已知未明请求痕迹，不能只看draft/ready或无handoff。 |
| D08 | 复用I04H的IO预校验＋最终可靠operation短事务CAS，提交时重核Task、协作和准确依据；失败无半写，COMMIT不明保隔离。先查原workspace/operation，确认无原结果才可同键同载荷重试。普通稿与已授权冻结意图区分，导航/重开/多窗口不删另一份稿或把latest塞进旧请求。 |
| D09 | 真实纵向UI：Task交付页签/导入卡/来源筛选/准确原件抽屉、部分与补收及Case成果；信箱只读元数据，不批量收正文。沿04邮箱外壳/正文与文件表达，缺件/不可读/未连接/空/错误/重试/保存重开如实；1440/1024/390、三主题、键盘/焦点实物对照。 |
| D10 | 确定性TDD，schema14逐表/原件/回执升级保全及失败回退，真实HTTP/SQLite/bytes/Host重开、并发/丢ACK/UNKNOWN/权限/旧轮/部分补收。固定完整冷非作者及职责/复用矩阵，PR前展示明确候选真实产品图，再真实最终head/PR/mainCI、merge和工单最终回执；原FAIL保留。 |

允许相关src/shared/server/client、加法schema/storage/guards/projection、适用tests、本包OpenSpec和活动docs/coverage及STAR最终交付记录/CI原件保全。不改冻结、SDK/依赖/锁/CI守门/规范批准字节；不装Pi1.4.0/Semantica0.7.0，不接模型/云/市场/知识发布，不把本包当完整E65/G48/KC48或0.1.0验收。

复用与实际浏览器映射分别见reuse.md、browser-reading.md；当前实现/验证只按tasks/result的实际阶段，不从本规格推导完成。

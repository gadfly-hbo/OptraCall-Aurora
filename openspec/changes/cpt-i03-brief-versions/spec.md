# I03B 说明书全文、准确版本与历史恢复

Refs #19/#10。领取7451545576；唯一实施者Codex /root，分支codex/cpt-i03-brief-versions，基线main15cdee3725201da623d213d14e270822f9e232d6。I03T PR20/PR CI47607641105/main CI47607907087已实际交付，结案回执7451525160。源输入B v7的已确认40目标、CPT DM08/10/11/12/19/20和SB03/04/06–10/13、KC准确版/来源边界，冻结v13＋品牌增量均不重开。

| 验收 | 当前可观察结果 |
| --- | --- |
| BV01 单一写权 | Brief独立拥有草稿/不可变保存版/准确manifest/当前版本；Task仍拥有身份/轻属性/状态。经受限port、同一SQLite/root_operations/Host actor/短事务联动，不造另一Task状态/Runtime。 |
| BV02 初版/升级 | 新Task与可不完整v1原子创建，Task名＋明确Case仍最小；原创建operation回执不改变。旧Aurora schema6所有行/回执/Task保持，没有Brief者当前版为空，不补旧正文/actor/时间。新加法schema7，失败整体回滚。 |
| BV03 草稿 | 私有草稿带当前actor/Task/保存基准/Task基准/独立draft revision；自动保留不造正式版或业务活动。手工/外部全文导入/后续候选统一入稿；原文和自定义结构不丢，不从文本声称绑定可信refs。不接真实Pi。 |
| BV04 保存/no-op | 明确保存且正文或准确refs变化才造下个不可变版；不完整正文可存，不设发布/审批。版本冻结全文/manifest/新保存人/时间/可选新说明/外部提供者声明。属性或仅说明变化不造版；保存原子、防双击、CAS、unknown原请求保全和先查原回执。 |
| BV05 并发 | 准确Task/保存版/草稿修订重核；变化保双方文本/选材，显式处理基准，不静默覆盖或自动merge。旧回执不覆盖较新内容或清另一窗口草稿；刷新/Host重开/离线/局部失败保定位。 |
| BV06 正文/UI | Task内阅读/编辑，一份Markdown大正文区与单列资料；标题/列表/表格/轻目录，四类只是建议章节。安全token→React渲染，无原始HTML执行或远程图片获取。保存版、编辑稿、未知/未来交接版分清。 |
| BV07 准确选材 | 复用真实决定/项目约定及明确临时说明/链接；可空、搜索/预览/换准确版/移除均先入稿。创建/编辑共用picker，默认约定可去选，不勾整个Case。新refs须核来源，已有缺失/不可读ref保定位/原metadata，只有明确动作才删/升级，不用latest回填。 |
| BV08 reader/历史 | 当前、任意已保存历史、过程共用准确reader；所见范围/原准确版metadata清楚，缺正文/缺版/暂败/无权分别保引用并恢复。按版列表/继续加载/两版正文与refs比较；旧版仅回填未保存稿，再存新序号，原历史和采用事实不改。关闭回原位置/稿。 |
| BV09 状态/父级 | 明确保存可在本地draft/ready间表达基本准备，不推导外发合格；已知外部/结束状态不被属性或保存任意回退。父closed/ended/不可核按原要求纠错与新工作分界，纠错明示理由；扩大要求/新轮先恢复相应父。 |
| BV10 消费者/事件 | 版本保存同事务同eventId进入Task完整过程及C/P投影，保发生时项目；过程可读准确Brief版/manifest。项目准确约定的真实保存版使用者可查，不把未提交稿或状态当交接/交付。 |
| BV11 范围/复用 | FE06固定旧源抽安全Markdown原语，剥离旧战略/会话/附件业务；现有公共transport/actor/事务/可靠操作复用。正式K资产/I06F文件/I04交接/A助手消费者保持后续真实责任与unknown，不用假asset/handoff/授权凑完成；Pi1.4/Semantica0.7未接线不改。 |
| BV12 交付 | UI编码前亲自完整冻结操作/实际查看及DOM/CSS映射；确定性RED→GREEN、完整check/真实生产浏览器、升级/重开/故障/长文/键盘/三视口亮暗/C/P/T回归；完整冷上下文非作者B40/适用CPT/KC/职责复用矩阵；真实产品图确认后PR/真实head/PR/mainCI。 |

只改本单OpenSpec、必要src/shared/server/client/Task应用联动/HTTP/storage、tests、正常Markdown精确依赖/锁、工程docs/总账及前序阶段追加记录。冻结reference/provenance、CI、SDK官方实现和两台Mac不改；无真实模型、专业执行、云、市场、URL抓取或设备操作。

工程选择：草稿独立于正式版本，采用当前Host actor作用域与CAS；普通浏览器输入先本设备保全再自动存私有稿，保存读取准确draft revision形成版本。Brief服务经Task port联动单一根状态，其他业务状态保留。大正文上限和HTTP容量按实际bytes明确受阻，不在事务持网络/模型/长解析。正文与manifest按准确保存版读回，不执行时拼当前来源。B40依赖未来K/A/E的消费者在逐项结果保partial，不借未接线推导无外发/无待办。

边界适配补充：首次完整check实际检出静态依赖边界尚只允许React，FE06 Marked/CJK被拒绝，保留原日志。允许本单修改 scripts/check-boundaries.mjs 和原有边界测试，**仅markdown.tsx叶组件**可导入精确marked/marked-cjk-friendly，其他消费者/子路径/Node/Host/Pi边界继续负例拦截；不改CI或官方SDK。此为批准安全Markdown迁入的必要接缝，须独立复核。

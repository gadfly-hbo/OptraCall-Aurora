> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# E v8 协作实现合同

用户批准E01–E14全部65项；权威新spec位于 `openspec/changes/management-hub-external-e-v8/spec.md`，原批准文字保在该change的 `evidence/approved-e65-original.md`。只改独立v8及本change文档/证据，v1–v7、生产、SDK、依赖、真实Pi/模型/云/MCP/GitHub/任务外发不动。290子/74确认主项/38未决/112总。

## 归属与加载

- root：e-model.js、e-seams.js，旧base/app/global/T/B/Home/W/C/P必要接缝、build/README/包/总证据。
- execution_navigation_inventory：只e-outgoing.js，外发/草稿/复制与导出/发送意图/市场发布/领取/人工登记/新版交接/停止撤回终止/改派/澄清/外部反馈演示actions/forms。
- strategy_goal_inventory：只e-delivery.js，外部提交/人工导入/接收/部分保全/材料读取和下载/验收/补交/纠错/迟到和来源补认actions/forms及交付状态helper。
- demo_case_views：只e-views.js/e.css，Task外发与进展、交付与验收两页签，当前/历史轮选择、可见性/材料/状态/控制卡；原Task说明书/T信息保留。
- product_boundary_review：新spec/proposal/tasks、两份canonical修订8及原讨论稿确认指针。
- case_verification：仅evidence/author及inherited，作者E65行为/布局/受影响继承。
- 新非作者代理：仅evidence/independent，独立预期、固定候选真实浏览器/视觉/矩阵。

JS加载：旧W/H/C/P/T/B → e-model → e-outgoing → e-delivery → e-views → e-seams → views-home → app。app先原c/p/t/b install，再eInstall，再HomeTracking。e-actions在eInstall里最后安装到旧别名（不能被旧guards/handlers重新覆盖）。各作者导出installer，不覆盖全局render/旧文件。

## 业务权威（兼容而不重复建立）

Task.dispatches仍是不可变交接快照列表；Task.deliveries仍是不可变内容列表；Task.reviews是追加式验收与更正记录。新Task.e管理生命周期与请求，version:8，revision:0起，activeHandoffId:null，handoffs:{}（按交接id的生命周期），intents:[]，operations:{}，receipts:{}。Task.cloudEvents保外部模拟消息并用于W/H提醒元数据；消息必须带handoffId/source/sequence/occurredAt，pull/received时间另记。不得用briefVersion猜交接；旧缺失保unknown，只有明确人工核对可补认关系。

交接快照沿旧字段：{id,revision,briefVersion,body,brief,contextRefs,projectAgreementRef,projectAgreementSnapshot,decisionRef,inputRefs,executor,channel,at,actor,workspaceId}，加mode:'market-open'|'market-directed'|'manual'，visibility:'restricted'|'public'，publicSummary。开放领取snapshot.executor可空，实际接收者另在lifecycle，不追改原快照。后续不能改body/refs/旧actor/time。

Lifecycle由D.eLife(t,h)返回：{send:'prepared'|'pending'|'unknown'|'sent'|'failed'|'cancelled',external:'published'|'invited'|'accepted'|'running'|'submitted'|'declined'|'withdrawn'|'stopped'|'completed'|'superseded',recipient,acceptedAt,startedAt,endedAt,lastSequence,lastReceivedSequence,control:null|{kind,status,operationId,reason},messages:[]}。activeHandoffId表示唯一有效委托，新版候选未ACK不得切有效指针；旧轮回执/交付可保但不改当前。

发送意图{ id,operationId,kind,taskId,handoffId,snapshot,payload,scopeFingerprint,status:'pending'|'unknown'|'sent'|'failed'|'cancelled',actor,at,baseVersion,baseRevision }冻结授权原内容。未授权草稿只在personal.drafts，不算意图；恢复不能偷偷用latest。outgoing作者可添加无冲突字段，需通知接口消费者。

Delivery沿旧字段{id,version,title,summary,content,author,date,briefVersion,received,preserved,review?,reviewReason?}，加handoffId，kind:'final'|'stage'，origin:'market'|'manual'，submittedAt:null|ISO，importedAt，importedBy，workspaceId，basis:null|{kind:'handoff',handoffId}|{kind:'local-assessment',briefVersion,snapshot,actor,at}，artifacts:[{id,name,kind:'text'|'file'|'link',content?,dataBase64?,url?,byteLength?,checksum?,required:boolean}]。内容不改写；接收/保全存Task.e.receipts[deliveryId+':'+version]（可有materialStatus），received/preserved/review只作旧模块兼容投影。每次新提交有新版本，重复同id+version不得丢另一版。

Review {id,deliveryId,deliveryVersion,handoffId|null,basis,decision:'accepted'|'supplement'|'rejected',reason,actor,at,completeTask:boolean,supersedesReviewId?,correctionReason?,workspaceId}，保所有旧记录。实际actor沿profile，不冒充Task.owner。旧delivery.review可保legacy标签，不补造Review事实。纠错追加，不删除旧结论；只有明确状态纠错可改Task，迟到不自动重开done。

## root公共API

- D.eTask(id)=当前空间tTask；D.eEnsure(t?)只初始化结构/旧记录标记，不产生事件/外部事实/猜handoff，不改旧actor/time。D.eNow/eUid/eActor复用T。
- D.eHandoffs(t)只列当前空间，D.eHandoff(t,id?)按准确id读取（省略id才读active，active不可读不回退旧轮）；D.eLife(t,h)按id获取生命周期；D.eActive(t)别名当前handoff。
- D.eSnapshot(t,version?) -> 保存版完整payload或null，调用bVersionState，不包含未提交稿，不混当前metadata。
- D.ePreflight(t,options={mode,executor,materialsProvided,requirementsConfirmed,visibility,publicSummary}) -> {ok,blockers:[],warnings:[],record}。市场核准确refs云可用及模拟权限；manual可本地准确材料+明确materialsProvided，不强迫云发布；语义缺项仅warning需负责人确认，不按四字段/AI分数阻断。
- D.eGuard(t,scope='local',h?) -> {ok,error?}：scope='new'沿tCanNewWork和非ended；'supplement'只同原要求/对象与父级遗留规则；'receive'允许ended/父closed但准确来源须本地可读；'review'接收材料/依据检查交deliveryhelper；'correct'允许留痕事实纠错；'control'不把本地终止当外部停止。所有入口都需检查，旧别名也不可绕过。
- D.eTransact(t,{operationId,kind,scope='local',expectedRevision?,fingerprint?,text?,detail?,source?,occurredAt?,receivedAt?},mutate) -> {ok,error?,duplicate?,...mutateResult}。对全部state做原子保存/失败回滚，保个人草稿；成功才增e.revision、操作结果并记一个tEvent（text为空可不造业务活动）。operationId同fingerprint重复返回原结果，异payload拒绝；失败D.submitFailed=true。回滚后caller应重新eTask查对象，不续写旧引用。不调用D.commit再造第二事件。
- D.eSyncTask(t,{force?:boolean})：从当前有效轮及已接收事实刷新兼容Task.executor/status。accepted仍queued并显示已承接待开始，started->running，final完整接收可review；旧轮/阶段/迟到不得逆转当前或ended。review完成/correction等由delivery事务明确设Task状态。
- D.eAddRemote(t,{type,handoffId,delivery?,actor?,sequence?,occurredAt?,...}) -> 仅云端模拟消息，未拉取不更本地执行事实；无href获取或真实网络。
- D.eHash(text),D.eHashBytes(Uint8Array) -> 同步SHA256；D.eReadFile(File) -> Promise<{id,name,kind:'file',dataBase64,byteLength,checksum,required:true,content?}>，演示小文件上限200KB；实际bytes本地保存及指纹可核对，不证明远端可信manifest/生产文件服务。
- D.eReceiptKey(d)=id+':'+version；D.eSafeTree沿tReadableTree；D.eEvent可直接tEvent但通常由transaction一次统一记。
- D.eFinish(out,message,{tab?})：失败D.error保稿；成功关modal/render/toast，tab可dispatch|delivery，不再写业务。

模型对未知/错误不发明历史，动作作者可在自己文件定义业务helper，但不能另建同名权威store；接口缺口及时对齐root。

## outgoing作者导出与UI动作

D.eInstallOutgoing()最后注册，并可直接注册e-*前缀。建议动作：e-dispatch、e-handoff-open、e-intent-open、e-intent-query/e-intent-retry/e-intent-cancel、e-manual-record、e-update-requirements、e-withdraw、e-stop、e-local-end、e-reassign、e-message、e-sim-claim/e-sim-start/e-sim-decline/e-sim-control-ack、e-simulation。

建议表单e-dispatch/e-manual-record/e-control/e-message/e-reassign/e-simulation，均hidden taskId/operationId/baseRevision/baseVersion/handoffId等按需；无通用重复确认勾选，semantic/材料/公开范围的具体确认按需要。单次发送动作若offline保明确授权pending intent，回连需显式核对/续办入口（可有批量核对）；UNKNOWN先query原操作，不能盲重发。手工复制准备不变queued；明确登记已发/已收到/承接/开始分别留痕标manual，不能伪造market回执。开放/定向/单有效领取、decline/expired/stopunknown/revoke及同要求补发须准确关联。

旧dispatch-task action/form由root在eInstall别名到此作者的e-dispatch（若data字段旧可适配但不绕验证）。Task-header“外发任务/补充”等由root接e入口。不让旧四字段或云发布gate卡manual。

## delivery作者导出与UI动作

D.eInstallDelivery()最后注册。D.eDeliveryState(t,d) -> {readable,basisReady,fullyPreserved,canReview,canComplete,late,reason?}；D.eReviewOf(t,d) -> 最新有效准确Review或null；D.eDeliveryBasis(t,d) -> {ok,kind,record,handoff,reason?}，handoff缺时不拿latest；明确local-assessment可用但不声称外部曾采用。

建议动作e-sim-submit/e-import-delivery/e-receive/e-delivery-open/e-review/e-supplement/e-review-correct/e-bind-basis/e-artifact-download/e-receive-retry；对应forms可同名。e-sim-submit必须选准确handoff，可提交旧轮/停止后的迟到，外部事件不自动本地接收。manual import包括无旧handoff选择明确本地核对版，无外部时间保持unknown。普通URL不fetch/不当已保全文件。

e-receive仅Task协作页；W/H更新只提醒。接收逐准确事件/交付id+version去重；部分材料保成功部分并可重试，完整校验再preserved，旧/迟到只记原轮不改active/done。可用eSimulation.failedArtifactIds模拟准确失败，不人为回滚已收到其他材料。file字节真实本地，小文件下载用dataURL不发请求。

验收accept/supplement/rejected，仅本份vscompleteTask同一次确认，补充/拒绝/纠错reason必填、accept reason可选无肯定默认；stage不能completeTask，关键材料/依据不全不能完整通过。owner与actor分开；review绑定原handoff不能写latest.dispatch.status。补交请求沿原合同不造brief版/不重复开委托，可明确一并发送（offline/unknown分开）。纠错append supersedes，保原结论，显式本地状态调整不自动外部开始。专业审阅可准备关联审阅Task草稿，不自动造Task/执行。

## views作者

D.eInstallViews()包装D.views.task：调用旧T/B视图并只替换Task dispatch/delivery tab对应 `.tx-tab-content`内容（保decision/父来源必要提示可精简，但不可丢原定位）；或导出D.eDispatchView(t)/D.eDeliveryView(t)由root安装。主内容和sidebars避免嵌套重复状态面板。当前有效轮、历史轮、原保存/外发/采用版、最后已知事实/待送达、相应控制和来源清楚；技术ID按需展开。模拟控件集中在折叠“协作流程演示”内，角色动作明确模拟；不把模拟开关塞进正式产品主流。

所有buttons data-action含task data-id，handoff data-handoff，delivery data-delivery/version。读控制能力用model/eDeliveryState，未到有效阶段的button禁用或不显但给原因恢复；旧轮不可读不回退。UI form作者各自实现；共享CSS e.css供模态/列表/card，控件沿btn/field/form-grid现有令牌。支持1440/1024/390浅深、键盘/关闭/焦点。正文和文件内容仅h/bMarkdown安全展示，不执行HTML，不auto fetch链接。

## 必要兼容与边界

旧任务没有正式handoff时展示待核对/人工补认，不能把executor或status线索补为新历史。root负责Task状态计数、W/H inbox/progress、P成果回链和B交接uses/验收依据的必要桥接；新事件一次进入同源Task/Case/Project/Home，不造两份或伪造旧发生时间。canonical和所有spec/evidence旧件保全。

本合同只约束原型模块协作，不把原型的字段、browser storage、模拟反馈或有限规则冻结成生产架构。最终以获批E65可观察要求验证。

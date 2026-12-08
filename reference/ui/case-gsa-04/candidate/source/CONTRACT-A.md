> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# A43 v9 原型协作合同

2026-12-04。已确认要求以 `openspec/changes/management-hub-assistant-a-v9/spec.md` 的43原ID为准。本文件只确定原型作者间接线，不新增产品决定。真实Pi/native SDK/Provider/市场/MCP不接；以下对话持久化、有限回复、运行及工具回执是明确标记的浏览器演示，不能替代生产统一Runtime。

## 写入分工与加载

- root：`a-model.js`、`a-seams.js`、原v9 `app/base/global-state/b-records/build/README` 等必要接缝；不得改v1–v8。
- a_context：仅 `a-context.js`，上下文准确读模型/资料/有限模拟回复与结构化候选/意图，禁止写业务或对话Store。
- a_actions：仅 `a-actions.js`，候选采用/预填原表单、原业务服务轻属性/事务回执、原确认入口。内部可提供小量调用helper，但无另一套业务权威。
- demo_case_views：仅 `a-views.js`、`a.css`，纯renderer与view DTO，不维护业务schema/运行生命周期。
- 文档作者：已分配当前spec/canonical；作者验证仅新change evidence/author、inherited；非作者复核仅evidence/independent。

加载顺序旧B/E等 → `a-model,a-context,a-actions,a-views,a-seams` → views-home/app。app在旧c/p/t/b/e安装后、HomeTracking前调用 `D.aInstall()`。所有函数先定义，业务调用时已加载。root将旧lexical assistantHTML桥到 `D.aAssistantMarkup()`，替换旧助手动作但保其他UI。

## 单一演示模型（root所有）

`D.state.assistance={version:9,selectedId,sessions:[],operations:{},simulation:{modelState:'ready'|'missing'|'failed',provider:'示例提供方',model:'管理辅助演示',location:'remote'|'local',outcome:'success'|'model-error'|'partial'|'unknown',stopOutcome:'confirmed'|'unknown',saveFailure:false,latency:700}}`。

Session：`{id,workspaceId,owner,title,purpose,createdAt,updatedAt,draft:'',messages:[],runs:[],materials:[],excludedSourceKeys:[],revision:0}`。owner为`{kind:'space'|'case'|'project'|'task'|'asset'|'help',id,purpose?,basis?}`；basis是明确的`{kind:'saved'|'draft'|'handoff'|'delivery',version?,handoffId?,deliveryId?,deliveryVersion?}`，缺旧来源不fallback最新。对象锚定不可由导航静默更改，打开新对象继续其最近会话或新开，保旧session。

Message：`{id,role:'user'|'assistant',text,at,runId?,context?,model?,citations:SourceRef[],candidates:Candidate[],receipts:Receipt[],readLog:[]}`。所有用户原话先完整入记录；普通问答不自动写业务。候选/回执id由root添加，不把会话当业务状态。

Run：`{id,prompt,status:'running'|'stopping'|'complete'|'failed'|'stopped'|'interrupted'|'unknown',at,finishedAt?,context,model,plan,operations:[],error?,retryOf?}`。root内存timer是本原型唯一模拟执行控制；reload不恢复timer，存量running/stopping改为interrupted/unknown，不能自动重放。关闭面板只隐藏；停止请求与实际停止分开；同会话一次提交一轮，输入可保，其他工作可用。

基础API：`D.aEnsure()`；`D.aSession(id?)`（默认当前；仅本空间）；`D.aOwnerObject(owner)`（已验证本空间）；`D.aSafeTree(value)`（继承逐层空间）；`D.aSourceKey(ref)`（稳定准确身份）；`D.aUid(prefix)`；`D.aNow()`；`D.aSave()`（bool，不承诺保存失败后持久）；`D.aAppend(session,message)`；`D.aCaptureComposer()`；`D.aStart(session,prompt,options={})`；`D.aStop(sessionId)`；`D.aRetry(sessionId,runId)`；`D.aQueryRun(sessionId,runId)`。

## 来源与上下文（a-context所有）

SourceRef：`{kind:'asset'|'agreement'|'decision'|'brief'|'handoff'|'delivery'|'case'|'project'|'task'|'temporary'|'artifact',id?,taskId?,caseId?,projectId?,recordId?,version?,handoffId?,deliveryId?,deliveryVersion?,artifactId?,workspaceId?,label?,range?}`。temporary可带本会话`body`；其他SourceRef不能用调用方传入body冒充实际来源。

SourceRow：`{ref,label,state:'ready'|'missing'|'unreadable'|'foreign'|'not-received'|'partial',range:'full'|'excerpt'|'summary'|'metadata',body?,reason?}`。缓存历史不能代替当前权限。实际缺失/foreign保占位，不把其他版本填上；E文件仅已received且该artifact receipt preserved才可选，二进制只元数据，不宣称读懂内容。

- `D.aContextFromRoute(route,options={}) → owner`；options可含mode/taskId/projectId/caseId/help上下文/明确basis。首页为space；S/G页暂以space管理上下文、不自动挑首项。
- `D.aContextSnapshot(session) → {ok,label,owner,asOf,remoteAt,basisLabel,basis,body?,sources:SourceRow[],missing:[],facts:{...}}`。只读既有稿`bDraft(t,false)`；不得因读聊天创建B稿。
- `D.aResolveSource(ref,session) → SourceRow`，root渲染/打开/再次提供模型前复核。
- `D.aMaterialOptions(session) → SourceRow[]`，当前获准可选材料（默认来源也列出，用户可排除），不跨owner自动全读。
- `D.aBuildReply(session,prompt,run) → {text,citations:SourceRef[],candidates:Candidate[],intents:Intent[],readLog:[],suggestions?:[]}`。root在请求开始时同步调用并clone冻结plan，延迟仅模拟交互；`run.context`为开始快照。不要自行persist/open modal/create正式Task。有限关键词/模板必须明确演示，保自由解释与追问，不能所有Task问题都准备全文。
- 可选 `D.aSuggestions(session) → [{label,prompt,options?}]`；3–4条随对象合理变化。

## 候选与意图

Candidate：`{id?(root赋),kind:'brief'|'task-draft'|'case-feedback'|'case-decision'|'case-edit'|'project-edit'|'project-milestone'|'project-agreement'|'review-draft'|'e-clarification'|'e-supplement',title,target:owner,fields:{},body?,baseline:{},sourceRefs:SourceRef[],mode:'replace'|'append',bProposal?,status:'pending'|'draft'|'discarded'|'conflict'|'failed',result?}`。

Brief候选的bProposal精确复用B：`{id,workspaceId,taskId,baseVersion,draftRevision,originalBody,body,selection?,checkSources,notes,mode,at,source}`。root提供 `D.aPrepareBrief(session,{mode:'full'|'selection'|'check',selection?,instruction?}) → {ok,candidate?,error?}`；只在明确生成请求调用，可创建个人B编辑稿但不保存版；普通问答不调用。root将导出原B的checkDraft/proposalHTML纯helper，保原D.bApplyProposal采用服务。

Metadata Intent：`{kind:'metadata',target:owner,changes:{title?,priority?,due?},baseline:{},reason:'',explicit:true}`。仅已确认本地轻属性，Case无due、Project无priority，不编新字段；closed原因/父级/版本守原服务。root为每意图稳定operation id，a-context通过 `D.aMetadataBaseline(target)`（a-actions实现）捕获精确基准。提议/假设的修改不标explicit；缺目标/新值/正式意图应澄清。

Business Intent：`{kind:'business',target:owner,action:'e-dispatch'|'e-review'|'e-stop'|'e-local-end'|'complete-project'|'close-case'|其他已确认白名单,params:{},label}`，仅显示待确认入口，root不得自动执行。专业业务需求改用task-draft候选。

## 原业务接缝与回执（a-actions所有）

- `D.aMetadataBaseline(target)` 返回当前可验证属性、版本/round/父状态，供冻结意图；不可读返回null。
- `D.aPrepareProposal(session,candidate) → {ok,status:'draft'|'conflict'|'failed',target,form?,changedFields?,businessRef?,message}`。B走D.bApplyProposal；C/P/T/E打开原动作表单后真正预填内容且保已有稿。冲突保两份并说明；不能清空已有稿以换绿。只准备不提交。
- `D.aCandidateState(session,candidate) → {canApply,reason?}` 可选但建议，视图用于禁用不可采用项；所有真正采用仍重校验。
- `D.aExecuteMetadata(session,intent,operation) → Receipt`。operation=`{id,runId,conversationId,at,simulatedUnknown?}`。通过原D.forms/c/p/t保存服务，禁止绕过直接Store写。旧forms成功通常返回undefined，需实际before/after及D.error/D.save失败感知；原子失败回滚、保稿与原正式记录。可在本文件try/finally临时包装cEvent/pEvent/tEvent，source标pi-management-simulation，assistance含会话/请求/operation，保原actor/eventId/投影，不造重复业务事件。
- `D.aQueryOperation(session,operationId) → Receipt`：依据原正式业务event/operation回读，unknown先核对；成功不再写。`D.state.assistance.operations`仅回执索引，不是业务权威。已知未发生/失败才可同原请求重试，不能取后来新值。
- `D.aOpenBusinessAction(session,intent)`：验证精确target/refs/父级后只打开原确认，不代点击保存/发出/验收。

Receipt：`{operationId,ok,status:'saved'|'draft'|'failed'|'conflict'|'unknown'|'not-applied',target,before?,after?,actor?,at,businessRef?,message,duplicate?}`。source权限、父级结束、过时/缺原因皆不得假成功。root接收Receipt写聊天回链；已经正式写入的事实不因停止/删除会话而回滚。

## UI DTO与动作（root/seams提供，a-views消费）

`D.aViewModel() → {open,session,sessions,context,run,model,simulation,historyOpen,canSend,canStop,suggestions}`。session.messages为复核可读的展示副本（含candidate/receipt）；sessions为`{id,title,label,at,status,current,readable}`；context含snapshot及`pageLabel,pageDiff,canSwitch`；run可null，含status/label/canRetry/canQuery；model=`{provider,model,location,modelState,mock:true}`。renderer返回字符串 `D.aAssistantMarkup()`，不注册另一套模型。view可导出辅助纯markup，主函数不得读写旧D.ui.assistantMessages权威。

公共动作（root a-seams注册），dataset统一`data-session`，候选再`data-candidate`、run再`data-run`：

- `a-new`、`a-resume`、`a-history`、`a-switch-context`、`a-close`；`a-stop`、`a-retry`、`a-query`。
- `a-candidate-preview`、`a-candidate-apply`、`a-candidate-discard`；`a-business-open`（data-message/data-index）。
- `a-source`（data-message/data-index或data-source-key，root仅查既有准确ref，不执行任意action）。
- `a-materials`、`a-model-details`、`a-settings`、`a-clear-session`、`a-simulation`。
- form=`a-chat`：hidden sessionId，textarea name=prompt、id=assistant-prompt；输入监听按form sessionId持久，不放进通用草稿机制。生成中可继续输入，提交按钮在busy/模型不可用时相应禁用；stop独立。
- 其他forms由root打开现有modal：a-materials（sourceKey多选+临时title/body）、a-simulation、a-confirm-clear等，不由renderer另造生命周期。

root会桥旧open-assistant/task-assistant/project/case/help入口，普通open不自动生成；明确B按钮捕获准确选段后进入同一运行。旧assistant-chat/suggest/apply别名不得绕过新归属/确认。焦点复用现有app describeFocus/restore机制并补session/candidate/run/source身份；关闭面板不取消timer、不授权pending。

## 验证与冻结

开发先走正常UI小切片，需接缝先报root、勿越文件。spec已先落盘后再写行为。真实UI与可变自检不等于最终；root冻结完整源+3 canonical/spec+实际HTTP后，作者和非作者各自按43ID检查、6宽度主题布局、实际看图、必要旧业务回归及275历史保全。报告保NOT_RUN/夹具FAIL/真实RED/修后新候选，包新增须等所有before/after闭合。

## 集成补充（同一已批准范围）

SourceRef补充`basisKind/draftRevision`准确区分个人稿、`recordKind`区分Case反馈；`guide/goal/strategy`复用既有W08/C08只读准确版本，不增加S/G写能力。`a-copy`和`a-receipt-open`分别复制当前可读消息、回查原operation正式记录。VM历史行含sameOwner，消息businessActions保待原确认入口；不可读来源/目标不展开历史缓存正文或属性回执。

明确B请求的helper返回providedSources以记录真正读到的准确稿；排除正文不越界读取，h/delivery讨论不静默转本地新稿。原交付reader新增`a-open-delivery`明确准确成果上下文。输入焦点/选区与滚动位置是UI恢复状态，关闭只隐藏、不授权，配置入口可隐藏面板但不停止现有辅助。

C2补齐既有A06-2：`aCandidateEditFields(session,candidate)`只列可编辑内容，`aUpdateCandidate(session,candidate,changes,{expectedRevision})`保原target/baseline/sourceRefs/身份，成功记edits/editRevision。root `a-candidate-edit`一次修改并采用到原草稿；非B可明确append/replace，B锁全文/选段模式。先让编辑form的afterSubmit结束，再准备另一业务form，以保原通用草稿捕获。原已采用候选只读。

部分失败演示由原metadata操作服务接收`operation.simulatedFailure`记录未提交的准确原请求，不能由UI伪造另一份业务结果；同ID可核对未发生后续办，成功项不重放。结果未知演示只针对实际业务操作；停止未确认时该会话不提交新轮，其他管理继续。

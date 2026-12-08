> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# B v7 分工与公共接口

权威：`openspec/changes/management-hub-brief-b-v7/spec.md`。用户批准B01–B07共40项，225细项/60主确认/52未决/112总。只改v7原型及本轮文档证据，不改v1–v6/生产/SDK，不调用真实模型或外部服务，不调用running summary。

## 写入归属及加载

- root：b-model.js（不可变版本/独立编辑稿/Markdown与diff）、旧app/global/T/W/C/P/E接缝、build、README/包/证据总入口。
- execution_navigation_inventory：只 b-records.js，正文编辑/保存/导入/Pi采用到稿/旧稿回填/比较/版本详情actions/forms。
- demo_case_views：只 b-views.js/b.css，覆盖Task brief页内容与inline编辑模式、参考区/版本列表/比较/准确阅读UI。保T其它页签与Task信息/过程。
- strategy_goal_inventory：只 b-assets.js，统一资料选择器、准确local/cloud/引用阅读器、版本资料状态与Task→K→返回。
- product_boundary_review：新spec/proposal/tasks、canonical两份修订7。
- case_verification：仅本change/evidence/author（B40行为/布局/继承适配）；task_v6_independent：仅本change/evidence/independent，非作者最终固定候选复核。
- 加载：旧W/H/C/P/T → b-model → b-assets → b-records → b-views → views-home → app；app先c/p/t guards，再bInstall，后Home tracking。

## root版本与编辑稿API

Task.briefBook={records:[{version,body:string|null,contextRefs:[],projectAgreementRef:null|ref,decisionRef:null|ref,inputRefs:[{id,title,url,note}],actor:null|string,at:null|ISO,reason,providedBy,origin,legacyDate?,legacy?}],operations:{}}。旧brief/briefHistory保留不重写旧记录，新save镜像briefBody/contextRefs/projectAgreementRef并更新briefVersion，brief四字段仅兼容E；Task.decisionRef仍保起源，当前版decisionRef单独保存。

- D.bEnsure(t?)：初始化可读Task book与personal.briefDrafts；旧版按原保存内容转换Markdown（不得丢段/补元数据/把缺正文变空），不产生业务事件。新建Task v1真实creation元数据只在create接缝捕捉。
- D.bTask(id)沿tTask；D.bVersion(t,version?)返回准确本地record或null（无latest fallback）；D.bVersions(t)版本倒序；D.bVersionState(t,v?)={status:ready|missing|foreign|body-missing,record,reason}。
- D.bBodyFromLegacy(brief)四节Markdown保原text；D.bLegacyFromBody(body)仅兼容解析，不是权威正文、不丢掉原Markdown。D.bMarkdown(body,{prefix?})安全轻Markdown HTML：headings/list/table/code/links，HTML字面化，禁危险URL；D.bOutline(body)=[{id,level,text}]与renderer同锚点。D.bDiff(a,b)返回转义过的正文/引用轻diff HTML。
- D.bDraft(t,create=true) 返回personal.briefDrafts[t.id]或null：{taskId,baseVersion,revision,body,contextRefs,projectAgreementRef,decisionRef,inputRefs,reason,providedBy,source,conflict?,at}。创建从准确current版，不自动换refs；D.bUpdateDraft(t,patch,{expectedRevision?})更新编辑稿revision，不改Task业务/最近时间；D.bDirty(t)比较draft内容与其base保存版；D.bDiscardDraft(t)只删编辑稿。
- D.bCanEdit(t)核T Task非ended、父可开展新工作、当前body可读；丢引用时允许打开编辑稿占位，保存时refs另校验。D.bCanSave(t,draft)核来源、baseVersion/current、body字符串和引用校验；D.bCommit(t,draft,{operationId,baseVersion,revision}) 返回{ok,error?,record?,unchanged?,duplicate?}，原子提交/no-op/去重/准确新元数据/单tEvent并清编辑稿，不自行render。
- D.bUsedBy(t,version)=[{id,label,kind:'dispatch'|'delivery',version}]，准确handoff/交付引用；D.bChangeHint(t)正文/引用当前版与在途版差异提示，纯阅读。
- D.bCaptureEditor(form?)把inline b-save表单当前body/reason/providedBy及bReadDraftFields refs同步到独立bDraft。输入监听/导航/关闭页root接缝调用；这些表单排除W generic草稿，bDraft是唯一正文草稿源。渲染不得覆盖未提交输入或自动改baseVersion。
- D.bApplyProposal(t,proposal)由root或records共用：必须proposal.taskId/baseVersion/draftRevision与当前匹配；全文/选段仅写编辑稿，旧建议保可读，不自动save/外发。Pi真实运行由A后议，当前模拟。

## b-assets作者API（body与引用payload字段沿以上DTO）

- D.bRefState(ref,kind='asset') -> {status:ready|missing|foreign|body-missing|failed,ref,title,version,body,metadata,localReadable,cloudPublished,note}；知识按准确revisions/cloudReleases读取，不用当前metadata冒旧版；project/decision走现C/P精确版本。显式foreign及子版本禁止展开。
- D.bReferenceHTML(t,recordOrDraft,{editable:false|true})阅读或编辑引用HTML。编辑字段name沿contextAsset/contextVersion-<id>、useProjectAgreement/projectAgreementVersion、decisionVersion（JSON准确ref，空为不采用）、inputRefs（JSON隐藏配合轻新增/移除操作，或textarea链接清单但必须bReadDraftFields统一解析）。原引用缺失/foreign保占位（不露foreign名称/正文），不能静默丢；默认新增asset版本local confirmed current，已有exact不换。
- D.bReadDraftFields(form,draft)返回{contextRefs,projectAgreementRef,decisionRef,inputRefs}；D.bValidateRefs(t,draft) -> {ok,error?}，已有缺失保身份/提示，新增foreign或明确foreign资产不得保存采用，须恢复/明确移除；全部引用修改先入draft。
- D.bReferenceDiff(a,b) refs-only增删换版HTML供root bDiff。
- D.bOpenReference(t,ref,{kind:'asset'|'agreement'|'decision',cloud?:boolean,version?})准确预览；D.bReferenceRows(t,record)也可给UI使用。注册b-ref-open(data-id Task,data-kind,data-ref JSON,data-cloud?)、b-ref-knowledge(data-id Task,data-ref JSON)跳准K/准确版本，b-return-task恢复Task/页签/草稿（不自动save）。K端允许只包装knowledge view加返回条，不重造发布权限机制。
- 引用选择器可采用assets搜索表单/变化事件由本作者仅b-assets注册前缀b-ref-*；不要自动restore latest、不要fetch外部链接，不实现附件上传。

## b-records作者动作（UI据此调用）

- b-edit(data-id Task)：同Task brief页打开inline编辑，D.ui.briefEditingTask=id，bDraft未提交；task-edit-brief别名桥由root bInstall后再包。
- b-save / form b-save(hidden taskId,baseVersion,draftRevision,operationId; body/reason/providedBy +refs字段)：调用root bCaptureEditor/bCommit；失败保稿/明确提示，成功回阅读。
- b-cancel-edit / b-discard-draft(data-id)：退出仍保稿 / 明确丢稿。b-import(data-id)modal form b-import(taskId,baseVersion,draftRevision,body,providedBy)，全文原样写草稿；不解析成可信引用。
- b-assistant(data-id,data-mode full|selection|check)：同一Pi模拟建议；root协调app generate/采用。若你实现候选建议modal也必须未保存proposal并提供b-apply-proposal，守Task+savedVersion+draftRevision，选段目标start/end/原文，不做盲replace。
- b-history(data-id)可读全部版本；b-version(data-id,data-version)准确版阅读+refs；b-compare(data-id)form b-compare(taskId,leftVersion,rightVersion)，轻diff；b-restore(data-id,data-version)仅填编辑稿（需bCanEdit/准确body，保旧refs），不倒拨版本；如果已有dirty稿必须保原稿并显式决定（可单独确认，不把它与正式save合并）。b-more-versions增加显示范围。

UI优先正文+参考资料/版本侧区，编辑一份textarea Markdown，阅读/编辑切换，长文目录，当前保存/草稿/已交接版分清。先复用原T的header/三页签/Task管理侧栏，不建立独立说明书工作台。纯阅读/草稿不产生业务事件。

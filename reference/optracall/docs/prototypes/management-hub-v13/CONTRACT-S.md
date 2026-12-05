> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# S37 v10 原型接口与写入归属

2026-12-04。用户已确认全部S37并授权spec及独立UI Demo。批准原稿在`openspec/changes/management-hub-strategy-s-v10/evidence/approved-s37-original.md`；spec先于行为实现。只改v10及本轮获准文档，v1–v9共338原件不动。真实Pi/native/Provider/MCP/市场、SDK、生产权限与外部任务均不接；本地浏览器保存、原业务表单及S事务为实际本地交互，模拟不证明真实服务。

## 文件归属与加载

- execution_navigation_inventory：`s-model.js`、`s-records.js`，领域只读模型和唯一S写服务，无DOM/actions/forms。
- demo_case_views：`s-views.js`、`s.css`，纯markup/modal config，不写领域状态或注册动作。
- a_context：`s-assistant.js`，A薄接缝和S内容候选，不改旧a-*源。
- root：`s-seams.js`、必要app/global-state/base/build及旧模块接缝、README/构建/包/最终证据。
- 文档作者只改本轮proposal/spec/tasks、两份canonical修订10、S原稿确认前缀。作者和非作者各只写指定evidence。

加载：旧全部源保持原顺序，`s-model/s-records/s-views/s-assistant/s-seams`放在a-seams之后、views-home/app之前；app安装顺序在aInstall之后调用`sInstall`。`sEnsure`在app首次render前；s-assistant提供`sInstallAssistant()`由sInstall在A安装后调用。storage key为`optracall-management-hub-demo-v10`，不迁移其他Demo。

## 单一内容和兼容投影

S拥有绑定内容资产`asset.revisions`的正式写权，每个准确版含正文及完整确认元数据；原始成果/原知识仅sourceRef，不接管、不改分类、不覆盖。S的新接收可复用准确来源正文，建立自身战略与绑定内容资产；用户不用维护双份记录。

`strategy.version/title/period/scope/owner/summary/history`及asset当前字段是兼容读取投影，不能另成可编辑权威；history保准确版元数据供C08，缺历史字段不补当前值。K绑定资产的修改由root重定向S，发布仍K原入口且准确版预选。asset.revisions为S绑定内容唯一正式版本数组，strategy.s不另存正文副本。

`strategy.s={schema:10,revision,adoptedVersion:null|number,archived:boolean,events:[],operations:{},createdAt?,createdBy?,updatedAt?}`；已有seed adopted v2可迁移已知指针，不能造当前操作者/时间的新采用事实。v1正文缺失继续缺失。归档停止采用可一个事务；恢复不自动采用。保存范围/期间为文本，到期只提醒。

版本字段：`{version,title,content,summary,scope,period,owner,source,externalConfirmedBy,externalConfirmedAt,confirmedAt,receivedBy,reason,basedOnVersion?,sourceRefs:[],workspaceId}`，未知字段空或null并明确未知。新记录实际receivedBy/confirmedAt由当前profile/clock生成，externalConfirm未知不得等同本地操作者。status confirmed；K云版本/发布历史独立不重置。

## 领域API（s-model/records导出）

命名以下为共享合同；DTO可增加字段但不得静默改既定含义。对象返回原件只限内部，VM用于展示应复核空间/权限。

- `sEnsure()`：仅当前空间可读对象的必要legacy准备，无新业务事件。`sPrefs()`返回个人`{query:'',filter:'active'|'adopted'|'unadopted'|'archived'|'all',sort:'recent'|'title'}`。
- `sReadState(id)` → `{status:'ready'|'missing'|'foreign'|'failed',strategy?,asset?,reason?}`；同检查深层workspace/blocked/readError等现有标记，不把缺资产当可写。
- `sVersion(id,version)` → `{status,record?,reason?,ref:{kind:'strategy',id,version},contentRef:{assetId,version}}`，准确查原revision，缺版不拿current代替。`sKnownVersions(id)` → 数字版号数组（包含已知缺正文旧版）。
- `sBaseline(id)` → 冻结 `{strategyId,revision,latestVersion,adoptedVersion,archived,assetId,assetVersion}` 或null。`sCard(id)`返回安全展示DTO；`sDirectory()`返回`{items,counts,total,status,reason?}`，使用个人prefs、可读空间及归档过滤。
- `sDetail(id,version)` → `{status,strategyId,assetId,version,record?,latestVersion,adoptedVersion,archived,cloudVersion,cloudState,baseline?,reason?}`。record只有准确可读版才提供正文。`sHistory(id)` → `{...detail,versions:[version DTO],events}`。
- `sCompare(id,left,right)` → `{...detail,left:version DTO,right:version DTO,canCompare,fields:[{label,before,after}],reason?}`，两准确正文可读才比较，UI可并列正文无需另依赖diff库。
- `sRelations(id,version='all')` → `{strategyId,version,goals:[],cases:[],unknown:[],counts}`。goal row含id/title/goalVersion/strategyVersion:null或数字/bindingState；case row含id/title/code/status/directRefs:[]/indirectRefs:[]/bindingState。沿Case实际goalRef版的战略关系，缺历史不套goal当前值；直接与间接去重但来源分开，closed不混推进中。只返回可读对象。详情缺失不显示假0。
- `sSources()` → `[{key,label,ref}]`，当前空间可读的准确知识版和E已接收可读成果；`sReadSource(ref)` → `{status,ref,title?,body?,source?,owner?,reason?}`，E只读已接收保全原文/真实text，不凭文件名取内容，不默读未选文件。source ref使用已有asset/delivery结构，可用JSON string作为key。
- `sReceive(input)`是唯一接收/修订服务：input=`{id?:string,operationId,expectedRevision?,expectedLatestVersion?,expectedAssetId?,expectedAssetVersion?,basedOnVersion?,title,content,summary?,scope?,period?,owner?,source?,externalConfirmedBy?,externalConfirmedAt?,reason?,sourceRefs?:[],adopt:boolean}`。新建明确操作id；修订同时区分用户选旧basedOnVersion与开表当前expectedLatestVersion/revision。已确认字段全相同不造版（reason单改不造版），adopt仍可对已有准确确认版生效；重复同采用不造重复业务。
- `sTransition(input)`：`{id,operationId,expectedRevision,expectedAssetId,expectedAssetVersion,action:'adopt'|'stop'|'archive'|'restore',version?,reason?}`。adopt必须准确可读且未归档；archive可原子stop+archive；restore不自动adopt。无硬删。
- `sQueryOperation(id,operationId)`：从S正式operation/event记录查原结果，不另建业务权威。所有写结果统一`{ok,status:'saved'|'unchanged'|'duplicate'|'conflict'|'failed'|'unknown',strategyId?,version?,adoptedVersion?,operationId,eventId?,message}`。重复id不同payload拒绝。

领域写服务在权限/当前基准/来源重新核验后原子更新strategy+绑定asset+正式事件（失败回滚这些业务字段，保个人输入稿）。实际D.save返回false不得toast成功；事务不得调用commit渲染。root接结果后关闭/渲染。`D.state.strategySimulation={saveFailure:false,unknownAfterSave:false,readFailure:false}`提供明确原型控制；unknownAfterSave在业务保存已完成后只返回未知，查询原op可核，不自动重放。普通本地离线管理仍可。

## 视图和DOM动作合同

renderer导出：`sPageMarkup()`使用sDirectory；`sReceiveModal({id?,basedOnVersion?,prefill?})`；`sReadMarkup(dto)`；`sHistoryMarkup(dto)`；`sCompareModal({id,left?,right?})`；`sCompareMarkup(dto)`；`sRelationsMarkup(dto)`；`sTransitionModal({id,action,version?})`。返回现有D.openModal配置或字符串，h/Markdown使用原安全renderer。

新建modal.form=`s-save`，主submitLabel=`接收并采用`，secondarySubmit=`{label:'仅接收',name:'sMode',value:'receive'}`，submitName=`sMode`/submitValue=`adopt`。修订主label=`接收新版`/submitValue=`receive`，secondary label=`接收并采用新版`/value=`adopt`。root将让FormData包括实际submitter并保持Enter走主动作，无缓存采用勾选。fields：hidden id/operationId/baseRevision/latestVersion/basedOnVersion/expectedAssetId/expectedAssetVersion；正文name=content，其余与sReceive字段同名，说明name=reason；来源选择sourceKey可选。无confirmed勾选，字段不出现协议token或用户必须手填operationId。

transition modal.form=`s-transition`，hidden id/operationId/baseRevision/action/version，reason文本。比较modal.form=`s-compare`，id/left/right；来源modal.form=`s-source-select`，sourceKey。表单基准/operation不影响个人稿身份或作为可编辑内容。root扩展draftKey机器字段排除而保持source/content可恢复。

按钮data统一：对象`data-id`，准确版`data-version`，事件`data-event`，关系`data-kind=goals|cases`，版过滤`data-s-version`。

动作：`s-open`、`s-receive`、`s-revise`、`s-history`、`s-compare`、`s-adopt`、`s-stop`、`s-archive`、`s-restore`、`s-relations`、`s-relation-version`、`s-relation-scope`、`s-open-goal`、`s-open-case`、`s-clear-filters`、`s-source-picker`、`s-apply-source`、`s-open-source`、`s-open-assistant`、`s-prepare-task`、`s-prepare-case`、`s-publish`、`s-retry`、`s-simulation`、`s-query`。root注册。目录form=`s-directory`字段query/filter/sort；筛选控件也可data-s-pref自动onchange提交。

正文reader主按钮显式准确版；history不传当前元数据给旧版。采用/停止/归档/恢复都是原业务明确确认，不叠助手确认。关联reader用原detail骨架，可按战略版all/known/unknown及Case unfinished/active/observing/closed/all过滤；root保存为UI视图状态，不改业务。

## root原工作草稿API及A薄接缝

- `sOpenReceive({id?,basedOnVersion?,prefill?})`打开原S表单，已有同key个人稿保留，预填不能覆盖；返回`{ok,status:'draft'|'conflict'|'failed',form,message}`。
- `sPrepareWork({kind:'task'|'case',strategyId,version,fields:{title?,content?,summary?,description?,expected?},baseline?,mode:'append'|'replace'})`复用原C/T未提交表单和B准确知识引用；Task保存时仍需唯一Case，项目可选；已有稿冲突保双方，closed父级规则不绕过，返回同结果。Task refs用已有assetRef，Case用C08 strategyRef，不增新引用协议。正式保存/外发不代办。
- `sOpenExact(id,version)`开准确方案reader，不默认latest。`sReadState/sVersion/sBaseline`供A每次读取/采用重新校验。

S助手由`sInstallAssistant`薄包装A旧方法，非S对象完全委托旧方法。入口owner=`{kind:'asset',id:绑定内容assetId,purpose:'strategy-management',basis:{kind:'saved',version},strategyId,strategyVersion:version}`。固定版本不能被当前adopt/latest重绑；提供当前状态仅作带时间的附加信息。A自由问保原话，回复有限模拟，普通解释/比较不生成候选；明确准备才生成`kind:'s-revision'|'s-task-draft'|'s-case-draft'`，target锁strategy/asset/准确版，sourceRefs锁来源，baseline锁采用时业务基准。

候选仅可修改reason/title/content/summary等内容，不可编辑target/refs/basis/adopt。wrapper `aCandidateState/aPrepareProposal/aCandidateEditFields/aUpdateCandidate`仅处理上述S kind，复用A保存/编辑轨迹、冲突保两份；s-revision采用只预填原s-save.reason/content（不自动接收或采用）；Task/Case候选只调用sPrepareWork。metadata写仍限定既定C/P/T，S不因本轮增加自然语言直接属性写权。关闭/运行/停止/配置沿A原能力，不另造runtime、队列、会话库。

## 冻结与验证

先从批准37导出预期，保持已定W/H/C/P/T/B/E/A范围；约28组S行为、6视口主题关键状态及必要继承回归，具体数以最终计划和实跑为准。root冻结全部69左右源+3canonical/spec+HTTP才开最终作者/非作者全套；before/after完整身份及实际看图，所有浏览器关闭后才加ZIP。真实RED保原候选/原结论并新候选复验，不拼旧PASS。只本地模拟，不把全绿写成真实Pi/文件云服务接通。

## C2 准确来源与旧表单边界补充

准确来源逐层重核主对象、所选准确revision/delivery/artifact及receipt的空间、拒读与读取失败；顶层可读不覆盖子版状态。明确存在的准确行拒读/失败/重复/缺失时不借当前或previous补正文。legacy仅严格相同当前版本且无该版行时沿原K的真实本地确认全文快照读取，旧版缺行不fallback。选材列表、预览、带入和正式提交共用此判断。

既有战略的`sReceive`和`sTransition`均新增必填`expectedAssetId`与`expectedAssetVersion`，分别与`sBaseline.assetId/assetVersion`严格核对并进入原操作指纹；新建不要求。两份S原表单hidden记录打开时准确绑定基准，个人稿恢复保留此基准，不能按当前绑定静默重填。唯一正式内容写权/不可变revision前提保留，不另造内容副本或摘要协议。

`sDetail/sCard/sHistory`提供`adoptionState: adopted | stopped | unadopted`。有当前采用版为adopted；无当前采用且最后一次真实采用变化为停止/归档才stopped；未知/从未采用不能补停止事实。准确阅读、卡片与Case原引用对stopped持续标“已停止采用”，云端、引用、工作继续各自保留。S关系旧按钮点击时重新检查原对象当前可读状态，撤权不展开旧缓存详情。

## C3 原入口提交与核对保护

S绑定内容仍沿K原发布表单和原待同步动作；开表、提交及同步时各自重核所选准确S版当前可读状态与绑定身份，原窗口的曾经可读不替代提交时事实。失去权限/读取失败或绑定变化时保原稿/待同步意图，不新增云提供记录；合法准确旧版仍可显式提供，已提供记录不因停止采用自动撤回。非S知识保持原K入口。

同ID正式operation存在但战略/操作容器/operation/嵌套result不可读时，查询和去重保留阻断身份，不能读出原结果，也不能当不存在重新接收。唯一可读原操作正常核对；同ID不同对象或载荷仍冲突。

## C4 批量入口与事件可读范围

K原单项及批量同步均经过同一S准确发布资格重核。批量内任一S待发布不可核对时整批保持原状，保留所有发布/撤回意图，不部分应用后声称全部完成；全部可核对时仍原K执行，不另造发布器。

S历史逐事件重核自身及嵌套来源读取状态，`eventsStatus/eventsReason`区别真实空历史与部分/不可读历史，不改准确内容DTO状态。H先移除canonical S事件的旧缓存投影，再仅投影当前可读的原事件；拒读/失败事件不经H旧副本漏回，原正式数据仍保留。

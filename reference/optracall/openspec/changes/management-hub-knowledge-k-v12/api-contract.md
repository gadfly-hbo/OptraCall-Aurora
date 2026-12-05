# v12 K 模块协作契约（实施协调，不替代80项规格）

范围：docs/prototypes/management-hub-v12 新增k-*模块；全为浏览器隔离Demo，无真实Pi、Semantica、云鉴权/MCP。v1–v11不得改动。D指window.Demo。各作者只写分配文件，接口调整及时通知PM/对接方。

## 共享数据和顺序

本地正式源仍D.state.assets及asset.revisions，兼容原版本结构。asset.k={schema:12,revision,archived,retired,notes,events,operations,updatedAt,...}；所有正式新字段随revisions冻结。旧版未知metadata不补当前。D.kEnsure负责迁移，不抹原标志；cloud另存D.state.knowledgeCloud，不成为本地正文编辑源。个人目录D.state.personal.knowledgeDirectory；模拟故障D.state.knowledgeSimulation。

加载：现有g-seams后、views-home/app前依次 k-model.js,k-records.js,k-cloud.js,k-views.js,k-assistant.js,k-seams.js。安装D.installKnowledge调用于所有旧install（包括installHomeTracking）之后，使新K界面和asset动作最后生效。不要递归覆写旧install或旧S读写。

## 本地model/records作者API

- kEnsure(), kReadState(id) -> {status,asset?,reason}; kVersion(id,version) -> {status,assetId,version,record?,body?,metadata?,reason,ref}。ready/missing/foreign/failed/body-missing，与B一致，绝不latest兜底。
- kKnownVersions(id), kBaseline(id) -> {assetId,revision,latestVersion,archived,retired,workspaceId}; kPrefs(); kDirectory(prefs?) -> {status,rows:[{asset,record,...}],total,filtered,reason?}。
- kReceive(payload), kTransition(payload), kAddNote(payload), kQueryLocalOperation(id,operationId) -> {ok,status,id,version?,message,operationId?}；共用operationId/baseRevision/expectedVersion/workspaceId，失败保稿/noop/幂等/unknown先查。payload title/content/category/owner/source/summary/tags/scope/validFrom/validUntil/conditions/sourceRefs/originals/semantics/externalConfirmedBy/At/reason/id/basedOnVersion。最小title+content。
- kHistory(id), kCompare(id,left,right), kRelations(id,version), kSources(), kReadSource(ref)；来源复用gReadSource准确所选artifact，独立已接收正文不因源失效删除，源预览重核。S绑定正文修订返回需到S，不双写。
- kStoreOriginal(file) async -> actual browser bytes/hash/length/base64/text if MD/TXT; nontext metadata/material only，限量且显式错误；kDownloadOriginal(id,version,originalId) -> result，若由seams下载则提供bytes DTO。

## 云端作者API

- kCloudEnsure(), kCloudStatus(assetId) -> {publications,activePublications,pending,grants,indexStatus,...}；kOperationList(assetId?)。
- kPublish({assetId,version,scope:'full'|'excerpt'|'metadata',excerpt?,subjectIds:[],resourceScope:'asset'|'workspace'|'task',taskId?,audienceNote?,operationId,workspaceId,...}) -> result。
- kWithdraw({assetId,publicationId?,version?,subjectIds?,target:'publication'|'version'|'grant'|'asset',operationId,...}) -> result。
- kSync(operationId), kSyncAll(), kCancelOperation(operationId), kQueryOperation(operationId)；多项队列、离线冻结、已发unknown只核原请求、逐项结果，旧ACK不复活撤回。
- kCloudRead({assetId,version,publicationId?,subjectId,taskId?,current?,offset?,limit?}) -> {status,body,record/metadata,publicationId,version,scope,hasMore,...}。
- kCloudSearch({query,subjectId,taskId?,mode:'keyword'|'semantic',offset?,limit?}), kCloudRelations({...})。所有返回标题/片段/数量/邻居先鉴权；语义/主体授权均本地模拟且显式标注。查询普通知识不要求Task/Pi，本地不在线已发布仍可读。derived index ready单独。publication/grants原始事实不可变，以追加撤回/新授权留史。
- 如需kRebuildIndex或kResolveCurrent可公开最小API并通知其他作者。云author owns compatibility projections asset.cloudReleases/cloudVersion/Status/pendingPublication，保持B/E/A旧准确引用可读且不升级。不再让旧云handler写新源。

实际对接补充：Task专属payload/grant固定handoffId和delegationRef；kTaskGrantRows/kWithdrawDelegation供E原动作同次明确请求撤该准确委托范围，通用授权不受影响。kPublishedSearchRows是W共享发布搜索纯投影，不制造外部实际读取日志。云DTO顶层scope始终为full/excerpt/metadata，业务适用范围用applicabilityScope/record.scope，避免字段碰撞。kSubjects/kResolveCurrent/kRebuildIndex为同一有限模拟服务的公开辅助API。

C2按原K03-7/K10-7补明确stale及真实派生水位：准确read/publication row顶层indexStatus/indexWatermark/indexedAt，未知为null，不以当前sequence补旧；search顶层indexWatermarks为当前主体获准所考虑条目的[{publicationId,version,status,watermark,indexedAt}]。stale不冒称building或ready，准确正文与显式keyword可独立使用；有ready部分结果时仍须声明stale范围，重建后按实际entry变ready。此为既有批准要求的完整实现，不新增正式事实或引擎。

## UI作者API

纯渲染/表单配置：kDirectoryMarkup(dto), kReadMarkup(dto), kReceiveModal({id,basedOnVersion,prefill}), kHistoryMarkup(dto), kCompareMarkup(dto), kPublishModal({assetId,version}), kWithdrawModal(...), kOperationsMarkup(...), kMcpMarkup(...), kSourceRowsMarkup(...), kSemanticMarkup(...)。D.views.knowledge由安装接管。需要额外renderer可自定并通知seams作者。

动作/表单统一k-*，表单含隐藏operationId/baseRevision/workspaceId及准确选版。共用D.openModal/showDetail，按钮type。HTML所有用户文本D.h，正文D.bMarkdown。目录上只有接收、搜索/筛选、云提供/待处理入口，技术ID折叠。表单最少名称+正文，一次接收，无默认假负责人或重复勾选。来源/原件/语义/时间按需展开，文件未有可靠正文只作材料/未提交稿。

## 接缝作者

k-seams安装k-*及asset-*兼容动作，准确版发布预选、来源/原件/草稿、S redirect、O05共用操作清单、W搜索/H事件准确投影、E接收已选来源/G业务整理准备、A同Runtime准确K上下文仅入原稿、未知结果/失败保稿/关闭返回；不得扩A正式轻属性写权。k-assistant负责A接缝。如需改任何旧文件，先告PM协调写权。

## 根代理

拥有build.py,app.js,base.js（仅版本/存储名/安装）,README/CONTRACT-K、规格和最终证据整合，必要时协调非重叠接缝修改。各作者不要build index或ZIP；整合后PM统一生成，并冻结完整候选做作者与独立验证。

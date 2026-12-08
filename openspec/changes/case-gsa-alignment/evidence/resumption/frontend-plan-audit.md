# 前端与施工路线衔接评估

2026-12-08，只读评估。生产基线 `main 3c5fa0914a853d1fc698d1dbfb5150e127b9344c`；工作树只有既存 `?? attachments/`，未改产品、正式规格、数据库、运行服务或 Git 状态。本报告依据源码及已有结果，不是新一轮浏览器回归或产品 UI 验收。

## 结论

需要对齐活动 Spec、当前 UI 指针和后续施工依赖；不需要重新讨论已经确认的产品方案，也不需要推倒已有工程。新方案既有较大的页面／导航变化，也有真实领域合同变化：Task 可无 Case、Project 退役、节点／约定转 Case、Case 内 S、准确 G 关联及跨 Case 只读引用。这些不能当纯换皮处理。已交付的存储、可靠操作、Task、Brief、文件及 manual 协作基础应保留，再按新关系适配。

当前生产工程仍是旧 C/P/T 轻管理 UI；候选04及其继承的 CT／SG／LC 是已确认设计输入，不能将 Demo 的浏览器 Store、模拟读写或其设计验证说成生产能力。建议恢复时先做一次受影响合同与台账对齐，再走小型可运行纵向切片；下一项不直接续 I04D，也不先做完全部新页面再接数据。

## 生产前端实际范围

| 对象 | 源码事实 | 衔接判断 |
| --- | --- | --- |
| 路由和壳 | [ui-assets.ts:8](/workspace/OptraCall-Aurora/src/server/ui-assets.ts:8)仅提供 `/cases`、`/tasks` 及 C/P/T 详情深链；不提供根 `/` 邮箱入口。[app.tsx:37](/workspace/OptraCall-Aurora/src/client/app.tsx:37)是轻量 pathname/history 路由；[app.tsx:289](/workspace/OptraCall-Aurora/src/client/app.tsx:289)只有 Case／Task 导航可用，工作台、战略目标、知识、设置均禁用。 | 保留深链、返回、焦点及正常查询能力，重组邮箱壳和入口。不能把现有壳视为已对齐新基准。 |
| Case | [app.tsx:63](/workspace/OptraCall-Aurora/src/client/app.tsx:63)有目录搜索、排序、过滤、卡片／表格、关注；[app.tsx:150](/workspace/OptraCall-Aurora/src/client/app.tsx:150)有概览、任务、Project、决定反馈、历史。主目标仍是未关联占位，准确参考未开放。 | Case 列表与轻管理业务保留，入口改为从信箱可达；页面骨架按新确认候选重排，增加 Case-S、Goal 准确关系及承接能力。 |
| Project | [app.tsx:79](/workspace/OptraCall-Aurora/src/client/app.tsx:79)有全部项目目录；[app.tsx:156](/workspace/OptraCall-Aurora/src/client/app.tsx:156)有 Case 内新建／项目页签；[app.tsx:160](/workspace/OptraCall-Aurora/src/client/app.tsx:160)组合 Project 任务、节点、约定和过程。 | 活跃 Project 模块退役，不换名保留；旧事实、节点、约定、准确引用和历史需保全、映射到 Case／Task。 |
| Task 中心／详情 | [tasks.tsx:98](/workspace/OptraCall-Aurora/src/client/tasks.tsx:98)是真 API 读取及 receipt revision 合并；[tasks.tsx:114](/workspace/OptraCall-Aurora/src/client/tasks.tsx:114)让 Case／Project 读同一批 Task。详情有 Brief、manual 协作与过程；[tasks.tsx:91](/workspace/OptraCall-Aurora/src/client/tasks.tsx:91)明确交付／验收尚未开放。 | 同一 Task 的列表、表格／看板、过滤和业务操作可继续用；邮箱阅读区是新的同源呈现，深度详情仍可达。交付与验收不能由 Demo 卡片补成已实现。 |
| 真实领域 client | [management-api.ts:35](/workspace/OptraCall-Aurora/src/client/management-api.ts:35)、[task-api.ts:43](/workspace/OptraCall-Aurora/src/client/task-api.ts:43)、[brief-api.ts:25](/workspace/OptraCall-Aurora/src/client/brief-api.ts:25)、[collaboration-api.ts:34](/workspace/OptraCall-Aurora/src/client/collaboration-api.ts:34)、[content-api.ts:13](/workspace/OptraCall-Aurora/src/client/content-api.ts:13)已有真实请求、运行时合同校验、写回执、原操作查询与相应错误边界。 | 保留运输与可靠操作机制，适配新的 DTO／引用／可空父级，不能因新 UI 另建一套 fetch、状态权威或操作账本。 |
| 骨架 client／provider | [api.ts:27](/workspace/OptraCall-Aurora/src/client/api.ts:27)只定义 health／workspace 读取；[context.ts:14](/workspace/OptraCall-Aurora/src/client/context.ts:14)与 bootstrap 是显式 transport boundary。实际产品 app 直接使用领域 client。 | 这是可用底座，不是已经覆盖全业务的统一客户端；无需为接新壳先重写所有 client 或强行切 provider。 |
| 样式／设备控制 | [app.css:4](/workspace/OptraCall-Aurora/src/client/app.css:4)为固定宽左栏，[app.css:12](/workspace/OptraCall-Aurora/src/client/app.css:12)在760px转抽屉；[app.tsx:185](/workspace/OptraCall-Aurora/src/client/app.tsx:185)已有亮／暗／system 本机偏好。 | 颜色令牌、基础控件可取用；壳、间距、分栏、滚动和断点应按新基准重建。当前没有桌面可收图标栏、960px抽屉切换或星图原生全屏／Esc生命周期。 |

源码目录未见 Goal、Case-S、邮箱或星图的生产组件、合同／HTTP 路由及持久化服务。目标、策略、星图、信箱当前只能按“设计已确认、生产未接线”报告；知识资产、Pi、Semantica、云、市场亦不能从侧栏文字或 Demo 操作推导完成。

## 保留业务逻辑，重新组合页面

| 现有能力 | 可复用内容 | 必须随新关系调整的接缝 |
| --- | --- | --- |
| 通用 UI／阅读 | [ui.tsx:50](/workspace/OptraCall-Aurora/src/client/ui.tsx:50)的原生 dialog、焦点恢复和忙时取消边界；Panel／Empty／Icon；[markdown.tsx:25](/workspace/OptraCall-Aurora/src/client/markdown.tsx:25)的安全链接及 React token 渲染、表格滚动、标题目录。 | 新布局下的大小、抽屉、嵌套关闭、键盘焦点及主题可读性仍需实际验证；不能把旧 CSS 整包叠在新壳上。 |
| Brief | [brief-state.ts:22](/workspace/OptraCall-Aurora/src/client/brief-state.ts:22)保本地稿、Host稿、不可变保存版、冲突基准、取消／迟到资格；[brief-api.ts:34](/workspace/OptraCall-Aurora/src/client/brief-api.ts:34)按准确版本读回。 | 在信箱阅读／编辑区组合同一 controller 与版本 reader；`caseId` 非空假设、Project agreement ref、约定使用者查询改接 Case。保存、已交接、明确采用仍分别显示。 |
| manual 协作／文件 | [collaboration-state.ts:18](/workspace/OptraCall-Aurora/src/client/collaboration-state.ts:18)保单 Task 协作视图、准确 pending、取消／迟到和文件上传；[content-api.ts:8](/workspace/OptraCall-Aurora/src/client/content-api.ts:8)核真实 bytes/hash并按原操作续查。 | 新信箱往来卡片展示原 handoff／事实／请求，不能由当前 Brief 推断已发送新版；可无 Case 场景须走真实新准入，不能伪造父级或让外发旁路绕守门。 |
| 全局恢复 | [app.tsx:294](/workspace/OptraCall-Aurora/src/client/app.tsx:294)–300挂了 C/P、记录、Task、Brief、协作的全局待核入口；[brief-recovery.tsx:3](/workspace/OptraCall-Aurora/src/client/brief-recovery.tsx:3)、[collaboration-recovery.tsx:4](/workspace/OptraCall-Aurora/src/client/collaboration-recovery.tsx:4)扫描原操作。 | 新壳必须继续全局可达，不能只在当前阅读卡、当前分类或当前 Case 里显示；退役模块的 pending 不能删掉或当普通新请求重放，应先核原结果再按转换合同处理。 |
| Task表单／过程 | [task-forms.tsx:93](/workspace/OptraCall-Aurora/src/client/task-forms.tsx:93)统一 payload、pending 与原结果处理；[tasks.tsx:75](/workspace/OptraCall-Aurora/src/client/tasks.tsx:75)展示发生时 Case／Project 语境及准确 Brief／handoff回链。 | 当前创建仍提交必填 Case，组织只改 Project；需要真正支持独立 Task、首次主 Case关联、可选同 Case S、他 Case只读引用与历史保真。不能只去掉表单必填标记。 |

所谓“业务逻辑保留”是保留准确版本、文件、责任／actor、八状态、短事务／CAS、原操作、UNKNOWN、外部痕迹与历史这些已成立的治理；不是保留所有旧 C/P/T 类型不变。例：[root-contracts.ts:24](/workspace/OptraCall-Aurora/src/shared/root-contracts.ts:24)与35强制 Task `caseId:string`，事件在41也强制 Case；[task-contracts.ts:12](/workspace/OptraCall-Aurora/src/shared/task-contracts.ts:12)父 Case必有、22的组织输入只有`projectId`；[task-api.ts:9](/workspace/OptraCall-Aurora/src/client/task-api.ts:9)及19校验必有Case。Brief／collaboration client也据此校验。因此必须同步服务、shared types、客户端运行时校验、查询投影与恢复稿格式。

## Project 退役的具体前端边界

不能只把侧栏改成星图。至少包括：目录 `?type=projects`、Case 的 projects 页签、创建／编辑／结束／恢复 Project 表单、`/projects/:id` 可写详情、Task 的 Project筛选与组织、Project默认owner和新任务约定预填、准确约定 reader／brief-uses、过程回链及全局待核恢复入口。服务侧 [management-http.ts:43](/workspace/OptraCall-Aurora/src/server/management-http.ts:43)–49仍开放 Project／Project records／brief-uses，须和 UI 一并关闭活跃写路径。

[task-forms.tsx:60](/workspace/OptraCall-Aurora/src/client/task-forms.tsx:60)–82当前 owner与约定沿 Project／Case取得；新逻辑应沿已确认规则改为 Case→操作者、允许明确无Case且保用户清空；不能为独立 Task 填首个 Case或暗建“杂项Case”。Project节点／约定的生产服务仍以 `projectId` 为权威（[project-records.ts:8](/workspace/OptraCall-Aurora/src/server/project-records.ts:8)–15），所以它们是“机制复用＋重新绑定Case并转换现有Aurora记录”，不是删文件或改组件标题即可。

历史 Project 的只读定位、原准确引用与旧事件可以保原身份和退役说明；这不等于保留活跃Project模块。多 Project 的范围／owner／日期／约定汇入同一Case可能冲突，应形成逐记录映射与冲突清单，不能覆盖或要求用户手工重建每项。这里是现有 Aurora 数据的有界转换，不恢复旧 OptraCall JSON／旧 Task／会话指针迁移。

## 活动 Spec 与开发台账需同步的位置

1. 固定当前真正适用的输入链：候选04完整HTML／源码／文件摘要＋[Issue29明确确认](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/29#issuecomment-7518576544)，继承 AD01–08／CT01–24／SG01–16／LC01–07及未被覆盖的旧合同。候选文件内“仍待确认”是冻结历史文字，活动记录追加当前确认事实，勿改原字节。
2. 新增最小受影响增量合同：W/H默认信箱和导航；C/G准确关系与Case-S；T可空Case、首次关联、只读引用、自办完成的专用资格／纠错；节点／约定／成果承接；B/E准确引用和无Case准入；CPT类型、事件、持久化和服务边界。自办完成须补正式状态命令，不能把Demo交互变成任意`done`写权。
3. 更新活动文档指针和范围说明：[ui-baseline.md:5](/workspace/OptraCall-Aurora/docs/ui-baseline.md:5)仍说方案将调整，MU02／10仍保Project和独立战略目标；[reference-index.md:37](/workspace/OptraCall-Aurora/docs/reference-index.md:37)仍只指向原邮箱Demo；product-and-brand、development-plan、工程入口中的当前阶段亦需同源同步。保留冻结12组原Spec和历史结果原字节，仅用明确增量覆盖受影响处。
4. 以 [v0.1.0-coverage.json](/workspace/OptraCall-Aurora/docs/v0.1.0-coverage.json) 为可维护源调整工作包／归属／依赖，再生成 task-index，不能只手改生成Markdown。[task-index.md:3](/workspace/OptraCall-Aurora/docs/v0.1.0-task-index.md:3)已经说明生成关系。P40／S37逐项标明结构退役、治理继承、资料保全及承接；原542不做简单减法，新增CT／SG／LC也不直接加542。旧审核SHA／计数不改造成新版完成率。
5. 修正活动状态但保历史：执行计划 [第9行](/workspace/OptraCall-Aurora/docs/v0.1.0-execution-plan.md:9)明确 I04H 已交付，而同文13行仍“当前领取”，[task-index.md:21](/workspace/OptraCall-Aurora/docs/v0.1.0-task-index.md:21)仍 pending。同步最终交付证据、当前责任及后续适配工作，不重新实施 I04H 或抹去历史失败。

已确认产品关系无需重新审批。上述Spec工作是把新决定写成能实施、能测试、能追溯的合同；本轮仍只评估，不因提出顺序即解除产品实施、数据转换、I04D、设备或PR暂停。

## 建议的最小可运行切片

以下是建议的恢复路线，不是已建立的新排期。每包含适用真实UI、API、持久化、失败／重开、非作者实物复核和PR前产品截图门禁；不形成“后端全部做完→前端全部做完→统一接线”的大阶段。

| 次序／切片 | 最小交付与出口 | 真正前置与可并行项 |
| --- | --- | --- |
| 0 受影响Spec／台账收口 | 固定已确认04；建立旧条款→保留／覆盖／退役／承接；补模型／命令／引用／状态合同、迁移映射与验收；更新活动输入和下一切片。 | 这是恢复受影响实施的入口。无需重做Demo，也无需重写全部542条原文。 |
| 1 关系底座与已有功能改挂 | 在隔离副本验证现有Aurora schema／数据转换；无Case正式Task、可核首次关联主Case；Project退役与节点／约定转Case；现有Task→Brief→文件→manual handoff仍可真实保存重开，原ID／回执／历史／准确版本保全。配最小可用界面，不能只交后端空接缝。 | 类型／schema／command先形成稳定合同，UI可在不重叠文件下同步适配；不等整套Goal／知识。复杂冲突单列，未证明无损不直接切正式库。 |
| 2 新壳＋邮箱核心任务读写 | 首次信箱；收件／草稿／外发／全部／归档同一Task查询，分类／选择不暗写；Case总览可达；真实新建／编辑Task、Brief、准确往来与恢复入口嵌入新阅读区；桌面折叠／960抽屉、独立滚动／主题。 | 依赖切片1的实际合同。冻结输入阅读、DOM/CSS映射及壳基础组件可与1并行准备，首次可交付必须已有真数据读写；不以全站页面齐备为门槛。 |
| 3a Goal／Case-S 最小真关系 | 独立Goal及准确版，Case可选主G；Case内可选S；Task可选同Case S；跨Case只读引用及汇总去重；定义、实绩／判断与Task完成分开。覆盖创建、改关联、旧准确版、失败重开。 | 关系合同可与1并行设计；实际写／读依赖1。无需等已退役的独立战略或完整KLOCAL，不能保留旧`G depends_on S`。Goal观察／历史等未交付部分继续记后续责任。 |
| 3b 只读决策星图 | 读取3a真实对象／显式边；含独立G、孤立Task／无G/S Case；准确G版／不可读分态、图与等价列表；全局／邻域、过滤、打开原对象；全屏／Esc及迟到申请／路由清理。 | 依赖所展示关系已真实持久化；图形布局、键盘与全屏控件可先独立准备。星图无需Pi／Semantica，也不能为等图阻塞别的稳定业务切片。 |
| 4 I04D → I04A | 在新Task／Case准入与准确引用上完成交付接收保全，再完成验收／补充／纠错，信箱往来和Case成果读原delivery；自办完成事实另列。 | I04H保留，先适配并验证原manual链。I04D可在1／2合同稳定后与3并行，不必等全G48、整站UI或全星图完成；不能在旧Project／非空父Case合同上直接续写。 |
| 后续按实际依赖 | KLOCAL／KC1–4、准确REFS、WH搜索／提醒／指标保留位置、O本地设置逐步接真实消费者；再SEM、Pi统一接入／PIA、云／市场、完整备份恢复与整版收口。 | 各块按真实前置拆分：普通管理无模型／云门槛，知识不因新导航强制先建Task；更广的准确读取、权限和数据恢复在早期持续落实，完整包收口不代表到最后才考虑。 |

因此最合适的“下一项”是**受影响Spec与台账对齐＋确认第一条关系／数据转换纵向切片范围**，不是继续把原I04D领单推进，也不是重建工程。设计材料和已有代码已足以形成该具体实施包；尚需补的是生产合同与可验收映射。

旧依赖需重编的重点很明确：[task-index.md:24](/workspace/OptraCall-Aurora/docs/v0.1.0-task-index.md:24)把整个WH放在I04A之后，不能用于阻挡新邮箱壳；26–27把S放K之后再令G依赖S，已不适合Case-S／独立Goal；28的REFS仍依赖退役Project记录职责，需改成Case记录／新关系。KLOCAL在25行依赖I04D的部分可保为交付接收消费者前置，但本地手工资产能力宜拆出，不能让“知识无Task前置”成为纸面声明。OLOCAL的主题／设备布局偏好也可随壳先落，不必等WH完整搜索／提醒。

## 复用来源与权限边界继续有效

[reuse-baseline.md:15](/workspace/OptraCall-Aurora/docs/reuse-baseline.md:15)–21的精选复用规则和[provenance/README.md:14](/workspace/OptraCall-Aurora/provenance/README.md:14)–18的来源／访问限制仍适用。新候选HTML的Store／JSON／演示文件限制不是生产模型，旧App／嵌套JSON账本／专业执行链不迁。当前Aurora已经有更合适的单库／可靠操作／文件服务，优先复用现成实现。

可核已有迁入事实包括：[I03B reuse.md:3](/workspace/OptraCall-Aurora/openspec/changes/cpt-i03-brief-versions/reuse.md:3)–9的FE06精确来源、实际Markdown抽取与未迁入部分；[I06F reuse.md:12](/workspace/OptraCall-Aurora/openspec/changes/cpt-i06-shared-content/reuse.md:12)–18的BE10安全IO和现有root_operations复用；[I04H reuse.md:3](/workspace/OptraCall-Aurora/openspec/changes/cpt-i04h-manual-handoff/reuse.md:3)–5明确复用现有Aurora而不复制旧BE04 JSONStore。后续FE13/14等只是候选，要固定源提交／blob／hash、读完整依赖闭包、记录适配或不采用及新验证；报告中历史“可经GitHub读取”不是本次重证全部源可达。不可达记缺口，沿批准重建边界推进，不访问Mac取源码、凭据、会话或真实业务数据。

本次没有运行产品、测试、浏览器或CI，不声称新版UI一致、数据已转换、完整0.1.0已完成或设备已采用。所有上述生产工作保持待授权的正式实施阶段；本报告到此停写。

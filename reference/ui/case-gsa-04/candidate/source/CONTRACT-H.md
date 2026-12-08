> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# H v3 并行实现合同

先读 `openspec/changes/management-hub-home-h-v3/spec.md`。v1/v2禁止修改。各自只写分配文件，根负责集成构建；无fetch、真实模型/云、账号/依赖改动。不调用running summary。

## 分工

- root：home-model.js、app.js、base.js、global-state.js、build.py、文档与集成。
- demo_case_views：新增views-home.js / home.css，仅此两文件；注册D.views.home覆盖原home，注册home-*动作，旧Case/项目文件不动。
- execution_navigation_inventory：只改v3/w-inbox.js，导出共享筛选及首页同源接口；不另建提醒集合。
- strategy_goal_inventory：只写本change/evidence/verify-h.mjs等作者验证文件，不写实现；按spec从UI验证并准备布局脚本。
- product_boundary_review：非作者，读需求，候选完成后独立验证，只写evidence/independent。

## root home-model.js 公共对象

`D.homeSnapshot()`返回：

```
{ now: ISO, localUpdatedAt: ISO|null,
 stats:{cases:[Case], ready:[Task], collaborating:[Task], mine:[InboxItem]},
 pending:[InboxItem], allMine:[InboxItem], hiddenCount:number, snoozedCount:number,
 cases:[Case], filteredCases:[Case], caseFilter:'unfinished'|'active'|'observing',
 recommendation: null|{item:Case,reason:string,keyItem:InboxItem|null,done:number,total:number,goal:null|{readable:boolean,title,version,period,source,current,target,unit,note}},
 recommendationHidden:number, activities:[Activity], remote:{lastRefresh:null|ISO,offline:boolean,error:null|string},
 localError:boolean, isNew:boolean }
```

Case排序已在model完成。`filteredCases`全量，UI截前5。推荐隐藏及折叠存`D.state.personal.home={collapsed:false,hiddenUntil:{}}`；UI用`D.homeHideRecommendation(id) / D.homeRestoreRecommendations()`和home-recommend-collapse动作。可追加小字段但先告知root。

Activity=`{id,at:ISO,actor:string,source:'local'|'remote',text,title,route,view?:{},detail?:{kind,id,version,deliveryId}}`，全量model倒序，UI截5。`D.openHomeActivity(id)`定位准确对象/版本（root实现）。

`D.homeGoal(case)`给只读版本一致摘要。`D.homePrepareTask(caseId?)`复用共用new-task弹窗，可预填草稿但不提交（root实现）。

UI actions须精确覆盖旧筛选：
- allCase metric：`D.go('cases',{view:{caseIndex:'cases',caseFilter:'unfinished',caseQuery:'',caseView:'list'}})`；root让旧Case目录支持unfinished。
- ready/collab metric：`D.go('tasks',{view:{taskCenterTab:'all',taskFilter:'ready'|'collaborating',taskSearch:''}})`；root使任务目录支持collaborating。
- mine：`D.openHomeInbox()`；明确mine/alltypes/active/urgency，不恢复旧hidden/type筛选。
- Case列表全部：同allCase但caseFilter按homeCaseFilter（unfinished|active|observing），查询清空。

## inbox作者需导出（共用既有规则）

- `D.inboxVisibleItems({scope='mine',view='active',type='all',sort='urgency'}={})`：既有selectedItems改为可传参数；内部selectedItems基于当前D.ui调用该函数。
- `D.openHomeInbox()`：设置mine/all/active/urgency后调用notifications动作。
- `D.inboxTypeLabel(type)`、`D.inboxPrimaryLabel(item)`供首页copy。
- `D.inboxHomeRow(item)`返回紧凑可操作行，使用既有inbox-source/read/later/hide动作；包含来源对象、所属Case、紧急、原因及下一步。不要再封装业务处理。home CSS归UI作者，行类统一hh-inbox-*。可以返回HTML由UI直接map。
- 共享筛选需排除明确workspaceId不属于当前空间的业务源；数据legacy无workspaceId仍属于当前唯一空间。关联Case不在空间时也不混入。

## app助手root接口

`D.homeAssistantReply(prompt)`由model返回`{text,objectRefs:[{label,route,id,type,version?}],homeActions:[{label,caseId?}]}`，app仅在home-management模式使用；展示来源按钮`home-object-ref`准确定位。管理建议不改业务；准备草稿入口复用new-task并暂存，保存仍需表单提交。help模式和现有任务辅助不受影响。

## 空态与演示场景

home无Case不等于无待办；本地错误时不能显示零指标/全部处理完毕。root提供`D.actions['home-retry-local']`，原型设置中提供真实可操作合成场景（有明确演示提示），不修改W业务逻辑。首页只渲染localError提示及重试，保留其他可读内容。

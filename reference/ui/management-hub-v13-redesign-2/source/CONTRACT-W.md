> v13继承说明：下文保留该领域先前合同的原语境。O44仅补设置、连接与本地数据接缝；当前职责及演示边界另见[CONTRACT-O](CONTRACT-O.md)，不由旧日期/计数推定O仍待确认或生产已接通。

> **v12继承说明**：本文件保留原轮确认合同正文；业务要求继续继承，K80明确调整处按[CONTRACT-K](CONTRACT-K.md)与K80规格执行。正文中的旧Demo版本、存储键、累计数量、文件数及“本轮只改”等范围语态描述其原确认轮次，不代表当前v12装包身份；当前交付身份见[README](README.md)和本轮交付清单。各领域记录自身schema不因此重编号。

# v2 全局模块协作合同

只写各自分配文件，v1 不动。v2 是离线模拟，禁止 fetch、真实SDK/模型/云外呼。

## 公共状态与 API

`window.Demo`（D）延续 v1 helper。新增状态由根 `global-state.js` 保证：

- `D.state.workspace={id:'workspace-local',name:'澄川零售'}`
- `D.state.profile={id:'local-user',name:'林悦',cloudAccount:null}`，仅本地演示资料。
- `D.state.personal={ownerId:'local-user',pinnedCaseIds:['c01','c02','c03'],navigation:{lastRoute:'home',byRoute:{},history:[]},drafts:{},inboxMeta:{},remoteInbox:{items:[],lastRefresh:null},guide:{dismissed:false}}`
- `D.devicePrefs={themeMode:'system'}` 独立保存；`D.effectiveTheme()` 返回light/dark；`D.ensureGlobalState()`在重置后可补默认。
- `D.ui` 仍为临时状态，可增加自有前缀字段。`D.go(route,{view:{managementTab:'goals',...},after:()=>...})`支持导航后精确打开详情；原单参数调用继续有效。
- `D.openModal`/`D.showDetail`/`D.openAssistant`/`D.commit`/`D.save`/`D.toast`/`D.error`在根app执行时定义，模块注册时不要直接调用；动作触发后可调用。
- `D.render()`会重绘并应用通用草稿恢复、焦点、主题、位置记忆；所有模块仍用data-action/data-form委托。

## 文件职责

- 根：base.js、global-state.js、app.js、demo.css、build.py及文档，负责空间/身份/关注/主题/草稿/导航。
- 搜索：w-search.js、w-search.css，提供 `D.searchMarkup()`（完整search-backdrop，使用原global-search-input或自有委托）、注册open-search/close-search及筛选/打开动作。全局root在overlay调用，不复制总document click/submit。可用D.actions现有asset-open/asset-cloud-read/management-*-history作精确版本readonly入口；旧知识辅助不保证所有版本但revisions/cloudReleases可直接读。
- 待处理：w-inbox.js、w-inbox.css，提供 `D.inboxItems()`/`D.inboxUnreadCount()`（安全可同步读取）、`D.inboxMarkup()`（完整detail-backdrop或自有dialog）；注册notifications打开入口及筛选/已读/稍后/隐藏/恢复/刷新动作。元数据写personal，不写原业务状态。远端提醒只从手动刷新后的snapshot显示，不能接收正文或改变Task。
- 帮助：w-help.js、w-help.css，注册D.views.help()，提供 `D.onboardingBanner()`、`D.contextHelpButton(route)`、`D.helpReply(prompt,contextRoute)`返回 `{text,citations:[{id,title,version}]}`；注册demo-help为帮助中心、help-*动作。调用助手 `D.openAssistant(prompt,null,{mode:'help',contextRoute,guideId})`；根优先处理帮助模式且渲染citations为help-open-guide按钮。指南有稳定id和version，独立原型说明与重置。首次banner非阻塞，开始后可跳过/重看。

## 通用约束

原五入口保持。新help为辅助路由，不加业务一级入口。产品copy简洁中文。dark/light CSS沿现有变量。modal body只字段，根生成form/footer；showDetail支持可点击动作。可增加helper但向root报告。每项当前可操作行为要真实，不能只toast假完成。

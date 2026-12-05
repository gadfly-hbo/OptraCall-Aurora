# 原型协作合同

全部为模拟交互；不调用网络、真实模型、GitHub 或云服务。各模块为 `(function(D){ ... })(window.Demo);`，经典脚本支持 file://。

`base.js` 提供 `D.state`（可持久化）、`D.ui`（临时状态）、`D.views`、`D.actions`、`D.forms`、`D.h(text)`、`D.icon(name,size=18)`、`D.badge(status)`、`D.avatar(name)`、`D.taskRow(task)`、`D.go(route)`、`D.commit(message)`、`D.toast(message)`、`D.openModal({title,description,form,body,submitLabel,wide})`、`D.closeModal()`、`D.error(message)`、`D.showDetail(title,body)`、`D.openAssistant(prompt,taskId)`、`D.activity(text)`。

路由：home/cases/case/c01/project/p01/tasks/task/t01/management/knowledge/settings。`D.views.home()`、`.cases()`、`.case(id)`、`.project(id)`、`.tasks()`、`.task(id)`、`.management()`、`.knowledge()`、`.settings()` 返回 HTML 字符串。

统一委托：`data-go="task/t01"` 导航；`data-action="foo" data-id="t01"` 触发 `D.actions.foo(element,event)`；表单 `data-form="foo"` 触发 `D.forms.foo(new FormData(form),form,event)`。页面文字输入可在本模块挂委托 input/change；普通筛选用按钮 data-action。打开 modal 时 root 生成 `<form data-form=...>` 与 footer。字段用 label/for，必须 HTML 转义，禁止重复ID。

通用样式：page-heading/eyebrow/page-title/page-description/page-actions/btn/btn-primary/btn-secondary/btn-quiet/btn-danger/btn-small/icon-btn/card/card-header/card-title/card-body/section-title/muted/small/stack/row/between/gap/grid-2/grid-3/grid-4/badge/badge-purple/badge-green/badge-amber/badge-blue/badge-gray/avatar/empty-state/tabs/tab/active/toolbar/search-field/filter-chip/table-wrap/data-table/task-title/field/form-grid/form-hint/list-row/divider/callout/callout-purple/callout-amber/breadcrumb/progress-bar/timeline。允许模块各自专用CSS，不改其他模块文件。

数据形状见 base.js。各 author 仅写分配的文件。公共数据新增需求先消息通知 root。

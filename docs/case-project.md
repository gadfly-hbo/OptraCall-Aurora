# Case／Project 纵向切片

以下保留既有切片的实际行为／历史说明，不能作为新建活跃Project的目标合同。当前main已交付I03T／I03B／I06F／I04H；新关系与承接责任见[CA正式增量](../openspec/changes/case-gsa-alignment/spec.md)和[总计划](v0.1.0-execution-plan.md)。新模型／04产品对齐尚待后续实施；以下旧入口和设备情况不因规格同步改变。

I02-A提供真实Case/Project轻管理：目录/搜索/筛选/列表卡片，创建/编辑，Case推进与观察，明确结束/带原因重开，逐轮依据和同源历史。实施及交付状态见[工单8](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/8)与[任务结果](../openspec/changes/cpt-i02-case-project/result.md)。I02-B在任务分支接入决定／反馈／当前摘要，交付门禁状态见[工单11](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/11)与[本包结果](../openspec/changes/cpt-i02b-case-records/result.md)。这些切片不是完整I02或manual任务闭环。

使用项目Node包装器先`npm run build`，再`npm start`；实际命令为`bash scripts/run-with-node.sh npm run build`和`bash scripts/run-with-node.sh npm start`。默认产品入口 **http://127.0.0.1:4319/cases**；根路径`/`仍404，未来工作台尚未提供。生产JS/CSS/HTML均在dist/client，Host仅服务固定产品路由和三份白名单资产。`npm run dev`只监听Host源码；修改前端后需重新build。

正式数据仍在独立Aurora数据根，I02-C候选schema5自动事务升级已核验的Aurora v1/v2/v3/v4，保workspace/根/旧事件及操作；不读取旧OptraCall。Case与Project关闭/恢复各自独立，不自动取消Task或外部执行。关闭父Case后项目新工作受阻，既有名称纠错需原因；正式对象无删除接口。

名称为普通创建唯一业务必填，Project另需明确Case。owner省略按当前父级/操作者预填，明确清空保null；手工姓名不变成身份授权。保存冲突保输入，只提交用户实际修改字段，需看当前保存内容后明确选新基准。响应丢失先核原operation；只有同载荷的本地幂等command可原键重试。待保存请求/输入不能在未明时丢弃或换键制造重复操作。

本设备外观、目录视图、关注和未提交稿保存在浏览器本地；它们不改变业务revision/权限或云授权，也不导入旧产品偏好。默认亮色，保亮/暗/跟随系统选择。浏览器存储不可用时明确报错并保当前输入，不伪称草稿或偏好持久成功。

普通表单草稿绑定对象、准确修订和适用推进轮次，旧轮输入不会自动进入新轮。结果未明的原操作另行保全，跨轮次仍可先核对原结果；若明确未提交，旧稿保留，不能改用新轮修订重提旧轮动作。名称相近或同名只提醒核对，不阻止合法创建。

工作空间会显示待核保存入口，即使结束/重开后当前按钮已改变，或新建项目的父Case后来结束，仍能直接打开原待核动作。状态切换待核入口在页面导航后保留。读取与打开不自动重放写入；核对后按原operation回读或以完全相同输入重试本地幂等命令。

I02-B使用同一Case command、短事务、CAS及持久操作回执，记录独立ID/编号/推进轮和不可变版本。决定的更正/替代/撤回保留原文和准确关系，不使其他议题失效；反馈默认追加，可明确保存并设为摘要，更正/不再采用不会追改旧引用。当前摘要固定指定反馈ID/版，并保留每次更替和准确reader；来源有新版或不再采用时提示核对。Host记录人/时间与事实人员/时间分开，closed可补录事实/留痕纠错，新的经营决定须重开。普通草稿、双方冲突内容和UNKNOWN原请求分别保全，读取/导航不自动重放。

I02-C在[工单13](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/13)任务分支接通人工节点稳定身份/不可变版本、共用约定/模板草稿及准确历史、所属Case准确摘要/局部重试与失败保全；工程和UI门禁仍见[本单任务](../openspec/changes/cpt-i02c-project-records/tasks.md)，不把实现或本地测试当已交付。准确目标/外部交付/知识参考、Task约定消费与新版提醒留后续；Task/Brief/外发/交付验收、W/H/统一助手/战略目标/知识页面与SDK/云/市场未接。相应UI不可用；不可核的提醒/已接收成果显示暂不可得，不拿演示数据或0代替。冻结v13/原型mock没有进入正式SQLite。

`npm run check`含类型、边界、服务/存储/客户端测试、构建与隔离smoke。`npm run test:browser`在build后运行真实Chromium；云端默认采用已安装/usr/bin/chromium，可通过`AURORA_BROWSER_EXECUTABLE`指定现有测试浏览器。CI在Node26矩阵核验runner已有Google Chrome并执行真实生产bundle浏览器路径，输出实际版本；Node25矩阵仍跑完整核心check及audit。两台Mac未被本轮访问或自动采用。

尚无I06一致备份/恢复或自动侧文件恢复；旧代码不能回读schema5，源码回退不回滚新业务数据。升级失败或待恢复侧文件保全拒绝，不删库、不用旧快照覆盖、不盲重放。工程交付、用户截图确认与设备采用仍分别记录。

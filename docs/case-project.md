# Case／Project 首个纵向切片

I02-A提供真实Case/Project轻管理：目录/搜索/筛选/列表卡片，创建/编辑，Case推进与观察，明确结束/带原因重开，逐轮依据和同源历史。实施及交付状态见[工单8](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/8)与[任务结果](../openspec/changes/cpt-i02-case-project/result.md)。这不是完整I02或manual任务闭环。

使用项目Node包装器先`npm run build`，再`npm start`；实际命令为`bash scripts/run-with-node.sh npm run build`和`bash scripts/run-with-node.sh npm start`。默认产品入口 **http://127.0.0.1:4319/cases**；根路径`/`仍404，未来工作台尚未提供。生产JS/CSS/HTML均在dist/client，Host仅服务固定产品路由和三份白名单资产。`npm run dev`只监听Host源码；修改前端后需重新build。

正式数据仍在独立Aurora数据根，schema3自动事务升级已核验的Aurora v1/v2，保workspace/根/旧事件及操作；不读取旧OptraCall。Case与Project关闭/恢复各自独立，不自动取消Task或外部执行。关闭父Case后项目新工作受阻，既有名称纠错需原因；正式对象无删除接口。

名称为普通创建唯一业务必填，Project另需明确Case。owner省略按当前父级/操作者预填，明确清空保null；手工姓名不变成身份授权。保存冲突保输入，只提交用户实际修改字段，需看当前保存内容后明确选新基准。响应丢失先核原operation；只有同载荷的本地幂等command可原键重试。待保存请求/输入不能在未明时丢弃或换键制造重复操作。

本设备外观、目录视图、关注和未提交稿保存在浏览器本地；它们不改变业务revision/权限或云授权，也不导入旧产品偏好。默认亮色，保亮/暗/跟随系统选择。浏览器存储不可用时明确报错并保当前输入，不伪称草稿或偏好持久成功。

普通表单草稿绑定对象、准确修订和适用推进轮次，旧轮输入不会自动进入新轮。结果未明的原操作另行保全，跨轮次仍可先核对原结果；若明确未提交，旧稿保留，不能改用新轮修订重提旧轮动作。名称相近或同名只提醒核对，不阻止合法创建。

工作空间会显示待核保存入口，即使结束/重开后当前按钮已改变，或新建项目的父Case后来结束，仍能直接打开原待核动作。状态切换待核入口在页面导航后保留。读取与打开不自动重放写入；核对后按原operation回读或以完全相同输入重试本地幂等命令。

决定/反馈/结果摘要、准确目标参考、项目节点/约定留I02后续；Task/Brief/外发/交付验收、W/H/统一助手/战略目标/知识页面与SDK/云/市场未接。相应UI不可用；不可核的提醒/已接收成果显示暂不可得，不拿演示数据或0代替。冻结v13/原型mock没有进入正式SQLite。

`npm run check`含类型、边界、服务/存储/客户端测试、构建与隔离smoke。`npm run test:browser`在build后运行真实Chromium；云端默认采用已安装/usr/bin/chromium，可通过`AURORA_BROWSER_EXECUTABLE`指定现有测试浏览器。CI在Node26矩阵核验runner已有Google Chrome并执行真实生产bundle浏览器路径，输出实际版本；Node25矩阵仍跑完整核心check及audit。两台Mac未被本轮访问或自动采用。

尚无I06一致备份/恢复或自动侧文件恢复；旧代码不能回读schema3，源码回退不回滚新业务数据。升级失败或待恢复侧文件保全拒绝，不删库、不用旧快照覆盖、不盲重放。工程交付、用户截图确认与设备采用仍分别记录。

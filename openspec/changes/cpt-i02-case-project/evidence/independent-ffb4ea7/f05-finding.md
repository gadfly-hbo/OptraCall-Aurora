# F05 / P2 生命周期提交后丢回执刷新缺少原操作恢复入口

受验候选ffb4ea7c845141bb3240171bc3aced4a8793f2f1。CP07与产品说明要求“网络结果未明保原请求，刷新后先核原操作”。

独立真实production浏览器：创建合成Case，打开结束，填写原因；route.fetch使真实结束事务提交，再abort丢回执。表单进入UNKNOWN并提供核原结果按钮；此时刷新页面，Case已closed，原结束入口消失，只剩重新推进/名称纠错。没有核原操作按钮（count0），localStorage case.close...pending仍保原operation。观察到的closed正文与历史只说明当前状态，不等于已经核了该准确operation回执；旧pending仍未解。

这会让操作者不能直接完成原请求核对；类似reopen已commit后active/编辑已commit后父关闭转名称纠错，也会切换原mode入口。不能要求用户额外做一次真实结束/重开再取回旧待核稿。

实物：close-committed-unknown-after-refresh.png；lifecycle-unknown.json含当前DOM/按钮数/本地原操作，lifecycle-unknown.mjs与log为复现。结论FAIL；此前F01–04独立37项修复复验全部PASS，不抹去此项。

修复需在当前对象公开原待核动作恢复入口，仍按原mode/原operation/原载荷核对，不因对象当前状态换键或重造操作；GET不得自动引发写入。

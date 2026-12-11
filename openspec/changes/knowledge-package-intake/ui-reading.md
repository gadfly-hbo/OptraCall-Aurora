# KC3 编码前真实浏览器阅读及生产映射

实施者root本人使用项目Playwright驱动真实Chromium（非DOM模拟）读冻结04，然后阅读现有生产f85df3ce5dd588680d8bb13c321f0e17be39b027。冻结文件SHA256 d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2，未改原型；临时HTTP只读8769。实际点知识资产→接收知识→来源、原件与确认依据，选择合成MD再ZIP、查看主次操作、折叠、Tab/Esc、1440×1000及390×844；原图均本人查看。冻结保存只在原型浏览器内，200KB提示与虚构数据不移植为生产规则，ZIP只作原件不当作正文。

当前生产使用隔离合成workspace、真实构建Host/API，MD原件真实保存→正文载入→确认v1→刷新重开准确版，另读暗色/390窄屏/Esc。构建dist/build.json：f85完整SHA、dirty=true（只新增本包文档/既有附件），Host 55e5233f0e24296edc103ff18af949a3e7c23e173cf22271dc8fa9a696b11848，app.js 8033ab226e198369311d102c4fe5f4c99258d0a857ede8d56470c967bc81741d，app.css 8ec93144fa54aa81be90c4f3c1867eb5e17f406561f9dccb9b2b93e07603ad8f。此为编码前旧产品实读，不能当新候选截图验收。

|基准/要求|实读骨架、差异|本包生产映射|
|---|---|---|
|知识资产页|左240侧栏、蓝色主操作、介绍卡、真实目录与筛选；不新增主导航|沿knowledge.tsx/knowledge.css现有页，在接收流提供规范包材料入口与实际材料历史；普通正文接收继续独立|
|接收弹窗|冻结section.modal.wide；生产原生dialog.dialog-wide 740宽，标题/说明固定，正文内部滚动，取消/蓝色提交固定底部|复用ui.tsx Dialog与主题令牌，规范包预检/保存材料在同层级；所需信息按需展开，不要求用户填机器ID|
|来源与原件|details折叠；选择已有来源是准备稿；MD正文与ZIP原件区别清楚|本包ZIP/目录/准确E文件选择由真实接口接线；普通KnowledgeForm原件通道保持，不把材料保存说成正式确认|
|准确阅读|右侧650宽抽屉、身份/范围/原件/语义分区；生产真实v1刷新后原正文保持|包材料reader展示实际manifest/条目校验/原件下载/接收人时刻与真实来源；未正式接收知识/未启语义清楚显示|
|窄屏/主题/键盘|390弹窗366宽、两底部按钮可达、内滚动；暗色同语义；Tab焦点与Esc关闭|现有Dialog焦点、Esc及局部样式，保存中断保原操作，重开核对结果；适用390/1024/1440及亮暗system实测|

原始脚本/DOM/CSS/截图在工作区外`/workspace/artifacts/kc3-preparation/ui-reading/`，交付时归档必要公开合成输入、JSON和已查看原图及摘要到本包evidence，不能只留临时路径。首次生产阅读脚本用显式[role=dialog]定位原生dialog超时；已保留失败，改getByRole后完整成功，未改产品/测试。并行Chrome时构建Cannot fork也保留；Chrome结束后直接Node构建成功。两者不冒称产品故障或TDD RED。

上述编码前已查看的公开合成冻结/当前生产原图及DOM/CSS/实际构建身份，现持久归档于[evidence/ui-before-coding/sha256.json](evidence/ui-before-coding/sha256.json)。本包真实新UI仍须候选实物截图与独立逐项复核，旧生产阅读不顶替。

## 当前修复候选实物与独立复验

产品fef9c7b2505614b096552cdd935a64e6d72ad157的[6图/构建/DOM/实际操作](evidence/product-fef9c7b/capture.json)均由root本人亲看，聊天已展示明确候选的双头冲突阻断与材料保存；原39ff正常模式图及脚本仍保留。客户端JS/CSS逐字同hash，740居中Dialog/650右抽屉/366暗窄屏与原已确认骨架保持，实际数据/未连接/知识0如实呈现。未注入样式或替换产品，未将Demo截图冒产品。

实际保存10项材料→刷新准确operation→原ZIP15338bytes/SHA相等→仅自有合成原件缺失错误/0假下载→独立双头冲突ZIP正文blocked；正式知识前后0，knowledge/semantics not_requested。初次第6捕获漏“正文：”前缀定位超时已保原log/failed，改li定位后完整成功，未改产品或超时。

当前完整886已由独立非作者真实操作冻结/产品13状态、32相关核心/9原反例ZIP/11原浏览器路径并逐图亲看作者6图及独立13图，见[完整矩阵](evidence/cold-review-8865702/report.md)。本地single-process等公开限线程仅作受限Cloud应用行为/截图证据，保proxy/@font-face local警告，不认证进程隔离/代理/字体实现；正常远端886两Node358/Node26原配置181另有真实原logs，限制不隐去。原4d REQUEST_CHANGES/未明失败不追改，详见result及原报告。

沿连续阶段3/4授权不逐包等待，不称用户单包验收。当前末批纯静态归档/收敛，不改冻结、spec/要求、产品/构建/配置/输入或图；PR前展示已实际完成，仍须末静态沿用及最终GitCI。

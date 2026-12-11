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

## 固定候选实物（作者已亲看并实际展示）

产品源完整SHA `39ff7604e8c7be39b82c1855f0f2763545088bc1`，编码/验收输入均已提交，唯一未跟踪attachments保留，构建dirty=true来自该保护上传目录，并非漏交产品源码。实际构建及运行身份、Node26/Chromium156、Host/client摘要、Asia/Shanghai时间、真实操作与5张原图见[evidence/product-39ff760/capture.json](evidence/product-39ff760/capture.json)，全部公开合成材料。root亲看全部5图；聊天已展示预检、保存与原件缺失故障状态，不索取逐候选确认，也不称用户单独验收。第一次故障图因自动滚到下载链接看不见顶部错误，保留原捕获于工作区外，现重新实际操作并滚到真实alert后截图，未注入样式或改产品。窄屏图显示实际部分材料受阻与可达底部操作，详细原因另由浏览器路径实操覆盖。

截图实际保存10项材料→刷新原operation→下载运输原包15338bytes/SHA一致；随后仅自有合成workspace删原件，真实错误保原receipt且没有错误JSON假下载。正式知识前后均0，knowledge/semantics均not_requested；当前未连接语义/云的准确提示保持。原始DB不发布。初次展示错误地写了不存在的图片目录，已即时更正并实际展示正确PNG，不将断链计为截图展示。

后续静态证据提交只补本记录/原图/摘要/任务与矩阵，不改运行源、构建、配置、输入或验收要求；保留产品39ff760与最终完整HEAD映射，最终真实CI仍须覆盖完整HEAD。完整冷非作者、实际head/PR/mainCI与合并回执尚待，KC3仍在研。

## 修复候选及可复算实物（未最终交付）

完整产品候选fef9c7b2505614b096552cdd935a64e6d72ad157：本地WIP7c3d3be完整提交后，正常合入API000f910，无冲突、无reset/clean/历史改写。首次误用不存在的origin任务跟踪ref，Git安全拒绝且未改工作树，随后按fetch取得的明确000f完整SHA正常merge。运行源/测试与API000f完全相同，增加的均冷报告/静态证据；真实客户端app.js da2ff13bc10ced1796fcc70532f08a394bb13aec1c7f46165d2759ec6d4a0284、CSS26e8b8bf7d3e9a718015b7f16c3ff7128cd59f378a7a8a038cdd15c7a4838532，与先前39ff截图完全一致。

API000f实际head CI48791532203两job150005588439/150005587566成功，各358核心/Node26原正常配置181browser，最终0fail/cancel/skip、类型/边界/build/smoke/audit0。完整原始日志见evidence/fix-01/head-000f910-node*.log。后续完整静态HEAD/PR/mainCI仍须分别实跑。

本地正常多进程低线程模式：旧AC07单条在V8/raster进一步公开限线程下PASS（3662ms）；KM/新包序列仍有明确pthread_create EAGAIN。作者只核对并SIGINT自建reaper1417089，原raw/中断保留，不追溯替所有历史UNKNOWN定因。为补本地真实路径，增加**仅本地**公开Chromium single-process/no-zygote/num-raster-threads=1/js-flags=single-threaded：原断言/原超时/实际Host/UI/network/存储/保存均不变，11/11（新8+旧AC07+两个KM跨窗口）PASS，47333ms，0fail/cancel/skip。此配置有V8 proxy resolver及@font-face local支持警告；仅用于受限Cloud辅助行为/截图，不证明多进程隔离/代理/字体实现或冒充生产浏览器配置。原正常远端181是相应独立证据。未patch vendor/Pi/Semantica，未替换fetch或产品结果，不修改CI。所有模式的限制与结果分别保留，冷非作者须自行核定适用性。

root本人重新实际保存三条合成包的10项材料→刷新原operation→下载15338bytes准确SHA→仅删除自有合成原件→真实错误保持历史回执，再上传独立双头冲突ZIP，实际正文blocked。正式知识前后0，knowledge/semantics not_requested、无pageerror。6原图/DOM几何/Host/client源码构建/Asia/Shanghai时间/实际actor与request身份在evidence/product-fef9c7b/capture.json。root逐张亲看并在chat展示明确fef候选的冲突阻断与保存记录，无逐包等待/无用户单验收声明。普通与窄屏视觉与旧正常图亲自对照，沿同740Dialog/650抽屉/366窄屏、蓝色和品牌/主题骨架；未注入CSS。初次第6截图exact文字定位漏“正文：”前缀超时，为捕获脚本定位错误，日志/capture-failed保留，改实际li定位后全流程成功，未改产品或超时。

当前所有作者测试/截图自建session已返回正常结束或明确中断，源只剩保护attachments未跟踪。下一完整静态候选将交原冷非作者独立复核P2、全部受影响/未完UI闭包与最终静态差异；原REQUEST_CHANGES/FAIL/UNKNOWN保留，不把本地不同模式或远端CI总PASS代完整非作者矩阵。之后才PR/实际head PR mainCI/squash/精确回执，KC3仍在研。

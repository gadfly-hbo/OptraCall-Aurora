# I02-A 独立非作者复核 · 原候选

复核者：独立Agent /root/i02_independent_review；未参与实现、未改源码/测试/规格/构建/依赖/Git。2026-12-05。所有输出在 /workspace/scratch/aurora-i02-independent。结论：原候选不通过，F01/F02/F03见 findings-original.md；其他已核功能与安全未发现阻断项。后续修复须按新完整候选复验，不覆盖此原始结论。

## 身份与范围

受验完整候选42957e269c79846af0251ce5b84f7df064245959，相对main e4bf57f0c5b43a22edef2f93e1a5f64598cd4b46共71文件；开始时HEAD精确匹配且git status --short为空。逐文件SHA256见candidate-manifest.json，固定源码副本frozen-source/src供独立存储探针。原dist/build.json clean，production host health.runtime.commit精确匹配；主产物SHA256：Host cc92ad754eee770569661e7318180f138f8a0335efdb4fcf2aef1241e88c9c4a，app.js c78d60f23f76c3412c3ae4e7a0aeb5534260fbbc863ecbf39c44587725580d97，app.css a345337544ca0e32755066ad7598cba9ae0f8396baf8341a4b06247fe0bd8383。

先阅读AGENTS、engineering-workflow完整规范及冻结/独立/截图条款、CP01–09、C46、P40、CPT38、品牌AV01–08和相关骨架/产品边界，再阅读实现和作者测试。冻结v13只读HTTP 127.0.0.1:3013，实际产品先原dist、再相同hash的scratch/frozen-runtime/dist production副本，独立合成SQLite data根，127.0.0.1:37885。Node26.14.0；Chromium156.0.8078.79；Playwright项目精确1.57.0；Asia/Shanghai截图时区，业务时间ISO UTC。未使用凭据/真实业务/模型/SDK/云/外部服务，未操作Mac，无GitHub写入。

浏览器插件控制入口未提供，父任务已记录CUA连接gaas-browser sandbox失败；已读browser:control-browser与cloud-desktop技能，后者明确允许项目测试/真实headless浏览器。独立用真实Chromium渲染、点击、输入、提交、刷新，逐张实际查看截图，未注入产品样式、未把Demo当实际产品。

## CP逐项矩阵

| 基准/条目 | 独立预期 | 实际入口/代码 | 实跑与截图证据 | 差异/结论 |
|---|---|---|---|---|
| CP01 / C01–04,C06,C10,C17,P01,P03,P10 | 当前空间两目录；默认未结束/列表/最近业务变化；各自记忆筛选搜索视图；五Case页签、单页Project主次；失败保内容 | app.tsx Directory/DetailPage/App；management-http目录详情 | edge.mjs 9断言含默认/独立记忆/筛选空态；continue.mjs含failed refresh；product/case/project-{1440,1024,390}-{light,dark}.png；filtered-empty/failed-refresh/not-found | 数据/范围/导航PASS；卡片及Project列表缺字段F01 FAIL |
| CP02 / C05,P02,DM01–03 | 仅名称必填、Project从Case创建；默认/明确空owner；重复请求幂等、同名可创建且提示；回执/重开保稳定ID | forms.tsx payload/submit；root-commands create/parents/operation | product.mjs创建真实C/P；api-check33断言；Host SIGTERM后同数据根重开continue首断言；storage-probe；new-case/new-project截图 | 保存/ID/owner/日期/同名允许PASS；缺不阻断同名提示F03 FAIL |
| CP03 / C07,P03,DM10,SB06–08 | typed command、Host actor/space、revision、重要前后值同事务；no-op无事件；冲突保输入明确比对重试 | update/baseline/qualifyEdit/cpEvent；forms.tsx changed/revision/conflict | api-check no-op/foreign/actor；product/conflict截图与product.mjs真实双窗口；实际第二窗口背景未被覆盖 | PASS；仅修改用户改过字段；未接Task/Brief不追改 |
| CP04 / C03,C14,P09,DM18 | active/observing留痕；完成/终止＋原因/actor/time/round；未完快照；重开新轮；不级联 | lifecycle/setCaseStatus/root_closures/root_reopens | continue.mjs 结束/父关闭收尾/重开/同eventId；storage-probe双Task直属/项目不级联+快照2/1；close-case、case-history、project-history图 | PASS；真实理由与各轮保留，Case恢复不自动恢复Project |
| CP05 / C14/P09/SB10 | 父级资格事务重核；关闭父级挡新工作而允许名称纠错与既有结束；主Case固定、无删除/归档/PATCH | parents/qualifyEdit/lifecycle；HTTP显式动作；DB identity/no_delete触发器 | api-check父关闭创建/核心编辑/恢复/无原因/改caseId反例；continue真实UI更名原因及子项恢复禁用 | PASS |
| CP06 / C15/P03-3/DM19/SB09,18 | 同eventId/准确revision/发生时语境；逐轮原依据；事务v1/v2升级保身份；坏/未知/侧文件拒绝保全 | events UNION源投影；closures；storage.validateDatabase/hasExpectedSchema | continue Project事件ID都在Case；storage-probe9断言v1/v2与未知/额外schema/侧文件hash不变；作者case-project-migration测试逐行检查旧事件回执保全 | PASS本切片；I06一致备份/恢复不在本单，有据NA |
| CP07 / SB05–08,16 | 白名单产品/资产；无GET写；写Origin/Host/custom JSON/有界体；actor不可伪造；原键unknown查询；脱敏 | local-host Host白名单；management-http body；ui-assets CSP；management-api.resolve | api-check33断言含headers/伪造/body/白名单/CSP/served hash/GET DB bytes；product真实提交后route.fetch再丢响应、刷新核原操作；原item revision实为3无重复 | PASS；Host绑定loopback本机操作者不是团队认证/沙箱；如实限制 |
| CP08 / AV01–08,C/P冻结 | 原信息骨架＋蓝色/默认亮色/3主题设备偏好；1440/1024/390亮暗；空态/长文/键盘/滚动/错误冲突；未实现明确 | app.tsx/app.css/ui/forms；前端React真实HTTP+SQLite | baseline*.mjs亲自冻结导航、卡片、创建/编辑/结束/重开；continue28断言与12详情截图；edge草稿/500高滚动/存储失败；long真实200字符字段 | 普通页面/亮暗/主题/键盘/失败保内容PASS；F01信息缺项、F02合法长owner撑宽FAIL |
| CP09 | 固定完整候选独立功能视觉；真实截图用户确认后开PR；准确CI/合并分开 | 本报告、作者结果/测试/证据/CI改动 | 作者core66/check/audit及browser6原文件审阅；本报告实际生产、独立API/存储/浏览器 | 原候选因F01/F02/F03不通过；用户截图确认、最终head/main CI、PR/合并/结案待执行，不能由本报告替代 |

## 页面、状态、品牌矩阵

| 页面/状态/品牌 | 预期与实际映射 | 已查看实物 | 差异/结论 |
|---|---|---|---|
| Case目录列表/卡片，Project列表/卡片 | 同冻结双tab、搜索/范围/排序/计数与列表卡片，当前SQLite空或合成数据 | baseline/cases-1440-light,cases-cards-1440-light,projects-cards-1440-light；product同名cards截图；card-content.json | F01 FAIL；数据量/编号前缀变化属于真实数据/DM01实现，不迁Demo |
| Case概览1440/1024亮暗 | 左固定导航＋顶栏；标题/meta/状态＋五tab；背景待处理工作主列、结果目标参考辅列 | baseline/case-*及product/case-*四桌面图 | 布局层级PASS；决定/反馈/准确目标暂缓按CP范围明确占位，不作已实现 |
| Case概览390亮暗 | 移动导航；标题换行/五tab；主列再辅列 | baseline和product/case-390-{light,dark} | 常规文案PASS；长owner F02 FAIL |
| Project1440/1024亮暗 | 统计横条；范围与任务主列、待处理与Case辅列；可选详情折叠 | baseline/project-*、product/project-*四桌面图 | PASS；节点/成果/约定暂未开放明确，不造0/成功 |
| Project390亮暗 | 单页垂直重排、两列统计、主再辅；父Case可回链 | baseline/product project-390-{light,dark} | 普通文案PASS；长字段修复后再验 |
| 新建/编辑/结束/重开弹窗 | 名称最小创建、补充区；编辑展开；结束结果原因＋快照；重开明确新轮 | baseline/new/edit/close/roundtrip；product/new-case,new-project,close-case、case-history图 | 正常行为PASS；F03同名提示缺失 |
| 冲突/UNKNOWN/存储失败 | 当前输入保留、当前基准可比较、unknown先查原请求，不新造操作 | product/conflict/unknown/storage-failure图；脚本真实post+丢回执 | PASS；故障为浏览器route transport/drop或Storage合成异常，不是外部模型模拟 |
| 错误/不存在/空态 | 保已读/重试；未知数量不写0；原定位不换对象；筛选空态 | product/failed-refresh/not-found/filtered-empty/empty截图 | PASS；正式业务总Task数为真实当前SQLite统计；提醒/成果未接显示暂不可得 |
| AV01名称/AV02蓝色 | OptraCall-Aurora、品牌/选中/链接/按钮/焦点蓝，状态保语义 | 全部真实产品亮暗截图，CSS令牌与CSP原图 | PASS |
| AV03–05默认与设备偏好 | 无偏好系统暗仍light；显式dark保留；system随系统；无效值light；不写业务revision | product与continue脚本主题断言，app/useEffect和ui pref实现 | PASS本设备；第二设备隔离由不同浏览器context/本地键结构举证，未上Mac |
| AV06亮暗可辨识 | 正常文字/控件/焦点与观察amber/active blue | 全部明暗+close/conflict focus原图 | 正常状态PASS；未宣称全站WCAG认证/所有未实现控件可用 |
| AV07–08原基准保全 | 原v13结构承接；原件不改，mock不迁生产 | git diff只涉及71候选文件，不含reference/provenance；candidate-manifest | PASS；F01/F02另列，未用“整体PASS”掩盖 |

## 独立执行及限制

独立有效结果：continue.mjs 28断言PASS/浏览器未捕获错误；api-check.mjs 33项PASS；storage-probe.mjs 9项PASS；edge.mjs 9项PASS。还亲自通过baseline-roundtrip.mjs完成冻结创建/编辑/结束/重开。浏览器完整脚本product.mjs前半覆盖创建、三个视口、冲突、丢响应，但末尾有复核脚本自己的revision假设错误：同profile共享draft使第二窗口同时保存了名称，所以unknown之后实revision3而非预想4；HTTP后读证实仅一次更新，没有产品重复保存，continue以实际revision3验证重启保全。edge脚本初轮误要求844高的表单必须溢出（实际完整可见），改用textarea滚动与500高弹窗滚动；次轮waitForURL早于heading渲染，补heading.waitFor后PASS。原日志以*-script-fail.log保留；不把这些操作/断言假设错误当产品RED，不隐藏原FAIL。

截图product/case/project 12张已重拍等待230ms，避免侧栏transition半途中截图；原长字段FAIL图保留。冻结extra截图有Escape后skip-link焦点与theme toast，属于截图状态，未据其像素偏移判产品差异；比较信息结构、主辅区域与实际交互。原误命名baseline/project-cards-1440-light实际仍列表，新projects-cards文件才是已操作切换并实际查看的卡片证据。

作者测试已按其源码审阅，没有只复述PASS：HTTP覆盖原子回滚、伪造字段/同源等；迁移测试逐表比较原根/事件/回执；root/schema测试覆盖外键与保护。独立又补API与存储探针，避免测试数代逐项覆盖。没有重跑会写dist/node_modules的check/build。适用质量检查由作者固定commit日志保留，本复核不假称自己的全量check。

## 四原则与复用专项

实际调用链React→显式HTTP→Host-bound typed RootCommands→各root repository→短SQLite事务；actor来自os.userInfo，workspace来自store，父级资格与revision提交事务内重核。GET只投影正式表/源eventId，不开启Runtime/模型，不导入Demo Store、旧JSON或旧Task。操作回执与本地pending稿分权，unknown原键查询不盲重放；只读权限/普通轻管理无逐步审批。创建仅名称必填，Case不以Project/目标/模型为门槛，Project从明确Case创建；减少操作原则总体落实，F01缺字段和F02横向溢出造成额外操作，已具体列FAIL。无Pi或Semantica包/调用/平行Runtime变化，二者官方版本/真实接入本轮有据NA；不从not_connected推出SDK合规已验。无需用户填写业务ID、operationId或机器身份。无Mac授权，本轮未访问；设备采用及完整产品用户验收均未完成。

## 后续差异

430af283f7c380404dc4804b8134c20b7c20bfdc仅CI runner从ubuntu-latest固定ubuntu-24.04并归档首轮CI FAIL，产品源码/构建/输入无差异，可沿用原产品身份但不能消除F01/F02/F03。f9eabf8cceb0dc7eadfce168ff806a4d4683fe68修F01/F02并扩真实browser；已核diff仅frontend/browser/证据进度及CI，server/shared/build/dependency无变化，原后端安全/持久化结果可按此明确影响分析沿用；产品视觉必须重验，F03仍待处理。最终结论另写修复复核报告。

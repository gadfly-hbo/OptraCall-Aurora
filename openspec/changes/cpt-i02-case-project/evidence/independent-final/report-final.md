# I02-A 独立非作者最终复核

结论：**本切片实现复核通过，原F01–F05均已修复并受影响复验通过；当前无未关闭的代码发现。** 用户对明确候选的截图确认、后续PR head/main CI、PR/合并/结案和设备采用仍分别办理，本报告不替代这些门禁，也不宣布完整I02完成。

复核者/root/i02_independent_review，独立于作者/root，2026-12-05；源码/规格/测试/冻结输入/作者证据/Git/构建/依赖全程只读，仅写/workspace/scratch/aurora-i02-independent。未访问Mac、凭据、真实业务、模型、Pi/Semantica/外部云；无GitHub写入。

## 固定身份与验证沿用

最初完整候选42957e269c79846af0251ce5b84f7df064245959相对main e4bf57f0c5b43a22edef2f93e1a5f64598cd4b46，共71文件，开始时HEAD精确匹配且树干净。先从AGENTS/工程规范、CP01–09、C46/P40/CPT38、AV01–08及真实冻结v13导出预期，再读实现和作者测试；原报告、逐项矩阵、原FAIL与原图不改写。冻结浏览器还亲自完成新建、编辑、结束、重开；并实际切换/查看目录卡片、Case五页签、Project单页及三视口亮暗。8份规范输入hash未变，见final/basis-verification.json。

产品主修复候选64a71e043ec46c36f76c743a10ba7702a4fd47a9，开始时树干净、dist build dirty:false。复制到独立final/runtime/dist后起production Host 127.0.0.1:41715，避免作者后续重建动态资产干扰。该候选重新完成37项功能/视觉检查＋16项生命周期/导航UNKNOWN检查，均退出0，两个浏览器pageerrors均[]。Node26.14.0、项目Playwright1.57.0、系统Chromium156.0.8078.79；Asia/Shanghai截图显示时区，JSON capturedAt为UTC。JS/CSS served bytes重新对clean manifest核hash，health.runtime.commit与build.commit精确一致。

**最新产品候选758a7c4ad37c24d78e2aa7a18d64899f209fc3c4**：相对64a只一行CSS `.project-card-footer dt{flex-shrink:0}`，无其他文件差异。已独立核git diff；仅影响极端长owner项目卡片标签，JS字节完全相同（fbabbc1f45bd86f71818b1f0cafba72aa6e93f312764cd54c2b46d8c490a15a6）。另复制758 clean dist到final/758/runtime/dist、起127.0.0.1:39103，通过正式HTTP创建200字符Case名/owner及196字符Project名，真实浏览器390亮暗逐张查看，负责人标签Range均一行、整卡不溢出，4项检查PASS。758运行身份：Host11248db9c228552ab893e214b20ea5089ec4e8a26d9709fdfb5f5d344e328923，CSS c0478055da70013511b879b9e9f29b5bc5292695775267e657b33c0095d40663，health/build均精确758且dirty:false。271个相对main变更文件摘要在final/758/candidate-manifest.json。由此明确沿用64a其余53项已测结果，758补受影响CSS实物；不把64a图片伪称758图片。

42957→758的src/server、src/shared、scripts/build.mjs、package.json、package-lock.json逐路径diff均为空，因此原独立API33项、存储9项以及后端源码/迁移/安全结论有效沿用；前端受影响范围已重测。全部截图来自实际React组件及SQLite/HTTP路径，合成资料；模型/SDK未接。脚本route.fetch后abort只丢传输确认，真实事务照常提交；未注入临时样式。共享桌面连接不可用，已读browser与cloud-desktop技能，按后者允许的项目真实headless浏览器路径执行，未冒称控制了共享Chrome。

## 原始发现与修复核定

| 发现 | 原预期及FAIL | 实际修复/最终证据 | 最终结论 |
|---|---|---|---|
| F01/P2 | C04-2/P01-2要求卡片含优先级/日期/最近变化；原C卡片缺优先级/最近变化，P卡片缺日期/最近变化，P列表缺最近变化 | app.tsx RootCard与目录列表补齐；final/full的cases-cards/projects-cards/projects-list-1440-light与37项实跑；与独立冻结卡片对照实际查看 | 修复PASS；原FAIL留存 |
| F02/P2 | CP08合法200字符owner使390详情scrollWidth1286、卡片1305、列表1193且状态/箭头被裁切 | ui.Person可收缩文字、CSS断词/flex约束；64a重测长C/P/owner/父名/列表/卡片/历史，原状态与箭头仍可见；758再核dt一行，final/758两张原图 | 修复PASS；不靠overflow:hidden伪无溢出 |
| F03/P3 | C05-2/P02-3要求不阻断同名提示，原表单无提醒 | forms按NFKC/trim/lower核当前空间，排除自身；final/full duplicate-case/project图；真实同名创建仍成功且新ID不同 | 修复PASS |
| F04/P2 | P40草稿绑定推进轮次；第一轮结束原因取消后在第二轮恢复 | 普通草稿key含自身/适用父Case轮次；稳定pending槽保准确原operation；37项覆盖普通旧轮不恢复、已commit UNKNOWN跨轮查询、未commit UNKNOWN跨轮仅原键原载荷尝试且不能采用新轮基准，旧输入留存 | 修复PASS；unknown-cross-round与unknown-notfound-old-round图实际查看 |
| F05/P2 | CP07刷新后先核原请求；close已commit丢回执后刷新closed，原入口消失而pending仍在；quick status普通nav也可能丢入口 | readPendingSaves只扫描当前workspace本地元数据，无HTTP写；App独立待核入口显示原对象/动作，GET当前对象后打开原mode表单；quick status独立于notice。独立16项覆盖C/P close/reopen、Project edit后父Caseclosed、Project create后父closed、status导航/刷新；对已commit回执核对均0新增POST、无revision/事件重复 | 修复PASS；原ffb4 FAIL与作者原429状态RED均保留 |

原report-original的CP07 PASS只覆盖当时已测范围，后续F05组合证明它不能当完整UNKNOWN路径通过；本表及最终CP07矩阵是明确更正，不删旧结论。ffb4ea7的37项局部PASS和随后F05整体FAIL亦分别保存。

## CP01–09完整矩阵

| 基准/预期 | 实际生产入口/代码 | 独立证据与差异 | 结论 |
|---|---|---|---|
| CP01/C01–04,C06,C10,C17/P01,P03,P10：当前空间双目录、分开计数/搜索/条件记忆，未结束/列表/最近业务变化，Case五tab/P单页，失败保已读 | /cases、?type=projects、/cases/:id、/projects/:id；Directory/DetailPage/management-http | 原edge9：默认/独立记忆/筛选空态；continue28：读取失败保内容/明确重试；最终37：F01字段、12亮暗详情及长目录。不存在/暂不可读分开，提醒/成果未接明确暂不可得 | PASS本切片 |
| CP02/C05/P02/DM01–03：名称最小创建、Case内可选P、owner沿默认或显式null、同名提示不阻断、幂等、持久回执和重启稳定ID | forms payload/submit→显式POST→root create/parents/operation | 原API33含同键同载荷原结果/异载荷409、同名新ID、null owner、完整日期；原Host重启后稳定ID。最终37重建C/P、NFKC同名提醒/仍保存；F05 Project创建提交后父closed仍核原回执且无第二次创建 | PASS |
| CP03/C07/P03/DM10/SB06–08：Host actor/space、revision条件更新、重要字段前后值事务事件、no-op不增、冲突保稿明确比对，不追改Task/Brief | root update/baseline/qualifyEdit/cpEvent；forms changed/current revision | 原API33 no-op/伪造身份/跨空间；最终37独立第二browser context改背景、第一窗口改名冲突保输入，明确采用基准后不覆盖另一窗口背景；conflict-repaired图 | PASS |
| CP04/C03,C14/P09/DM18：观察独立留痕、完成/终止/原因/actor/time/round/未完快照；重开新轮，不级联 | lifecycle、setCaseStatus、root_closures/root_reopens | 原continue28完整C/P生命周期；storage9以直属/项目两Task核不级联和2/1快照；最终16实际C/P close/reopen各一次事件，不因恢复确认重复写，原逐轮依据保留 | PASS |
| CP05/C14/P09/SB10：关闭父级阻新工作而允许事实收尾/名称纠错；固定主Case、跨空间拒绝、无删除归档状态PATCH | parents/qualifyEdit/lifecycle＋SQLite身份/删除保护；HTTP动作白名单 | 原API33父关闭创建/核心编辑/缺原因/改CaseId/跨空间反例；原真实UI名称纠错/收尾/恢复禁用；最终16在父closed核旧编辑/创建回执仍0 POST，未放松准入 | PASS |
| CP06/C15/P03-3/DM19/SB09,18：同eventId/准确revision/发生时语境、逐轮依据；v1/v2事务升级保全，坏schema/未知/侧文件拒绝 | events源UNION/closures；storage validateDatabase/hasExpectedSchema | 原continue逐个P事件ID都在C；原storage9 v1/v2保workspace、侧文件/额外schema/未知版本拒绝且DB/侧文件hash不变；已独立审阅作者逐表保旧根/事件/回执迁移测试。server/shared此后零差异 | PASS本切片；I06一致备份恢复有据NA |
| CP07/SB05–08,16：白名单路由/资产、GET无写、Origin/Host/custom JSON/128KiB、Host actor、准确原键UNKNOWN优先查询/不盲重放、脱敏 | local-host→management-http→typed command；ui-assets CSP；management-api.resolve；pending发现/恢复 | 原API33含guard/CSP/路径/served hash/GET DB bytes；最终37跨轮精确原键/载荷、禁止新轮采用旧输入；最终16生命周期/创建/状态刷新与nav恢复。pending发现和对象GET不会自动POST | PASS；此前遗漏F05已明确更正 |
| CP08/AV01–08/C/P冻结：原骨架/行为＋蓝色/默认亮，三主题设备偏好；1440/1024/390亮暗，键盘焦点、弹窗/长文/空态/错误/冲突；未接能力不伪成可用 | 实际React app/ui/forms/app.css | 独立冻结与产品三视口同布局实际查看；原28/edge9主题/焦点/草稿/存储失败/滚动；64a最终37及12亮暗原图，758补390亮暗长卡片原图。样例数/编号不同因真实空库/合成创建，未迁Demo数据 | PASS本切片；精确参考/决定反馈/节点约定及完整Task等按CP范围明确暂缓 |
| CP09：TDD/完整check/audit/browser、固定完整候选非作者、用户明确截图确认后才开PR，准确head/main CI与结案分开 | 作者持久RED/GREEN/检查、完整候选manifest、本报告/原矩阵/原图 | 作者最新core66/check/smoke/browser12及既有审计可读；独立57项受影响检查（37＋16＋4）及原后端证据有影响映射。CI脚本核实际Chrome执行生产bundle，不跳过浏览器 | 实现/非作者阶段PASS；758分支push CI已独立读取确认PASS；用户截图确认、后续PR head/main CI/合并/结案待后续实证 |

## 页面、状态、品牌视觉核定

| 页面/状态 | 基准骨架/预期→实际 | 证据/差异/结论 |
|---|---|---|
| C/P目录列表与卡片 | 冻结双tab、搜索范围/状态/排序/计数；C优先级、P日期、最近变化；窄屏保主要状态/操作 | 原冻结baseline cards与final/full cards/list，758长P卡片亮暗；F01/02已修，PASS |
| Case概览1440/1024亮暗 | 固定侧栏/顶栏，标题/meta/推进状态＋五tab；主列背景/待处理/工作，辅列结果/目标/参考 | final/full case-{1440,1024}-{light,dark}四图实际查看；结果/目标能力待后续占位有据，无造业务结论；PASS |
| Case390亮暗 | 移动导航；标题/动作/五tab；主列后辅列；长字段不断出屏 | case-390-light/dark、long-case/list/cards/history；普通/极端字段实跑；PASS |
| Project1440/1024亮暗 | 横统计，范围/任务主列，待处理/Case辅列；节点/成果/约定按需折叠 | project-{1440,1024}-{light,dark}四图实际查看；未接分区明确“暂未开放/暂不可得”，PASS |
| Project390亮暗 | 单页垂直重排、两列统计、主后辅/Case回链；长父名/owner可读 | project-390-light/dark、long-project/list/cards；758卡片标签补齐单行，PASS |
| 创建/编辑/结束/重开 | 名称最小创建、补充折叠/编辑展开；结束结果原因快照；重开明确新轮、不级联 | 原冻结亲自完整roundtrip；原/最终真实C/P及历史；同名提示、草稿轮次、持久回执均补实跑，PASS |
| 冲突/UNKNOWN/空态/失败/键盘 | 保输入与当前基准、先原操作；失败保可读；弹窗焦点/退出/滚动；未知不当0 | 原conflict/unknown/failed-refresh/not-found/filtered-empty/storage-failure；最终跨轮两图及F05七类待核入口图，PASS |
| AV01–02 | OptraCall-Aurora，新标记/主按钮/选中/链接/焦点蓝，observing amber等语义保留 | CSS令牌/全部实际亮暗原图核定，PASS |
| AV03–05 | 无偏好系统暗也亮；显式light/dark持久；system随系统；无效偏好light，设备偏好独立业务 | 原浏览器主题实跑＋最终默认light；localStorage设备键不写业务revision；未上Mac，PASS适用范围 |
| AV06–08 | 亮暗文字/控件/焦点可辨；原信息架构/原件保全；截图实际产品 | 全部同视口图及固定输入hash；未声称全站WCAG认证/完整v13能力已接，PASS本切片 |

## 四原则、复用与安全边界

实际链路仍为React→显式HTTP→Host绑定actor/space→typed RootCommands→领域repository＋短SQLite事务。父级/条件revision在提交事务重核，源事件同事务追加；GET、偏好和待核扫描不改业务。新恢复入口只在已存在不确定保存时给必要核对，不把普通读取/轻管理变成人工审批，不让用户填技术ID。F01恢复目录信息、F02保长字段可读、F05避免额外真实结束/重开，减少人的操作。

未引入Pi/Semantica包、并行Runtime、模型调用、旧Demo/旧JSON/旧Task账本或专业执行链；Pi1.4.0/Semantica0.7.0仍not_connected，官方包/真实SDK接入/设备采用本轮有据NA，不从静态边界或目标版本假报真实采用。未新增市场ACK/云授权，未操作两台Mac。Host loopback本机操作者不是团队认证或安全沙箱，限制仍如实保留。

## 证据访问、日志更正与交付限制

已实际读取仓库openspec/changes/cpt-i02-case-project/evidence/independent-original及independent-ffb4ea7全部184文件，并与独立生成目录逐字节对比，全部一致；详final/archive-verification.json。源代码/构建/缓存/SQLite运行副本不入公开归档，原代码可按完整Git SHA复建；原图、实际输出和脚本应由PM继续按原字节归档，final目录的最终复制由后续差异核定记录，不以scratch作为唯一长期副本。

原报告“自身脚本3次错误均保原日志”的笼统句在此更正：初轮product的revision假设错误只通过工具返回，未保原生日志文件，只有本chat实际session9183/chunk d7e49a回执及明确标识的reviewer-harness-tool-receipt.md转录；不冒充原生日志/不重跑伪造。两次edge定位/滚动假设错误有原生日志。它们均为复核脚本自身错误，解释后修改验证脚本，非产品RED；原产品F01–05 FAIL和作者修复RED均独立保留。冻结旧误命名project-cards实际是列表，只有projects-cards真卡片用于对照；原截图transition/焦点状态差异已在原报告解释，未算产品失败。

最终截图归档前发现一处复核脚本命名碰撞：lifecycle-results.json的第一张Project重开待核图（sha256 24868ba30c6144bbc8a3dd991fa0f3750160356730559a599fb51d806baff153）被后续Project编辑后父关闭同名图覆盖，第一张原图未保全；原JSON/行为16项PASS日志不改，后一图hash吻合。已在final/recovery-screenshot-correction独立补拍同一冻结64a production的真正Project重开待核图并实际查看，记录新对象/新时间/health/hash，明确是补拍而非恢复原图；correction.json逐项说明缺口和映射，其余截图名无重复。此证据操作错误不作为产品RED，也不隐瞒缺失原图。

CI差异已读：ubuntu-latest改受支持ubuntu-24.04；Playwright精确锁不变；核已有/usr/bin/google-chrome实际版本，并在Node26以AURORA_BROWSER_BUNDLED=1跑真实生产浏览器，Node25仍完整核心check/audit。保平台不支持FAIL、安装超时cancel及ffb4旧SHA实际Chrome PASS；这些不能代后续最新PR head或main CI。独立通过gh只读实际run47518540744确认headSha精确758，两Node jobs success，Node26实际Chrome及browser12 PASS，原JSON与job日志见final/758/ci-run.json和ci-node26.txt；Node25浏览器按矩阵有据skip，核心check/audit通过。本复核未重跑会写原dist/node_modules的check/build，不假称自己的全量check；作者固定日志与本独立运行分别说明。

当前实现可进入PM真实截图展示及用户对758明确候选的确认阶段。未获适用确认前不得开PR（含draft）；最终证据/进度的后续提交须非作者核仅为记录变化，明确产品受验758到最终交付SHA映射，不能改验收要求/产品/构建/配置/输入后沿用旧确认。

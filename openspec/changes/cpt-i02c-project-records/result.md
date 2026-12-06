# 实施结果（受验候选，尚未工程交付）

Refs #13 / #10。生产实现对应 PC01–07；原候选4项不通过及返工见下文，最终验收待固定候选复验；适用 Task/准确交付/知识/目标消费者仍待 I03T/I04D/REFS。完整固定候选独立复核、PR 前截图展示/用户候选确认、PR/真实 CI/合并均待执行；不将本地通过当交付，不自动更新 Mac。

实现：单 SQLite schema5 从已核验 v1–4 加法升级；新表为稳定 Project record 身份、不可变版本与事件。领域模块只写自身表，经根 port 协调同一 revision/事务/root_operations；GET 无副作用。节点人工判断，取消/恢复计划/关闭分界按当前父状态事务重核。约定清空保版，no-op 不造版；原文准确读，不把模板或 latest 冒充保存。结束时保未完节点 ID/版/名称；旧闭环与回执不改写。

UI 沿冻结 v13 主/侧列与 disclosure：节点、约定、历史弹窗和所属 Case 准确反馈；默认亮/品牌蓝沿增量。Case 摘要独立读取、缺失/暂不可读降级并局部重试；Project 本身保留。普通稿按对象/版/轮次，UNKNOWN 每个原操作独立保全；先读原回执，只有本地持久幂等原载荷可安全重试。冲突显式展示双方并核对，不覆稿；旧轮不能当新轮提交。无新依赖/SDK/设备/远程访问。

已跑结果及证据：

- 基线 main5172/Node26.14.0 完整 check 86 core PASS；候选完整 check95 core/typecheck/boundaries/build/smoke PASS。
- 生产 bundle 完整浏览器首轮25/25 PASS；追加两窗口原操作跨关闭/重开、设备存储失败阻断写入、长文暗色窄屏/键盘后 I02-C6/6 PASS。完整最终候选及截图另补固定 SHA 结果。
- 新域测试6项：不可变历史/准确原回执、no-op、状态/日期/空间/CAS/轮次守门、事件失败整体回滚、COMMIT 丢 ACK 隔离及重启原结果、真实 v4 数据/全部旧行升级保全及父读取失败保旧节点事实。新增 HTTP 重启/URL作用域/拒绝伪 actor/ref；客户端嵌套作用域/准确回执校验、UNKNOWN查询先于原载荷重试。
- 规划校验/self-test PASS：747责任行、34无环包、106冻结输入未改。这是计划覆盖证据，非产品实现完成声明。

原始失败保留在 evidence/author-baseline：red-domain/red-browser 为缺实现反例；check-candidate 的 map/filter 导致 actor 字面量推断失败，补显式 RootEvent 类型后完整重验；browser-six 为新增测试误写「主题外观」按钮，产品实际为「外观」＋select＋应用，修正测试定位后6/6通过。新增准确节点历史用例第一次忘记重开刷新后默认折叠的节点区，browser-exact-link 保留该定位失败，按真实展开路径修正测试。以上测试/类型失败不冒充产品逻辑因果 RED。生产测试使用临时合成数据、真实 Chromium/HTTP/SQLite；云端非原生 Mac/Finder。

复用：继续 BE02 已适配公共原语及本仓 I02A/B Dialog/transport/准确 reader/草稿设计。旧 BE05/FE11 固定源码及摘要见工单和 ui-baseline.md，仅参考准确来源与草稿机制；旧 Store/JSON/Agent 生命周期不迁入。完整 BE05 关系分页属后续 REFS，不为当前节点强搬。

数据/回退：新版只追加 Project 表及旧表正常业务写；旧代码不支持 schema5。不能用旧库或快照覆盖新增节点/约定，源码回退与数据兼容另核；本轮没有备份/自动侧文件恢复、跨 Case 搬迁或删除 API。无真实 Pi/Semantica/云/市场调用；Task比例、已接收成果、实际引用任务尚无消费者时明确未接线，不造零/成功。

## 原候选713764e FAIL与返工

作者固定提交截图回归27项26PASS/1FAIL：完成节点已提交但卡片尚显示旧状态；追加受控延迟GET确定性RED。独立复核也独立证实F01；其自身27浏览器PASS不能覆盖该缺口。F02普通完成/恢复被多加确认（独立真实冻结/产品对照，作者一键无Dialog RED 1≠0）；F03新所属Case卡片误用既有目录回链flex类；F04版本历史误用居中弹窗及默认最新正文，冻结应右抽屉/先列表。4项全部在本单范围返工，不改产品要求，不将旧FAIL改成PASS。

首轮真实pushCI run47591187904（head713764e）Node25核心/审计PASS且浏览器有依据skip，Node26核心/审计PASS但浏览器FAIL：新测试在准确reader仍“正在读取历史”时立即断言正文。修正为等待真实正文，不改产品既有loading语义；原日志保留。受控延迟夹具后续还遇exact文字定位含嵌套按钮、unroute与取消GET竞态，均保原失败；只处理受控路由已取消/已处理的错误，不吞产品失败。

返工实现：回执立即显示精确记录，独立保存最高已知根，但完整视图revision只在真实GET后更新；期间暂停新写，UNKNOWN旧回执不覆盖更新版本。一键事实沿原持久路径单次发出；可选说明不作为门槛。Project reader回归640px右侧全高及先列表/再准确版，新增同视口边界和初始无正文断言；父卡新增header/body纵向及宽度断言。8项定向浏览器已通过，最终完整候选和独立复验仍待固定SHA。

## 修复候选665d4fa的回归与再修复

665d4fa完整95核心PASS，作者固定生产截图浏览器28/29、独立28/29，真实pushCI47592660658的Node26也在原永久长文用例line507失败：移除误用flex类后父Case链接长ASCII缺少换行。390视口实测document宽1641、溢出A.text-link，保原图/几何。F05最小修复为链接文字独立span和宽度/换行约束，原测试不变转PASS；状态badge同时恢复冻结card-header右侧。

独立F06：只延迟外层Project详情读而让records视图追平，一键完成后结束表单仍沿旧detail计数提示未完成1，实际为0。作者追加同类确定性RED及同断言GREEN。表单现在优先用与当前根revision一致的真实节点视图；否则只用同revision详情或未知，不拿已知旧数冒充当前数。原F01–04复验已过，F05/F06原始FAIL保留，下一完整固定候选仍需全部复验和截图门禁。

## 最终受验产品候选与PR前状态

受验产品完整SHA：`eb11f4e50b72b7e69801ea35856af22364e892e6`。作者完整95 core/check及30/30生产浏览器PASS；非作者完整131文件/2030源文件身份核验、独立95/30及F01–06原反例全部PASS，无新增可行动项。正式报告、逐项PC/P/CPT/职责复用矩阵见[evidence/review-eb11f4e/report.md](evidence/review-eb11f4e/report.md)。原713四FAIL、665两FAIL与环境/定位/CI失败原字节保留，不追溯改写。

真实push CI [47593583443](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47593583443)已用GitHub和gh回读headSha=上述SHA、event=push、conclusion=success：Node25 job145905332342核心/审计通过，浏览器按既定矩阵skip；Node26 job145905332107核心/审计/真实生产浏览器30项通过。它不是尚未创建的PR或尚未合并的main CI。

作者实际产品证据在[evidence/author-eb11f4e](evidence/author-eb11f4e/author-manifest.json)：125原始文件，含11张viewport原图/成对metadata和真实UI/HTTP重现脚本。Node26.14.0/Chromium156，clean构建、health精确提交和实际JS/CSS hash均已核；所有11张已实际查看。合成资料通过真实生产HTTP创建，后续页面、节点一键、历史/准确v1、约定稿、亮暗/窄屏/键盘、结束及遗留节点均由真实产品操作，不用静态仿制、注入样式、DB seed或Mac数据。PNG像素与1440×1000／1024×900／390×900记录逐一相符，fullPage=false，避免把长图固定导航绘制特性当实际页面布局。

长期证据接收：原713 manifest219项发布217项，原665 manifest234项发布231项，最终eb11 manifest191项发布188项；分别保原manifest及public-archive-map。合计8份合成本地SQLite仅留原隔离验证现场，不入Git，不能说全部manifest成员已发布。所有公开文件都逐SHA256/字节数接收核验；原日志尾空格保留。报告中的source/是其固定候选源码身份，按完整SHA回读，不在证据中重复复制整仓。公开证据文件及Git实际对象在纯封存提交后另核映射。

本轮后续仅归档/结果/任务总账与截图确认记录，不改变产品代码、测试断言、构建、配置、依赖、CI或冻结输入；受验产品SHA与纯记录交付SHA分别保留，不能把原图metadata改写成后者。当前用户截图确认待执行，PR未创建，合并/main push CI/工单结案待执行；main与Mac均未切换。I02C总账保持pending（尚待验收交付）；下个已建准备单为[I03T #17](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/17)，只读准备已开始，生产编码等本单交付后从实际最新main领取。

## 后续实际工程交付（2026-12-06）

以上为原受验/封存时记录，保留原FAIL与当时待办；本节补实际后续阶段。用户在本chat明确「确认，开PR，合并；完成后继续往下开发」，确认纯封存候选`4446758028f8650a333edbf88820d3ecca9d669d`对应受验产品`eb11f4e50b72b7e69801ea35856af22364e892e6`。确认回执[7449671340](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/13#issuecomment-7449671340)。

[PR18](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/18)已squash合并，main完整SHA `b1dba1a5cb8780efc08ca37962c9eacb5aa8481f`，Git树与4446758相等。实际PR CI47596421074的headSha=444完整/event=pull_request，main CI47596637818的headSha=b1dba完整/event=push，均success；Node25核心/审计成功且浏览器按原矩阵skip，Node26核心/审计/生产浏览器30项成功。GitHub与gh已独立回读，工单13手动closed/completed，完整工程回执[7449741227](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/13#issuecomment-7449741227)。总账已同步。本次没有更新、访问或重启两台Mac，工程交付不等于设备已采用或全I02/0.1.0完成。

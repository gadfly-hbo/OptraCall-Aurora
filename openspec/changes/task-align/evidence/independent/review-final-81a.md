# TASK-ALIGN 完整候选非作者复核

复核者：/root/task_align_complete_review。此上下文独立于全部作者root、/root/resumption_backend_audit；先从AGENTS、工程规范、UI基准/品牌、CA05/06/09/15–17、NA01–07和transition导出预期，再读task-align spec/tasks/result、完整差异和新增文件。源码、测试、规格、冻结输入均只读；临时产物仅本目录；无commit/push/切分支、无真实业务/设备操作。

基线：86259f4d99a043c6b2992c9b271d88be95aad626。首轮：121b2236a7d78113750c725b428eb04c669d27cc。功能修复：822216ef68e2ccc1ac60adc839329414b6ef712c。最终受验产品：**81a1c0ff7670e7722f55b4432c9a3c7f5a6fc4cf**。分支codex/task-align，唯一remote已实读为https://github.com/gadfly-hbo/OptraCall-Aurora.git。固定81a共76个新增/修改文件，UTF-8/JSON读取与完整SHA256清单见`full-candidate-files.json`。工作树检查只存在原未跟踪attachments/；受验构建dirty=true来源于它，构建未读取该目录。每张产品图JSON记录实际build和health，校验HTTP app.js/app.css hash等于build.json。

## 结论和未到阶段

**81a在TASK-ALIGN实现、数据保全和适用最小真实UI范围内非作者复核通过，无未解决的产品代码发现。** 121b两处P2及822视觉细节差异均已实际复验闭环，原结论保留于`review-121b-822216e.md`。不能据此宣称全产品04对齐或TASK-ALIGN工程已交付。

NA07的用户对明确产品候选截图确认仍待发生；PR（含draft）、实际PR head CI、获准合并/main push CI和工程结案未发生或未由本复核核实。作者完整check/全套浏览器/真实push CI由PM单独记录；本报告不将作者数字当覆盖证明。PM将追加的最终结果、任务状态、证据归档与源81a→元数据候选映射仍须只读差异复核。tasks内待门禁条目是当前阶段事实，不能当作实现缺口，也不能提前勾交付完成。

## 独立检查命令与证据

- `bash scripts/run-with-node.sh node /workspace/artifacts/task-align/review-121b/independent.mjs`：只名称/默认owner/明确null/编号唯一/同键幂等/双CAS/首次关联身份、正文、出生事件/关联后准确约定usage/manual与文件/关闭重开，最终822 PASS，日志`independent-822216e.log`。首轮121b usage失败原件单列保留。
- `... node .../migration.mjs`：独立新造非空schema9，含同名不同范围/owner的两个Project、准确约定、Brief/草稿/handoff/原件/原operation。迁10所有原表每行深比较、准确ref/回执重放/原件逐bytes、Project不按名称合并；实际DROP tasks后注入中断，数据库逐bytes回滚，再正常恢复成功。`migration.log`、`migration-fixtures.json`和保留workspace。
- `... node .../unknown-and-guards.mjs`：首次关联COMMIT后丢确认→STORAGE_UNKNOWN隔离→重启查询原operation→同键只一个事件；外空间/缺失/结束Case、额外S、未知出生来源均原子拒绝。`unknown-and-guards.log`。
- `... node .../source-guards.mjs`：无Case拒绝Case资料；首次关联后伪造Project真实Case归属、缺准确版均拒绝，无草稿/回执/正式版变化。`source-guards.log`。
- `... node .../product-browser.mjs`：实际822生产Host/HTTP/SQLite+Chromium，不seed源码或样式；独立创建/取消保稿/390字段边界、终止恢复、新associate Case冲突和ACK丢失原键恢复、独立文件/manual取消授权重置、下载逐bytes、人工事实和重开。`product-browser.log`、`product-browser-result.json`及`review-product-*.png/json`。
- `... node .../host-restart.mjs`：以81a生产Host两次真实进程启动既有合成workspace，HTTP读取Task/Brief/manual事实/准确handoff/原operation/bytes，与持久原回执逐项相同。`host-restart.log`、`host-restart-result.json`。
- `... node .../visual-81a.mjs`：最终81a真实生产Host/HTTP/SQLite+Chromium，1440/1024/390、系统暗色下初始亮色和显式暗色；740/560px、16px/Inter栈、实际关联保存/重开，network外部请求[]，pageerror[]。`visual-81a.log`、`visual81-result.json`及`review-final-*.png/json`。
- `AURORA_TASK_ALIGN_ARTIFACTS=/workspace/artifacts/task-align/review-121b/retest-schema bash scripts/run-with-node.sh node --test tests/server/task-align.test.ts tests/server/task-align-migration.test.ts tests/client/task-api.test.ts tests/client/brief-api.test.ts tests/client/collaboration-api.test.ts`：16/16 PASS，保留原行/FK/恶意schema/1–9升级/回滚和客户端拒绝/UNKNOWN测试，`targeted-tests.log`。此为对作者测试的补核，独立反例另列，不用16项代NA覆盖。
- `python3 scripts/check-v010-coverage.py --self-test`：原542/CPT38/KC48/106快照、202冻结04、CA24及43包依赖/当前指针反例全部PASS，见`coverage.log`。
- `git diff --quiet 822216e..81a1c0f -- src/server src/shared tests` exit0；81a相对822仅TaskForm CSS及两份读取/结果文字，所以后端/迁移/operation/业务实跑证据有效映射；受影响CSS已单独再实跑和亲看。
- 全差异`git diff --check base..81a`只在原始失败日志保留的尾空白报警，见`diff-check.log`；排除check-01.txt、ci-121b-check-excerpt.txt、schema/red.txt、schema/red-valid-fixture.txt四份原样日志后exit0。PM尚需把result中“仅排除check-01”文字更正为完整四份，不能改原日志字节来隐去失败。

## NA01–07 逐项矩阵

| 验收/来源 | 独立预期 | 代码/真实入口 | 独立证据/差异 | 结论 |
| --- | --- | --- | --- | --- |
| NA01 / CA05 | 空workspace只名称正式Task；无隐式Case/Project/S，唯一编号，合理owner默认/明确null，原键单结果 | root-commands.create→taskManagement.created→Brief.created，共用root counters/operation；真实/tasks→新建 | independent、真实生产新建/取消保稿/明确清空owner；无Case/Project数量、唯一编号与重放已断言 | PASS |
| NA02 / CA16–17 | 无Case同一Brief/文件/manual；准确正文、版本、hash、handoff、事实、原operation重启不变；保存/交接/采用分开 | brief-commands、content原服务、collaboration newWork可空父、实际确认/原件reader | independent、product-browser、host-restart；真实文件下载逐bytes；页面分别显示本地保存/本次交接/尚无采用，人工事实不造渠道ACK | PASS |
| NA03 / CA06 | 另用资格完整独立Task，显式首绑本空间未结束Case，S=null语义；双CAS事务重核，ID/owner/正文/历史保全 | tasks.associate→既有runOperation BEGIN IMMEDIATE→Task baseline/Case revision/资格→更新+事件+回执；UI确认关联 | independent与真实另窗口Case更名冲突→显示当前Case→显式重核→成功；出生事件/Brief origin仍null，Case过程只收发生于关联后的事件 | PASS |
| NA04 / CA09/15 | handoff/协作/执行者/请求/未知来源拒绝；已有主Case跨挂、外空间/closed/不可核目标拒绝，无部分写 | never+持久task_origins、facts/requests、任何handoff；稳定Task/目标Case资格；未知不当never | handoff存在即拒绝、manual后UI入口消失；unknown-and-guards外空间/缺父/closed/无来源/额外S、原先关联后再次关联拒绝；迁移FK阻NULL绕过。I04D交付表尚未存在，不冒称已实现交付消费者资格 | PASS（当前持久组合） |
| NA05 / CA10/12/16–17 / transition | schema1–9严格预检升级；旧C/P/T/准确约定/Brief/snapshot/receipt原文及来源不改；Project不按名称合并、不提前丢入口 | schema10重建11表、全表typed digest、稳定Task FK/来源FK/不可变trigger；原精确schema常量不改；旧准确reader保留 | 独立双Project非空v9逐行/JSON/回执/bytes比较，DROP后中断回滚；另重跑1–9精确签名/FK恶意schema测试；关联后新选准确约定usage原缺陷已修 | PASS（合成Aurora副本） |
| NA06 / CAS/可靠操作 | 正常/取消/故障/并发冲突/丢ACK/COMMIT未明/重启/缺版均保输入和正式数据；UNKNOWN查原键，不盲换键，授权不恢复 | 既有reliable-operations单权威/poison隔离、task pending记录和resolve先查、Brief/文件/manual复用；async bytes后重新核parent/Task/Brief | 真实新associate Case CAS冲突和commit丢ACK→reload→原操作仅1 POST；独立COMMIT-unknown隔离/重启、准确缺版/伪归属拒绝；manual取消重开授权不恢复；FK/SQL失败回滚 | PASS |
| NA07 / UI门禁 | 作者编码前04实读；非作者亲自冻结与实际产品同视口；最小真UI保存/重开/错误；旧壳差异明列；PR前用户确认 | browser-reading原回执/原日志；TaskForm/TaskDetail/Brief/manual实际组件；最终81a bundle | 见下方亲看回执；121b两缺陷和822视觉差异均闭环。用户对明确候选截图确认、PR/CI/合并另列仍待阶段 | 技术/实物复核PASS；用户确认PENDING |

## 冻结04与真实产品亲看回执

本人通过实际Chromium headless经正常HTTP `127.0.0.1:4320`读取冻结04，未改浏览器政策、未用file绕过、未读mock Store来替代交互。1440×1000实际点击撰写：Case默认空、策略disabled空、名称必填、owner可空、正文可后补；实际创建同Task/Brief v1，点击关联Case、保持S=null并提交，再刷新保留。冻结截图`review-demo-compose.png`、`review-demo-associate.png`、`review-demo-associated.png`均由本人调用view_image亲看，DOM/CSS/行为日志`demo-reading.log`。实测冻结模态740/560px、圆角16px、Inter优先系统中文fallback、header/body/footer、两列Case/策略、hint/owner/textarea、底部取消/蓝色主按钮。

本人随后亲自操作822生产同视口并亲看新建/关联/冲突/UNKNOWN/manual/390图；指出12px与字体栈差异。81a改后再次用实际生产构建操作保存/关联/重开、1440/1024/390及亮暗，并亲看`review-final-create-1440.png`、`review-final-associate-1440.png`、`review-final-associate-dark390.png`及其余相称图。实际DOM确认16px、同字体优先栈、740/560px；无外部font请求、无注入样式。下载证据为真实产品原件，不是Demo保存。

当前工具目录不存在codex_app__update_running_summary；已检索running/summary并告知PM。未借工具缺失改变复核权限。

## 明确已知差异和范围

最小Task新建表单仍比Demo多“轻建Case”入口、折叠补充责任/日期/用途/摘要/准确资料，沿既有真实服务接缝且可选，不阻只名称保存。SELF完整自办完成不在本包，所以没有Demo的“处理方式/完成自办行动”能力；策略显示后续接入/不接受非空输入，关联表单不提供可用S选择。这些不能作为已实现SELF/S的证明。

旧生产外壳/默认任务中心和旧Task详情、多面板/Brief/manual布局仍为过渡UI；尚非04邮箱列表/阅读分栏、决策星图/目标管理/全屏/侧栏收起；Project旧兼容、节点和约定活跃入口沿CASE-TRANSFER后续承接，未提前退役。完整MAIL、G/S、引用Case、SELF、I04D/A均不由本次截图或本报告验收。字体只对齐优先栈，不下载字体；具体字形取决于设备已装字体。

## 四原则、复用与边界检查

| 检查 | 实际依据 | 结论 |
| --- | --- | --- |
| Host管环境 | 同一SQLite/transaction、稳定ID/准确refs、父/痕迹资格、可靠回执/UNKNOWN/文件原件治理；没有用提示词代替控制 | PASS |
| Agent自主执行 | 新增内容均为Task领域组织/保存/资格；未引入推理步骤、方法配额、业务判断或第二执行流程 | PASS；本包无Agent运行接线 |
| 优先复用Pi/既有能力 | 沿既有Task权威、root operation、Brief、I06F/manual，不新增独立Task Store/会话生命周期；依赖锁和Pi/Semantica均未改 | PASS；SDK实际接入/模型调用不适用，不能称已验Pi采用 |
| 减少人的操作 | 名称即可正式保存、owner默认、Case/S可后补、普通读取无逐次确认；痕迹由Host核而非用户填“从未外发证明”；仅首次主Case/准确选材/外发要求保必要显式动作 | PASS |

IN01–07、官方Pi1.4.0/Semantica0.7.0原则未被改写，本包没有安装/修改/调用它们；未复制Runtime或移入旧OptraCall App/Store/JSON/专业执行链。真实原件payload和冻结输入不改，原保存版/operation JSON未按新Case回填。云/市场/模型/凭据/真实业务库/两台Mac均未访问。迁移只证明合成Aurora副本，真实存量冲突、设备采用、备份发布和用户产品验收仍未验证。源码回退不等于schema10数据回退，不能用旧库快照覆盖新工作。

## 保全和交接

全部脚本与原始输出在本目录，原产品失败、复核夹具/拍摄时序失败均保留，原因见首轮报告；没有删FAIL或改成PASS。截图与JSON明确源码/构建/运行/视口/数据身份。报告由PM归档必要持久副本及索引；临时路径本身不等于已完成长期保全，最终归档需实际读取并复核。后续仅文档/证据收尾可沿本产品证据，但必须记录源81a与最终候选映射、确认未改验收/代码/构建/配置/输入，并由本非作者检查最终差异。

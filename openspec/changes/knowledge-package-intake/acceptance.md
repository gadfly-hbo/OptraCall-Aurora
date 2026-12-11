# KC3-01–12 作者验收映射（最终冷复核与工程交付尚待）

基线f85、root唯一作者；真实完整候选SHA在固定提交后补录，不以HEAD代替未提交内容。完整非作者须先读工单64/本spec/原KC48及冻结04，自行复核，不把本表当独立结论。作者本地Node26完整357核心、type/bound/build与新8浏览器已实际通过；全站浏览器、最终截图、完整冷复核/真实CI仍在门禁。

|验收|实现/真实入口|已有实际验证与剩余门禁|
|---|---|---|
|01 同一离线合同|knowledge-package-reader/transport/materials；页面接收规范包的ZIP/目录/准确E选择|KC2实际9目录/10ZIP与生产reader，材料目录/E真实保存，浏览器ZIP/真实folder/已实际接收E；不Git/URL拉取或换latest|
|02 固定机器合同与原字节|固定KC1 Schema/strictJSON/JCS；真实正文、语义、来源/验证文件、MIME essence；YAML只读显式身份|UTF8、BOM/CRLF保全、重复键原KC1回归、头部冲突/非法标签/别名、缺字段/错自报FP原因；local冗余头坏UTF8真实RED→GREEN。业务version_label不当内容版|
|03 受限成熟ZIP|yauzl3.4.0公开Promise/iterator/stream/filename/local-header；无提取到外部路径|CRC坏bytes、畸形/截断/本地与中央头冲突、加密/链接/类型、路径/覆盖/NFC大小写冲突；真实repacked DEFLATE同内容不同运输；原件/公式/IR/脚本均不执行|
|04 容量、并发、取消|ZIP50MiB/展开250MiB/单载荷25MiB/2000载荷+独立manifest4MiB；实际双头metadata计数；HTTP60秒/单重读写|真实等额50MiB HTTP保存、25/250实流边界、2001载荷RED→GREEN、取消保范围、目录未声明不保存/ZIP未声明仅在原包。浏览器下载再限量核SHA；不靠声明大小|
|05 范围/来源/权利分维|公开inspection与material-only receipt；原始manifest另存；正文preview不冒全文|原件/节选/链接/metadata、full/excerpt/summary保原声明，缺正文/坏字节不升confirmed；来源/许可unverified，未给模型/云或企业制度权；下载错误/缺失不能伪原件|
|06 有界准确依赖|namespace/id/version/可选FP/required_for/strength/scope，纯离线固定点|100准确必要body依赖合法环；缺尾闭包只阻受影响项；错目标FP不换版，正文与语义缺依赖分开，合法语义环/未知schema保原材料。未假装已有外部映射或Semantica运行|
|07 Host资格与来路隔离|Host绑定workspace/actor、原源Ref；每个新未知来路origin独立；同操作保原origin|其他actor/space拒绝、原件purpose不能通过普通HTTP冒填、E补件同bytes仍变准确绑定；历史receipt可查但新读取/未完续办仍阻，operation独立sourceQualification|
|08 单一正式权威与迁移|I06 contents/staging/content_intents/root_operations；增量knowledge_package_intents；schema20|真正冻结19含66旧表/管理说明/知识准确版/来源/原件/回执，完整保全与故障后DB原bytes回滚；旧schema1–19适用回归。purpose运输50普通25不整体放大，不造业务JSON账本|
|09 意图/操作/恢复|预检0保存；material-only原意图/选择/摘要/actor/time；同ID查原结果、改请求冲突|中断保已成功scope、原childIDs可靠续办、原COMMIT ACK丢失隔离/重开查原receipt；浏览器失ACK只1次save、存储受阻0、取消后同key续办；查不到/超时不当未执行|
|10 冻结生产映射与真UI|ui-reading.md已实读并亲看冻结04/旧生产；沿Dialog/窄屏/主题/来源选择|真实新8路径包括保存/刷新/准确下载/缺失报错/错误ZIP/3主题/1440/1024/390/Tab/Esc；最终候选产品截图个人查看/展示与非作者实物逐项对照尚待，不伪称逐包用户单验收|
|11 真实原语/依赖与TDD|reuse.md；7新增包/282官方原件一致、旧锁非根不变、审计所有严重度0|固定KC2被生产reader消费；完整核心357作者本地通过，完整浏览器/真实双NodeCI尚待；Node25不以26推断。全部RED/FAIL/UNKNOWN需归档并由冷复核实际读|
|12 完整交付|正式工单64/有效领取7618489556、任务分支与本OpenSpec|冷非作者/职责、完整head/PR/mainCI、截图展示、授权squash及精确结案回读均待；只有完成这些才称KC3工程交付，随后继续KC4，不称全KC48/阶段3/4/0.1完成|

四原则/复用：Host只治理已授权离线文件/严格合同/当前资格/有界资源和可靠持久化；没有写Agent推理流程或新会话生命周期。优先现有KC1/I06/可靠操作/准确来源/Dialog/安全Markdown与官方成熟解析SDK；无可用旧App整体搬迁、业务Store/嵌套JSON账本或假设Mac源可达。正常选包→预检→一次保存所选材料，异常保持范围，机器身份由Host生成；普通名称+正文的知识接收继续独立，不先建Case/Task/三仓或接模型。KC4会接正式知识的一次明确操作，不把本包材料步骤扩成永久强制双重确认。

副作用/回退：本包可新增真实材料、可靠原操作及schema20。迁移前19完整备份与20新增事实同时保全；旧代码不保证兼容20，禁止为回退恢复旧库覆盖新材料，故障优先向前修复/隔离诊断。Git合并不更新或重启Mac，未部署或发布。Pi1.4.0/Semantica0.7.0/模型/云/市场沿后续责任。

作者完整回归范围更新：357核心当前代码通过；181全站浏览器在Unicode片段最后修正前构建通过，随后重建当前代码8项相关实物再通过。该最后服务端叶函数不改UI/旧业务源；原配置的真实CI和非作者仍待。所有原生运行/资源诊断/旧失败并列保留，不能把本地线程配置等同正常CI配置。

产品固定39ff760完整SHA及5原图/实际重开下载/准确错误已归档并聊天展示，见product-39ff760/capture.json与result/ui-reading补充；上表截图待办现仅非作者实物复核与最终交付映射待。完整181浏览器已实际通过，最后Unicode叶函数变更重建8相关再通过；正常CI仍待。

## 首轮完整非作者与同单修复

固定4d200a334a4b5e8366019b88857cc04995373384的完整非作者原报告REQUEST_CHANGES，report SHA256 6df05ac31bc353a7b34a8a04359e66facd84b8b75dd18ea34b20f9af884c0bbb；已由[7621597473](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/64#issuecomment-7621597473)全文精确回读，原报告/逐项矩阵与失败日志见evidence/cold-review-4d200a3（仅合成运行DB不发布，保原索引/摘要）。P2双Frontmatter头只核首个，漏另一处显式冲突/非法类型；独立9个真实ZIP已证实。UI后半/旧AC07与两个KM跨窗口超时未明不记PASS；本人/复核者未并发Chrome序列，未清理PID1或其他进程。

作者接收同单修复：永久14向量回归先在原生产reader真实RED（available对blocked失败），再最小改为逐个检查实际存在的两种受支持头，null/scalar/array不被遮住，相同合法值和普通业务id/version_label不受影响，原bytes保全。相关32通过；完整当前核心358/358、type/bounds/build/smoke通过。新浏览器闭包/新固定产品与截图、独立复验/新真实head PR mainCI及合并回执仍待，旧REQUEST_CHANGES不删除或改写。

原4d200a3 head run48786885782成功（Node25 job149989453138、Node26 job149989452542），各357核心/Node26正常配置181browser最终0fail/cancel/skip/type/bounds/build/smoke/audit0；旧候选结果保事实，不代修复后新候选CI。

命令通道阻塞已原样记录于工单7621941536并精确回读，随后自行恢复，挂起停止请求/日志读取/外部JSON写入都已实际返回；session47387退出1，定向11路径汇总3pass/6fail/2cancel，原日志保留evidence/fix-01，不改PASS、不据资源错误给所有旧超时定因。此前请求用户恢复连接已在聊天明确撤去需要：无需用户处理。未重启/重建环境或清理PID1。

修复通过官方API保存同任务分支000f9102f714c34c65e476294395d8da813e8c00后，实际本地git hash-object两文件分别3cd5859fa7b3c2491e7548d789b69e20f7232caf与abdcda50aba089d7721cc33c13ee9c427e76ce9b，与远端原blob完全一致。本地已有WIP先完整提交再正常合入该远端父分支，不reset/clean/覆盖或重写历史。非作者仅两file静态复查PASS，仍非完整最终PASS；新Node25实际358全通过，Node26浏览器在跑。旧请求及新回归/截图/最终独立与Git交付继续，不因环境阻塞停在本包或放宽门禁。

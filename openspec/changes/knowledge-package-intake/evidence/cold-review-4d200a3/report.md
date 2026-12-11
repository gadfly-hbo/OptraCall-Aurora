# KC3 固定完整候选冷复核：REQUEST_CHANGES

复核者 `/root/kc3_full_cold_review`，2026-12-11。独立聚焦上下文，只读实施者源码、测试、规范和证据；未参与实现、未提交、未开 PR、未改根工作树，未访问两 Mac、模型、云知识或其他上游。临时输入、隔离 clone、运行数据和报告仅在本目录。原工作树末检查仍只有既有 `?? attachments/`。

## 固定身份和验收来源

- 完整候选：`4d200a334a4b5e8366019b88857cc04995373384`。
- 产品源：`39ff7604e8c7be39b82c1855f0f2763545088bc1`；产品源到完整候选的 `src/tests/scripts/package*.json/contracts` 差异为空，后续为静态证据归档。
- 基线：`f85df3ce5dd588680d8bb13c321f0e17be39b027`。完整差异清单为 `candidate-files.txt`，覆盖生产源码、客户端、共享接口、schema19→20、长期测试/冻结19输入、依赖/锁、静态进度及前 KC2 最小归档。
- 独立实读：根 AGENTS、唯一工程规范全文、Issue64 当前正文和评论7618489556/7620659823、KC3 spec/tasks/acceptance/reuse/ui-reading/result、原 KC48 spec/tasks、当前 UI 基准与品牌增量；先导出的预期见 `expectations.md`。
- Issue64 为 Open，连续阶段3/4授权免逐候选等待；不能称用户已逐包验收，仍须截图、独立复核、实际 Git/CI 和结案。原 KC48、冻结04及旧规范/旧结果按原身份阅读，不自动扩大本包范围。

## 可复现问题

**P2：同时出现受支持的两种 Frontmatter 头名称时，后者的显式身份冲突或非法类型被忽略。**

位置：`src/server/knowledge-package-reader.ts:29–30`。`data.knowledge_delivery ?? data['knowledge-delivery']` 只选一处，未检查另外一处是否也存在。因此清单 item_version=1 的真实包，正文同时写 `knowledge_delivery: {item_version: 1}` 和 `knowledge-delivery: {item_version: 999}` 时仍返回 `structure=valid`、`body=available`、无问题；只保留后者时则正确返回 `FRONTMATTER_CONFLICT`。第一处为空对象、第二处 item_id 错误，或第二处为 scalar/array/null 也会被隐藏。违反 KC3-02、原 KC02 的显式身份矛盾处理要求，可能把不能可靠认定身份的规范正文显示为可用。应核所有实际出现的受支持头，或明确拒绝歧义组合，不能让其中一处默默覆盖另一处。

独立反例及实际输出：`independent-probes.ts`、`independent-probes-expanded.log`、`conflicting-aliases.zip`、`nonempty-ignored-alias.zip`、`second-scalar.zip`、`second-array.zip`、`second-null.zip`、`first-null.zip`。对照：两处相同合法值和普通业务 id/version_label 均可接受；单一冲突头正确被阻。九个案例均由最终候选真实生产 reader 解析，没有修改源码或断言。复现命令见下。

未发现第二项已能独立证明的产品代码问题。后述浏览器 FAIL/UNKNOWN 保留，不由一次资源诊断追溯归因，也不硬写成新增代码缺陷。

## KC3-01–12 独立逐项矩阵

|要求与独立预期|代码/真实入口与独立证据|差异/结论|
|---|---|---|
|01 ZIP、同结构目录、准确已接收 E 共用离线合同，不拉 URL/Git 或换 latest|reader/transport/materials.prepare；完整核心中的真实 normal-minimal/three ZIP/目录、实际 E receive/repair；HTTP真实预检→保存→重开/下载。独立实物已选择真实 ZIP 预检，浏览器本包第1条完整路径 PASS|PASS（受02问题影响的 Frontmatter 异常包另列）；无假设外部映射或在线接收器|
|02 固定 KC1 Schema/strict JSON/JCS，核真实 bytes/正文/来源/语义/验证材料；显式 Frontmatter 冲突明确阻|直接复用 inspectKnowledgeDelivery/inspectKnowledgeSemantics；核心含严格输入、UTF8、BOM/CRLF保全、非法冗余头、Unicode preview标量边界。独立9个额外真 ZIP 探针见上|**FAIL/P2**：双头别名优先级掩盖显式冲突/非法类型；其余所测项 PASS，不能据357绿判该项通过|
|03 成熟公开 ZIP 能力受限读取；路径/类型/重名/加密/CRC/冗余头/畸形拒绝，不提取执行|yauzl公开 fromBufferPromise/eachEntry/readLocalFileHeaderPromise/openReadStreamPromise/getFileNameLowLevel/parseExtraFields；核心真实CRC变异、遍历路径、NFC/大小写碰撞、链接/加密/截断/本地中央头、DEFLATE重打包；source审查无提取或执行/联网|PASS；自制 fixtureZip 仅测试生成器，不是生产 reader；包内公式/IR/脚本保持数据|
|04 运输50MiB、展开250MiB、2000载荷、单载荷25MiB、JSON/metadata/并发/取消分别有界；未声明不单独保存|transport.collect实际累计和双头metadata计数；multipart实际计数/SDK哨兵+1后精确严格界；HTTPactive含下载；核心实跑25/50/250与2001反例、exact50MiB HTTP、目录未声明和取消|PASS（所测流/命令/HTTP范围）；未知历史浏览器导航不追认为取消验证通过|
|05 正文范围/source representation/rights/trust/企业效力分开；hash不证明作者权利|reader sources保 representation、rights声明和unverified；inspection checks固定knowledge/semantics not_requested；原manifest/bytes另存；UI真实说明与作者5图均亲看|PASS；保存材料可包含受阻正文原件，但不冒充正式知识/语义就绪；无给模型/云权限|
|06 有界准确依赖闭包、可选提示、正文/语义/验证用途分开、合法环不递归造内容|exact(namespace,id,version,optionalFP)表+有限固定点；核心真实100依赖环、缺尾全闭包、wrong FP独立目标、缺正文/语义和unsupported KC2样例|PASS；所选坏项保原因，独立材料保持；未取latest/联网补依赖/启语义|
|07 自称生产者不变成可信来路；Host真实actor/time/workspace/当前E资格；历史回执不被新绑定抹去|materials.origin按新操作randomUUID且unverified；scope/actor过滤；E sources.read/verify在实际bytes及继续读取/未完续办前重核。核心实跑不同actor/space和同bytes E补件换绑定，历史receipt可查，read被REVISION_CONFLICT阻|PASS；完成原operation.resume仅返原receipt不重新消费/写入，sourceQualification单独呈现|
|08 唯一I06/SQLite操作权威、精确运输purpose特例；迁移/故障/重开保旧数据|content_intents/root_operations/stored_contents/不可变目录，新增knowledge_package_intents是同DB意图表；generic save拒purpose，Host能力才50MiB。独立核心实跑真正冻结19全部66表/所有旧行/旧原件/回执/管理说明/准确知识与来源、DDL中断原DB bytes回滚；旧1–19回归|PASS；purpose约束/不可变触发器保留；备份为适用迁移前一致副本验证，不宣称完整备份管理产品或通过恢复旧库回退新增材料|
|09 预检0写正式知识；冻结选择同ID原结果/异请求冲突；局部/取消/ACK丢失保范围和原operation|materials.plan/childId可靠操作；完整核心实际cancel/部分保存/同键重传/COMMIT ACK丢失隔离→重开唯一receipt、历史资格分维；本包浏览器首条保存/刷新/下载/缺失错误/普通接收实际PASS。独立live保存异常后重开原库查询见recover-observation：同一原operation pending、10项pending，无成功receipt|服务/核心PASS；独立本包失ACK/held-cancel/存储失败等其余7浏览器未完整跑完，**UNKNOWN/待补**。本次pending没有被写成未执行或成功，没有自动换号/重放|
|10 冻结04亲自操作、生产真UI/布局/键盘/三主题/窄屏与正常错误恢复；展示非单验收|独立live已真实操作冻结知识/接收/来源折叠、合成MD、Tab/Esc/390；实际候选知识页/普通接收/三条包预检/正文展开。8张原图(含失败态)逐张亲看；作者最终5图也逐张亲看。正常/缺原件/普通接收由独立执行本包首浏览器PASS；其他说明见视觉矩阵|**PARTIAL**：第二套独立live保存导航6秒超时，DEBUG同时证实本次renderer pthread_create EAGAIN；保存后恢复/暗390/错误ZIP等脚本后半未完成。旧AC07和两KM超时原因UNKNOWN。当前不能给完整UI非作者PASS|
|11 KC2真fixture由生产reader消费；实际边界/恶意/资格/迁移恢复；官方精确包/锁/原件/审计及TDD真实区分|独立357核心、type/bounds/build/smoke全PASS；7新包282官方tarball文件/SRI/锁/实际node_modules逐字节独立核验、旧非根锁对象未变。实际head双Node日志亲读与connector对应，Node26正常CI181/181。作者158证据文件/14编码前/10产品/8前KC2归档摘要全匹配|PASS于已核范围；不能拿正常远端CI替代本地未完成视觉。TDD/fixture错误及原FAIL/UNKNOWN分列如下。未改vendor或提前接Pi/Semantica|
|12 固定完整候选冷复核/职责/UI证据与真实head/PR/main/合并/回读结案后才交付|本报告固定完整HEAD及全部差异；活动台账仍KC3partial/在研；原KC2归档明确旧FAIL保留；Issue64未关闭。实际head run48786885782成功，但P2存在且UI未覆盖|**REQUEST_CHANGES**；headCI通过是事实，PR/main/merge/closure仍待，不称KC3交付或KC48/阶段3/4/0.1完成|

## 四原则、职责与复用专项

|检查|实际调用链/正常动作|结论|
|---|---|---|
|Host管环境|scope/actual actor、origin、准确source.verify、流/资源上限、bytes/SHA/CRC、SQLite与不可变文件/可靠operation；没有包内写权或外部URL能力|PASS；Frontmatter身份缺口为P2，需修复后维持边界|
|Agent自主执行|本包无Agent推理方法/配额/流程编排，无SDK会话或模型调用；解析和持久化是环境治理|PASS；不把未来Pi管理辅助改为本地专业生产|
|优先复用已有能力|KC1 schema/strictJSON/JCS/指纹、KC2实际输入、I06文件/operations/source、Dialog/Markdown/主题；官方yauzl/busboy/yaml公开接口，无第二Runtime/Agent队列/业务JSON账本|PASS；Pi1.4.0/Semantica0.7.0未安装接线/调用，当前not_connected如实；依赖外置NativeCJS是构建适配，没有patch vendor|
|减少人的操作|选包→自动预检→一次明确保存所选材料；Host生成operation/actor/time，机器身份按需折叠；普通名称+正文独立，不先建Case/Task/三仓或先接模型|PASS于本切片；材料和正式知识区分不是把KC4永久变成强制双重确认；KC4继续一次明确正式接收责任|
|职责/数据出口|材料保存不写正式知识/来源映射或语义ready；schema/HTTP/client共用领域command，未借测试调用真实业务/外云；原Task/E验收不被材料保存改写|PASS；KC4、SEM/KC5及后续设备/发布仍各自责任|

## 独立视觉与交互矩阵

下列原图都已由复核者通过 view_image 逐张实际查看；不是只检查文件存在。自己的8张保存在 `live/`（01–07及failure），作者5张位于候选 `openspec/changes/knowledge-package-intake/evidence/product-39ff760/`。

|基准/状态|独立实物观察|差异/判定|
|---|---|---|
|冻结知识页1440 → 候选知识页1440|同240侧栏、知识导航、品牌蓝、页面标题/介绍卡/独立已确认目录层级；新材料入口和历史置于介绍与搜索间|新增区域符合KC3切片；冻结虚构5知识/云演示与产品空目录/未连接是真实数据范围差异，不能照搬原型success|
|冻结普通接收1440 → 候选普通接收1440|居中740宽、标题说明固定、名称/正文主区域、三组details、固定底部取消/主要提交；候选起始输入聚焦|候选普通表单略高于冻结，仍保持同一骨架/主次与一次正式接收；独立本包首browser实际证明普通路径仍独立|
|冻结来源展开/合成MD/390 Tab/Esc|真实上传合成MD预填名称/正文，来源说明/原件分层；390宽366弹窗、焦点蓝圈、底部按钮可达、Esc关闭|PASS；冻结200KB/浏览器内模拟不变成产品容量/保存规则|
|候选规范包预检1440|同居中740宽，三载体入口/当前选择/校验状态/信任提示/实际正文片段/按需准确身份；固定底部一次保存|亲操并亲看PASS；机器细节折叠，未将正文可读或结构核对叫可信/confirmed|
|作者保存记录1440/缺原件1440|650右侧抽屉、材料only状态、实际操作者/时刻/信任、准确范围/下载；缺失alert与原receipt同时保留|亲看PASS；独立本包首browser实跑保存/刷新/真下载核bytes/删自有原件→0错误下载/普通接收PASS；第二套独立live后半不借作者图补完成|
|作者暗390部分受阻|366弹窗，载体纵列、错误和独立保存操作区分、底部按钮可达，文字对比可辨|只作亲看证据；新8三主题/1440/1024/390完整正常远端CI PASS，但复核者本地该项未完成，独立实操PARTIAL|
|自己的live失败态|原请求已保全，显示结果暂不可核对/冻结原操作、核对原结果/续办，不显示成功；DEBUG renderer创建线程失败|UNKNOWN保留；服务端重开原operation查询为pending，未盲重放。不能由这张图宣称整个恢复已PASS|

## 检查、命令和原始结果

环境 Linux x86_64，kernel `6.18.64`，项目精确 Node `26.14.0`，Chromium `156.0.8078.79`。默认shell Node24不是验证运行时，命令显式PATH选择项目Node26。独立clone共享既有node_modules只读符号链接，没有安装依赖；clone构建dirty=true仅未跟踪`node_modules`链接，产品源未变。

统一环境前缀 `env PATH=/workspace/OptraCall-Aurora/.local/toolchain/node-v26.14.0-linux-x64/bin:$PATH GOMAXPROCS=2 UV_THREADPOOL_SIZE=1 NODE_OPTIONS=--v8-pool-size=1 python3 /workspace/artifacts/aurora-subreaper.py`。运行cwd为本目录`checkout`，各命令串行；**没有同时运行核心/构建和Chrome，也没有两个Chrome序列并发**。

|独立检查|命令/原始证据|结果|
|---|---|---|
|完整核心|`node --test --test-concurrency=1 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs` → `core.log`|退出0，357/357、0fail/cancel/skip，119346ms|
|构建|`node scripts/build.mjs`，GIT_CONFIG明确core.preloadIndex=false/index.threads=1 → `build.log`和checkout/dist/build.json|退出0；hostSHA `221f9609a58eb29ee36de20824937c0620d9b30f77d49ef7d4e85b96dfb3fdc6`；app.js `da2ff13bc10ced1796fcc70532f08a394bb13aec1c7f46165d2759ec6d4a0284`，app.css `26e8b8bf7d3e9a718015b7f16c3ff7128cd59f378a7a8a038cdd15c7a4838532`与作者产品图构建一致；host不同仅嵌入完整HEAD身份|
|类型/边界/smoke|`node node_modules/typescript/bin/tsc --noEmit` / `node scripts/check-boundaries.mjs` / `node scripts/smoke.mjs` → `typecheck.log/boundaries.log/smoke.log`|各退出0；真实schema20、Pi/Semantica not_connected|
|独立异常包|`node ../independent-probes.ts` → `independent-probes-expanded.log`|执行0；9个真实ZIP输出证明P2（脚本不以失败退出冒充测试全绿）|
|独立依赖与证据|Python tarfile逐文件只读比较→`dependency-independent.json`；sha256索引核验→`evidence-integrity.json`；逐log检查→`author-log-inspection.txt`|7包282文件一致，SRI=lock，旧非根锁未变；158+14+10+8归档索引均匹配|
|最初全站浏览器wrapper-only尝试|`node --test --test-concurrency=1 tests/browser/*.test.mjs`；AURORA_BROWSER_EXECUTABLE仅wrapper → `browser-incomplete-wrapper-only.log`|未完成，自己的session57995 Ctrl-C退出1。复核编排缺口：旧测试硬编码Chromium未吃wrapper；环境exec EAGAIN，UNKNOWN，不计通过|
|加全局launch cap后的全站尝试|同上，另NODE_OPTIONS import browser-thread-cap.mjs → `browser-full-interrupted.log`|首AC09/AC04 PASS、旧AC07 FAIL(9509ms)，原因UNKNOWN；基于已完整远端CI改为受影响知识闭包，自己的session99497 Ctrl-C退出1，非全量PASS|
|全部4个知识浏览器文件|同全局cap，`node --test --test-concurrency=1 tests/browser/knowledge*.test.mjs`，真实built Host → `browser-knowledge.log`|旧管理6PASS/2个60s超时，本包第1条保存→重开→下载→缺失错误→普通接收PASS；其余尚未完成。自己的session80068先Ctrl-C返回退出1后才开始独立live；原FAIL和未覆盖保留|
|独立冻结和实际产品实操|`AURORA_BROWSER_BUNDLED=1 DEBUG=pw:browser node ../live-review.mjs`，公开renderer-process-limit=1/disable-gpu/in-process-gpu → `live-review.log`、live/result.json及8图/DOM几何|session5350自行退出1；已实际完成7状态，保存导航6000ms timeout。DEBUG当次明确多条pthread_create EAGAIN；不得推断它解释所有旧超时。后半步骤未完成|
|原operation真实查询|`node ../recover-observation.ts` → recover-observation.json/log|退出0。打开自己live-data查询原operation `7d0b954e-7c7d-4a73-a5e0-cc473da26031`为pending，10项均pending、无成功receipt；没有调用save/resume或清除数据|

Browser技能已读但目录无对应js能力；CUA初始化返回 `gaas-browser node_repl sandbox cannot be disabled`。随后按cloud-desktop技能允许的项目真实Chromium工程验证路径完成上述实操。未绕拒绝或更改权限。exec-server间歇EAGAIN、rg线程创建panic、shell fork重试均属本轮环境工具失败，未冒充产品RED。

## 实际远端head CI（独立核实，非本地替代）

GitHub connector按确切完整SHA和push查询，run **48786885782** completed/success；job **149989453138** Node25.9.0、**149989452542** Node26.14.0均成功。`ci-metadata.json`保存回读。亲读两份完整原始日志：checkout SHA都为4d200a3完整候选，各357核心、type/bounds/build/smoke/audit0；Node26正常CI原配置181浏览器0fail/cancel/skip，Node25依原配置不跑浏览器。原日志已复制本目录：

- head-4d200a3-node25.log SHA256 `ef94e8c16c0bb13e41cb6efdcaaf5dcf098e74cb9462a2c86eecc89747c96ef3`。
- head-4d200a3-node26.log SHA256 `534157a07af9e6e51ef3f6d4d141c9ac5ca40485472de897a91b9c03199c3d5f`。

这证明旧候选正常CI执行范围，不消除独立发现P2，不把本地未完成浏览器算全PASS；修正后须新候选重新核受影响验证及实际CI。PR/mainCI、合并与结案目前未发生。

## 历史失败和TDD的独立核定

原文件均保留且摘要匹配。真实RED包括HTTP尚无入口、材料/迁移尚无实现、恶意客户端响应、等额50MiB、2001载荷、冗余local filename非法UTF8、missing-name/wrongFP原因、E历史回执与当前资格分维、有效双emoji预览边界。`row-reason-red.log`实际GREEN，不当RED；`dependency-closure-original-green`同理。`reader-first-red`混有错误fixture路径ENOENT，迁移内容两次非法TS、make-v19缺root_operations、client wrong export属于工程输入/实现错误，不算目标产品RED。普通合法U+FFFD不能由写fixture前孤立surrogate追溯拒绝。

首轮完整352中的四FAIL为两launcher fixture缺contracts（实际ENOENT归档）和两旧迁移DDL断言未反映20的stored_contents CHECK；现只补运行输入并适用该表例外，保全部旧行/原件/回执断言，独立完整357已通过。CJS stream/process构建启动失败原文保留，最终NativeCJS external后真实built Host可运行。旧浏览器导航超时/连接拒绝保UNKNOWN；临时fetch观察包装不是最终路径，最终产品/测试未保留该包装。不能从后续一次pthread EAGAIN倒改所有历史UNKNOWN根因。

前KC2 final-delivery 8索引文件核验匹配，包括六head/PR/main原日志、末静态独立报告及最终回执；活动台账将KC2设delivered、KC3设partial且保旧FAIL/UNKNOWN，未发现越范围重写冻结输入/唯一工程规范/CI或旧锁。

## 交回、清理与剩余门禁

所有自己创建的exec session已结束：21645核心0、60304构建0、71982类型/边界/smoke0、57995/99497/80068主动停止1、5350实物自行退出1；后续探针/查询皆正常结束。live脚本finally正常browser.close/host.close/只读冻结server.close；其DEBUG记录browser进程1413174正常exit0。`owned-process-inspection.json`枚举/proc cwd/cmdline，仅匹配当次检查shell自身，没有本复核clone相关存活Node/Host/Chrome。未清理PID1历史、未杀不相关进程；观测僵尸19197只记环境状态。自己的数据/截图/失败/脚本/clone均保全，不销毁现场。

作者可恢复同单范围内修复。下一固定候选须补：P2真实RED→最小修复→两头各自存在/两头一致/冲突/类型错误/null/普通业务Frontmatter的受影响独立复核；最终reader/shared/client相关回归；本轮本包其余7浏览器路径及完整UI三主题/窄屏、失ACK/取消/存储恢复；旧AC07与两个KM跨窗口未明症状在有资源的串行验证中解释，不覆盖原失败；新完整head/PR/mainCI、授权squash/回执结案。现**REQUEST_CHANGES，KC3仍在研**，不是整KC48/阶段3/4/0.1完成，未单独取得用户本包产品验收。

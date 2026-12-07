# I06F 完整候选独立非作者复核

日期：2026-12-07 UTC。复核实例：Codex `/root/i06f_full_independent_review`；唯一实现作者：Codex `/root`。复核者未参与产品源码、永久测试、规格或主仓证据的实现与修改；发现只交作者处理。主仓只读；所有自有探针、日志和报告写入私有本地 clone 的 `out/`。本报告不构成用户产品验收或 Git 交付授权。

## 结论与适用身份

最终完整受验候选：`5868d321d76104509603e683eae6b29f44413401`，基线：`5fbfb80d80fbd08a97c708a4f49e44571088244d`。95 个差异文件，4229 个 tracked 文件。最终 clean 构建 `dirty=false`，Host SHA256 `940a9a0e33215766c9b2df59475482157c104f7dac399594bec7a8be546ba345`。前后完整文件清单见 `final-candidate-before.json` / `final-candidate-after.json`；diff 见 `final-candidate.diff`。

**PASS_LOCAL_NO_ACTIONABLE_FINDINGS；Git/CI交付另核。** 修复后的本地源码/真实文件与 HTTP/职责复用审查未剩 actionable code finding。原a09 push CI `47838705168` 保持真实FAIL（Node26浏览器60/62），已由独立两阶段探针证明其旧夹具在草稿上传阶段就导航，未建立正式保存ACK丢失的前置。5868仅修正两条测试的该前置并归档原证据，产品源码、核心测试、构建配置及冻结输入与a09逐文件相同。新精确head CI `47840382682` 的结果见CI专项；本报告不把本地PASS或旧CI替代新head/适用PR/mainCI。

原候选链完整保留：`2bc6208a1b72affe6d0f13f26c401517090f9d75` → 严格 coverage 修复 `d4931eb6ee9b613c3ddb9eff1a2e3b293121dcb9` → 严格 JSON/BOM 修复 `a09ecd5…` → 仅浏览器故障夹具及证据修正 `5868d32…`。旧候选的通过项未自动套用于新候选；a09重新运行完整 check、独立探针、实际 v7 升级和产品浏览器；5868再次clean构建及完整62，141核心/7探针/旧库升级以代码、测试、工具链和输入精确同一映射沿用，见a09-to-final-product-equivalence.json，未伪称5868另运行141。本地旧日志与 FAIL 原字节仍在。

## 基准、范围与预期

先读工程规范及独立复核/职责/Git/UI 适用性规则，再读 Issue21 正文及领取 `7483691916`、必要 health 协议补充 `7483918267`、固定候选评论；总工单10、I06F spec/tasks/result/reuse、工程底座/来源索引/复用基线/规则继承，以及批准 CPT SB02/04/06–08/12/16、CPT-V08 和 KC03/08/10/14/15/27/38/46 原文。原文均位于 clone 的 `reference/optracall/`，前后 hash 覆盖。先导出的验收预期为：实际 bytes 独立于 metadata/作者/许可；同一本 SQLite；先可靠保存文件再短事务关联；operation/content/hash 身份分工；同载荷准确恢复且无覆盖；失读保已知身份；Host actor/workspace 分层守权；取消和未知副作用保原操作；无业务选材/知识确认/发布/授权或真实消费者伪接线。

本单是共享服务、typed port 和真实本地 HTTP，不是 I04H/I04D/KLOCAL/KC 业务消费者。未调用模型、Pi/Semantica SDK、MCP、知识云、市场或外网资料；未读取用户业务数据；未访问/修改/启停两台 Mac；GitHub 仅 read。没有源码、永久测试、规范、CI、依赖、reference/provenance 的复核者修改。

## F01–F09 逐项矩阵

| ID | 基准预期、实际入口与证据 | 结论 |
| --- | --- | --- |
| F01 | `content-schema.ts` 只加 content_intents/stored_contents、索引及不可变/碰撞 triggers；storage 1–7→8 加法。UUID 分离，意图固定 workspace/actor/request/content，正式 metadata 含长度/hash/MIME/representation/实际保存人时间。完整永久测试及独立真实 main-v7→a09-v8 升级：26 旧表的 schema 与48行逐项一致，23表非空、12原operation；两新表空，原回执及未提交稿读回一致。见12/15及 a09-independent-migration-snapshots.json。 | PASS_LOCAL |
| F02 | `content-files.ts` 生成内部路径；私有独占 stage payload，真实长度/SHA/UTF8 校验，文件和目录 fsync；同步原子移动整个非空目录后再提交 metadata/原receipt。现有非空目标不会被 rename 替换；独立冲突原件探针保原bytes并拒绝新上传。真实25MiB、超限、部分流、SQL拒绝、fsync注入、重开及目录替换均测；失败保stage/发布事实，无半份正式记录。 | PASS_LOCAL；真实断电 NOT_RUN |
| F03 | `reliable-operations.ts` 等价抽出原 canonical/requestDigest/root_operations/短事务/COMMIT隔离；根/Case记录/Project记录/Task/Brief 原消费者仍走同一 port。内容意图不是第二成功回执库。相同请求返回原receipt，异载荷和跨领域ID碰撞冲突；3并发同操作仅一正式target；SQL失败后重开resume核原bytes后同content/operation完成。缺失/损坏原件不会被receipt重试静默补写。 | PASS_LOCAL |
| F04 | get / operation / read 分开；read核全部目录、普通单链接文件、fd前后dev/ino/size/mtimeNs/ctimeNs及路径身份，再核SHA。metadata/原回执在缺件或损坏时保持。跨actor/space拒绝、硬链/符号链/父目录漂移拒绝。独立chmod000探针实际读失败，但合法metadata及receipt仍一致。 | PASS_LOCAL；同UID任意恶意改写隔离不声称 |
| F05 | `local-host.ts` 保现有Host/Origin防护；content-http新增原bytes上传、metadata、准确下载、原operation、原intent resume。严格字段/ID/base64url/重复headers/JSON成员/BOM、声明和实际流容量均验。独立测试包含转义等价和嵌套重复键、resume重复workspace/BOM及12个合法JSON顺序/空白/转义/标点变体。下载 attachment/octet-stream/nosniff/sandbox/no-store；原HTML只作binary不执行。其他JSON路由上限未变。 | PASS_LOCAL；d493原重复键FAIL已修 |
| F06 | typed read/save await后核signal/scope，取消未完成不造成功。永久故障实测 intent/final COMMIT实际发生后丢ACK共用UNKNOWN/隔离连接；重开查询原intent或receipt。HTTP真实已提交丢响应后查原receipt；独立真实半途断上传后pending/null receipt，同原ID重新上传完成同target。已发布后取消留原文件可resume。 | PASS_LOCAL；原CI FAIL保持；两阶段独立因果探针证明旧夹具竞态，产品正确保新formal pending |
| F07 | original_bytes与text(full/excerpt/summary)严格枚举分开；text仅UTF8无BOM、plain/markdown，中文emoji/CRLF/空文件/binary均按原bytes。链接不是文件、无抓取/解包/执行；Hash和声明MIME不证明作者、许可、知识采用或业务验收。 | PASS_LOCAL；后续业务消费者 NOT_RUN |
| F08 | 两份固定旧原件实际读取/重算bytes/Gitblob/SHA，与读取回执及source-inputs吻合。只精选BE10 fd IO/fsync，RU03只参考先核准确旧目标原则；旧JSON/业务Store/目录/JCS不迁。无新依赖或SDK。页面渲染源码/构建配置未变；仅独立bootstrap health7→8，产品依赖图不含它，三个产品资产与独立main构建逐字节相同。详见UI专项。 | PASS_LOCAL；UI截图门禁有依据不适用 |
| F09 | a09完整check 141/141、typecheck/boundaries/build/smoke，完整62/62；5868产品/核心输入精确同一映射并新clean构建，本地浏览器 62/62、0fail/skip，独立7/7探针、实际旧库升级和747/106检查。原RED与夹具FAIL保留。原a09 CI失败保留，新5868分支CI成功；尚无本单PR/PRCI/merge/mainCI/结案。 | 本地结果见下；Git/CI交付待实际门禁 |

## CPT 与 KC 合同矩阵

以下 PASS 均限本单共享文件职责，不把整条跨领域合同标作产品全面交付。

| CPT | 独立核定 |
| --- | --- |
| SB02 | 同一workspace SQLite为正式账本；content_intents为校验后的不可变请求快照，无平行JSON Store。PASS_LOCAL；知识领域表后续。 |
| SB04 | 共享根receipt短事务和内容领域表联动，长流/复制/校验在事务外；原Task+Brief/Case/Project消费者全回归。PASS_LOCAL；验收+Task/K入队不在本单。 |
| SB06 | Host产生本机actor并绑定port；HTTP不能传actor或任意本机路径，没有任意PATCH或Pi写库旁路。PASS_LOCAL。 |
| SB07 | 旧领域revision/Brief三基准守卫未改；内容不可变，没有最后写覆盖。PASS_LOCAL；外部协作基准后续。 |
| SB08 | root_operations唯一持久成功回执、请求摘要、原ID恢复、冲突和共享UNKNOWN真实验证。PASS_LOCAL。无远端渠道重试实现声明。 |
| SB12 | bytes/长度/hash/MIME/独立content ID真实保存；全文/节选/摘要/原件区分，领域决定采用。PASS_LOCAL。 |
| SB16 | 当前actor/space准确metadata/operation/bytes分别过滤，不扩RBAC、不加逐次读取确认。PASS_LOCAL。 |
| CPT-V08 | 真实bytes和先落盘后关联通过；Pi/正式备份/原子恢复/云渠道 NOT_RUN，缺项如实。 |

| KC | 独立核定 |
| --- | --- |
| KC03 | 本单结构JSON拒BOM/重复键/无效UTF8/原生JSON非法语法；text正文UTF8无BOM且不转码/换行。PASS_LOCAL；完整manifest Schema/导入器后续。 |
| KC08 | 单件25MiB及实际流超限/路径/链接/原件无执行验证。PASS_LOCAL；ZIP50MiB/展开250MiB/2000文件/规范化重名等完整包规则 NOT_RUN，不冒称包导入。 |
| KC10 | 共享text coverage三枚举及真实正文保全；知识条目主正文/digest清单定位由未来消费者接。共享范围PASS_LOCAL，知识模型 NOT_RUN。 |
| KC14 | original_bytes与链接/metadata等概念不混；没有用URL声称已保存原件。知识sources/source_id/准确页段由后续领域实现。范围边界PASS，正式来源模型 NOT_RUN。 |
| KC15 | Hash、MIME及本地保存均未赋予作者/许可/模型/云发布权。Host当前local actor授权只证明本地能力。范围PASS；真实来源权利核定/云提供 NOT_RUN。 |
| KC27 | 文件原bytes小写SHA256真实复算；独立content UUID不是digest主体。共享request canonical明确不是RFC8785 JCS。文件范围PASS_LOCAL；KC条目/manifest指纹 NOT_RUN。 |
| KC38 | 文件fsync/目录发布成功后短SQL事务同时存正式metadata和receipt；SQL故障保文件事实但无半份正式内容。PASS_LOCAL；知识正文/字段/声明整体接收后续。 |
| KC46 | 原bytes、原意图及receipt已有准确定位可供未来备份；没有正式一致备份/恢复/映射覆盖实现声明。未来责任保留PASS；备份恢复 NOT_RUN。 |

## 职责及复用专项

Host只提供本地文件、容量/权限/取消/日志/持久化与准确操作治理；没有编码专业执行、推理流程、固定方法配额、全产品队列或第二Runtime。Agent/外部生产者仍自行选材和执行。本单没有新增人的表单或逐次读取批准；机器ID由调用端/Host技术层使用，未要求用户填写。四原则在实际调用链范围内 PASS。

BE10原件 `project-data-context-io.ts`：6430 bytes，Gitblob `4d959e84df422366df76cfc7010bcfec1788e74f`，SHA256 `66ee0ffac45d6c3a9671217080af34707bf3b54ff6284e575443f840b7f95554`。RU03原件 `enterprise-materials-store.ts`：29725 bytes，Gitblob `7cf3d47acbc92b1ac1425dd0f5d48be335e46042`，SHA256 `64d29f6fd6e138700470622ac68595233dd5b115e09aac0e3c8203da702ca936`。提交均固定旧仓 `418a8f8a2d6c627cd1984a4e87924b1349228bb2`；读取回执7452947922已独立读到。实际封存原bytes和JSON元数据可读且复算一致。读过BE10完整闭包及RU03 safeRead/writeExclusive/readBody/verifiedFile/freezeExact相关调用，确认本单未继承旧relative路径、canonical账本、JSON catalog/index、旧企业材料/Case sidecar或专业链；RU03较弱安全读未整搬。FE07/08无当前可见消费者，未搬空组件。

原可靠操作抽离保持原canonical（已校验请求摘要用途）、UUID类型守卫、同键同载荷回receipt、事务及COMMIT未知隔离；新增加content_intents操作号保留是跨域碰撞防护。root命令及其Case records/Project records/Task/Brief port仍共用它。未改依赖/锁/官方包；没有SDK调用需要冒称已验证。Pi1.4.0/Semantica0.7.0仍未连接，真实Runtime/模型/语义及升级兼容 NOT_RUN。

## UI 影响专审

独立main clone在5fbfb80 clean构建，a09和最终5868均clean构建。`reference`、`provenance`、scripts/CI/package/lock/config及页面渲染源、CSS、HTML均无差异。客户端唯一源差异为 `src/client/api.ts` health精确guard7→8；`src/client/index.ts`只导出此独立API。实际HTML只加载app.js/app.css，app.tsx导入management-api，不导入bootstrap。额外esbuild metafile实际31个输入，不含api.ts或新content模块（17日志/product-build-graph.json）。

| 产品资产 | 5868与独立main5fbfb80 | SHA256 |
| --- | --- | --- |
| app.js | 逐字节相等 | b039d0f9ca607ed5da43ab6e909881cc93ab991ecf27dc0051174656d3d725bb |
| app.css | 逐字节相等 | c5ee6ff7ac97752133822139b62f933e37257d71f4c1181d92a7e7dd68aa5d2e |
| index.html | 逐字节相等 | 61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01 |

独立typed index.js有guard协议差异；未谎报它或Host bundle完全不变。最终本地旧产品浏览器 62/62、0fail/skip。基于源码调用链、独立实际产物与行为范围，未引入新页面/样式/可见功能，符合工程规范173“纯后端确无可见影响”门禁不适用条件；本单不伪造新UI或截图确认，不把测试当适用视觉确认。未重新操作冻结v13或声称完成新的视觉对照。远端原两条旧交互FAIL未由字节相等结论消除；其夹具因果另经独立探针核定，新5868真实CI已完整通过。若后续修复改变可见行为/输入/构建，须重新核本结论。

## I03B 总账与历史进度

独立读取Issue19 closed/completed、PR22 merged/main5fbfb80，开PR前明确候选用户确认7480039390及工程结案7480250941。按精确head/event重新查询：PR CI47806802662、main push CI47807479044均completed/success，Node25/26实际jobs及check/audit步骤成功，Node26浏览器步骤成功；Node25浏览器按矩阵skipped。未在本报告重新执行历史CI测试或把评论当新运行。本地旧Brief路径另由完整回归覆盖。

747需求/34包/106冻结输入实际检查及两个反例self-test PASS。覆盖JSON相对main仅I03B包状态及85需求的status/packages/evidence变化，无requirement正文/ID/分类篡改，索引准确渲染。I03B包delivered；B40共22 delivered/17 partial/1 pending，符合原独立B40本地范围与后续消费者边界。B01-3、P07-3/4、T06-4/5、SB07、BE06补I04H；DM11留PIA；B03-7助手整稿检查保持pending；正式K/A/E、知识/云/market等未被吞并。FE11标当前Aurora保稿/原回执能力，不声称迁入未核旧hook；EN08说明当前共享DTO+实际输入验证，不覆盖未来所有域。I06F仍pending，未用这次文件实现提前结案；SB12/BE10/RU03等未被冒称工程交付。

前序tasks/result及development/execution的旧“待确认/待PR”段保历史，追加最新阶段并正确引用PR22和结案；无追溯删除原FAIL/PASS/未知。全0.1.0、Mac采用和用户产品验收未被标完成。

## 实际检查与原始结果

工具链：Linux x64，现成Node26.14.0绝对路径、npm11.21.3、系统Chromium156.0.8078.79；node_modules仅symlink现有依赖，无重装。调用clone自己的run-with-node.sh；没有误用主仓wrapper。最终TMPDIR/npm缓存均在out。早期2bc构建因本地symlink未加入本地exclude而dirty=true，仅历史初检；最终已以本地.git/info/exclude排除自有out/symlink，并完整clean重跑，不用旧dirty构建充当最终身份。

| 检查 | 原始日志 | 真实结果 |
| --- | --- | --- |
| 旧2bc完整check | 01-old-full-check.log | 139/139；不证明未测非法coverage |
| 旧2bc独立HTTP非法coverage | 02-old-independent-invalid-coverage.log | HTTP500、pending及正式payload，真实缺陷；RESOURCE_CLOSED |
| d493完整check | 03-new-full-check.log | 140/140 + build/smoke |
| d493独立5探针 | 05-independent-probes.log | 4 PASS /1 FAIL；重复JSON name被201接收，真实缺陷 |
| d493旧产品浏览器 | 06-d493-product-browser.log | 62/62、0skip |
| 独立main clean build | 07-main-clean-build.log / main-clean-build.json | PASS，dirty=false |
| 独立升级初探 | 08、09日志 | 自有夹具先误给decision选summary，再遗漏person/feedback detail及准确时刻，均INVALID_INPUT；非产品FAIL；日志保留 |
| 修正后真实v7升级 | 10 / 15日志及两份snapshots | PASS；最终15适用a09 |
| a09完整check，精确映射5868 | 12-a09-full-check.log | 141/141、0fail/skip；typecheck/boundaries/build/smoke PASS |
| 最终独立7探针 | 13-a09-independent-probes.log | 7/7、0fail/skip；含12合法JSON变体及真实IO/HTTP恢复 |
| a09旧产品浏览器 | 14-a09-product-browser.log | 62/62、0fail/skip |
| 独立Brief两阶段因果探针 | 21-independent-brief-ack-barrier.log | 2/2；draft pending与formal pending分离，真实formal200+abort后一次恢复 |
| 最终5868 clean build | 22-final-clean-build.log / final-build.json | PASS；commit5868、dirty=false |
| 最终5868旧产品浏览器 | 23-final-product-browser.log | 62/62、0fail/skip |
| 747总账/冻结输入 | 16-a09-ledger-check.log | PASS；两反例拒绝、34无环包/106原件 |
| 构建调用图/资产 | 17日志 / product-build-graph.json / final-ui-assets.json | PASS；产品31输入不含bootstrap；三资产等字节 |
| 源码格式 | 26-final-source-format.log | PASS；排除原始evidence不修剪日志；原证据格式提示不伪造消除 |
| a09真实push CI | 20-a09-ci-node26-original.log及GitHub回执 | 原FAIL保持；Node26浏览器60/62，2fail，0skip |
| 最终5868真实push CI | 24/25原job日志及github-final-ci*.json | 双Node各141/141+audit成功，Node26浏览器62/62 |

完整check命令：`PATH=/workspace/OptraCall-Aurora/.local/toolchain/node-v26.14.0-linux-x64/bin:$PATH TMPDIR=/workspace/scratch/i06f-independent-2bc6208/out/tmp npm_config_cache=/workspace/scratch/i06f-independent-2bc6208/out/npm-cache bash scripts/run-with-node.sh npm run check`。浏览器同环境另加`AURORA_BROWSER_BUNDLED=1`执行`npm run test:browser`；独立探针为`node --test out/final-independent-probes.mjs`；升级为`node out/independent-migration-final.mjs`；总账为`python3 scripts/check-v010-coverage.py --self-test`。源文件仅由固定clone读取；自有探针不进入产品仓。

修复映射：coverage在d493加严格typeof string并永久反例；a09的JSON.parse负责语法，之后非递归有界词法扫描按decoded key检查每层对象Set，原型键不作对象赋值，上传头≤8192字符、resume≤1024bytes。独立审查合法字符串/转义/标点/嵌套栈边界及HTTP正反例通过。没有增加依赖或改旧management JSON合同。

## 远端 CI 阻断、未知与未运行

已独立按a09/event=push读回run47838705168=completed/failure及两个job。Node25 job146696345986 success；Node26 job146696346766 check/audit success、browser failure。原Node26日志已从作者scratch按原bytes读取并复制，SHA256 `1970b1af63d5c3369798f42e8f9800f465f444fe24b52eb958ee598c79c53207`。原失败位于既有tests/browser/case-project.test.mjs:949和968，均在核原结果后等待brief-saved-body标题6000ms超时。原FAIL保持，不追溯改绿。

独立自建两阶段真实浏览器探针（21日志）：gate扣住已经HTTP200提交的draft回执，直接观察到按钮visible但disabled、localStorage为含body/expectedDraftRevision且thenSave=true的draft，formalPosts=0。此时reload后第一次核原请求正确恢复draft，再发正式save；真实正式HTTP200/current.body正确但ACK被abort，产品保新的formal pending，原用例误等标题。第二次核正式原请求即准确恢复v2，无重复POST。另一路先等真实formal200和abort，再reload，一次恢复成功，posts=1/v2；2/2 PASS。故该反例的原因已从UNKNOWN收敛为旧故障夹具抢在错误阶段导航，未发现产品丢失原请求。

5868的loseNextBriefSaveAck只等待准确formal路由fetch HTTP200/准确current.body、实际abort及pending可操作，保留原reload/nav、同正文、仅1POST、v2及原6000ms定位器断言；没有改UI/Host/超时/CI。原作者500ms受控RED/GREEN及脚本已逐原件hash核验。独立两阶段验证补足作者证据，不能把单次正常运行当因果修复。5868与a09的src/scripts/package/config/所有核心测试/reference/provenance/CI严格无差异；新build与完整62另验。

新精确head5868/event=push run47840382682已独立回读completed/success。Node26 job146702166819、Node25 job146702167206实际check/audit成功；原始日志24/25各记录141/141，Node26浏览器62/62、0fail/skip，Node25浏览器按原矩阵skipped。新head分支CI门禁已通过，原a09失败作为历史原件保留；适用PR/mainCI仍须后续执行。

正式PR/PRCI/merge/mainCI/Issue21关闭 NOT_RUN；本地Node25 NOT_RUN；Mac和真实断电/跨进程沙箱 NOT_RUN；正式备份恢复/GC/ZIP导入/真实业务消费者、SDK/模型/Semantica/云/MCP/市场/资料许可核定均 NOT_RUN。控制fsync/SQL/COMMIT故障不等于真实断电。hash只证明一致性；metadata存在不证明当前bytes可读；服务保存不证明用户采用或外部交付。源码回退不保证数据回退，schema8与新原件/未明操作应保全，不能用旧快照覆盖。

## 证据可访问性、完整性与资源

已实际读取主仓持久author-wip原始日志、manifest及reuse-source原件；最终author-wip33、candidate-2bc6208五、candidate-a09ecd5十四，共52个manifest原件条目逐bytes/SHA256全部匹配，见final-author-evidence-verified.json。原FAIL01/02/06/08/11/13/14/17/27/30及harness限制按原身份保留；编号空缺未补造。未改作者证据及历史I03B证据。GitHub读取原始回执保存在本out的github-*.json。

最终候选前后所有tracked文件及冻结输入 hash完整清单与status在final-candidate-before/after.json，比较见integrity-summary.json。主仓source-before为原2bc、source-after为作者修复5868；期间变化属作者提交，复核者没有主仓写入。clone源码/永久测试/规格/证据保持固定候选字节；仅.git本地忽略元数据、自有out及独立dist产生变动。

资源关闭核定PASS：无本clone遗留运行进程、无本轮合成fixture残留（resource-closure.json）。所有故障/上传/升级数据为合成；结束后关闭Host/SQLite/browser/watch/fd并删除本轮合成fixture；没有删除产品未知文件或用户原件。私有clone和out留作可复核证据，不是用户长期开发副本。manifest.json逐文件记录本报告、原始日志、自有探针、diff与hash清单；baseline源码/现有node_modules/npm缓存可重建，不冒称已全部公开归档。后续纯证据提交需独立核原受验5868与最终交付候选等价映射，不能直接替换本报告身份。

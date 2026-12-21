# WB-A · 本地候选与复核入口

对应 [#157](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/157)、[批准输入](spec.md)与[执行记录](tasks.md)。Mac mini 本阶段隔离工作树，基线 2adb911e1779ff2d3afd14313b7dd3e228b3ffad。原始证据由本机本任务 Codex 保管，私有目录 Aurora-WorkBuddy-WB-A-157。完整候选文件摘要、独立复核及阶段末回执按工单索引另记，复核人需有本机访问权。无真实业务或用户设备变更。

## 运行与边界

在仓库根目录执行 npm run build:workbuddy。整个 dist/workbuddy 目录可以单独搬运到空目录，Node 25 以上从该目录导入 dist/server/workbuddy.mjs。保留同目录 contracts 下三份原始契约。没有 HTTP、MCP、后台服务、独立端入口或模型配置。示例见 tests/engineering/fixtures/workbuddy-runtime.mjs，由同级上层测试作为 Node 模块表达式在隔离目录执行。此为下一阶段可信本地代码使用的模块，禁止把它直接交给模型或映射为对外工具。当前不含安装器或真实客户端连接。

openWorkBuddy 只接受受信任调用方指定的私有绝对目录，按系统本人持有原端同名排他事务。只提供创建和读取独立任务、确认和按版本读取知识及关闭。命令带空间和操作身份。退出前等待被接纳的写操作结束，调用方分别检查写入回执和关闭结果。WorkBuddy 新空间只新增本入口的本地身份标记 workbuddy-workspace，内容是原空间 ID，不是授权。无 schema、依赖锁、SDK、原端代码或原端存储改动。非空原端空间、恢复代次、异常目录均不能借此入口接管。若首次初始化中断留下半成品，保留目录并报错，不自动重建、清理或接管。回退时停用本模块并保留原目录，不能删除记录或强拆根锁。

## 观察记录

| 要求 | 可回查证据 | 结果 |
|---|---|---|
| 原端基线 | base.log、base-tests.log | Node 25.9.0，Core 隔离、租约与业务 9/9 |
| 反例与修订 | red.log、baseline-counterexample.mjs、first.log、second.log | 用 B09 的底层 openCoreStore 直接开库不能拒绝已有宿主事务。该层原本由 Host 负责互斥。首版纯目录判断误拒绝 SQLite 自有锁日志，核实 BEGIN IMMEDIATE 前后目录差异，允许校验后的租约日志，业务库日志仍拒绝。目录断言改为与持锁现场逐项比较 |
| 独立构建 | inputs.txt、closure.log、build-workbuddy.log、build-hashes.txt | 281 个构建输入，111 个仓内源文件。依赖为 ajv 8.20.0、ajv-formats 3.0.1、fast-deep-equal 3.1.3、fast-uri 3.1.9、json-schema-traverse 1.0.0、pend 1.2.0、yaml 2.9.1、yauzl 3.4.0。版本逐项与锁核对。含共用表定义、业务投影和资料限制，不装载 Pi、原端 Host 和渠道执行器 |
| 单写、例外与重开 | node --test tests/engineering/workbuddy-runtime.test.mjs，target.log、target25.log | Node 26.14.0 和 25.9.0 各 4/4。并发进程和独立端争用被拒绝，关闭期间拒绝新命令，成功写入可回读，失败写入可关闭。缺库、错库、侧文件、链接与原端空间保留 |
| 实际产物 | standalone.log、receipt.json、reopen.json、probe-argv.txt | 复制纯产物和 Node 可执行文件到仓外临时目录。env -i 仅设 HOME 与 TMPDIR，禁用全局查找，原生和 CommonJS 不可解析两组 Pi 包。首次将 -e 夹具当脚本文件传参，路径指向夹具本身，按预期拒绝普通文件。改回 -e 后两个进程创建、重开、读取后重放原请求，原任务、知识版本、内容指纹及操作一致。合成回读摘要相同 |
| 原端回归 | check.log、device-counter.log、device-canonical.log、check2.log | 首次 820/823，原设备维护三项 409。macOS 临时目录 /var 别名与原端归一后的目录会产生不同的设备路径摘要。单跑复现，TMPDIR=/private/tmp 单跑 3/3。相同现有工具链、私有 Semantica 解释器和规范临时路径下重新执行 Node 26.14.0 npm run check，824/824 无跳过，类型、导入边界、构建与 smoke 通过。未改原端或设备用例 |

原端浏览器套件、完整候选非作者结论及后续修订见阶段末独立记录。WB-B 身份绑定与连接、独立端和本产品同时接续、分发和安装均不在本阶段。没有创建 PR、提交集成、CI、合并或产品验收。

## B · 租约现场保全

非作者 review-A.md 判 A 未通过。预存租约日志可能被 SQLite 清理，含外来租约库的目录可能被初始化。red-lease.log 在 A 上 5 个反例均失败。B 仅在取得租约之后允许本次事务的日志，入场前有既存租约日志则拒绝。新建以 wx 独占零长租约文件，残留未绑定租约不接管。已绑定的空间要求租约为本人零长普通文件。重开前后核身份，异常时保原。异常退出若遗留日志，阻止自动重开，需先保全现场核实占用与完整性。

- target-B.log、target25-B.log 分别为 26.14.0 和 25.9.0 的 9/9。check-B.log 为最终实现 npm run check 829/829 无跳过，包含上述 9 项，类型、导入边界、独立端构建和 smoke 通过。
- build-B.log、standalone-B.log。构建产物 d80704e0c3665c8e948bb9f50f6951918b2af936050032a8c0b6926874c4c96f 在无外部依赖目录以独立 Node 二进制重做两次进程验证，重放前已先读回任务和知识。
- 原端产物比对须固定同一基线和依赖布局。日常目录旧 dist 属于其他提交，复用依赖软链会使 esbuild 写入不同的注释路径。改用基线归档和相同依赖目录结构，rebuilt-B.sha256 的 7 份独立端产物逐字节相同。
- 首次原端浏览器套件 browser.log 用本机日常 Chrome 程序的新临时配置，348/361。9 项启动时 SIGABRT，4 项页面等待超时，回收停滞的本任务夹具，保留失败。按 W7 本机环境改用独立 HOME、临时目录和 Chromium headless shell 1200，测试、断言和超时不变。结果另见阶段回执。未向真实模型或渠道发送请求。

## 阶段收尾 · 仅补充记录

- 独立复核者 Codex wb_a_verifier 在隔离上下文核对 B 暂存树 b09c0dcf7995125e857eef54aa06924eee730e87，review-B.md 记录通过。独立构建摘要相同，定向 9/9，另查 8 项租约异常，A 两项阻塞消除。
- browser-B.log 为独立 HOME、私有临时目录、Chromium headless shell 1200、AURORA_BROWSER_BUNDLED=1 的完整 npm run test:browser，361/361，无取消、失败或跳过。与首次环境不同，日常 Chrome 的中止及页面超时未单独归因，不宣称修复该环境。原端产物与主线同构建对照一致。
- 最终清单相对 B 仅更新本段和执行记录。复核及交接由工单索引，主线未变更。无实际 WorkBuddy 身份或工具接入，未进行联网推理、正式安装、双端共用及外发。

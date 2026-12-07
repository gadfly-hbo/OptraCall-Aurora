# I06F 共享不可变内容与文件

Refs #21/#10。唯一作者Codex /root，领取7483691916，分支codex/cpt-i06-shared-content，基线main `5fbfb80d80fbd08a97c708a4f49e44571088244d`（I03B PR22已交付）。沿CPT SB02/04/06–08/12/16及CPT-V08、KC03/08/10/14/15/27/38/46。表名/路由/目录是范围内工程选择，批准产品不重开。

| ID | 可观察验收 |
| --- | --- |
| F01 身份/加法 | schema8在同一SQLite加法建立内容及不可变接收意图；workspace/旧根/Brief/全部旧表与原操作回执逐行保持。content UUID独立于operation UUID/显示名/存储路径/hash，metadata冻结实际bytes长度/SHA256/声明media type、保存人/时间与representation。|
| F02 可靠文件 | 私有暂存目录中独占写payload，校验真实流的长度/hash、fsync文件及目录，然后原子移动整个非空内容目录到正式contents/独立UUID，再短事务关联metadata/原回执；不得以rename覆盖正式payload。损坏/超限/中断/写盘失败无半份正式记录；保原意图与已知文件事实，不自动清理未知原件。|
| F03 幂等/续办 | 复用现有root_operations、请求摘要及COMMIT未知隔离的小原语，不建第二正式操作账本或全产品队列。意图固定workspace/actor/operation/准确声明/独立content ID；同操作异载荷冲突，跨领域操作号碰撞拒绝。同请求返回原回执；准确GET先核结果。已可靠发布但未提交metadata者可明确resume，核真实bytes后同原请求完成，不补新操作或覆盖现稿。|
| F04 准确读/权限 | Host绑定当前actor/workspace，metadata/bytes/原操作分别准确读；metadata保留已知身份，不因文件缺失归零。下载前核固定路径组件/真实普通文件/nlink/打开fd/前后ino/dev/size/纳秒时间及准确SHA。缺件、损坏、暂不可读与无权分开；不把查metadata当bytes已读取/验收。|
| F05 HTTP | loopback原Host/Origin边界保持。POST /api/contents以application/octet-stream原bytes＋有界base64url JSON元数据header输入，含操作与预期size/hash；写需同源/x-aurora-request。GET /api/contents/:id及/bytes、/api/contents/operations/:operationId；POST同operation的/resume只核原意图。未知字段/重复headers或JSON成员（含转义等价键及嵌套）/UTF8 BOM/非法ID、越界声明/实际流超限拒绝，其他原JSON路由上限不放宽。原件单文件25MiB工程默认，标准MIME为声明，下载强制attachment/octet-stream/nosniff/CSP sandbox、无跨域或可执行内容。|
| F06 取消/未知 | read/save可取消，await后核资格；未提交metadata不宣称完成，发布后取消仍保文件及原意图可核。已提交POST ACK丢失不当未发生，先读原回执；COMMIT无法确定时沿原共享隔离，重开按原操作核，不盲重放。|
| F07 范围/所见 | representation为original_bytes或text（full/excerpt/summary）；text须实际UTF8无BOM但不改bytes/换行，原件可任意binary。普通链接继续只是已有明确输入，无文件bytes/hash或自动抓取。服务不做选材、知识确认、业务验收、发布/授权；I04H/D/K/KC正式消费者后续，不造模拟业务对象。|
| F08 复用/可见影响 | BE10固定旧源readBytes/独占写/fsync精选抽离，RU03准确已存在目标/原载荷续办仅参考，不迁JSON catalog/业务Store/旧Project路径/JCS假替代。现有可靠操作仅等价抽离，旧消费者全回归。此次只新增服务/typed API，无新页面/样式/前端接线，CSS/HTML与页面渲染源应逐hash不变；客户端JS仅允许health精确schema guard的7→8协议常量适配并逐差异核定，非作者独立核定无可见UI影响；如变更实际涉及UI，先停该编码、真实浏览器读适用v13并走实物门禁。|
| F09 交付 | SDD/TDD：真实bytes/空文件/中文CRLF/binary、25MiB/超限、不可变/重复/并发/跨actor与space、路径/链接/漂移/损坏、写盘与SQL故障/重开/resume/ACK未知/取消；完整check、旧62产品浏览器、真实HTTP及独立非作者逐F/CPT/KC/职责复用矩阵，适用PR/真实CI/合并/mainCI。Mac采用另记。|

文件访问通过生成的固定内部路径，不接收任意本机路径。沿私有Host数据目录和本机操作者边界，检查链接与检测到的漂移；不声称能隔离有同UID任意文件系统改写权的本地恶意进程。无跨进程权限沙箱/文件系统恢复/GC/正式备份实现。暂存与已发布未关联的文件事实保留，不能通过失败回滚删除既有正式内容。正式内容不提供改写/删除API。

允许本单OpenSpec、shared/server最小文件/操作接缝、必要HTTP/storage/schema/Root可靠小原语、相关tests、工程docs/总账与前序I03B最新阶段追加；不改冻结reference/provenance、CI、SDK、Mac；不联网抓URL/模型/MCP/云/市场。文件/操作检查不是整个I06备份/队列/KC或0.1.0完成证明。

必要协议适配补充已在工单7483918267记录并回读：客户端health只接受7，契约8反例06真实失败；仅src/client/api.ts的schema guard常量及测试同步，不涉及页面/样式，不能谎报数据库schema7。无可见影响仍由完整非作者核定。

产物边界实测补充：现有app.tsx不导入bootstrap api.ts，故产品app.js/CSS/HTML实际逐字节均与main基线一致；7→8仅独立typed API index.js接缝。曾按“app.js应有guard”写的探针断言失败属于harness假设，原日志保留，不作产品FAIL或伪造bundle差异。

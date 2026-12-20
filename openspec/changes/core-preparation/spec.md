# Aurora Core v1.1 · 原端准备与基线

[工单 135](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/135) · [执行清单](tasks.md) · [观察结果](result.md)。仅限 A01–A07、B01。实施对象为 e11fcae21920fdc8afed9ab8a40118a006011351 的未改造独立端。只写本目录的工程记录及隔离证据。不得改源码、测试、现有配置、依赖、数据库结构、日常工作空间或 SDK，不做 B07a，不接入新产品。冻结设计 v1.1 的 Spec、含补充的 Plan 和 Baseline 原件按 SHA-256 固定。

| 输入 | SHA-256 |
|---|---|
| Spec | 9be7fd0c7728fe9bfa7fb7c25e807291539377b8dff12ed5fb67df9e532735d1 |
| Plan | b915285f100bd739b02321d70e08842e3091e7cb0346e79cfb2d9bc27cf34fd5 |
| Baseline | e30d230829470fd4503a4de53ee05fe590ff7bf016d1ed193e7944a9e49c3ae4 |

## A01　实际资源及差异

相对于 f4913d8，90582b3 增加 mail-sandbox S61–67 的输入、隔离客体、受限汇总和逐件放行，e11fcae 再增加 mail-development G71–76 的工程仓、指定版本、隔离副本、检查与提交／推送／PR 分权。两次变更涉及 44 个差异文件。没有把新增渠道资格授予管理助手。原端保留 v0.4 队列、v0.5 按单授权和这两次增量。原端采样后主线变化另见下方 #134 补差。直接写入候选行及静态依赖见私有清单 resources.tsv、imports.tsv（正则定位，含只读命中，不能独自证明穷尽运行路径），动态路径按下列所有权核对。源码路径以 src/server 为起点。

| 资源和创建者 | 读写消费者及权威 | 关闭、失败与分离限制 |
|---|---|---|
| scripts/macos/launcher.mjs 启停互斥、实例记录。main.ts → local-host.ts | 启动器核实构建、进程、地址与健康。Host 绑定系统 actor，mount 后才取 host-lease.sqlite | 目前存在先可写再占用的窗口。失败保原，记录 PID 与进程身份，禁删锁。B07a 才改顺序 |
| storage.ts → generation(root)、aurora.sqlite、文件目录 | 活动连接由 store 独占管理。forActor 组装命令，contentsForActor 管内容，mailForActor 管邮件记录。packagesForActor、receptionsForActor 各自重新创建 root 及材料能力 | 关闭 store 释放活动连接，故障隔离。不能只改 forActor。SQLite 只读验证句柄不跨代使用 |
| root-schema、case-transfer-backup、backup-http、backup-archive、backup-snapshot | 内存参考库校验结构。升级前读源及固定副本。下载／恢复有独立事务锁及只读源，包检查打开其自身快照，另建 root.knowledge 核知识 | 建立者负责关闭其连接。保留临时失败事实，原目录持续保留，检查者不得向活动库写入。目标切换后不删已生效目录 |
| 原件、交付及包接收 | content-*、knowledge-package-*、knowledge-reception-* 持有意图、准确字节及分项回执。业务与原件按授权关联 | 关闭文件和流，失读按原 ID 核查，重开保留未决，不复制另一本账 |
| 浏览器本人输入与提醒 | src/client 下 brief-state、knowledge-storage、workspace-personal、workspace-generation 等持有窗口草稿、待核信封、个人状态。与入库稿分开 | 保留原地址及键。页面代际、编辑器计数和本人记录的键并不相同。重开先核版本和代际 |
| Pi、模型及语义 | pi/host、domain、management、assistant 使用统一 Interface v3，原生记录由 Pi 持有，业务索引及模型配置另存。semantic-index 管 worker 与派生索引 | Host 关闭域与 worker，先撤派发，再等停止，未知待核。凭据不随业务备份。Pi 1.10.0、Semantica 0.7.0 原约束不变 |
| 渠道与独立云 | 本地 cloud、market、agent-mail 持有各自配置、连接、租约和回执。cloud/service 单独打开云库，不是本地库。设备根下的配对、授权、留存与工程副本归设备执行器 | 禁止按 UI 关闭推断任务停止。关闭本地服务不删除远端记录、设备身份和工作成果。无渠道继续保护已知在途事实 |

### 开库与间接写入复核

| 构造位置 | 对象、调用者与异常责任 |
|---|---|
| local-host.ts 85–117、storage.ts 169–174、253–259 | Host 取本机身份，已有库先只读校验，随后可写。管理命令供 HTTP、Pi 工具、cloud、mail、market 复用。内容流和邮件另取同连接命令。包及接收各组装 root，语义由接收和知识读取。工作空间打开失败或租约冲突关本次连接。mount 中途失败只显式关 store，不能推定全部已创建组件均已排空 |
| root-schema.ts 182、case-transfer-backup.ts 15–17 | 内存参考结构与升级前只读库、只读副本分开。检查失败中止升级，不接续为业务连接 |
| backup-http.ts 53、58，backup-archive.ts 20、86，backup-snapshot.ts 68 | 源端事务协调、只读源、档案快照分别持有。快照借用档内连接建知识命令，绝不借活动库给校验器。失败终止切换。local-host.ts 121–136 先装配新目标，激活失败关新库，成功后旧语义和 Pi 异步关闭 |
| cloud/service.ts 13，scripts/build.mjs 与 scripts/macos | 云库 cloud.sqlite 仅归云服务。构建写 dist 及身份摘要，启动器消费并记录 instance、日志及操作锁。更新失败保留不确定现场。两者皆不取得本地业务库写权 |

### 间接文件写入与失败责任

- case-transfer-backup.ts 16 在旧库上执行 VACUUM main INTO 生成临时副本，限制权限并同步。未完成的副本不得用于升级。
- scripts/agent-mail-guest/prepare.py 20–49 创建镜像、根目录和摘要清单，broker.py 55 独占新文件写入。agent-mail-guest.ts 67 调整暂存磁盘大小并在 finally 关描述符。安装材料、客体临时介质和批准留存的成果不可混作业务原件。准备失败拒绝执行，停止证据不足不得释放执行资格。
- agent-mail-engineering-check.ts 37 的受控副本检查可写入文件。agent-mail-runner-mac.ts 152–153 给受限工作目录建立认证引用。由执行器管理，不能复制到交付或业务备份。启动失败与停止未明保留核查责任。
- scripts/semantica/worker.py 109 写派生快照。发布前须按来源版与权限重核，失败不写正式知识。补索引 resource-sites.tsv 含脚本、SQLite、文件、进程与命令调用行，source-list.tsv 列扫描文件和命中数。静态检索仍不能保证覆盖每种动态别名或外部运行路径。

### 主线补差 · 仅 f4a7bcd3d85b0a8279cab22c5c3030ea36162604

#134 于 20:50 合入，较 e11fcae 变更 25 个文件。以下增量不倒填工单起点。旁证单列 delta134 目录，含单独构建、依赖索引与路径差异。未修改主线。

| 新资源或调用 | 创建、读写、停止与限制 |
|---|---|
| device-host.ts 37–58、387–389 | 设备服务按 scope 和空间派生 my-devices-…/private.sqlite，写本机记录。任务经 management、contents 办理。停止时撤定时和监听、中止当前、等 work 与 runner、关私库。不得并入业务快照或假设随还原复活 |
| local-host.ts 88–119、123–137、device-host.ts 45、71、150–154、386 | 新装配仍先 mount 后取租约。已有私库启动时打开，设备定时器 4 秒，与邮件外层 60 秒分开。恢复增加 busy 拒绝及新旧设备组件切换。普通关闭等设备收尾，恢复旧端异步关闭，不以切换成功推断停妥 |
| device-task.ts 31、53，collaboration-commands.ts、root-commands.ts | prepareDirect 固定任务交接和排队，directFact 记录设备事实，bindDirect 保护当前委托。邮件与设备通过 setDirect、mailNext、compareJobs 比较先后，不能丢掉单并发或把暂停当停止。原件、精确版本、传输、补交与验收分别核实 |
| device-link、device-transfer、device-execute，设置与外发入口 | 配对、实际工具、额度与本单时限都不转授权。传输与执行只限获准材料，不继承工程、终端、私有目录或联网权限。取消或停妥不明保留原操作。业务备份不携设备私有资料或执行环境 |

## A02　唯一业务规则

1. 原管理路由创建 Case 用 createCase。POST /api/tasks 在 management-http.ts 198 调 root-commands.ts 417 的 createTaskWithMaterials，选材后进入私有 create('task')。Task 可独立创建，首次归属与只读引用分开。briefs 在保存时核任务、草稿及当前版。collaboration 准备交接版本，guardMailDispatch 与市场意图持续限制改派。deliveries 登记每轮及原件，acceptance 核实际采用版、差距、补交及决定，selfCompletions 走自办资格。任务完成、Case 结果和目标实绩不互相推定。沿用 case-gsa-alignment、cpt-i03-brief-versions、cpt-i04h-manual-handoff、cpt-i04d-deliveries、cpt-i04a-acceptance。
2. 手工原件或知识包 → contents、packages、receptions → knowledge 的确认、来源与版本 → material-consumers 校验具体选择 → brief 或 Case 正式引用 → material-usage 反查。后续修订不重写旧引用。目录和语义服务只提供候选。沿用 klocal-accurate-sources、klocal-management、accurate-material-references、knowledge-package-reception。
3. 以上规则直接保留。现有 HTTP、Pi 工具、快照读取和渠道只能依本职收窄。禁止跨 actor、代际或活动库与快照共用句柄。可靠写入经原事务与 root_operations，长时文件和外部动作沿本域意图及回执，不假设全部是同一事务。

## A03　运行职责与停止

- local-host 的 requests／exclusive 保护请求与备份。wake 繁忙时直接返回，外层 60 秒定时或设备信号触发，执行期间另有独立发现。后者不能替代前者。双工具共用单并发，授权期限及队列优先级保持，禁止抢占。
- 关页保留服务。暂停接新保留在途。明确停止由 Host 停准入和计时器、撤销设备派发、等待后台、Pi、语义与唤醒资源收尾，再关库释锁。进程树、客体、挂载、原件和原操作回执分别核实。未知时只核查，不再派。恢复切换目前异步清理旧组件，不能由成功响应推断清理完成。
- 设备身份、按单授权、权限差额、已批准的单件摘要与实际接收分开核对。隔离环境失败不得退回本机执行。工程分支、检查、远端结果只按原单核实。当前显式更新会先停，等待安全窗口是后续保护目标。

## A04　既有命令与受限调用判定

下表是原契约对照，不增加接口。可信主体由本机 Host 绑定，旧路由沿 Host／Origin、写请求代际及各路由请求头校验。目标不存在、无权或不可定位时保留原路由错误和脱敏结果，不用新统一错误覆盖。真实字段以 src/shared 对应 contracts 及原 handler 为准。私有 contracts.tsv 提供字段、错误及实现定位。

| 操作与原入口 | 准入及关键输入 | 回执与边界 |
|---|---|---|
| WB04 查询、同名及续办 | mailbox、workspaceHub、workspaceSearch，按本人、空间、精确对象、用途、可见范围查 | 仅允许字段、命中与计数。标题不作主键，缺身份拒绝，不透出不可见对象 |
| WB04 建立及成组 | createCase、createTaskWithMaterials，workspaceId、operationId、name、可选 caseId、initialBrief 与具体选材 | 原 item 与历史。部分成功只处理可核的未办项。退役 Project 不复活 |
| WB07 稿件及正式保存 | BriefDraftInput 的 expectedDraftRevision、baseVersion、baseTaskRevision，BriefSaveInput 的 expectedRevision、expectedVersion、draftRevision | 原 changed、draft、current。过期先核差异，保留人工稿。候选不产生正式决定 |
| WB07 手工交接、采纳和验收 | PrepareHandoffInput 核 expectedCollaborationRevision、expectedBriefVersion、recipient、visibility、contentIds，实际采用及交付另按原 handoffId 与轮次核本人资格 | 只展示本次准确范围，准备不计发送。受阻或补交不代替验收。助手不得代批 |
| WB07 知识、来源及文件 | knowledge、materials、contents 以 ID、版本、fingerprint、range、准确内容及用途核准。确认复核 expectedRevision、expectedVersion、baseVersion | 返回可见版本、来源与分项回执。禁用、缺件、撤权不降级暴露标题、原文或路径 |
| WB09 取消、迟到及失读 | 绑定原主体、操作、目标、代际与请求摘要。可靠操作同号同内容核原结果，异内容 OPERATION_CONFLICT。不同操作重核业务修订及办理资格 | 原 operationResult 只按空间、actor、操作号查。新增受限消费者之前必须重新核权投影。停止待核与确认停妥分开。存储 UNKNOWN 不重放 |
| 本地维护 | backup-http 校验同一文件、预览 token、当前指纹、本人、明确替换及活动代际 | 预览过期或改变拒绝。Agent 不获快照或替换资格，旧页写入拒绝 |

### 路由实值与受限调用差异

- management-http.ts 268–270 的 RootCommandError 映射为 INVALID_INPUT 400、FORBIDDEN 403、NOT_FOUND 404、PROJECT_RETIRED／PARENT_CLOSED／INVALID_STATE／REVISION_CONFLICT／OPERATION_CONFLICT 409、STORAGE_UNKNOWN 503。适用材料路径 CONTENT_MISSING 404、ABORTED 408，其余内容错误 409。其他 handler 按原合同。原操作无记录不能推定外部动作未发生。
- 连接由 local-host.ts 绑定原端 actor、活动空间和代际。将来的受限入口没有证明前不得连接或返回空间枚举。建议经助手工具选材和原操作留候选，正式采用另核本人的编辑基线及决定。授权失效时停止提供和写入，退回可信入口。只返回原任务允许查看的摘要、可办理动作和已核实结果。
- 原端与受限目标须分列。knowledge-recovery.tsx 的 recover 会调用 knowledge-api.ts 51–52 的 resolve，未查到回执可以再写。恢复后不能沿用该分支给予跨代重试资格，见 P04-6。未来核查与重新办理要分开，沿用现有命令和当前资格。

## A05　兼容判定

| 组合 | 读取、写入与升级 | 恢复、回退或阻断 |
|---|---|---|
| 仅原端，同机本人 | 原入口，结构 1–34 仅进入进一步校验。异常伴随文件拒绝。旧结构事务重核并先固定备份 | Aurora01 支持 32、33、34 进入校验，需身份、引用、文件及保护事实匹配。15 分钟预览，确认后切换，保留前目录 |
| 当前缺件或旧档冲突 | 缺必需字节禁止不完整导出。完好同空间档可在无保护冲突时修复 | 传入缺件、抹去邮件、协作、发布、交付或未知操作均拒绝。指针不明确先查，不再切换 |
| 新旧方或两种安装次序 | 未证实旧方遵守占用前不共享，不试迁移。安装与打开分开，不兼容保留原端 | 旧程序能读且能安全继续新业务才可退程序。不得用旧数据撤销外部事实 |
| 纯核心与混合档 | 原端 Pi 校验保持。纯核心无 Pi 能力、签名安装和双端并行待后续 | 无可信校验器的混合档保留原档和空间，禁止以跳过校验替代。未提交输入不承诺随档迁移 |
| 明确新建／安全卸载 | 新空间显式选择，原目录异常不新建覆盖。卸载先核在途工作、撤本入口连接与授权，保留另一端需要的组件 | 最后一个入口卸载默认也保留空间，删除数据须另行明确决定。S11／D2-05 是后续产品约束，无安装卸载实现 |

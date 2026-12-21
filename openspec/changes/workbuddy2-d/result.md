# #171 · WB2-D 本地阶段结果

2026-12-21，codex/workbuddy2-d-171。按个人插件矩阵、v2.0 联合评审版、WB05-01–07 与旅程 A 执行。止于 Case 任务管理。尚未进入 WB2-E、工程集成、PR、设备采用、发布或用户产品验收。

## 候选与复现

- 前序 #170 整树 9a86b5d9718002b3747611dc31f9d836344e45d2。产品及测试树 1eb0d36464f267a8ee63e5dd727b633fb203c841。最终进度文档与阶段结果单独核差异。树号均为索引树，非提交号。
- 证据根目录为 Mac mini 上 ~/.codex/visualizations/2026/12/16/01a27ca3-06ca-74f1-8e6b-160c70598067/WB2-D。candidate、rev、corrected、code 各有 .tree 和增量 .sha256。冻结基准及实施前操作见 spec.md、demo2.log、baseline。Chrome 143、Node 26.14.0，真实产品面板 819×772、390×720，合成消息桥接本地 Core。设置隔离 HOME、TMPDIR、AURORA_BROWSER_EXECUTABLE、WB2_SHOTS 后运行 node --test tests/browser/workbuddy2-d.test.mjs，见 bd7.log 和 shots。独立复核的同视口对照、操作及差异见 review/report.md 和 review/recheck.md。截图来自实际组件，宿主实测另列。
- b57e8f666b507092427ea035b8c3b972b7a056f0 初审未通过。0f4c97dbffe1a6c5986a1063828f30b5868d124c 修正重复取材、实际时间、依据回看、完成后操作、仅通过后的显示及包传输。此树 npm run check 905/905，node --test --test-concurrency=4 tests/browser/*.test.mjs 374/374（check2、browser2）。
- 复核又发现仅通过后 Case 查询仍为待验收，已外发目录缺行。36bcdaf2eed882d38fe479d4170c0ed04f81d891 与复核者计算的三文件修正树一致。check3 为 npm run check，类型、边界、905/905、构建、smoke 通过。focused 为四套个人面板浏览器 4/4。复核见 review/second/read-fixed.log、sent.png、not-pending.png。
- 最后增加手工交接 25 MiB 极限回归，复现普通回传 8M 限制，见 large1.log。只对 preflight、packet 允许更大的分段结果，同一视图累计待传不超过 64 Mi 字符，普通通道、上传限制及过期保护不变。code 树 final.log 的类型与导入边界、engineering/workbuddy2-{b,c,d}、browser/workbuddy2-{a,d} 共 17/17 通过，含打包、两次预览与导出全文逐字比较。最后两次增量按影响面复测，未重跑全仓浏览器。

## 验收对照

|条目|实际办理及核对|证据与差异|
|---|---|---|
|WB05-01|名称建档、首归属、同 Case 策略、准确目标版本、共同约定、节点。拒绝待核归属、二次改挂和跨 Case 策略，参考任务分列。|final.log、review/branch.log、check2.log、taskmenu.png。目标管理收在 Case 内。|
|WB05-02|信箱同源去重，按 Case、到期、待验收、关注筛选，已读和手动归档不改进度。提醒不明显示待核。仅通过保留执行状态，仍可从已外发找到。|review/due.png、archive.png、second/sent.png、second/not-pending.png。仅调整个人版呈现，保留 Core 任务原状态。|
|WB05-03|四种资料范围、按会话排除与未变取材复用。空稿可撤销，已有稿默认比较，建议可编辑、追加或采用并保存。明确选区仅当原稿未变且前后文字一致才直填。旧版按准确版本回看。|shots/compare.png、review/undo.png、conflict.png、saved.png、final.log。局部润色未单独发真实模型请求。|
|WB05-04|报告及附件读回、完成前作依据、自办完成与纠正两条记录。已完成收起办理入口。|shots/self.png、review/second、final.log。报告提炼属于后续知识范围，未开发。|
|WB05-05|先核对实际内容、期限及引用，接收人改变须核清前轮。附件为选定的可核文本，原文内嵌 Markdown，固定下载目录独占创建，读回后才记导出。发送与收到、承接、开始分别登记。|shots/preview.png、export.png、facts.png、host/readback.log。真实 CSV 37 字节，25 MiB 为本地真实分段协议合成对照，未测宿主大文件耗时。|
|WB05-06|实际交付人、原件与交付时间、登记时间分别记录。V1 缺件、补交 V2、保留旧意见、两种通过以及过期拒绝。|shots/missing.png、accept.png、review/branch.log、host/readback.log、final.log。未填写交付时间显示未核实。|
|WB05-07|决定附准确交付，复看节点与待观察，反馈只提醒，结束列未结任务和节点，重开保留两轮记录。|shots/feedback.png、close.png、bd7.log、host/readback.log。决定与转待观察、节点为单独明确动作，未自动完成租金或目标。|

## WorkBuddy 真实会话

WorkBuddy 5.13.2、MiniMax-M3.1-Flash。限本次临时连接器 aurora_lab171、隔离 HOME 和合成资料。host/monitor.mjs 仅记时刻、动作及元数据存在性，host/real.log 的 11 表示会话、请求标识均在。使用 5/6 次请求，含一次智能按钮。未发真实消息给第三人，所有对方行为仅为测试登记。

1. 前两次尝试出现资源读取后连接结束、过期视图拒绝或等待，未建档。初包面板 77,801 字节。个人包用 Node gzip 与浏览器原生解压载入同一脚本，修订后 43,663 字节。未改协议身份或绕过失效保护。两包各 14 个文件与安装副本匹配，见 host/upgrade.log。实测恢复不证明宿主存在某个固定字节上限。
2. 修订包对应 0f4c97d，第三次明确指定该连接器打开杭州滨江三项计划，取消竞品，改名客流复核，一次建两项。第四次从面板启动到提交约 21 秒，原预算保留。第五次追问周末晚高峰，从 continue 到提交约 12 秒。比较采用后手工加内部背景，保存 V2。时间仅为本次工具事件间隔，模型账单、Token 和历史重传未知。
3. 陈宁，期限 2027-02-10。含内部行被拒，明确移除后核对原文及范围.csv，导出 918 字节。另存 V3 后交付仍按 V2。缺件补交后仅通过本份，另登记完整终稿并通过完成。以该终稿记录暂缓签约，降租 15% 后复看。反馈未改原决定，保留租金任务和复看节点后结束，再重开到第 2 轮。撤下后独立读回合成数据，见 host/readback.log。
4. 原 aurora 仍为 3/3，42 项原信任未变，移除宿主带回的临时测试信任项。配置与授权记录逐字节一致，缓存无测试项，进程退出后清理临时包及合成空间，见 host/recovery.log。宿主合成会话仍留历史。最终两处状态同步与大文件增量使用隔离回归，没有再改日常配置或调用真实模型。

## 职责、限制与回退

Host 持有本插件空间、租约、版本、收发事实、下载及回执。复用既有 Core 和 WorkBuddy Agent，Agent 自主起草和追问，不能调用面板正式命令。沿用现有工具链和浏览器原生能力，未改 SDK、独立端或数据表。一键建档、原位比较、单次验收决定减少转抄。重名并存时此次点名个人测试连接器，不保证模型每次正确选用。未承诺语义隔离，仍需核对实际提供内容。

保留 red、demo-first、bd1–4、eng1、browser1、large1、review 原始失败。涉及缺少命令、弹层与异步等待、准备状态按钮、错选缺件依据、反馈必填、测试多传字段、打包握手超时及预览上限。browser1 为 373/374，原失败未改写。已有 WB2-A 待补验项独立保留。若回退，停止采用此本地树并回到前序候选，保留本次证据，不降级日常空间或迁移用户数据。

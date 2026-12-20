# WB-H · 39 项逐项核对

产品受验树 C，详见[阶段回执](result.md)。按 v1.1 Spec 与 Checklist 同序对照，场景列对应 Demo.html 片段或规格。结论沿用独立复核 review/review-C.md。通过限于本地工程，限定通过的证据范围及差异见末列和回执，未证实能力不计通过。WB10-03 的范围已核，确认和交付仍待验证。

入口以 src/server/workbuddy-*.ts 和 src/workbuddy 同名脚本为主。knowledge 对应 knowledge.js，space-*、knowledge-notebook、backup-http 在 src/server，saved-reports 见 src/client 与 src/server/saved-reports-http.ts，构建入口在 scripts。实际操作见 tests/browser/workbuddy-{c,d,e,f,g,continuation}.test.mjs，契约及异常见 tests/engineering/workbuddy-*.test.mjs。私有图名省略 .png。C 至 G 是场景目录，online / offline 仅指本机语义已配置或未配置，均无外部模型请求。面板图使用 Apps 协议夹具。安装、信箱、报告、知识与独立端接续为实际产品页面。

| 条目 | 预期 | 入口 | 实跑证据 | 结论 | 核验结果与限制 |
| --- | --- | --- | --- | --- | --- |
| WB01-01 四条用户路径 · blank | 记独立任务与独立知识，另建 Case、从已有工作继续 | desk、cases、knowledge | C/note、E/receive、D/overview、G/wb-saved | 通过 | 独立创建、重开不互挂。资料从本人页接收 |
| WB01-02 工作责任 · A | 分析不建档，报告不等于完成 | panel、assist、cases | C/panel、D/report、F/partial | 限定通过 | 提议无写权。成果、任务、Case 和目标分别核算 |
| WB01-03 首版范围 · home | 保留目标、约定、包与任务关系 | records、cases、space-knowledge | D/overview、E/origin、E/exact | 限定通过 | 准确版本可追溯，知识包只读，无批量治理和星图 |
| WB02-01 首次连接 · A | 单包进入空信箱，无推理自检 | install、host、setup | G/install、online/zip-connected、online/zip-empty | 限定通过 | R6 手动添加连接器和信任，Skill 可选。未内置 Python，未实测当前包真实客户端首装 |
| WB02-02 等待与修复 · failure | 失败重试，缺握手保持等待 | host、install、setup | G/install、offline/zip-connected | 限定通过 | 握手、断开、重连和不兼容有检查。静默无法判定账号或登录原因 |
| WB02-03 连接已有空间 · B | 两种安装顺序可选，拒绝不动原库 | workspace、portability | G/choose、G/changed | 通过 | 已存在、错库、拒绝、重选与重开分别核验，同机本人单空间 |
| WB03-01 进入与恢复 · home | 定位优先、恢复筛选与原件，提醒一次 | desk、records | C/start、C/history、C/protect | 通过 | 进入才消费提醒。无权或旧代次拒绝，不替换同名对象，未保存输入留原页 |
| WB03-02 分栏与手动全屏 · review | 手动展开，窄屏返回保留页签 | panel、desk | C/panel、C/wide、C/medium、C/small | 限定通过 | R4 宿主只显示入口。本人页默认单列，展开后按宽度三栏、两栏或逐层返回 |
| WB03-03 多对象与进度 · draft | 切换对象不串写，变版只比较 | assist、desk | F/running、F/compare、F/conflict | 通过 | 原操作回查。无宿主实时进度，跨页不复制未提交文字 |
| WB03-04 基础管理能力 · limit | 无模型仍能管理，恢复不重发 | runtime、assist | D/brief、F/stop、offline/zip-keyword | 限定通过 | 手写、保存、关键词可用。未实际耗尽账号额度 |
| WB04-01 轻量办理 · home | 周五记事、落点、重试及过期纠正 | desk、records | C/note、C/panel | 限定通过 | R3 聊天不能确认身份，本人预览一次，重复卡片只取原回执。仅查这次在本机看 |
| WB04-02 成组操作 · A | 杭州分工可取消一项再确认 | desk、cases | C/plan、D/plan、D/overview | 通过 | 集中核对选中行后写入。拟负责人不算承接，无自动外发 |
| WB04-03 同名与多会话 · same | 同名成果只落在东仓 | desk、assist | C/choices、F/same、F/receipt | 通过 | 西仓快照不变。无法核实会话时要求选择，回传码不授权 |
| WB04-04 跨会话继续 · home | 续办、临时查阅与解除 | desk、records | C/medium、C/choices、C/history | 限定通过 | 本人从已保存关联选择，查阅不切换，解除保留记录。未证实会话自动关联和跳转 |
| WB05-01 对象和归属 · blank | 唯一归属、可无目标，策略与只读参考分开 | cases | D/overview、D/plan | 通过 | 独立创建后首次归入，参考不复制成果、责任或进度 |
| WB05-02 信箱与优先级 · home | 按 Case 与关键词核对计数、交付和版本 | records、cases | D/mail、D/narrow、D/overview | 通过 | 关注、已读和归档不替代办理。计数按筛选口径 |
| WB05-03 要求和选材 · draft/empty | 空稿撤销、采用后编辑、快捷保存和交接旧版 | assist、cases | F/adopt、F/taken、D/update | 通过 | 旧建议比较，丢回执查原操作，保存新稿不改已交接版。本人页起草须在宿主发送 |
| WB05-04 本人办理 · report | 报告登记、提炼、本人完成分别可查 | space-reports、cases | D/missing、D/report、E/extract | 通过 | 原件可复核。缺件阻止虚报，可补选，完成及纠正另有回执 |
| WB05-05 手工交接 · restricted | 交接检查实际正文和附件，限制不随导出消失 | cases、space-knowledge | D/restricted、D/preview、D/contact | 通过 | 受限阻止。手工外发附件限可核 UTF-8 txt、md、csv，每件至多 25 MiB。登记不证明送达 |
| WB05-06 交付与验收 · review/portion | V1 补充、V2 两种通过与换版拒绝 | cases | D/supplement、D/review、D/narrow | 通过 | 只有当前有效最终提交且原件完整可一并完成。旧确认失效，阶段交付不关单 |
| WB05-07 决定、观察和收尾 · A | 暂缓签约、降租条件、复看和重新推进 | cases | D/case、D/close、D/overview | 通过 | 条件由本人核对。结束前重验未结任务和节点，保留原轮记录 |
| WB06-01 接收与沉淀 · report | 独立接收与从成果提炼，草稿不入发现 | knowledge、space-knowledge | E/receive、E/extract、E/drafts、E/origin | 通过 | 保留来源版本和限制。手选片段，不读聊天历史。确认后才成正式知识 |
| WB06-02 版本与追溯 · know | 修订 V4 后追溯 V3 | space-knowledge、knowledge-notebook | E/diff4、E/history、E/usage | 通过 | 比较后重核版本，拒绝过期确认，既有事实不改 |
| WB06-03 双向使用 · know | 选入编辑稿与正式引用分开，停用后拒绝新增 | space-knowledge、cases | E/use、E/exact、E/usage | 通过 | 背景、依据、直接引用按不同范围回查，旧任务保持 V3 |
| WB06-04 查阅与治理 · know | 精确版本查阅、语义查找、停用及离线降级 | panel、runtime、space-knowledge | E/manage、online/zip-semantic、offline/zip-semantic、offline/zip-keyword | 限定通过 | A/B 拉起丢解释器。C 已配置时别名命中，未配置明确提示并可查正文。无本机资料交模型 |
| WB07-01 持续授权 · auth | 仅查这次、选两份、撤销与新版本失效 | desk、assist | E/discovery、F/start | 限定通过 | 本机按版本选择通过。宿主无可信主体，未开放模型持续授权、跨会话自动发现 |
| WB07-02 资料边界 · restricted | 分开判断本地、模型和外发，复查派生与引用 | panel、cases、space-knowledge | C/panel、D/restricted、E/exact | 限定通过 | 工具不回传本机资料。限制沿已知来源重核，不保证识别任意改写或隔离账号记忆 |
| WB07-03 最少确认 · stale | 建议无批准权，目标对象及版本复核 | panel、assist、cases | F/compare、D/review | 限定通过 | R3 无法证实指令时本人在目标页决定。仅检查不验收 |
| WB07-04 实际成果 · lost | 缺原件不报成功，补选只登记一次 | assist、space-reports | F/gap、F/receipt、F/second | 通过 | 补件与新报告独立。生成、登记及任务完成分别呈现 |
| WB08-01 兼容和共用 · B | 南京报告与草稿同空间接续，V5 不改 V4 | portability、saved-reports | G/wb-saved、G/desktop-report、G/desktop-confirmed | 通过 | R1、R2 两端轮流，附件字节相同。错人、错对象、过期修订拒绝 |
| WB08-02 轮流使用 · switch | 占用保原，释放后重新核验 | workspace、portability | G/busy、G/settings、G/changed | 通过 | R1 安全轮流。无强停、复制或双写，不提供同时在线承诺 |
| WB08-03 备份与替换 · mixed | 纯空间预览恢复，混合拒绝，旧卡失效 | portability、backup-http | G/preview、G/restored、G/mixed | 通过 | 过期预览拒绝。留原目录，含 Pi 历史返回兼容入口，无聊天或连接凭据迁入 |
| WB08-04 生命周期与身份 · 规格 | 升级、损坏回退、移除与身份变化 | install、host | G/install、offline/zip-connected | 限定通过 | 同协议同结构，运行中拒绝。移除连接器后保留业务，旧注册失效。真实账号切换未验证 |
| WB09-01 停与查 · draft | 停止后查原操作、保护手改与已保存事实 | assist | F/running、F/stop、F/compare | 限定通过 | 停止接收后迟到不覆盖。不能保证宿主停止推理 |
| WB09-02 双端冲突 · conflict | 旧建议与人工新稿并存，明确保存再出新版 | assist、cases | F/conflict、F/taken | 限定通过 | 两个写入入口模拟竞争，手工合并仍留编辑稿。未开放双 Host 同时写 |
| WB09-03 部分成功和提醒 · 规格 | 报告成功只补复看，节点按人和轮次去重 | assist、records、portability | F/partial、F/due390、F/due1440 | 通过 | R5 已读不等于完成。新增同名节点双向处理、过期稍后提醒拒绝。个人偏好不跨端同步 |
| WB10-01 只用 WorkBuddy · A | 仅 WorkBuddy 从杭州三任务至南京复用 | install、cases、portability | online/zip-empty、D/plan、D/standard、E/usage | 限定通过 | 安装与合成业务分段实跑。杭州决定与交接保留 V3，南京用 V4。未实跑当前宿主全程 |
| WB10-02 同机两个产品 · B | 原端查看报告、对照确认 V5，再返回决定 | saved-reports、portability | G/desktop-original、G/desktop-compare、G/desktop-narrow、G/wb-decision | 限定通过 | 两端实际页面安全轮流，原任务 V4。未存不迁移，未支持同时在线 |
| WB10-03 排除与批准 · 规格 | 核批准范围、独立端影响与排除项 | build-workbuddy、package-workbuddy | G/desktop-report | 待验证 | 只纳入 G 单独获准的原端接续与私有适配，原型和规格不入包。PR 与交付另待授权 |

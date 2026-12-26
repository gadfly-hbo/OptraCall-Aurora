# 第一批实测与交接 · #227

基线、权限和验收口径见 [spec](spec.md)，进度按[任务号](tasks.md)维护。以下是本地工程观测。原 v1.3 的 64 行主表、138 个检查位置和 36 轮原组均未改判。隔离样本没有调用付费模型，实际模型首稿、真实 WorkBuddy 宿主、用户设备当前版本、第二位独立 Agent 接手和 30 案连续效果仍未验证。

## B1-01 · 开工与双端条件

P1–P7 已依次合入 6767326、f04666c、fbcda55、f8e292f、bf0b2e3、60a6b38、829e50a。六单元[结项 #217](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/217)对应 992b00a。后续提炼变更 42a74c0、15bcc66 已在本次基线。保留历史修复前失败。独立端与 WorkBuddy 取同一源码提交，各在独立临时空间取数。Node 26.14.0，锁定安装的 Pi 1.10.0。Semantica 0.7.0 仅为规定版本，本次只跑离线分支。未将未连接当作零命中。无任何 SDK 或 UI 改动。

| 原路径 | 本批观察与已有保障 | 下一批继承边界 |
| --- | --- | --- |
| P1/P2 | 无模型可手工工作。原助手 HTTP 隔离测试核实际 SDK 首发、工具续接、停止与重开，原操作重送不新增提供方请求 | 保留原 owner、授权、选段及工具范围，不能从问答推导长期许可 |
| P3 | 目标事实、版本与 Case 引用回读，引用旧任务不改主归属 | 按目标版本接问题，不能仅按同名串案 |
| P4/P5 | 自办完成、验收、只读范围、已确认知识修订、插件选材与正式确认均有分项回归 | 原文本、建议、本人稿、版本、交接与实际结果各有来源 |
| P6/P7 | 还原不恢复持久模型授权。类型筛选、焦点、只有附件和准确交付正文分别测试 | 新限制须在快照和回执重放前生效。不通过页面操作触发学习 |

## B1-02/03 · 业务事实和存量

| 权威位置（src/server） | 可回查的身份与关系 | 不能据此推出的事实 |
| --- | --- | --- |
| goals、goal-management、case-strategies、root-commands | 目标定义版本和实绩 → Case、策略版本 → 主任务，另有只读引用。按原任务回主案并按目标版本反查策略 | 引用不等于认可，也不会把原实绩移到新目标 |
| brief-commands、assistant-tools、collaboration-commands | 本人稿修订 → 保存的说明书版本 → 实际交接快照及材料位置。原任务和交接版本可反查 | 建议未填回、填回未交接均不能算作实际要求 |
| deliveries、acceptance、self-completions、knowledge-impact | 交付及验收按准确对象版本核正文。自办用任务、完成记录与任务修订。outcomeFact 核原件，confirmedMethod 和 methodImpact 按版本追溯正式采用 | 收到交付不说明原因成立。执行与后续经营实绩仍需显式关联 |
| assistant-policy、assistant-index | 空间与主体下 preferences 的 experiences 按 outcomeKey 定位。忽略可留空文本或保留旧文本，保存经验也写 ignored。复用原键，不把偏好修订当经验版本 | 无独立的经验修订链和办理号。无正文不能造一条认识，忽略不等于禁学。usage 最近 100 条不足以证明完整影响 |
| workbuddy-personal-knowledge、workbuddy-personal-agent | 原代次 WorkLog 按 Lesson id、version、change、sources 找报告和任务。seen 表示看过，selection 的目标 id、version、draft、published、用途和 background 表示选材或实际采用。thread.learned 保护同轮 | 原组合经验按原身份只读保留。归档与停用分开。看过不计采纳。按报告去重不足以支持一报告多问题 |
| reliable-operations、backup-snapshot、workbuddy-personal-backup | 原业务用 operationId、主体和请求核回执，未知先隔离。插件恢复需核空间代次、未决办理、原轮次及恢复后的限制 | 通用回执不会自动重新核验全部当前业务许可。未查到不能据此重办 |

WB06 另由 tests/engineering/workbuddy2-e.test.mjs 的两条旅程核到南京编辑稿 background 是经验 V1，保存后当前说明书仍指 V1，源任务的正式依据仍为 V3，目标任务按分支选 V3 或 V4。停用后本例再次 reuse 和 publish 均被拒，原说明书仍可查。再次交接未验证。该采用证据来自已有回归，探针只核取材和正式化。

双向取证顺序为来源版本 → 认识中的作用部分 → 采用稿次 → 交接 → 执行与实绩。反查从实际办理号回到准确稿次、所用的版本及原件。现状能分段查，缺少贯通的第二层关系。无法精确定位时保留缺口，不能将整份报告默认绑定到每个判断。

## B1-04 · 首次结果与消耗

[探针](probe.mjs)和[本次合成原始观测](baseline.ndjson)包含独立样本 ID、原办理号和版本。各端独立重建甲、乙、丙。任务和当前稿不含答案。旧案通过只读引用关联。独立端观察新 writing 上下文的 eligible，不代表模型已获全部内容。插件以 decision 接收原问题，不代表真实宿主必然选择这个工具。两端取证层级不同，不排名。

| 检查 | 独立端 | WorkBuddy |
| --- | --- | --- |
| 甲乙首次取材 | 保存自办成果后没有自动经验，符合手工零触发。再用原入口对应命令保存并更正，重开保留正文，甲乙方法均未出现在各 12 项可用材料中 | 在隔离会话经 discover、inspect、learn 建立存量。自然问续约两组均未命中，重复仍未命中。另用标题查询才取回对应方法 |
| 丙无历史 | 未混入两组方法 | 首查为空。不得宣称是模型不会编造 |
| 条件更正与回执 | 旧修订冲突，重开不串人。自办同号原请求可回查，改参被拒。经验偏好只有当前内容 | V1 学习，V2 纠正，V3 归档，V4 停用。更正原号重试收到 REVISION_CONFLICT，未重复生效。指定查询能读 V2，停用后不再返回 |
| 验证正式效力 | 经验路径零正式条目。另走甲组正式确认，成功回执重送仍为 V1 | 同样先核零正式条目。另走草稿、核对、确认和同号重试，仍为 V1 |
| 同轮业务 | 没有等价插件轮次，不套用插件断言 | 同轮 learn 后追加 record 未创建任务。命令没有可信的显式委托区分，须解决真实委托被拦与误建任务两面风险，不能直接移除防重 |

首轮 probe-1 在甲组自然问句找不到经验而断言失败。保留原日志和原脚本。probe-2 增补真实业务关联，继续同题，另列指定查询作诊断。probe-3 加入写入量、确认与重试。独立复核指出分步成本不足、旧样本后缀被忽略和负担统计不完整。probe-4 补双端只读观测并保存为可追踪的 NDJSON。原未命中仍为 MISS，脚本正常退出只表示完成观测。旧检索将长问句拆成双字词并要求至少两个匹配，本例只重叠“续约”。不得通过改用户问法、降低全局阈值或强制指定资料解决。

- core 每行依次为操作、动作耗时毫秒、同一只读连接的 SQLite data_version 是否变化、root_operations 净增条数、该步发生内容变化的 assistant_preferences.settings 字节。只在单人隔离样本内解释，读连接跨动作保留，无模型调用。空闲为同装置空操作。首次与重复取材均未观察到 SQLite 提交。独立端甲组忽略、保留、更正分别改写 567、639、654 字节，均无新通用回执。原修订失败重试无新增写入。两端首次正式确认各增一笔，原号重试不新增。coreOperations 是记录时累计值，独立端在另验正式确认之前，插件在其后，不作横向比较。
- metrics 每行依次为操作、receipts.json 字节、是否观察到替换、毫秒、cooperation.json 字节及是否替换。甲组点名首次读取增加 204 字节查看记录，重复读取未再替换 receipts，但仍改写会话文件。甲乙所列操作累计可证的回执文件改写下限分别为 32069、25295 字节。两组均包含报告写入，只有甲含正式确认，均仅统计列出的操作，未纳入一次调用内的中间文件。metrics 时间含观测开销，动作耗时以 core 为准。threadMinBytes 是会话文件对应下限，甲乙均为 11728 字节。相同大小也可能发生替换。
- growth 各列为序号、独立端偏好 JSON 当前及累计逻辑字节、插件每次 learn 结束的回执大小和累计可证改写下限。连续 8 条，前 4 条为 1726 和 9808 字节，全部为 5452 和 36404。两端写入内容不同，非磁盘吞吐对比。实际 SQLite 页写入和设备时延未测。后续采用增量记录，不放宽原 16 MiB 限制。
- 零额外负担单独判。以上命令不等于真人操作。独立端 W5 浏览器在有正文时仍显式保留经验。WorkBuddy 可随轮 learn。独立端 writing 可用材料缺少方法，不推断模型会如何回答。插件原问题未命中，不把点名补查算作自然命中。主动正式化从资料齐备算，W5 既有路径一次明确提交，WB2-E 核对和确认两次点击、一次决定。下列为隔离浏览器脚本实际动作，真实用户全程、真实 Token、实际模型等待及长期收益未验证。
- #223 关闭原判保留。A1 首问 1–2 漏解释个案量，39–40 通过。A2 续问 6–7 误读必要条件，37–38 通过。原主线 27/28、7/8，94 笔请求，16 笔只读虽仅有读工具但含起草说明。历史数据未重跑。R1/R4、精简全文、断言迁移、额外 16 轮均不自动生效。

### 操作与决定分账

起点为已到达下列原业务页面，终点为首次保存结果可见。点击、选择、连续填写各算一次。测试装置准备、自动跳转和断言不计。包含按测试意图主动选择的步骤，不表示最少必经动作。

| 真实页面回归 | 观测到的操作 | 动作数 / 正式决定数 |
| --- | --- | --- |
| assistant-w5，成果已在任务页 | 提炼知识、输入记录、保留为本次经验 | 3 / 0。原保存请求 1 次 |
| assistant-w5，自办任务页到知识 V1 | 提炼知识、智能提炼、确认范围，输入和提交只问，输入和提交调整，撤销，改范围，稍后处理、待处理、继续编辑、接收已确认知识 | 13 / 1。首次范围授权另计在动作内 |
| workbuddy2-e，知识首页到正式版 | 新建、填名称、填正文、保存为草稿、核对并确认、确认正式版 | 6 / 1 |
| workbuddy2-e，已纠正的经验详情到正式修订 | 整理成正式稿、选择标准、保留修订稿、核对并确认、确认正式版 | 5 / 1。前置纠正另有点击、输入、保存三次 |

| 八项负担 | 本地可见证据与未验证边界 |
| --- | --- |
| 日常维护 | 独立端手动保留路径 3 个动作，不能据此证明自动学习。插件 learn 为模拟宿主直接调用 |
| 提炼确认 | 两端保存个人经验均未要求先正式化。正式确认另算，不推断真实会话是否多问 |
| 复盘标签评分 | 上述路径中未操作评分或补标签。长期是否反复要求未验证 |
| 进入管理 | 插件指定查询仅作诊断。独立端未验证不打开管理页时的首答帮助 |
| 内部待核转派 | 旧更正重试冲突，尚无记忆原号自动回查证明，不能把脚本代办计成人工零次 |
| 重复授权 | W5 原范围内只问和调整无新授权动作，跨宿主续接待验 |
| 重复纠正 | 插件换会话点名查询可见更正，独立端偏好正文可回读。未证明真实接手免重复 |
| 重复劝说 | W5 保留并重载后不再显示忽略提示，同一风险的跨案劝说未验证 |

## B1-05 · 实施清单

| 责任 | 最小落点和复验 | 回退与未决 |
| --- | --- | --- |
| B2-01/02 | root-commands、core-storage、knowledge-impact。主体内独立对象版本和带位置的证据关系。读旧记录不修改原件。以同源不同问题、同名异主、甲乙重开为对照 | 旧键保留。不能解析的旧版本不升级。新对象可禁写，不删除新事实 |
| B2-03/04/05 | reliable-operations、root-schema、backup-snapshot。原号与主动查回执均重新核当前资格。限制、删除、防旧档复活先行。撤一项金额仍可用独立方法 | 先验证关闭模型后保护仍在。回退保留限制。缺保护时禁止相关写入与新用 |
| B3-01 至 05 | assistant-sources、原 Pi 会话、插件原工具及共用取证。按问题、关系和当前授权给线索，Agent 自主取舍。分开明确任务和猜测建档，保留同轮防重。用自然原问复测 | 保留原入口和原始失败。新增协议、权限、界面及 SDK 变更另审。拒绝用指定查询代验 |
| B4、B5 | 跨稿件影响、更正与还原演练。按原 30 案核首末案、成本和八项负担，真实接手、模型、宿主分别验 | 回退单一写入路径，禁自动共享。无权限不执行，已办事实保留 |

## 复现与限制

从准确基线和候选目录运行。依赖按锁文件安装，Chrome 使用本机已安装的可执行文件。原始日志由专题 PM 留在本工作树同级私有 evidence 目录。只保留本次合成样本，脚本退出清理自行创建的临时数据。

```sh
node openspec/changes/knowledge-memory-baseline/probe.mjs
node --test --test-reporter=spec tests/server/{assistant-http,assistant-sources,assistant-tools,assistant-w2,assistant-w3,assistant-w4,assistant-w5,assistant-w6,goal-management}.test.ts tests/engineering/{workbuddy2-c,workbuddy2-e,workbuddy-assist}.test.mjs
node --test --test-name-pattern='^SEM disconnected' tests/server/semantic-index.test.ts
node --test --test-reporter=spec tests/server/{assistant-index,case-strategies,root-commands,self-completions,acceptance,workspace-backup}.test.ts
node --test --test-reporter=spec --test-name-pattern='^WB2-A (local archive|corrupt)|^WB05-' tests/engineering/workbuddy2-{a,d}.test.mjs
node --test --test-reporter=spec tests/engineering/workbuddy-runtime.test.mjs
npm run build
node --test --test-reporter=spec --test-name-pattern='^P7 |^P5 extract|^P5 narrower|^WB2-E |^W5 ' tests/browser/{assistant-w5,standalone-six,workbuddy2-e}.test.mjs
node --test --test-reporter=spec --test-name-pattern='^P1.3 appearance|^P6 restored directory|^WB03-04' tests/browser/standalone-six.test.mjs tests/engineering/workbuddy2-b.test.mjs
```

对应日志 control 63、offline 1、recovery 47 和 7、runtime 9、browser 10、model-off 3，合计 140 项定向回归通过。recovery 两组测试输出后 zsh 赋值只读变量 status 报错，保留外层退出 1，测试报告分列。首次工作区默认 Node 不匹配，指定项目现有 26.14.0 工具链后独立离线安装。工程交付、独立复核、CI、设备采用和产品验收另记。

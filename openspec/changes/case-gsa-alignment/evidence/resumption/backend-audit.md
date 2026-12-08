# 后端与现有 Aurora 数据衔接评估

2026-12-08；只读核对 `main 3c5fa0914a853d1fc698d1dbfb5150e127b9344c`。依据本轮 AD01–08、CT01–24、工程规范及 I01／I02A-B-C／I03T-B／I06F／I04H 的规格、结果与实际代码。候选 04 的具体 UI 确认不等于生产已改造。本文只给恢复开发前的影响与实施顺序，不授权执行迁移。

**结论：已有工程大部分可接续，需调整组织模型与其消费者；不应重做 SQLite、文件、Brief 或可靠操作底座。** 当前“Task 独立根”指独立 ID／表／状态，并不支持无 Case。G、Case 内 S、额外 Case 引用、自办完成均需新增正式合同与实现；Project 的活跃功能退役，但原事实、准确版和历史 reader 不能随模块删除。

**工程包建议：独立 Task→Brief→既有 manual 的可空父改造应作为同一集成工程包验收。** 可拆实施子任务，但不能先发布“无 Case 可创建”而让初版 Brief、保存事件、交接预检／提交因非空 Case 约束失败。最小闭环是不选 Case 即可正式创建、保存／重开准确 Brief，并在原 manual 权限内准备／人工记录交接；不依赖先建 G、S 或 Case。Case 首次关联／S／引用可同包或在其稳定合同后接续；G、目标汇总、自办完成和未交付 I04D／验收分别安排，避免把所有新功能捆成一个大重做包。

## 实际现状及处理

以下行号均相对 `/workspace/OptraCall-Aurora`。

| 范围 | 代码事实与证据 | 衔接方式 |
| --- | --- | --- |
| I01 存储／身份 | `src/server/root-schema.ts:9` 当前 schema9；`:17–26` 稳定根字段；`:44–52` Task `case_id NOT NULL`、同 Case Project 复合 FK；`:94–101` 冻结 Case 归属并禁止删除历史。`src/shared/root-contracts.ts:23–35` Task／创建 DTO 仍强制 Case。 | 保 workspace、Task UUID／编号、creator、owner、八状态、revision。改为可空主 Case 与可选同 Case S；不能用“杂项 Case”或前端空字符串绕过。旧 Project 不改名成 Case。 |
| I02A/B Case | `src/server/case-record-schema.ts:9–38` 决定／反馈准确版及显式摘要关系只依赖 Case；`src/server/case-records.ts:48–77` 按准确身份读回。`src/server/root-commands.ts:238–261` Case 结束保未完工作快照、不开关子项。 | 决定／反馈／摘要、轮次、结束／重开机制直接保留。Case 轻建已存在；新增 G／S 不设前置。结束新快照改核直属 Task、Case 节点及真实引用范围，旧 `unfinishedProjects` 和旧结束依据保原义，不能追补成新 Case 事实。 |
| I02C 节点／约定 | `src/server/project-record-schema.ts:3–21` 记录和准确版本归 Project；`:10` 每 Project 一份约定。`src/server/project-records.ts:59–97` 有根／记录版／轮次 CAS、人工完成／恢复／取消、更正、no-op 和事件；`:42` 节点 refs 目前为空。 | 复用版本／动作语义，建立 Case owner 与 Case revision／轮次守门。节点不是 Task，不能按 Task 比例完成。准确 Task／交付依据尚非已交付功能，须补合同和真实消费者。多 Project 归同一 Case 时，不可把多份约定静默压成一份或按最后修改时间取胜。 |
| I03T 组织／父级 | `src/server/root-commands.ts:172–211` 创建强制 UUID Case，owner 按 Project→Case→actor；`src/server/task-management.ts:24` 新工作无条件读 Case／Project；`:69–70` organize 只改同 Case Project；`:29` never 依赖可信出生记录、状态及实际 manual 痕迹。 | 新 Task owner 默认 Case→actor，显式 null 原样保留；无 Case 时直接 actor，不选首个 Case。新增“独立→首次主 Case”与可选 S 的单一领域命令，提交内核 Task revision、目标 Case／S、当前资格；有主 Case 的跨 Case 改挂不开放。S 失配必须拒绝，不能只靠表单清空。 |
| I03T 来源／历史 | `src/server/task-schema.ts:3–35` origins、来源表和事件复合 FK 绑定当前 Case；`src/server/task-management.ts:49–56` follow-up 与决定／约定均要求同 Case；`:60` 详情 parent 不能为空；`:73–77` 过程合并同源事件。`src/server/root-commands.ts:389–408` Case／Project 按发生时语境投影。 | 新 DTO 明确“无主 Case”与“父读取失败”，不混成 missing。把稳定 Task 身份、当前组织关系、发生时语境分开；新事件允许无 Case，旧事件保当时 Case／Project。准确来源不能因后来关联 Case 自动加选／换版；follow-up 的无 Case／后关联规则补到正式合同，不能偶然依赖 null 相等。 |
| I03B Brief | `src/server/brief-schema.ts:3–8,17–24,26–40` documents／drafts／events 都非空 Case 且身份冻结。`src/server/brief-commands.ts:46–70` 新 refs 核同 Case／Project，旧已知缺失 ref 保 metadata；`:107–115` 约定使用者查询按 Project 精确版。 | 保正文、私有稿、不可变保存版、manifest、版本序号和 CAS；调整可空父与新的 Case 约定类型／resolver／usage。尤其 `:27–29` 当前 BriefVersion 的 caseId 取当前 Task，首次关联后不能让旧版被呈现成新组织发生时事实；明确历史 snapshot 与当前组织字段，不重写原正文／manifest。 |
| I06F 文件 | `src/shared/content-contracts.ts:5–20`、`src/server/content-schema.ts:2–26` 只绑定 workspace／actor／operation／content，无 Case／Project owner；`src/server/content-commands.ts:25–35` 保原 intent／content UUID／resume；`src/server/content-files.ts:17–45` 校真实 bytes/hash、安全 fd、fsync 与原子发布。 | 可直接保留。组织变更不搬 payload、不换 content UUID／hash、不清未知暂存、不再造附件账本。Case 引用不扩大当前 actor 的内容读取权。I06F 不等于完整备份／恢复／GC。 |
| I04H 手工交接 | `src/shared/collaboration-contracts.ts:9–17` 快照仍含 ProjectRecord／caseId／projectId；`src/server/collaboration-schema.ts:11–22,55–68` handoff／事件强制 Case 复合 FK 且历史不可变。`src/server/collaboration-commands.ts:49` 新工作强制读父，`:123–145` 事务外读 bytes 后再核 Task／Brief／双 revision 与父资格。 | 适配可空 Case，取消活跃 Project 准入，保原要求收尾与新要求准入分界、单有效执行者、明确采用、停止／权利处置、迟到事实与 UNKNOWN。新自办完成单独定义资格／事实／更正恢复，不借 manual 事实伪造交付、验收或外部停止。 |
| 可靠操作／HTTP | `src/server/reliable-operations.ts:14–32` 请求摘要绑定 workspace＋Host actor＋请求，同键原结果／异载荷冲突、短事务和 COMMIT 未明隔离；`src/server/root-commands.ts:294–297` 原回执限定 actor。`src/server/management-http.ts:21–36` 同源／有界 JSON，`:43–49,89–96,147–151` Project 可写入口仍活跃。 | 保唯一 root_operations 与原请求身份；新增关系／完成动作继续用该能力。旧 Project 创建／编辑／组织／记录写入口及 command 资格须一起退役，不能仅藏导航；保明确只读的历史／准确版／原回执定位。新旧 DTO 必须识别版本，旧 Aurora 回执原 JSON 不改写为新结果。 |

## 三个容易漏掉的接缝

1. **owner、请求指纹与组织不是一回事。** Task 的业务 owner 可空且必须保旧值；Host actor 是可信能力和 operation 指纹的一部分（`reliable-operations.ts:15`），文件读取也按 actor 校验。迁移不能从 Case owner 重算旧 Task owner，不能换 actor 或重算旧请求摘要；关联 Case／S 不改外部责任、Brief 或选材。
2. **准确约定需新写、旧读并存。** `src/shared/task-contracts.ts:6–7`、`brief-contracts.ts:4–8`、`collaboration-contracts.ts:80–81` 的旧 agreement ref／选材 key 都含 Project ID；I04H resolver 在 `collaboration-commands.ts:107–114` 精确读旧 Project 版。新增 Case agreement ref 与准确 resolver，保旧 key／版本／原 metadata 只读解析；不可把旧 refs 批量替换成新 Case refs 或跳 latest。新的承接映射可指向旧来源，用户后续修订才形成新的 Case 内容版。
3. **“无外部痕迹”需要统一、可解释的资格。** `collaboration-commands.ts:31–34` 当前核 manual facts／requests，明确排除 copied／exported／local_terminated；尚无真实 delivery 域。首次关联、自办完成须共同核可信出生、handoff／head／执行者／协作／请求及届时真实交付来源，并区分本地准备与对外痕迹；未知来源不能按查无行放行。保未发送准备快照的准确组织，不追改为当前 Case。不能简单把 draft／ready 当资格，也不能把本地终止当外部已停。

## 新增、退役与数据范围

新增：独立 Goal 及准确目标定义版／Case 主 G 关联历史；Case 内轻量 S；Task 可空主 Case＋可选同 Case S；其他 Case→同一 Task 只读引用及唯一性／去重；Case 节点／共同约定承接；自办完成说明／事实与纠错恢复；同源 G／Case／Task 汇总。`src/server`／`src/shared` 当前没有 Goal／Strategy／正式 delivery／acceptance 表或业务服务；`projects.expected_delivery` 只是轻属性，不能作交付或目标实绩。

退役：活跃 Project 根、创建／维护／结束恢复／组织入口和独立战略工作流；保历史 Project 根、节点／约定全文、旧关闭轮次／快照／事件／refs／Brief／handoff／原回执的只读定位。原战略目前未在这些生产后端域实现，不能把冻结 Demo 或 reference 资料当作待迁正式表。

数据转换对象仅为**已有 Aurora** workspace／schema1–9 根、Task、节点／约定、Case 记录、Brief／稿、handoff／协作、内容 intent／metadata／文件、事件和 operations。不是导入旧 OptraCall JSON、旧 Task 或旧业务会话指针。本轮未打开任何业务 SQLite／payload，实际在用环境、行数、未知操作与冲突存量均未盘点；不能据测试空空间说现有库为空，也不能据历史升级测试说本轮迁移完成。

## 建议实施顺序与验收

1. **先补受影响正式合同和可审阅迁移映射。** 固定当前代码／schema／确认输入；按每个实际 Aurora workspace 在获准副本清点 ID、旧 Case／Project、owner／范围／日期、节点／约定准确版、Task 引用、Brief／handoff、事件／回执及内容 bytes/hash。映射记录“旧对象→新归属／只读保全／冲突／UNKNOWN”，不要求用户逐条重建，只有不可替代的业务冲突才交具体选项。
2. **先稳定身份和历史读，再开放新写。** 设计稳定 workspace＋Task ID FK 与单一当前组织权威，组织变化追加历史；旧发生时 Case／Project 不再被迫等于当前关系。现有 NOT NULL、复合 FK、冻结触发器跨多表，单改 TypeScript 或只加一列不够；必要的受控 table rebuild 仅在副本验证、精确复制保留行值，不重建整个存储平台。更新 `root-schema.ts:159–175` 的逐版 schema 身份与 `storage.ts:95–106,160–177` 的识别／事务升级／校验；保旧有效 schema DDL 及失败保全，不宽放任意库。
3. **先落新关系／Case 记录能力及旧准确 reader，再适配消费者。** 新 Task 无 Case 的创建连同 v1 Brief 原子保存；首次关联／S／只读引用命令在同一事务核 revision、真实父级和资格。同步 Task／Brief／handoff DTO、读取、历史、约定 usage、结束快照及计数。Case 成果汇总只定位原 Task 准确交付及其自身验收；I04D 尚暂停／未接线，不能先填假成果或从 done 推导已验收。
4. **最后切活跃 API／UI与查询。** 退役 Project 写入口，保历史明确提示；同一 Task 只读引用按 ID 去重，主归属／参考分清；无策略的直属行动仍汇总。选材／导出继续只提供本次显式 refs／files／publicSummary（`collaboration-commands.ts:220–224`），关联 Case 或引用 Task 不默认勾选整个 Case、G、S 或共同约定。G 实绩／判断不从 Task 完成率生成。

必验（后续实施时执行，本次未运行）：

- 新空 workspace 无 Case 创建 Task、保存／重开／导出；首次关联前后 Task ID／owner／Brief／准确 refs 不变，原历史仍无 Case，旧回执仍准确；跨空间、S 跨 Case、双主 Case、重复引用、未知／外部痕迹反例。
- 真实 schema9 合成副本及受支持旧 Aurora 版本升级：稳定 ID／编号、原 JSON 文本、正文、准确版、事件与回执逐值对照，内容 bytes/hash 不变，FK／schema／warm reopen；多 Project 约定、同名不同内容、closed 父、缺版／无权／损坏文件均保分态。
- 沿用并扩充现成反例：`tests/server/root-commands.test.ts:128` FK／不可变、`task-management.test.ts:68,97,115` 组织／准确来源／回滚与 UNKNOWN、`brief-versions.test.ts:46,70,120,131` CAS／丢 ACK／旧约定使用者／失读、`project-records.test.ts:42,69,88` 节点／旧版本保全、`collaboration-store.test.ts:36,52,76,81,85,91` 精确外发／await 后重核／原要求收尾／保文件回滚／原操作／原语境、`content-store.test.ts:31,65,85` 原 bytes／intent／UNKNOWN。旧“Case 永不可空／不可首次关联”等已被覆盖断言要定点替换，同时保跨空间和单主归属保护，不能整组删测。
- 并发 Task／组织／Case-S／Brief／协作基准变化，事件插入失败整体回滚、COMMIT ACK 丢失后原 operation 查询、取消与迟到结果、局部读取失败；随后按完整适用检查、独立复核及真实产品截图门禁交付。历史工程 PASS 不覆盖新的可空组织与迁移合同。本轮统一 baseline 由主评估执行，未重复全量 check。

## 冲突及失败回退

多 Project 的 owner／范围／日期不等于 Case 当前属性；相异共同约定不能拼接覆盖，节点同名也不能按名称去重。保来源分组、准确版与只读原件；确定映射的先迁，冲突保未决定位，不假报全完成。旧 Task 已交接或资格未知，不借 Project 退役搬责任、换要求或重启。旧 Project 关闭不能变造 Case 关闭。

实施前保可恢复的固定副本及内容／intent 清单，在副本注入升级中断、SQL 失败、COMMIT 未明、文件缺失和并发；schema／FK／准确读取／原回执关键项失败则不开新写、不切正式服务。已可靠发布却未关联文件按原 intent／operation 核对，保持 UNKNOWN，不删原件或造新 operation 重做。未切换副本可弃用候选副本；切换后若已有新增业务，停受影响写入、保新旧库／文件／所有新增回执，在兼容副本验证恢复或前向修正。旧 Host 会拒绝新 schema，源码回退不等于数据回退，禁止拿旧快照覆盖新工作；I06F未提供完整一致备份恢复，正式转换前需把本次使用的备份／恢复方法具体核验。

本轮仅生成此评估；未修改仓库／正式规范／生产代码／数据库／依赖／GitHub，未访问 Mac、启动 SDK／模型／云或运行服务。I04H 的历史待办与后续实际交付并存，以 `docs/development-plan.md:5` 的最新已交付覆盖为准，不重复实施；本文也未重新核 GitHub CI、设备采用或全产品验收。

# KC1 完整候选非作者独立复核

结论：**REQUEST_CHANGES（2项P2字段形式化缺陷）**。本完整候选的其余实现、权限及无UI影响核定通过，但不能将当前合同冻结交付。受核候选为 `fe2374570b950b8cb8a1d7ac846219f5db76c220`，基线为 `8427732de6516b76da7c1faf16bc323751bc3775`，完整差异 **67 路径**。本结论不把尚未齐备的该候选 head/PR/main CI、PR/合并及工程回执记为完成，不代表 KC2/3/4、SEM/KC5、KC48全实现或第3/4步完成。

复核者 `/root/kc1_cold_review`。只读独立聚焦上下文；本人不是实现作者，也没有修改源码、测试、规格、依赖、分支或共享 dist。独立脚本、结果和本报告只写 `/workspace/artifacts/kc1-cold-review/`；没有建立 worktree/永久源码副本，没有运行 Chrome、完整核心/launcher、设备/真实模型/凭据或上游写入。最终工作树仍仅原未跟踪 `attachments/`，未读取附件内容。

## 基准与完整范围

本人先实际读取根 AGENTS、完整 `docs/engineering-workflow.md`，原 `reference/optracall/openspec/changes/management-hub-knowledge-contract/spec.md` 与 tasks，再读本包 spec/tasks/reuse/result、当前 JSON/JCS/工程导入边界与 build 脚本，以及 GitHub 工单60正式正文和领取评论 `7615316194`。由已批准 KC01–48、KC-I01 和正式 KC1-01–12独立导出下列预期，未以作者测试或摘要替代验收基准。原 reference 的“未实施”保留为旧文档当时身份，不据此重开已批准选项。

完整差异包含固定合同6文件、server验证叶/shared DTO、长期测试及最小fixture、package/lock，以及活动入口/索引、本包过程证据与前M最终工程事实/CI/取消UNKNOWN保全。67项已全部实际读取并独立 SHA256；`candidate-files.json` 为逐文件身份，`full.diff` 是包含 binary 标记日志实际文本的完整导出，901615 bytes。不是仅核目录或 HEAD：在实跑之后又逐项重核67份bytes不变及完整HEAD；staged/unstaged无变动，只有原attachments未跟踪且不属候选。

唯一工程规范、reference/冻结输入、CI、全部 scripts、既有生产UI/CSS、业务Store/commands/routes/SQLite均未改。活动coverage仅将KC1从pending记partial，保KC2/3/4、G/REFS/WH/OLOCAL和阶段4责任；result明确历史准备与后来实施的时间身份，并未提前记录已合并交付。生成task-index的partial文字不视为最终工程结案。

## 本人实际执行及证据身份

本人独立运行 `independent-probes.mjs`：**63组 PASS、exit0、Node26.14.0**。它不是调用作者的测试名称计数，独立建立输入和预期，实际覆盖最小10bytes/SHA、独立排序键摘要、版本/准确兼容、外来namespace不变可信、伪造接收侧字段、完整来源/rights/location/外部时间、日期和已知/未知偏移、超精度时刻、路径/Unicode碰撞、部分条目保留、UUID别名重复、来源冲突、缺声明文件与未知语义的分维、准确依赖声明冲突、严格JSON/重复解码键/非法Unicode/非有限数/注释、4MiB/深度/100001节点限制、声明式语义/悬空引用/固定谓词及三种assertion、扩展和prototype形似内容不执行。原输出在 `independent-probes.log`，逐组结果在 `probe-results.json`，脚本原字节随本报告保留。

本人另串行运行 `entry-graphs.mjs`，直接使用项目现有 esbuild **write:false**、metafile：server/main **65** inputs、client/index **7** inputs、client/app **93** inputs，三者均构建成功，均无 KC1叶/合同/Ajv/ajv-formats可达。`entry-graphs.json`保全部输入，不只文字断言；没有写/复用共享dist冒称本人的新构建。

两项运行均用以下既有自有subreaper和受限线程环境，严格串行；没有清理别人的进程。未出现本人运行失败、取消或跳过：

```
python3 /workspace/artifacts/aurora-subreaper.py env GOMAXPROCS=2 UV_THREADPOOL_SIZE=1 NODE_OPTIONS=--v8-pool-size=1 bash scripts/run-with-node.sh node /workspace/artifacts/kc1-cold-review/independent-probes.mjs
python3 /workspace/artifacts/aurora-subreaper.py env GOMAXPROCS=2 UV_THREADPOOL_SIZE=1 NODE_OPTIONS=--v8-pool-size=1 bash scripts/run-with-node.sh node /workspace/artifacts/kc1-cold-review/entry-graphs.mjs
git -c core.preloadIndex=false -c index.threads=1 diff --check 8427732de6516b76da7c1faf16bc323751bc3775 fe2374570b950b8cb8a1d7ac846219f5db76c220
```

本人 Python 逐文件核验另完成：旧lock既有非根package对象 **0改动**，总新增闭包 **6项**；重新从官方 npm registry 只读取得 Ajv8.20.0/ajv-formats3.0.1精确metadata，分别核官方仓库/MIT，准备目录真实tarball的SHA512同时等于当前registry及lock的SRI；再逐文件比官方tarball与实际安装目录，Ajv **466**、formats **15**文件bytes全部相同。6项闭包实际package版本等于lock，无改造官方包。作者manifest的 **29份**被索引原证据实际hash全相同。详见 `static-verification.json`。本报告的“官方原包一致”是本人实际核对，不只是引用作者provenance。

作者原证据另列：归档完整核心 **311/311**、type/bounds/build/smoke/audit0及定向合同14通过，由作者执行，本人已读原log并核manifest字节，**不记为本人跑311/14或完整check**。完整核心之后才追加100001节点断言，作者明确原完整核心没有覆盖新断言；本人63探针独立实际跑过该边界。作者浏览器和远端该候选CI在本复核期间由PM跟踪，未纳入本人PASS计数；最终工程交付仍须实际head/PR/main证据。没有用部分PASS降低原完整检查要求。

## Actionable发现与真实反例

完整diff与63组独立检查之后，作者提供media_type/URL可疑字段线索；本人重新从原KC-I01字段类型形式化、KC14来源字段及字段表“字段组合按实际形态校验”核定，另自建7个真实反例，全部实际跑过当前公开inspectKnowledgeDelivery。来源线索为作者，不把作者提示冒称本人首发；以下结论、反例与影响由本人独立核实。原未发布首稿PASS已保存为 `report-unpublished-first-draft.md`，被本发现和当前结论取代，不追溯说它已有这些覆盖。

1. **[P2] 文件媒体类型接受非MIME值。** manifest `$defs.file.properties.media_type` 当前仅非空string/maxLength/pattern\S，因此 `plain`、`application/`、`application/json\r\nX-Fake: yes`、`application/\u0000` 全部使公开inspector返回structure=valid。manifest文件类型是外部生产者必须提供的机器字段，正文body虽然被enum保护，证据/语义等file仍会把无效类型冻结为受支持合同。这不是正在发生header注入或执行，但属于KC1-01/04/10字段形式化缺口。需校验合法媒体类型语法（兼容预期的合法参数），拒非法token/control，保原值、不动态执行。
2. **[P2] 来源URL接受无效绝对地址。** `$defs.source.properties.url` 的 `^https?://[^\s]+$` 允许 `https://\u0000`、`https://[invalid-host`、`https://#fragment`，公开inspector全部structure/itemState=valid、无对应错误；三者都被实际标准URL解析拒绝。来源字段意义是可定位准确URL，不能以有协议前缀代URL字段类型有效。需用标准URL/URI验证并核HTTP(S)目标，拒control和畸形host；不发请求、不默认改写输入、也不凭URL声称原件已保存。

7个完整输入变异及结果保 `media-url-counterexamples.mjs/.json/.log`，Node26.14.0、exit0。63组先前反例依旧实跑PASS，但它们没有覆盖以上字段，不能推导这些字段也通过；需要作者修复并定向/完整适用检查后新候选复核。无生产连接，故当前没有证明可利用的网络/header副作用；缺陷优先级是P2合同正确性。

## KC1-01–12逐项矩阵

| 条目 | 独立导出预期 → 实现/实际证据 → 结论 |
| --- | --- |
| KC1-01 | 产品固定2020-12 manifest/semantics、准确兼容表、可读字段/谓词字典；已批准必需/可选不转成轻接收门槛。两个Schema固定$id，additionalProperties严格，extensions限定命名空间；dictionary逐字段列必需性/结构/含义。shared声明browser-safe。兼容只认单一准确组合；本人正常/未知核心/扩展/伪造actor等实跑通过；固定字段形式化仍受上述2项P2阻塞。 |
| KC1-02 | 真执行严格bytes/JSON/JCS及结构边界；parseStrictJson与canonicalJson直接复用当前原语，4MiB先限输入、规范化拒非法Unicode/非有限数/深度>64/节点>100000；未改原输入，不执行toJSON/getter。本人BOM/重复解码键、非法Unicode/NaN或Infinity等语法、注释及100001节点/深度/bytes反例实跑，PASS。解析器本身的JSON.parse与词法过程仍受4MiB硬上限，不宣称流式读包。 |
| KC1-03 | producer/namespace UUID声明与可信身份分开，ASCII ID1–128、正safe整数准确版本；版本不自动补latest，同名不合并，固定组合不猜0.1.x。item独立namespace允许代装，重复准确身份经UUID大小写等价比较拦阻，指纹仍对原声明JCS。本人MAXSAFE/拒字符串或范围/不同namespace/兼容/重复身份实跑，PASS；实际来路核验和可信映射尚未实现。 |
| KC1-04 | manifest、snapshot/body、source/rights/location、validity、外部确认、dependency/semantics/verification各字段形式化，按原declared值保全。正文仅MD/TXT+full/excerpt/summary；来源不凭链接称已保存。已知同精度范围检查，不猜日期时区、未知偏移、闰秒顺序。来源id/页码冲突可见，未知分类保原值。本人完整可选字段、错误日期/精度/偏移/范围/来源反例通过；media_type/来源URL2项P2未通过，没有把结构有效误叫真实文件/许可/专业质量通过。 |
| KC1-05 | 六类声明对象、固定九谓词及explicit/candidate/inference、准确来源/依赖/条件/局限；未知组合unsupported，独立正文不因该语义变成整体失败。对象/声明重复和内部悬空引用检查；没有关系逆推或循环展开。公式文本/IR/脚本形似数据及schema URI均不运行/下载。本人合法自环、三assertion、缺来源/外部未核/悬空/未知谓词/形似代码实跑，PASS；支持的是交换结构，不是Semantica引擎或专业计算。 |
| KC1-06 | manifest完整JCS摘要、条目JCS({namespace,item_id,item_version,snapshot})、真实载荷/transport/local指纹分身份。declared_fingerprint排除自身，收到后重算比对；路径只在manifest，正式snapshot变动改条目指纹。本人独立排序键SHA复算、包装路径改动、声明自身/版本保留及作者相应断言源码核对，PASS；既有本地知识fingerprint未改。 |
| KC1-07 | errors/DTO分结构、载荷、来源、知识、语义；当前所有结果固定payload/dependencies not_checked、source unverified、knowledge/semantics not_requested，未知不补0/今天/成功。未来receipt DTO引用既有LocalActor/StoredContent而非新造写入口，输入schema不接actor/workspace/accepted/ready。本人伪造字段和状态实跑，PASS；没有真实accepted/ready/receipt副作用。 |
| KC1-08 | 已批准50MiB/250MiB/2000/25MiB容量常量与schema对应；声明文件数/单文件/总展开量、路径规范化冲突、准确条目重复及有界结构实际检查。本人路径/Unicode碰撞/节点/bytes边界实跑，作者最大2000文件/条目测试源码及原log另核，PASS。ZIP/links/encryption/目录/E实际读取、未声明载荷保全和依赖闭包仍KC3，本包没有执行这些能力。 |
| KC1-09 | 原批准最小JSON、`# Example\n`10bytes/hash完整一致；fixture README/expected说明范围，非KC2全套生产包。长期14项为schema/validator真实执行，覆盖同版异文、错误维度、部分条目/未知语义等适用合同反例；本人另63组独立运行，PASS。KC47三类完整正常包、并发/unknown实际接收机制、真实专业效果继续后续。 |
| KC1-10 | 不侵入生产Knowledge/原件/operation/SQLite/UI；官方Ajv准确依赖且server-only，无任意输入Schema编译。本人完整diff、全src引用及三生产入口实际构建图证明未接线；官方包481份实际bytes、lock零旧包改动和6项闭包核对，PASS。require-from-string是官方可信编译器闭包，不是业务执行入口；当前未向其提交外部schema/公式/IR。 |
| KC1-11 | 复用当前canonicalJson/parseStrictJson和node:crypto SHA256，不迁旧可变DomainReferenceStore/App/JSON账本，无独立Runtime/Agent实现。Pi1.4.0/Semantica0.7.0及既有工具链零变、未安装SDK；没有三仓/Task/Case/模型/云前置。完整diff/调用图与reuse基准合读，PASS。 |
| KC1-12 | 本次完整67路径独立只读复核、该矩阵/职责检查及无UI影响核定已完成，2项P2须修复重核；无UI影响核定本身PASS。实际候选CI/PR/main、合并/精确回读结案仍由PM在工程出口兑现，当前不把它们勾成完成。本报告不支持当前合同候选开PR/交付；允许继续授权内修复，不表示工程已结案。 |

## KC-I01与适用KC48映射

| 批准条款 | 本候选核定及后续责任 |
| --- | --- |
| KC01–03 | 离线manifest入口/UTF8/相对路径/JSON合同及byte限额已形式化；ZIP、目录、准确E文件实际读取和原bytes保全不在KC1，KC3继续；普通轻接收未受影响。 |
| KC04–08 | 固定schema/准确兼容、生产声明、ID/版本、完整根字段/文件声明、容量与路径冲突核定PASS；签名/来源核真、链接/加密/解包/未声明载荷/真实hash不冒称已实现。 |
| KC09–16 | 最小条目/正文、未映射分类、正式metadata、时间未知、来源准确位置/权利、外部确认均在schema/DTO；hash一致≠真作者/许可/企业制度。接收侧人员/时间/效力不由包写入；来源URL字段上述P2仍待修复，其余边界通过。 |
| KC17–21 | 固定独立语义交换schema、六类型/稳定id/三assertion/九谓词/准确外部refs与来源/条件/业务时间；公式IR只作数据，不直接使用Semantica存储或自动投影，PASS。未知来源仍警告+unverified，校验通过不叫已确认事实。 |
| KC22–24 | 准确依赖正safe版本/期望指纹/required_for/strength及scope声明、验证材料digest/用途/依赖形式化；不联网取依赖、不执行材料。真正闭包与资格以及所选坏语义实际启用处理仍后续，PASS本包声明边界。 |
| KC25–28 | 固定兼容集合、不自动minor、JCS/原bytes摘要分离、条目/包身份与升版责任清楚。验证器不自动递增外部版本/改写snapshot，PASS。 |
| KC29–32 | 可重算声明指纹与重复准确身份冲突已检查；跨次接收同版冲突、可归属来源映射/本地版/重打包历史与企业适配属于KC3/4，不因纯库存在虚报完成。 |
| KC33–40 | 材料/知识意图、预览/选择、并发、事务、可靠operation/unknown/重试均未接生产；future DTO不制造行为。不替换现有knowledge command或让普通用户填写机器身份，符合KC1范围。 |
| KC41–46 | 当前预检与未来接收receipt DTO分开；源/完整性/企业效力/语义/专业质量分维，接收资格/批量正式结果/取消/备份恢复仍KC4/集成包。无导入成功、备份覆盖、云生效或权限放行的虚假事实。 |
| KC47–48 | 只完成KC1可复算最小样例与合同机制反例，不以63/14/311证明真实领域效果；KC2完整包、KC3安全读包、KC4正式接收及SEM/KC5继续。没有订阅、抓包、强制签名、包执行、直写云、写MCP或新云接口前置。 |

## 职责、复用与权限专项

| 检查 | 实际代码/证据及核定 |
| --- | --- |
| Host管环境 | 新叶仅固定产品文件readFileSync、严格数据检查与SHA；输入path只成比较key，不作输出/读取位置。无文件载荷、DB、HTTP写口、业务授权或动态URLschema加载，PASS。 |
| Agent自主方法 | 没有新增硬编码管理流程、Agent循环、工具调用或专业执行；当前合同检查不代Agent决策，不要求新增人工逐字段/逐边审批，PASS。 |
| 优先复用Runtime/Pi | 此切片无需会话/模型/工具链；复用既有JSON/JCS/合同原语和官方标准验证器。无重复Runtime、prompt runner或提前Pi/Semantica安装，PASS。 |
| 减少人的操作 | 纯库无新增正常用户动作，无Task/Case/三仓/模型/云依赖或要求用户填写ID/成功状态；后续明确接收选择仍按KC4，不在本包制造交互，PASS。 |
| 新权威与可变账本 | 外部namespace/item版本/fingerprint只是声明；receipt output使用接收侧actor/local refs。没有迁旧同版本补正文/合并规则或替换既有Store，PASS。 |
| 官方来源与真实采用 | 两个官方精确包、481文件原包一致、6项闭包、lock旧对象零改；官方来源MIT及actualSRI由本人核，不把先前metadata准备称已采用。无工具链/SDK改造，PASS。 |
| 权限与副作用 | 无外部schema编译/执行/网络、模型、云、备份或生产资源；本人仅获准源码/公开registry读取及隔离输出。attachments、凭据、两Mac/上游未访问，PASS。 |
| 正常/坏/未知状态 | 不伪造资格、时间、accepted/ready，错误只给受限pointer/code/scope/severity不泄露原payload；缺语义/未知语义与正文分开，原失败/取消保持，PASS。 |

## 无UI影响与前M静态保全

**本候选不适用新的冻结04浏览器阅读/产品截图门禁**，依据不是目录名：完整diff只有两份新src叶，既有所有client/CSS与生产业务接线、CI/构建脚本不变；全src/脚本引用搜索仅发现本包测试消费，三生产入口真实esbuild图进一步证明没有KC1/Ajv运行可达。shared receipt DTO只有type引用，未接现有消费，新增package均无本产品入口副作用。因而本次不会改变页面、默认选项、导航、数据范围/状态、正式保存或产品构建的可见行为。本人没有用Demo/仿制页面制造无效截图，没有声称新候选产品已由用户逐包验收；连续授权覆盖等待例外仍沿原决定。

前M新增10个静态路径是8份实际CI日志与两份独立报告，另result/tasks回填最终工程事实。本人读原log完整bytes及归档报告，抽取 checkout身份/核心浏览器计数/原cancel至 `prior-m-ci-extract.json`，核原PR首轮172pass/1cancel/UNKNOWN未改成首轮全绿，attempt2、head/main的297/173结论与相应日志匹配；Node25未谎称跑浏览器。两个Node25 alias日志字节相同有实际SHA证据，不把alias说成另一次重跑。原静态a8报告与MAIL失败复核保留原受核范围，未冒充本KC1执行。未改旧1bc产品、测试、阈值或原证据，也未据旧PASS替代KC1新检查。唯一工程规范和冻结输入仍原bytes。

## 出口与限制

先修2项P2并复核新完整候选，再按现有授权完成实际head/PR/main CI、PR/合并/回执及同包静态归档；这些是工程门禁，未到不能提前称完成。若后续只保全本报告原字节、CI原日志并更新同源结果/进度，可做最终静态差异核定并保受审fe身份；若改变产品、schema、依赖、输入、配置或验收标准，须重核受影响范围。

本人未重跑完整311核心/173浏览器/审计，作者与CI应分别按实际SHA报告。63独立反例和生产入口构建只证明上述受验边界；不证明ZIP/真实载荷/依赖/来源许可/本地正式接收、真实语义引擎、专业知识质量、备份恢复、设备采用或用户产品效果。报告及脚本当前在隔离artifacts可实际读；持久移交须由PM原字节归档并提供接收方法，不把本地路径/hash单独当已完成归档。

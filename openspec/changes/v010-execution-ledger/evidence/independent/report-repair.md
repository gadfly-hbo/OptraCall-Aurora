# v0.1.0 总账完整新候选独立复验

结论：**PASS，两项 P2 均关闭，无新增发现**。此结论仅是总账候选的独立工程复核，不代表 0.1.0 产品、真实服务、PR／CI、合并或设备采用完成。

## 固定候选与只读范围

- 非作者：`/root/v010_ledger_independent_review`，继续沿初次独立上下文复验，未参与作者修复。
- 基线：`8b8f18c2601feeed81c2971a09345ae929e44e3e`。
- 原候选：`d635aed700f241fa31e26cec11e74c9fc50571cd`，初次 FAIL 原报告完整保留。
- 新完整候选：`e22b779dd48310402fb28b1abb8b695e61422bba`；初末 HEAD 匹配，staged／unstaged／untracked 均为空。
- 初末全部 **1575 个 tracked 文件** SHA-256 一致；源、测试、规格、批准输入、作者证据和 Git 全程只读。临时验证及报告仅写 `/workspace/scratch/v010-independent-review/`。
- 没有安装、启动产品、使用浏览器、访问 Mac、调用模型／SDK／云／市场、Git 写入或外部写入。

## 完整差异检查

独立读取 d635aed→e22b779 的完整 9 文件差异。变化仅包括：校验器独立来源布局规则及反例、自主权威的归属校验、8 行责任包及对应生成索引、总计划／结果／进度、3 份初次报告与 RED/GREEN 归档。相对 main8b8 完整候选共 11 文件，仍在原工单领取范围内。

747 行的 `source/line/requirement/status/evidence` 均与原候选及初次独立批准预期一致；仅 DM01、DM02、TA02、BE01、BE02、EN01、EN02、EN09 的 `packages` 变化。34 包的范围、状态、验收、依赖、证据及来源选择元数据全部未变。没有削弱验收、改变产品范围、引入新授权或把旧失败改成通过。

## F01 复验：批准目标列自证已关闭

新脚本用 `SOURCE_RULES` 独立固定来源路径、类型、编号表达式和批准列，并在读取要求前核定完整 source 集合。T/B 固定第 2 列，其他要求布局与独立批准提取一致。

复验没有只信作者 `--self-test`。独立脚本再次执行原始 84 行 T/B 错列＋同步旧正文的内存变异，新 `check()` 按预期拒绝 `approved source layout differs`。额外分别改变 path、kind、id_pattern，以及删除／重复来源也以同一正确原因拒绝；正常完整候选通过。不存在以 unrelated error 冒充该反例失败。

原脚本的错误接受和初次候选当前行原本正确的区分仍保留；归档 `wrong-column-red.txt` 与独立原始复现一致。**F01 CLOSED PASS。**

## F02 复验：未完成行归属已关闭

8 行保持原 pending／partial，没有批量改 completed：

| 条目 | 新增后续收口责任 |
| --- | --- |
| DM01 | I02B、I02C、I03B、REFS |
| DM02 | I06F、KLOCAL、CLOUDMCP |
| TA02 | I03B、I04A、KC4 |
| BE01 | RELEASE |
| BE02 | I02B、I03T |
| EN01 | RELEASE |
| EN02 | RELEASE |
| EN09 | RELEASE |

这些责任与记录／文件／知识／事务／后续消费者及发布证据相符。总计划明确 EN09 的 RELEASE 责任仅核来源／发布证据，不能重复 Mac 施工；设备权限未扩张。

独立遍历全部 747 行，未完成而全部责任包已 delivered 的记录为 **0**。逐条恢复上述八行各自原始责任包，新校验均以对应 `unfinished row has no open owner: <ID>` 准确拒绝。有效责任包检查先于状态索引访问，不借 KeyError 等无关错误通过反例。**F02 CLOSED PASS。**

## 覆盖、归档与非运行时检查

| 实际检查 | 结果 |
| --- | --- |
| 独立批准预期与候选 747 行 ID／原文／路径／行 | 全部一致 |
| 12 组／112 主条目／542 子决定 | PASS，T/B 目标列正确 |
| CPT38、KC48、CPT-V9、KCT-V8、IN7、R15、TA9、71 复用行 | 各自计数不变，原文一致 |
| 34 包依赖与责任 | 无环；未完成行均有未结包 |
| 状态与原证据 | 12 delivered、41 partial、694 pending，不变 |
| python3 scripts/check-v010-coverage.py | exit0 |
| python3 scripts/check-v010-coverage.py --self-test | exit0，两种反例按正确原因拒绝 |
| 独立 84 行原始反例、5 种来源变异、8 个原始归属反例 | 全部准确拒绝 |
| git diff --check main8b8..e22b779 | exit0 |
| Python 编译 | PASS，cfile 隔离输出 |
| 11 文件严格 UTF-8／实际非转义 Markdown 本地链接 | PASS，822 处可读、零缺失 |
| v13 106 snapshot 输入／source-manifest 1023 文件 | 全部 SHA-256 匹配 |
| 初次 FAIL 报告归档 | 与隔离原件 cmp／SHA-256 完全相同 |
| hashBeforeAfter／最终 Git 状态 | 1575 文件不变，干净 |

初次报告 SHA-256 仍为 `1d0c398b7fc20407c79eeaf7a3e883d49f8e396c91cc652a943d8665d626edd5`，已逐字节归档为 `openspec/changes/v010-execution-ledger/evidence/independent-initial.md`；原始隔离报告、反例和失败结果未改。新结果准确写明“修正候选待复验”，没有预填本次 PASS 或未来 PR／CI。

**UI 截图门禁有依据不适用，原核定继续有效。** 相对初次候选和 main8b8，`src/tests/运行配置/依赖锁/构建/CI/冻结输入`均无变化；新 Python 校验和自测没有产品入口引用，仅操作总账／内存反例。没有产品行为、可见页面或样式变化，不要求无关实物截图。后续 I02B 等 UI 编码前真实浏览器阅读、DOM/CSS／生产映射、独立实物对照及 PR 前明确候选截图确认仍保留。

初次完整复核的职责／复用、真实服务／费用权限前置、外部专业生产与条件能力不扩张、I02B 下一项、Mac 不访问等结论均由本次完整差异核定保持。此前已读 Issue #3/#6/#8 的交付记录无本包新状态变化，不将旧 CI 当本候选 CI。总工单 #10 的持续目标未减。

独立复验程序：`reverify-repair.py`；原始新输出：`repair-checks.json`；读集：`repair-hash-before.json`、`repair-hash-after.json`，均在本隔离目录。后续可按既有授权进入适用 Git／PR 和实际 head/main CI 流程；若仅再归档本报告／更新进度，仍需核最终候选的纯记录映射，不能把记录 SHA 冒充新的产品构建或实物身份。

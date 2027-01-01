# 当前 UI 基准与正式增量

## 现行依据

1. **先看实机。** 设计、制作 Demo 和开发前，先查看 Mac mini 上受影响端当前实际运行的页面。独立端看实际入口与页面，Aurora for Buddy 看 WorkBuddy 内的真实面板。涉及联用时两端都看，记录版本、入口、布局、控件和关键交互。
2. **按批准范围确定改动。** 逐页核对最新已批准的产品规格和当期增量 Demo。明确变更处按批准方案验收，其余沿用实机现状及仍有效的业务合同。实机与批准要求有差异时列明差异，不能把现状偏差当成新决定。按最新明确用户决定处理冲突，未解决部分保留待核。
3. **只在追溯时查旧版。** 候选 04 等历史原型保留原件、摘要和批准记录。常规设计、开发、返工、交接与独立复核均无需打开、操作、截图或对照旧版。实机或当期输入缺失时不得用旧图替代。保留原件完整性检查和历史自动化回归，其结果不作为当前 UI 走查依据，也无需人工重复查看旧图。

按[工程规范](engineering-workflow.md#冻结-ui-阅读与开发要求)实际操作、记录 DOM/CSS 和生产映射，并执行[独立实物复核与 PR 前确认](engineering-workflow.md#冻结基准逐项复核与-pr-前截图确认)。实机现状、批准的 Demo 和候选产品截图分别取证。

## 已批准输入索引

按受影响范围选用。后续获批增量仅覆盖明确变更的部分，版本号在各自产品和阶段内比较。

**独立端 GSA 第一阶段 v0.1**　[冻结范围和原件](gsa-phase1/README.md) · [V2 意图讨论至确认提交](gsa-phase1/v0.1/demo-v2/Aurora-GSA-v2.html) · [V3 提交后接续](gsa-phase1/v0.1/demo-v3/Aurora-GSA-v3.html)。第一阶段按 V2 及获批方案核对，V3 用于后续衔接，不替换首轮首页。仅覆盖五入口中明确调整的交互。2027-01-01 产品方案、交互基准和[详细开发计划 v0.1](gsa-phase1/development-v0.1/development-plan.md) 已冻结。计划归档完成后仅启动 T01–T03。

**Aurora for Buddy 极简化 v0.1**　[冻结专题、方案与可点击 Demo](../openspec/changes/buddy-minimal/spec.md) · [执行清单](../openspec/changes/buddy-minimal/tasks.md)。仅覆盖个人及本机联用面板的明确增量。独立端、业务契约与其他宿主保持原范围。

**独立端五入口 V1.2**　[冻结基准与覆盖范围](../openspec/changes/standalone-five-v12/spec.md) · [执行清单](../openspec/changes/standalone-five-v12/tasks.md)。首页、任务、日历、Case、知识；星图仍在 Case 内。运行采用另核。

**双端联用 S4 · V0.7.8**　[产品规格、接口、清单及双端 Demo 摘要](../openspec/changes/buddy-s42/frozen.sha) · [联用规划](../openspec/changes/buddy-s41/spec.md) · [联用办理与交付](../openspec/changes/buddy-s42/spec.md)。按本次获批场景核对对应端。摘要用于定位原件，往期走查记录只说明当时的验证范围。

## 历史基准与阶段记录

以下版本、授权、界面映射和验收要求保留当时语境。文中的“当前”“本轮”仅指各自阶段。

**独立端六单元 V1.1**　[冻结输入与覆盖关系](../openspec/changes/standalone-six-p3/spec.md) · [阶段验收](../openspec/changes/standalone-six-p3/tasks.md)。任务、Case、知识三入口，Case 下设目录与星图。P2 已合入，P3 获准，后续阶段保持原计划并按三入口回归。下方旧版记录按当时状态保留。

**独立端六单元 v1.0 增量（2026-12-24）**　[批准输入及覆盖表](../openspec/changes/standalone-six-p0/result.md)优先于下文 04、MU、CA 和 AV 的对应界面与交互。任务起步，任务／Case／星图／知识四入口，星图默认铺满，视觉 A，辅助只显示 ✧。原投影只读，图内操作委托有权原对象。未覆盖业务语义、品牌及工程门禁保留。仅 P0 获准，尚未切换产品。

**本轮交付与停止点：** 用户授权的 GCORE（PR39）→ CASE-S（PR41）→ SELF（PR43）→ STAR（PR45）→ I04D（PR47）→ I04A（PR49）已按各包范围完成产品工程交付；最后产品 main `8a9a0fda38dec46ce28773376825e99595b5de30` 的实际 head／PR／main CI 齐备，见[工单48产品回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/48#issuecomment-7595185180)和[I04A结果](../openspec/changes/cpt-i04a-acceptance/result.md)。现仅收尾同包静态台账／证据，完成后停住，不自动领取下一功能包。C09-2执行者轻筛、C14-2完整待处理由WH继续，T06-6通用后续Task旧要求选择由REFS继续；Pi／知识／云／市场／发布仍按后续责任，不把本轮交付当整个0.1.0完成。两台Mac未操作。以下此前阶段文字保历史身份，最新工程关闭及静态收尾CI以[工单48](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/48)最终回执为准。

**2026-12-10 历史授权：** MAIL 已由 PR37/main `e3b8972c8b7f18fe6265f32a5ac5e805615f513d`及[工单36最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/36#issuecomment-7554482290)交付。用户明确要求顺序完成 GCORE → CASE-S → SELF／STAR → I04D → I04A，每包复核、Git／PR／实际CI／合并后继续，完成阶段1和2后停住，中途不暂停要求用户确认。该明确决定仅覆盖本轮六包的逐候选用户确认，当时仍要求实施前用真实浏览器走查候选 04、提供真实产品截图和完整候选非作者复核，不伪称用户已验收产品。GCORE 已由 PR39/main `4725e91163aea87f1fcb40ca6d1743cd68791445`及[工单38最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/38#issuecomment-7583274827)交付；CASE-S 已由 PR41/main `d8eed1d30d8772d6a97582ad4cf6f6fb1f4aeb28`及[工单40最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/40#issuecomment-7585404808)交付；SELF 已由 PR43/main `489e30bdef1bab15539a5a6da80374ef3c7e18b0`及[工单42最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/42#issuecomment-7587137391)交付；STAR 已由 PR45/main `c84a67b49124183d7ec878f88dd2346f1bbf422e`及[工单44最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/44#issuecomment-7589353702)交付；I04D 已由 PR47/main `f53493acd4433400051f6bce529673588a6e635f`及[工单46最终回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/46#issuecomment-7592136674)交付；当前 I04A 工单48（本轮最后一包，完成工程交付后停住）；两台Mac不操作。以下旧阶段文字保历史身份。


2026-12-08 · [工单30](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/30)承接[设计确认29](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/29)和原冻结工单27。

**工单 30 当时采用已确认候选04（LC-04-c1）及CA正式增量。工单30、TASK-ALIGN（PR33）和CASE-TRANSFER（PR35/#34最终回执7537618892）已按各自范围交付。当前用户明确继续MAIL（工单36），接信箱/Case总览/Brief/manual及设备偏好；完整G/S/SELF/STAR/I04D另包，两Mac不自动采用。**

## 固定输入与优先关系

以下为候选 04 的历史输入和覆盖关系。

- [历史随仓入口](../reference/ui/case-gsa-04/README.md)、[完整离线HTML](../reference/ui/case-gsa-04/candidate/OptraCall-Aurora-侧栏与星图全屏-候选04.html)、[202文件清单](../reference/ui/case-gsa-04/manifest.json)。HTML SHA256 `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`；原153项候选manifest SHA256 `8fb1eae1d06251e92db339ab88e430db87c77e20b6399601240343dbca4c4038`。
- [用户对明确04的确认](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/29#issuecomment-7518576544)已成立；原文件内确认前文字只按历史阅读，不重复审批已选方案。AD／CT／SG／LC及旧FAIL随冻结副本可读。
- 前身[邮箱原件](../reference/ui/management-hub-v13-redesign-2/source/index.html)、[95文件摘要](../reference/ui/management-hub-v13-redesign-2/manifest.json)与[用户原ZIP](../reference/ui/management-hub-v13-redesign-2/optracall-management-hub-v13-redesign-2.zip)保持原字节。ZIP SHA256 `39459f0da61480dfef1fe2dc49cdcb49021b36b564836655cd9e8f468166d11d`。
- [旧v13](../reference/optracall/docs/prototypes/management-hub-v13/index.html)、12原Spec、106批准快照和历史PASS／FAIL保原身份。原型内CONTRACT、模拟Store、完成声明和操作说明不是本次工程命令或生产实现。

适用次序：最新明确用户决定 → [CA01–24正式增量](../openspec/changes/case-gsa-alignment/spec.md)及品牌增量的明确覆盖 → 未覆盖的原业务合同。Demo确定具体呈现，不自行授予权限或将模拟能力变真实接线。原112／542／CPT38／KC48保历史计数，新CA单列不相加。

## UI要求与生产映射

MU标识沿用以便追溯，受影响处由CA覆盖；本表记录当时的生产目标，不表示现行界面或完成情况。

| 标识／合同 | 当前要求 | 生产映射与边界 |
| --- | --- | --- |
| MU01／CA18 | 首次默认任务信箱，详情深链优先，合法上次位置恢复；收件箱／草稿／已外发／全部／归档及Case筛选 | 每线程同一Task，无Mail根／SMTP；分类可重叠、Task去重计数，选择／阅读不写业务状态。同步默认产品路由、仓库command固定URL及smoke，保原深链与安全守门。 |
| MU02／CA01–13／19 | 侧栏决策星图、目标管理、知识资产；Case总览从信箱视图进入，Task中心及原对象详情可达；活跃Project和独立战略入口退役 | Case直属Task，Task可无Case，G独立、Case内S、额外Case只读参考。节点／约定／成果归Case／Task；旧Project准确只读定位不伪装新模块。 |
| MU03／CA19 | 原H指标、推荐、待办、持续推进Case、近期动态范围继续 | 指标沿信箱真实查询／计数；推荐／持续推进Case在Case视图，需我处理沿提醒入口，动态沿Task往来／Case历史／知识活动。按对象／事件单位区分，下钻和数字同源；不新增第二首页权威或默删H范围。 |
| MU04／CA16–18 | 阅读区任务信封、Brief全文、版本／准确材料、编辑、往来与深度详情 | 沿I03T／I03B／I06F／I04H真服务，适配可空Case和Case约定；未提交稿、双方冲突和UNKNOWN分别保全，切页／重开保稿，授权勾选不恢复。 |
| MU05／CA12／16／17 | 当前保存版、准确交接版、明确采用版分别展示 | 新保存不冒充已发出；角色／实际登记者／接收者／执行者与双时间分清，人工来源不造渠道ACK。历史Project约定和原snapshot不改写／切latest。 |
| MU06／CA13／16／19 | 交付／收取／验收外观沿Demo，真实操作守准确范围和资格 | 全局刷新仅提醒元数据，正文正式接收沿Task；全局批量收正文不属于批准增量。I04D／A未实现时准确不可用，不模拟成功。自办完成说明不是外部交付／验收。 |
| MU07／CA01／22／AV01–08 | 品牌“持续做出更好的决策”，蓝色、初始亮色，亮／暗／显式跟随系统 | 设备偏好独立，保用户显式选择；正式令牌在对应生产切片验证，不能用新名遮掉状态语义。 |
| MU08／CA19 | 默认中文，Demo中／EN为呈现来源 | 只翻系统文案，不自动翻正文／对象原名／准确引用／原件；不据DOM字典承诺新增完整英文，生产范围沿原未被覆盖合同。 |
| MU09／CA22 | 桌面各面板独立滚动，>960px可收侧栏为图标栏；窄屏沿抽屉，≤767px列表／阅读分屏和返回 | 偏好合并保存，失败明确未存；沿1440／1024／390及边界视口核内部字段／动作、键盘／焦点／返回，不只测根scrollWidth。 |
| MU10／CA14／15／17／20–23 | 同源目标、Case-S、Task，归档是done／terminated视图，星图只读关系及全屏／Esc | 自办完成用专用资格／纠错；完成不等于目标达成。图不是知识语义图，不新增Pi／Semantica调用；原件／范围／UNKNOWN和未连接状态准确，官方版本不变。 |

## 已知原型偏差和确认边界

原邮箱浏览器阅读见[原回执](../openspec/changes/mail-ui-baseline/evidence/browser-reading.md)；下述偏差继续由正式合同处理，不为迁就实现改冻结原件。

| 观察 | 处理 |
| --- | --- |
| 原邮箱保存Brief v2、交接仍v1，卡片却显示已发出v2 | 沿MU05／CA16读取准确交接版，当前保存另列。 |
| 原邮箱全局收取保全全部空间Task正文且未限Case筛选 | 沿MU06；本步不批准新增批量正文写权。 |
| 原邮箱home覆盖旧工作台、窄屏内部阅读区被裁切、DOM翻译改业务名称 | 沿MU03／08／09／CA19／22承接；未被新候选覆盖的实际状态仍需生产验证，不把原型布局检查当真产品通过。 |
| 04自办完成、G／S／引用／图等使用浏览器模拟状态 | CA正式资格／版本／写权与真实持久化须后续实现；本包不宣称完整B40／E65／G48／KC48验收。 |

当时的走查对象为候选 04。现行走查对象按本文顶部的[现行依据](#现行依据)选择，DOM/CSS 与生产映射、非作者独立实物对照、适用的真实产品截图在开 PR（含 draft）前展示并取得明确候选确认等要求继续执行。Demo已确认不替代该门禁。工单30本步N/A仅限当时纯文档；TASK-ALIGN等生产UI切片仍须产品截图确认，不沿用该N/A。

# CASE-S 非作者独立复核最终报告

候选：`85fc6dfac8dd31130db0cff42810bd43b160a2bb`；基线：`4725e91163aea87f1fcb40ca6d1743cd68791445`；49 个变更文件。复核者 case_s_review，非作者，未实施源代码。2026-12-10。最终结论：**完整固定候选非作者复核 PASS，未发现需阻塞交付的缺陷。** 本地全浏览器因环境进程／线程耗尽被中止，实际结果为97 PASS、0 FAIL、1 cancelled（98个已报告项），不记113 PASS；候选实际CI的完整203／113 PASS原始日志已独立亲读，结合独立源码、迁移、203项完整检查、真实产品及边界复核构成结论。

## 身份与范围

先读 engineering-workflow、CA01–24、当前 UI／品牌基准、CASE-S spec/tasks/browser-reading/result/test-mapping，由 CS01–07 独立导出预期；预检预期矩阵在 `../preliminary-review.md`。没有使用作者摘要代替规格、实际源码或浏览器。最终使用清除全部 GIT_* 的独立 clone，checkout 完整 SHA；原作者工作树及 attachments 只读。独立输出均在本目录；没有 Git 推送、设备操作、真实模型／云／市场调用。

`candidate-identity.json`记录49文件 SHA256、跟踪文件干净、运行编译产物及构建身份。独立clone的 `node_modules` 是既有安装的只读符号链接，该链接唯一显示 untracked，因此 build.json 的 dirty=true 不代表候选源码变化。构建后没有修改任何源、测试、构建输入或编译产物。实际 built Host 的 `runtime-identity.json`和`product-health.json`均回读完整 commit85fc、schema13、Pi1.4.0/Semantica0.7.0 not_connected；实际HTTP三项产物sha与独立编译一致，CSP存在。源／编译／HTTP运行身份分开保留。

## 逐条验收矩阵

| 条目 | 独立预期与源码检查 | 独立运行／实物证据 | 当前结论 |
|---|---|---|---|
| CS01 | Case内稳定S ID/code/不可变owner；Case+S CAS；追加name/body/state/actor/time/caseRevision；no-op不增版；closed仅有理由correct/deactivate。schema13表及immutable/delete triggers，CaseStrategyCommands.write沿runOperation。 | `boundaries.log`覆盖no-op、closed create/edit/restore拒绝及reason校验、更正/停用保v1；`browser-independent.log`真实保存/修订/历史；完整core测试含reopen和Case history事件。 | PASS |
| CS02 | Task独立，无默认Case/S；new/associate只选同Case active S且准确Case/S基准；主Case不可跨改；Task身份、owner和旧事件保留。根创建和首次关联都事务调用同selection；TaskForm保留失配选择并禁提交。 | `probes.log`、`boundaries.log`；core CASE-S/Task-ALIGN；真实产品S组创建Task、独立参考仍caseId=null；原Task/Brief逐值比较。作者8专项由独立bundle suite再执行，含首次关联和后续assign。 | PASS |
| CS03 | draft/ready且task_origins已知，collaboration facts/requests/handoff统一守门，旧来源未知拒绝；所有路径在runOperation事务重核；准确body与稳定组织分开，不改Task/Brief/selected refs/handoff。 | `check.log`203/203，原有Task/Brief/manual/history保护保留；`probes.log`错误relation和错误reference回执从true修为false；`browser-independent.log`真实S v2保存后原Task/Brief不变，准确v1无latest替代。 | PASS |
| CS04 | 引用Case CAS，独立operation/event；只读Task无第二权威；active ref Task ID去重、direct另计；closed禁增允许有理由withdraw；后来direct仅一次且旧event保留；缺失/无权/暂败分态。 | `boundaries.log`重复no-op/direct过渡去重/旧history；核心closed撤销不写Task；实际引用保存/reload后Task ID/revision/Case不变；源码viewCase分态+reference(remove)不依赖Task正文可读；Goal counts遇不可读ref为null。 | PASS |
| CS05 | 实际04同骨架：全宽准确G、默认GSA、S+no-S直属组、额外refs、原对象导航、背景与工作aside；Goal沿相同CaseGSA/Task ID去重/准确定义版隔离；保原决定/约定/节点/history/Brief/manual。 | 独立冻结04 HTTP→目标管理→Case→添加策略且亲看，见本目录frozen04-*.png/JSON；实际产品`product-case-1440-light.png`、1024-dark、390-system；准确reader三视口图；Goal截图；`browser-independent.log`实跑Back/Forward/Esc焦点、Goal v2不继承v1 Case。源码同一read snapshot Goal aggregate。 | PASS |
| CS06 | 每窗口草稿copy、每operation原request index；local save/reopen；CAS显式rebase；known-unapplied与UNKNOWN分态；先查原receipt，仅确认not_found后原key原payload重试；读/存储/网络失败不丢稿或假空/自动重放。 | 独立真实草稿关闭重开；`browser-independent.log`两窗口两个原operation：一项丢ACK已提交只恢复一次，一项陈旧CAS经原key核实未应用且稿保留；client API failed GET不POST；本地bundle中全部8项CASE-S和5项GCORE已完成PASS，含存储拒绝、并发rebase、原operation及Task消费者。`browser-boundaries-first.log`独立missing版/键盘窄屏tabs/并发显式rebase/GET失败/存储拒绝均已PASS；见下述最后reader定位及环境保留说明；其后单独真实390 closed/inactive v1 reader已PASS，见stopped-reader.log。 | PASS |
| CS07 | additive12→13备份/旧行/refs/receipt保全、health/client13；历史fixture版本不伪造；完整check、真实1440/1024/390/三主题/keyboard、固定独立复核；Git/实际CI另记。 | 独立`probes.ts/log`从固定legacy-v10→CaseTransfer→GOAL_SCHEMA构造明确populatedv12，全部旧typed row digest、所有旧sqlite_schema SQL、Goal准确ref/原receipt、验证v12 backup不变；check203/203 PASS；实际HTTP commit/schema及asset hash核验；本地bundle suite环境中止；候选实际CI完整203/113 PASS。 | 本地检查/迁移及综合复核PASS；候选实际CI PASS；PR/main CI尚未到阶段 |

## 四原则、复用与全部差异归属

- 49文件均已核范围：新增schema/commands/contracts/API及CSS/CaseGSA/reader/pending恢复；Task创建/关联/策略panel、Goal聚合、Case history和全局准确reader接缝；所有其余测试改动是activehealth13或明确旧fixture版本/保留原断言的导航适配；smoke仅schema版本。共享TaskStatus叶模块按原文本抽出，避免环依赖，状态语义未变。
- 沿当前Aurora runOperation、Case/Task CAS、immutable版本、task_origins与真实collaboration trace、HTTP transport/validation、Dialog/theme/device storage。没有新Runtime/SDK适配/推理流程/队列或商业JSON账本；设备localStorage仅未提交稿和待核request index，不替代SQLite业务权威。
- Host执行资格/存储/错误治理，未把判断或专业方法编排进Agent，未要求人工填写机器资格。Pi/Semantica依赖、锁、官方包、CI、冻结reference原件均无diff；没有外部调用或Mac采用。
- docs只更新GCORE实际交付与CASE-S进行中、CA07的剩余准确正文跨域消费者明确归REFS；没有声称全G48、SELF、STAR、I04D/A、设备采用或用户产品验收。

## 检查与失败保留

`npm run check`独立203/203 PASS，含types/import boundaries/tests/build/smoke；`git diff --check base HEAD`无错误。`browser-suite.log`是在独立完整check/build结束后启动的`AURORA_BROWSER_BUNDLED=1 npm run test:browser`，固定bundle未再构建。环境约19166进程，其中19096个Z，PID1为tail；新Node出现uv_thread_create失败，新增Chromium newPage无法完成。按PM明确要求停止自有测试/Host/Chromium，未动PID1或他人进程。日志实际97 PASS、0 FAIL、1 cancelled，取消项case-project文件包含尚未结束的promise；保留原终止和退出143，不标全套PASS。全部8项CASE-S、5项GCORE已在该run独立PASS。环境事实与精确自有清理名单在`environment-stop.json`。

独立亲读候选实际CI48537800766的原始Node25/26日志：两者checkout/fetch完整85fc，core203/203、零fail/skip，Node26的真实bundle browser113/113、零fail/skip，build/smoke及审计正常。原始来源`/workspace/artifacts/case-s/ci-candidate-node25.log`与`ci-candidate-node26.log`；这是真实候选CI证据，不冒充本地完整browser跑完。

预检P2回执校验缺口在最终候选已修，独立原反例复跑false；原失败及预检报告不改写。独立浏览器脚本准备期间发生的路径cwd、空态文案、响应完成等待和测试拦截未移除等诊断脚本错误各原log保留为`browser-independent-first/second/third/fourth.log`；修正后真实路径完整通过，均不是产品FAIL。冻结04初次plus按钮定位失败亦保留历史。独立真实运行未发现页面JS错误。补充`browser-boundaries-first.log`最后停用后locator还按旧准确heading筛组，实际页面已正确显示“已停用”及v3reader入口；保留该定位失败，之前两组边界PASS有效。改定位后的第二次补充在环境耗尽时无法newPage，按PM要求中止并保留。独立read-states初次Node启动uv_thread_create失败，释放自有进程后使用单v8pool复跑PASS，`read-states-retry.log`验证权威read port的missing/forbidden/unavailable不泄正文标题/Goal引用计数null，及所有新身份/版本/组织/引用SQL不可变约束；不是实际ACL部署的宣称。最终仅补关键closed/inactive准确reader，采用PM提供的子reaper只回收该命令自身后代、单一浏览器、单v8pool运行：`stopped-reader.log`实际PASS，`product-closed-inactive-exact-v1-390.png`亲看，完整URL仍strategyVersion=1。未再重跑全套浏览器，也未修改产品/构建。

## UI差异与限制

新增可见历史/停用/恢复/留痕更正/准确reader和安全回执恢复是CS01–06合同所需；沿04卡片/组/侧栏/默认GSA，不改冻结原件。1024在1100断点堆叠aside为两列与冻结04.ct-case-grid一致，390单列、drawer和横向可滚动tabs沿既有产品行为。全宽G语义与准确版本保留，没有把Task完成显示为目标达成。模型、市场、交付接收和验收均明确未连接/未开放，未模拟成功。

正式Git／PR／head CI／main push CI／最终工单回执由PM依据实际执行补齐。用户已明确六包连续交付免中途候选确认，此报告不声明用户产品验收。

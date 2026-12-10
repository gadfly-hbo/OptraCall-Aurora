# CASE-S 独立初核

复核者：case_s_review（非作者）；2026-12-10。源仓只读，唯一输出范围 `/workspace/artifacts/case-s/independent`。本报告不是最终候选放行。

## 独立预期（先由规格导出）

| 条目 | 预期 |
|---|---|
| CS01 | S为Case稳定子身份，不建根；Case/S CAS；正文/状态不可变版；no-op不增版；停用/恢复/纠正追加；closed仅理由明确的事实纠正/停用。 |
| CS02 | Task独立根，无默认Case/S；新建/首次归属/同Case组织走准确基准；同Case active S；ID/责任/旧事实不重写。 |
| CS03 | 组织仅draft/ready且可证明无外部、handoff、pending和未知历史；所有命令同权威事务重核；正文版修改不改Task/Brief/选材/handoff；稳定关系不冒充采用正文；准确历史可读。 |
| CS04 | 引用由引用Case CAS明确增撤；不写Task/复制权威；重复去重，直属和引用分计；closed阻增允许理由撤销；后成直属仅显示一次，旧事件保留；源缺失/无权/暂败分态。 |
| CS05 | 对照真实04：full-width准确G；默认GSA；S组、全部no-S直属Task和额外只读引用；背景/工作侧栏；原对象入口；Goal汇总沿相同GSA且Task去重；保原Case/Brief/manual入口；历史准确S和停用可读。 |
| CS06 | 设备草稿及每窗口副本；每原operation pending；保存/重开/CAS冲突/未应用与UNKNOWN分态；原回执恢复；存储/读/网络失败；复用可靠事务不建Runtime。 |
| CS07 | additive 12→13；真实备份与旧行/引用/回执保全；health/client一致；历史fixture明确定版；完整check+真实浏览器1440/1024/390/三主题/键盘；固定完整非作者复核及真实Git/CI，后续SELF。 |

必读：engineering-workflow全文、当前ui-baseline/brand-visual-delta、CA01–24及CASE-S spec/tasks/browser-reading。授权沿用户最新六包连续交付决定，不把截图/复核当用户产品验收。

## 隔离与输入

从源仓以清除所有GIT_*环境执行独立 `git clone --no-hardlinks --no-checkout`，checkout HEAD后复制当时31个WIP源/测试/CASE-S文件；attachments未触碰。临时 `node_modules`只读符号链接到既有安装；命令直接用私有Node26 PATH，未调用会cd原仓的run-with-node.sh。初核完整候选尚未固定、作者仍实施UI，不能把该快照当最终候选。

## 已核与证据

- 隔离副本 `node --test tests/server/case-strategies.test.ts tests/server/gcore.test.ts`：6/6 PASS。
- `preliminary-probes.ts`：从固定legacy-v10→CaseTransfer→GOAL_SCHEMA构造明确populated v12，加真实Goal/Case准确关联；13升级后所有旧typed row digests、逐旧sqlite_schema SQL、原Goal/关联operation receipt不变，FK无误；备份为可验证v12且所有旧表digest相同。PASS。
- `command-boundaries.ts`：无默认Case/S、引用重复no-op、后成direct仅一次且旧事件保留、S no-op、closed create/edit/restore拒绝、需reason纠正/停用、准确v1和Task保持。PASS。
- 源码初核：组织复核位于root reliable operation事务中；未知来源由task_origins保守拒绝，collaboration facts/requests和handoff均阻组织；正文版变化不写Task/Brief。
- 实际冻结04经独立本地HTTP+Chromium/Playwright操作目标管理→Case→添加策略，非静态源码替代。亲看 `frozen-goals-1440.png`、`frozen-case-1440.png`、`frozen-strategy-form.png`；DOM/CSS `frozen-reading.json`。cloud-desktop技能明确允许项目浏览器自动化。
- 原第一次冻结form按钮定位器未含可见“＋”，超时30s；更正为可见文本regex后成功。这是定位器失败，非产品FAIL。

## 发现与后续

P2初核发现：当时strategyReceipt接受缺strategyId/revision/actor/time的relation，并接受输入add TaskA但回执remove TaskB。`preliminary-probes.ts`可复现两个true；已即时反馈作者。现原仓已看到针对性校验修正，尚未在最终固定候选复跑，保留原失败身份。

待最终：完整候选固定身份/清单、当前修正反例、完整check、独立真实产品所有CS05/06路径/视口主题键盘、策略准确历史和Goal同源汇总、读/写失败及原operation恢复、最终矩阵。无最终放行结论。

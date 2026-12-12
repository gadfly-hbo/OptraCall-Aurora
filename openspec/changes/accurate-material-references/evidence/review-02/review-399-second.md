# REFS 候选02独立修后复核（阶段记录，保留）

基线 b1306fb60ab870f6886442f90fa7ceabdd40955f → HEAD 399ed045fa65e9088e3c7b634a19dbbaef680ec7，tree 58be8e698bd08b0f8474539c70fd01f98ddcbb25。完整manifest ab1cdec4a3430d1dda4c7c13d1f0e5aa77262095235f23ba4fdc08918d1ee0e4，10584 tracked路径本人逐bytes/hash复算全部一致。独立浏览器脚本源与运输tests/browser/refs-cold-independent.test.mjs均11808bytes/SHA90dc0bd8bc1c7d453e058059489e3e389ebf6455e60089ac01b1f99c5709aa0d，root未改断言。

本人在root约定无并发Node空窗，使用原Node26/低线程/subreaper执行review02-probes.ts（原日志review02-probes.log），执行结束无遗留库/进程，源码/正式测试/规格只读。

| 首轮问题/基准 | 本轮预期 | 代码/实际路径 | 本人独立实跑 | 差异/结论 |
| --- | --- | --- | --- | --- |
| P2-1 RF08 64→65 | 不多选整份旧B，64完整原选材+followupOf+origin，创建不继承完成 | material-preparation followupPreparation；原createTaskWithMaterials | 原probe得到source64/prepared64/clientValid true/server saved/taskCount2/原64不变 | PASS核心复验；来源正文/材料未截断，配额未放宽 |
| P2-2 K04-5/K06-5/RF03 | Case-S原权威不自动复制K；仅Case复盘/观察/结论所选范围入原稿 | canPrepareKnowledge同时用于UI与knowledgeMaterialDraft；原Case策略/反馈source read | 真实Case-S预览→helper拒INVALID_STATE；Case反馈summary→稿正文精确“独立明确节选摘要😀”，外部确认null，正式知识总量0 | PASS核心复验；本人浏览器无按钮断言待CI |
| P2-3 RF05/06/CA11 | 原版状态/动作/原因与当前取消/恢复分开，旧正文/label/hash/FP完全不变 | material-case-sources非身份warnings | 准确取消v2可见原状态/取消action/原因；原v1 snapshot在取消/恢复后deepEqual，已存原B材料再保存deepEqual；当前取消/恢复提示通过 | 部分PASS；仍同项遗漏见下，不完全关闭 |

同项遗漏：399的条件`r.state!=='pending'||current.version!==r.version`略过“直接读当前恢复v3（pending且所选就是当前）”的原restore_node动作/原恢复原因，也略过当前correct_node保持pending的理由。正式spec已要求所选原状态/动作/原因，与当前变化分开；此条件不满足完整原metadata。已报告作者，作者新增准确v3原理由用例实际RED→修正GREEN并准备下一固定候选。399本记录保持REQUEST_CHANGES该同项边界，不追改首轮91。

完整RF/CA/248共同归属矩阵以91原表为起点，本轮重读全部40文件差异：产品只目标页移除自动K、准备helper/UI窄门、节点非身份warnings；永久测试补64真实保存重开/guard/节点状态与原B兼容，原失败和首轮报告按source-index原字节归档；Spec收窄与原授权一致，未改批准原件/KC机器合同/锁/构建/CI/官方组件。任务旧“未读/未编码”措辞修为实际阶段，仍不勾工程交付。

正常head run48952899692正在执行，尚未取未结束日志或记全部通过；独立浏览器操作待本轮完整结束后本人亲取日志/重组SHA原图/亲看。PR/main尚未发生。新WIP补节点原恢复metadata后399完整文件身份不再等于当前工作区；后续静态以固定git对象读取，待新manifest复核。

四原则/Host管理环境/外部专业执行/复用现有Aurora command/CAS/原操作/原reader/原稿/原contents/Markdown/Dialog继续；无新Runtime/SDK/真实模型/三仓/AO/Mac/云市场。REFS/KLOCAL/阶段3/4/0.1整体完成仍未宣称。


## 399实际正常CI与本人独立浏览器操作完成（阶段补充）

本人已亲取run48952899692两原joblog：Node25 job150564067967 140388bytes/SHA8513f79a96f37dd599e47143b9c944831f146e299c1472a0540d8cd8481f0958；Node26 job150564067616 31919401bytes/SHAfb81572e9783a66a5d558de16f6dec9b555e5127e874da4a85fb59ded8ea69d5。两Node465核心、正常Node26 245浏览器全PASS/0失败取消跳过。本人90dc独立脚本实际COLD_REVIEW_FROZEN_OK/PRODUCT_OK，准确Unicodeexcerpt 22–27、原脏稿往返、knowledgeCreated0/errors[]均原log可复读。

本人按parts/bytes/SHA重组independent399-frames内9原PNG并逐张亲看：冻结Brief1440/reader1440/返回390/后续未勾默认1440，产品旧版节选Scope1440/准确节选reader390/Case-S无自动复制390/取消节点原状态与理由390/未确认K精确摘要390。窗口都是实际正常Chrome/真实候选Host与合成资料，未注入样式。对照原布局/层级/默认/版本/范围/原稿返回，未见新视觉差异或操作回归；前三P2中64和S复制核心已PASS，取消v2 UI提示实际PASS。

本人发现共享capture工具只选[role=dialog]，未显式采集native dialog CSS（图像仍真实有效），故后续独立脚本新增自有COLD_REVIEW_DOM wrapper补native dialog/material reader/原Brief骨架rect/grid/padding/overflow/色彩/可见控件；不修改断言/超时。fe99（补恢复v3）/1df（再补native DOM）新脚本尚待03运行；旧90dc原成功保留，不能以245总PASS关闭本阶段准确恢复v3原metadata缺口。

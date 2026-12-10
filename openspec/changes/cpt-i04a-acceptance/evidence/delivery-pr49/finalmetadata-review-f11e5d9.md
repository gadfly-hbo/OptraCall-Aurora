# I04A 最终 metadata delta 冷非作者复核 · PASS

复核者 i04a_cold_review；只读源码/规格/测试/证据，报告仅写仓库外。本次不安装依赖、不重跑产品测试/浏览器、不实施或代作审批/推送/PR。

## 固定身份与全候选

- 基线main：f53493acd4433400051f6bce529673588a6e635f。
- 已完整实测产品：cf030b305b9359a4182e99d010202029309fab3d。
- 最终metadata：f11e5d9bb0c4d0ed013e12df8dc0f6600923d6dd。
- 在既有隔离clone清除GIT_*环境、安全fetch并detached checkout精确f11；tracked clean。本复核未触作者工作树、原附件ZIP、任何设备或运行实例。
- base→f11完整437路径均有实际bytes/SHA256，外部candidate-f11e5d9-paths.json可逐件复核。此前cf完整282路径和功能/UI/职责矩阵保持原产品身份，不把它改写成在f11重跑。

cf→f11差异159路径，155新增、4修改；仅openspec/changes/cpt-i04a-acceptance内的result/reuse/tasks/visual-review和静态evidence。独立git差异核src、tests、scripts/build/smoke、reference冻结输入、AGENTS、docs、package/lock、.github/CI为空，正式AC spec/browser-reading也未改。全部运行时、共享业务/DDL、表单/TaskRoute、构建入口、依赖、配置、权限、测试断言与输入均与cf完全相同。

因此cf产品验证和实际截图可有效映射到f11纯记录候选，无受影响产品范围需要重新测试或截图。f11自身适用的真实head/PR/main CI和工程Git阶段仍需按实际发生记录。

## 证据字节、归档与历史

1. I04A manifest350条path唯一，恰覆盖当前evidence下全部有效载荷（仅排除manifest自身），逐件实际size/SHA256全部吻合，无缺件/多列/未列项。
2. independent-cf030b3内122项独立精确静态清单全部与仓库外原件hash吻合；archive-files.json本身及final-review-cf030b3.md全文与本人原件逐字节相同。未删改本人原PASS/FAIL、发现、定位错误、权限与限制段落。当前正式相对路径可直接读取，非仅临时路径或hash声称可访问。
3. 清单之外另附3个静态合成快照：ui-run-1796923509469/ui-workspace/aurora.sqlite及其两content payload。它们不属于122清单（该清单明确排除此类生成workspace），已独立核与本人这次隔离合成UI原件hash完全一致，且全部进入总manifest350。它们是额外静态证据，未成为产品数据目录/配置/生产采用；不把它们误说成原122清单项目或正式用户数据。
4. cf作者正式21PNG/identity、最终本人ui-run-1796923965357的13PNG/DOM/运行及重开health、此前成功/失败UI各run均按原身份保留。最终实际source/runtime cf、schema16、Node/Chromium/合成数据、URL/时间/视口和四构建资产映射在产品报告及identity齐备；作者四资产与本人clean构建相同。
5. 三处最初P1/P2、永久RED、第三处独立SPA归档反例、错误exact定位、bd7核心OS线程errno11/esbuild失败及其后受限线程240PASS、原I04H/AC11超时及后续完整146/147PASS均保存原记录。未用新PASS推定旧超时原因或把cancelled85 run改成功。
6. 既有I04D最终交付原件/日志仍保原历史身份；本delta不触其原件、旧schema和receipt。

## 结果、清单与职责准确性

result.md新增段明确cf实际来源push CI、作者18单项/21原图、本人完整147与原始发现关闭、四原则及完整矩阵；前段“仍在执行”保原时间身份，并以随后明确“后续实证147结束”接续，未追写旧阶段。最终本包delivered、PR/main、合并/结案仍写待发生。

tasks.md只将AC09和AC10候选验证部分勾选；明确metadata delta另核、Git交付最后一项仍未勾选。这与本次检查时事实一致，不提前承诺交付。reuse.md所列operation/IO/准确版本/TaskForm/Dialog/metadata重读符号及实际限制与已审实际调用链一致，不新增SDK/第二Runtime或把71组都算迁移完成。

visual-review.md把04/AC02–10/E11-5/CA11逐项映射到当前21图、真实服务/权限/原件/人工事实/草稿/UNKNOWN和三视口主题，注明mock缺口与正式批准合同的差别。未改冻结输入或以临时DOM/CSS注入截图代产品。本人已亲自冻结/产品操作和查看同视口图的事实与此前完整报告相符。

当前会话展示由PM明确回执及visual-review记录为PR前展示cf的07完成/归档和15窄屏更正原图；本复核已核图本身、准确来源/资产以及本轮连续执行授权映射。六包当前明确授权覆盖逐候选用户确认暂停，故不另设确认暂停；实际截图/完整冷复核仍已完成。记录没有声称用户已验收cf产品、Mac已采用或0.1.0已发布。

## 真实CI与后续门禁

cf源码push CI48603545505已由本人此前独立gh readback确认：headSha精确cf，event push，completed/success，双Node job成功；随包两份原日志本次实读：25.9.0与26.14.0各240核心、fail/cancel/skip0、audit0；26另147浏览器、fail/cancel/skip0。其范围是源码push CI，不冒充尚未发生的f11最终head/PR/main结果。

本delta核定PASS：完整f11与cf运行代码/构建/测试/冻结/依赖/CI一致，证据可访问且身份正确，原FAIL和阶段边界保留，权限/职责与复用无扩大。结合原final-review-cf030b3.md，最终完整候选无剩余可行动问题，可以推进本包已授权PR前工程门禁。PR前仍由PM把完整原报告及本delta全文发工单48并精确读回，保留长期访问；实际最终head/PR/mainCI、合并及最终回执/结案另按其发生的精确SHA验证，之后纯静态台账收尾亦另核。本报告不代其未来结果或用户产品验收。

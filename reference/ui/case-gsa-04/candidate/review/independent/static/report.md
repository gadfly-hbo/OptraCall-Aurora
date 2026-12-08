# LC-04-c1 静态来源与重建复核

2026-12-08。复核者为冷非作者的独立静态子复核；只读固定候选，未读作者总报告/总PASS，未操作浏览器、生产、GitHub或设备。期望从本轮spec.md/README和工程规范独立导出：只加侧栏设备偏好与星图展示控件，不改SG对象/关系/读取资格；完整包可按受控构建入口重建；旧输入/FAIL保持原身份。浏览器功能及画面由父复核独立验证，本报告不据静态源码宣布LC01–06运行通过。

| 核查 | 结果与依据 |
| --- | --- |
| 固定完整身份 | PASS。manifest SHA256 `8fb1eae1d06251e92db339ab88e430db87c77e20b6399601240343dbca4c4038`，HTML `d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`。153项逐一核size/hash；无缺失、无未列固定文件、无符号链接。 |
| Source来源与影响 | PASS。103个source＝98个03原字节＋app/base/global-state三处变更＋layout-controls.js/css两处新增，无移除。app仅04标识及抽屉焦点断点850→960；base仅隔离业务演示key；global-state仅隔离设备key并抽取整对象保存helper。 |
| SG合同与业务命令 | PASS（静态影响证据）。star-map.js、ct-model/ct-goals/ct-case-task及全部原业务模型/动作文件原字节未变。新增控件没有调用commit/save或写D.state；仅改设备prefs/LC内存状态/DOM。业务数据不变的运行断言由父复核另验，未从原字节推导全SG/CT合同重验PASS。 |
| 设备偏好合并 | 静态符合。侧栏只赋D.devicePrefs.sidebarCollapsed，统一helper保存整个D.devicePrefs；主题及语言沿同对象保存，未改成仅保存侧栏对象。sidebar保存失败保内存并toast明确未存。 |
| 全屏所有权与迟到 | 静态符合。申请对象为document.documentElement；foreign fullscreen先提示返回；正常leave仅退出owned root；捕获Esc在冒泡前退出并阻断下游取消选择；generation/route判断处理cancel/离路由后的迟到结果。真实native、拒绝、late grant行为必须由父复核实跑。 |
| 隔离重建 | PASS。在`/workspace/scratch/lc04-review/static`复制source及受控`review/build-demo.py`运行，不执行历史source/build.py、不改固定包。重建2,629,942字节，与交付HTML逐字节相等，SHA256一致。 |
| 前身及basis | PASS。03完整HTML仍为`29ed1c2fca1c47ba7acd16533ed55b4dbdae4c4aadfcabb51b8b0f08e34ff13f`；9项basis逐字节等同03对应来源。当前basis是摘录，未当作03完整包。 |
| 旧FAIL保全 | PASS。history/late-request-red/input.html实际hash等于binding/result的`56021ae28e355cef68cc13a5a6626374fe722883515b7ae8783a115d3de7a7ff`；原result仍FAIL，明确为受控迟到申请＋真实原API诊断按钮grant，不能代替普通native成功证明。 |

未发现本次静态范围的阻断缺陷。该结论只支撑设计候选复核，不能代替具体UI用户确认、生产实施、正式迁移、产品截图验收、I04D、两Mac、PR或CI。

复现命令：`python3 review/independent/static/check-integrity.py`。完整逐项结果见[integrity-results.json](integrity-results.json)，三源变更见[app](app.js.diff)、[base](base.js.diff)、[global-state](global-state.js.diff)。初次inventory探针误按basename排除了两份嵌套manifest，已在保留的precheck.json和最终结果明确标记；它是清单脚本条件问题，不是产品RED，最终脚本只排除根manifest并核153项。

交回时源与153固定项零漂移。所有新增文件限本`review/independent/static/`；重建副本限scratch；交回后停止写入。

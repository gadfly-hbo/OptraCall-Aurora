# I03B UI 编码前冻结阅读与生产映射

实施者 Codex `/root`，2026-12-06，Cloud Chromium156.0.8078.79/Playwright1.57，实际HTTP `http://127.0.0.1:3014/#task/t01`。已亲自操作并用view_image查看24张原图。92个冻结Demo文件逐一重算，均与批准manifest一致；逐图hash/限制见[evidence/frozen-preread/read-receipt.json](evidence/frozen-preread/read-receipt.json)。原图/复现/DOM-CSS位于当前Cloud `/workspace/scratch/i03b-baseline`，候选封存时归档可访问部分，不公开浏览器storage profiles。Task外壳沿已批准I03T基准，B40目标列优先于旧原型模拟数据。

| 冻结页面/状态与骨架 | 要求/行为 | 现生产差异 → 生产接线 |
| --- | --- | --- |
| Task brief页签，`tx-detail-layout` 主列＋310px侧列（1250下275px）；正文卡头/元数据带/轻目录/Markdown正文；侧列资料/历史/管理属性 | B01/B03；阅读以正文为主，资料单列，保存/稿/交接分明 | 现I03T空说明书占位 → BriefWorkspace/BriefDocument/BriefSidebar，真实brief/view，准确vN与私有草稿；外部无连接如实显示unknown/never，不伪造交接 |
| `form[data-form=b-save]`在Task内，无编辑大弹窗；`bb-editor-layout` minmax主列＋310px资料；单textarea namebody；570px最小高；右侧资料sticky top83/自身滚动 | B02-1/2/3/4；一份全文保自定义结构，可不完整；自动存稿与明确保存分离 | BriefEditor＋共用BriefPicker；本设备先保输入，Host私有CAS草稿；明确同一save命令。reason/provider分别可选，失败/UNKNOWN保输入和原请求 |
| 文本导入b-import宽730弹窗；原文/provider；脏稿有明确替换checkbox与可读备份；导入不保存、不从文本造ref | B02-5/7/8 | BriefImport/本设备稿备份；准确基准检查、全正文不截段；同一draft路径，原manifest保留 |
| 资料picker搜索、可空、准确版本select、预览、项目约定可去选、决定、临时输入title/url/note | B05；创建/编辑共用；已有refs缺失保定位；只提醒实际引用新版 | BriefPicker共用组件；真实Case决定与Project约定，现阶段KLOCAL/I06F未有正式资产/文件；知识栏显示未连接，保未来准确ref合同，不造模拟资产。项目当前约定仅新选择默认，显式去选/旧版不被刷新覆盖 |
| b-ref-open右侧640drawer，准确metadata/范围/本地与云分列；b-ref-close回原稿/滚动/选区。asset reader→K准确版→关drawer→返回Task原稿 | B06/07；同一reader用于当前/历史/过程；缺正文/版/暂败/无权分别保定位 | 共用准确源reader，读取原record/version，不取当前根title冒充旧元数据；Input只显示说明/普通链接，不请求URL。K准确导航待真实K消费者；不加入假知识路由 |
| 保存版本v2/current＋v1，按actor/time/reason；history右drawer。compare先双select表单再红绿正文/ref差异drawer，默认previous/current | B04-1/2/3/5 | BriefVersions＋准确版本分页API/reader/正文和manifest比较，不从current回填历史；交接采用待I04真实消费者，显示暂不可核 |
| b-restore先表单（旧v1、当前v2）；显式“回填到编辑稿·不保存”，脏稿替换checkbox；仍以v2为基准；旧v1/v2不动 | B04-4/B02-8 | 旧版只复制至私有稿、保可读原稿副本，CAS重核，需随后明确保存才成v3；不倒拨head |
| 草稿提示/基准冲突；来源新版提示保原选择；原型有saveFailure/failedRefs内部模拟但无正常可见入口 | B02-7/8/B03-5/B05-6 | 真实HTTP故障、CAS、多窗口、重启/lostACK验证；不把直接改D.state当实际UI操作。原型该失败分支未通过正常UI读到，必须按spec及生产实跑举证 |
| 1024保两列285px资料，窄390≤760单列，资料移编辑卡之后；亮暗、键盘续写/reload可恢复 | AV/B06；继承内容/滚动边界 | brief.css沿当前品牌蓝令牌，响应式同层级；原390light侧栏动画中间图保留，另稳定截图已看，不冒充布局缺陷。正式产品三视口/主题/键盘仍待实跑 |
| 管理助手模拟面板、整稿检查入口 | B02-6/B03-7 | Pi未接线，保持准确禁用态；不把Demo模拟生成迁入生产或另造Runtime，A阶段共用同一草稿/准确基准入口 |

颜色使用现有AV已批准蓝：accent #3263cf（亮）及当前暗主题令牌；卡片/弱底/线/焦点继续用app.css。v13紫色不复制。Task主体、过程、Case/Project事件和基本属性沿既有布局，Brief保存事件读准确document/version，不写另一业务状态。FE06只迁已核官方依赖的安全lexer→React原语，正文HTML作为文本、URL协议及credential校验、图片不自动获取，保轻Markdown标题/列表/表格/目录；不迁旧会话/战略附件App。

本回执只证明UI编码前已读与映射，**不代表I03B生产UI已实现、完整B40通过或用户截图确认**。历史原型FAIL、定位器错误/脚本语法错误和本轮中间图保留；后续真实产品逐状态同视口对照及冷上下文非作者复核仍为必需。

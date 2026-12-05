# PR 前真实产品截图候选

产品完整提交：`758a7c4ad37c24d78e2aa7a18d64899f209fc3c4`。本页和后续证据/进度提交不代表产品重新构建；交付候选映射由非作者核定。用户确认状态：**已明确确认I02-A，PR前截图门禁完成**，原意及候选身份见[确认记录](approval.md)。展示记录：2026-12-05约20:28（Asia/Shanghai）在当前Codex chat展示九张真实产品图、非作者矩阵及已知差异；用户先询问与已确认v13的关系，得到澄清后明确回复“明白了，确认I02-A”。

冻结v13设计批准继续有效。本次截图门禁核对生产实现是否落实原Demo，未重开设计确认；[v13与生产对应说明](v13-production-comparison.md)说明读取证据、真实接线及当前开发阶段差异。

全部作者图片来自此clean production bundle实际React组件与HTTP/SQLite；Chromium156.0.8078.79，Asia/Shanghai，合成业务由真实UI写入。每张原图旁JSON及[总manifest](evidence/product-758a7c4/manifest.json)保留health提交、build dirty:false、Host/JS/CSS/HTML hash、实际served资源核对、图hash、时间/路径/视口/主题；全部23张已逐项校验一致。不是冻结Demo或静态仿制页，没有临时注入样式。

| 页面/状态 | 视口/主题 | 实际产品原图 |
| --- | --- | --- |
| Case概览 | 1440×1000/亮 | [查看](evidence/product-758a7c4/case-overview-1440-light.png) |
| Case目录卡片/高优先级/最近变化 | 1440×1000/亮 | [查看](evidence/product-758a7c4/case-cards-1440-light.png) |
| Case目录列表 | 1440×1000/暗 | [查看](evidence/product-758a7c4/cases-1440-dark.png) |
| 空空间Case目录 | 1440×1000/亮 | [查看](evidence/product-758a7c4/empty-cases-1440.png) |
| Project单页主次区域 | 1440×1000/亮、暗 | [亮](evidence/product-758a7c4/project-1440-light.png) / [暗](evidence/product-758a7c4/project-1440-dark.png) |
| Project窄桌面 | 1024×900/亮、暗 | [亮](evidence/product-758a7c4/project-1024-light.png) / [暗](evidence/product-758a7c4/project-1024-dark.png) |
| Project移动重排 | 390×844/亮、暗 | [亮](evidence/product-758a7c4/project-390-light.png) / [暗](evidence/product-758a7c4/project-390-dark.png) |
| Project目录卡片/归属/日期/最近变化 | 1440×1000、390×844/亮 | [桌面](evidence/product-758a7c4/project-cards-1440-light.png) / [移动](evidence/product-758a7c4/project-cards-390-light.png) |
| 结束Case/未完项目不级联 | 1440×1000/暗 | [查看](evidence/product-758a7c4/close-case-1440-dark.png) |
| 逐轮结束重开历史 | 1440×1000/暗 | [查看](evidence/product-758a7c4/case-history-1440-dark.png) |
| 同名不阻断提示 | 1440×1000/亮 | [Case](evidence/product-758a7c4/duplicate-case-1440-light.png) / [Project](evidence/product-758a7c4/duplicate-project-1440-light.png) |
| 并发冲突保输入/明确比对 | 1440×1000/亮 | [查看](evidence/product-758a7c4/conflict-1440-light.png) |
| 真提交后回执丢失/原请求待核 | 1440×1000/亮 | [查看](evidence/product-758a7c4/unknown-save-1440-light.png) |
| 结束已落盘刷新后仍可核原结果 | 1440×1000/亮 | [查看](evidence/product-758a7c4/pending-close-1440-light.png) |
| 编辑回执丢失后又被结束/原编辑可核 | 1440×1000/亮 | [查看](evidence/product-758a7c4/pending-reopen-1440-light.png)；文件名沿脚本捕捉槽，实际画面为编辑待核，不当重开截图 |
| 结束/重开/编辑待核入口补拍 | 1440×1000/亮 | 真758 production另次运行：[结束](evidence/product-758a7c4/recovery-extra/pending-close-1440-light.png) / [重开](evidence/product-758a7c4/recovery-extra/pending-reopen-1440-light.png) / [编辑](evidence/product-758a7c4/recovery-extra/pending-edit-1440-light.png)；新对象/新时间在各JSON，不伪原截图 |
| 合法200字符Case名/负责人、长正文 | 390×844/亮 | [查看](evidence/product-758a7c4/long-case-390-light.png) |
| 长Project名/负责人/所属Case | 390×844/亮 | [详情](evidence/product-758a7c4/long-project-390-light.png) / [卡片](evidence/product-758a7c4/long-project-cards-390-light.png) |

已知范围差异：Aurora蓝色/名称/首次亮色为已批准增量；统计来自当前合成SQLite，无原型业务seed。Task/Brief/manual协作、决定/反馈/结果摘要/准确引用、项目节点/约定、完整设置/其他领域页面仍待后续；按钮或内容明确不可用，不伪造提醒、成果或SDK可用。顶栏简洁外观弹窗提供三项设备主题，完整设置页未提供。根`/`继续404，实际入口`/cases`及深链。两台Mac未访问或更新。

非作者原五项FAIL及修复逐项矩阵已由[最终复核报告](evidence/independent-final/report-final.md)给出，本切片功能/视觉复核PASS，包含三视口亮暗实物及57项受影响检查。CI/作者自测/复核和本图集不替代用户对该候选的明确确认。

截图归档更正：非作者原lifecycle-results里Project重开图也有同名覆盖，原JSON/保全后图不改；缺失原图如实记在[更正](evidence/independent-final/recovery-screenshot-correction/correction.json)，并从同一冻结64a runtime后补拍、标新对象/新时间，通过758仅一行无关CSS的明确影响映射沿用。旧final报告在report-final-pre-screenshot-correction.md保留，最新final报告说明缺口与替代证据；作者另补上行三张真实758恢复图，不冒充旧图。

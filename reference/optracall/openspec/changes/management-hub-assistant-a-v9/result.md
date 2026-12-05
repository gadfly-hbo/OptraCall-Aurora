# A43 v9 实施与验证结果

2026-12-04。用户确认A01–A08全部43项建议，已更新[确认规格](spec.md)、[产品讨论稿修订9](../../../docs/OptraCall_产品讨论稿_v0.5.md)、[功能模块清单修订9](../../../docs/OptraCall_功能模块清单_v0.1.md)及独立v9交互原型。批准43行逐字保留，分类为3项UI、5项spec、35项两者；累计333子决定、82主条目确认，112主编号不变，其余30主条目继续讨论。

- [打开v9单文件Demo](../../../docs/prototypes/management-hub-v9/index.html)
- [下载v9离线源包](../../../docs/prototypes/management-hub-v9/optracall-management-hub-v9.zip)
- [体验路径与模拟边界](../../../docs/prototypes/management-hub-v9/README.md)

## 本轮行为

共用一个管理助手，普通入口只打开对话，自由提问保留原话。讨论对象、准确依据、来源和记录时间固定可见，切页面不静默切换已有对话；可显式切到当前对象、恢复历史或新开。临时材料、排除项和模型提供范围只影响本次辅助，不自动改变正式引用、知识发布或云端授权。

说明书全文、准确选段和整稿检查沿原B能力；Case反馈/决定、项目节点/约定、Task与专业审阅均准备候选。支持逐项预览、修改后采用、追加/替换范围、冲突保留，采用只进入原模块草稿。审阅Task保留准确交付ID/版本关联，重绘、关闭重开、刷新恢复及正式保存后仍可回到原交付。

明确轻属性修改经原c/p/t业务服务校验、记录操作者和前后值，并回链准确事件。外发、停止、验收、结束等保留原业务确认；空或缺失的交接/交付依据不借用当前有效委托，旧持久化候选也不重绑。准确本地核对成果可准备意见与专业审阅，无旧交接不阻塞本地意见；向原执行者沟通及控制仍核真实原交接。

运行与停止、未知待核对、失败、部分成功、原操作查询和重试分别展示；成功操作不重复执行。输入、候选、多对话与历史可本地恢复；关闭只隐藏，退出中断不自动重放，清理对话不删业务对象、已采用稿或正式记录。

## 最终候选与验证

固定 **C3 index SHA256 `5ba2db5f1c7c990e8bfb11362be746d1abca6d5d1e70e9e5231f7e36dd4d90c3`，1,420,788 bytes**。37份JS和14份CSS全部内嵌，完整62源文件及3份canonical/spec在作者、继承及非作者复核前后匹配[候选清单](evidence/candidate-c3.json)，实际HTTP与浏览器加载HTML摘要一致。

| 检查 | 最终结果 | 证据 |
| --- | --- | --- |
| 作者功能 | 同一C3单轮33/33组，43/43原ID覆盖 | [作者报告](evidence/author/author-report.md)、[行为机读](evidence/author/assistant-behavior.json) |
| 作者布局与键盘 | 1440/1024/390 × 浅深，72/72状态 | [布局机读](evidence/author/assistant-layout.json)、[实际看图索引](evidence/author/visual-review-c3.json) |
| 前七组及业务继承 | 12套194/194 | [继承报告](evidence/inherited/inherited-report-c3.md)、[严格汇总](evidence/inherited/summary-final-5ba2db5f.json) |
| 非作者独立复核 | 全新43/43要求、59/59正常UI、19/19边界 | [独立报告](evidence/independent/review-c3.md)、[逐项机读](evidence/independent/results-c3.json)、[实际看图](evidence/independent/visual-c3.md) |
| 历史保全 | v1–v8共275原文件hash不变 | [原库存](evidence/previous-preservation-before.json)、[独立身份核对](evidence/independent/results-c3.json) |
| 源码、包、文档 | 62包内文件逐字读回、51份内嵌源、37份JS语法、原43行/编号/链接 | [打包读回](evidence/packaging/c3-readback-preparation.json)、[交付检查](evidence/document-checks.json)、[最终清单](evidence/manifest.json) |

离线包 **815,218 bytes**，SHA256 `e985ab2d6390a7619c0b6ef57a50598c43548e006355659b36583078da89cb97`。全部浏览器和运行读取闭合后才将已核同ZIP放入交付目录，目录共63文件；ZIP内62源与冻结源逐一一致。总入口为[final-evidence.json](evidence/final-evidence.json)，完成状态见[目标清单](tasks.md)；额外纯交付闭合保存在[独立证据目录](evidence/independent/)，不代替浏览器行为验证。

## 失败保全与实际看图

C1六类真实RED为解释误生成B候选、缺少修改后采用、本人待办范围、项目待办归属、首次Case→Task误冲突、属性回执未回准确事件；C2新RED为显式空交接依据回退当前有效委托。C1/C2完整源、原FAIL和未运行项分别保在[第一轮](evidence/c1-preserved/candidate-c1.json)、[第二轮](evidence/c2-preserved/candidate-c2.json)与独立原报告。C2停止本例由原E guard拦住，未夸大为真实发送、停止或外部副作用。

C3未冻结局部还发现专业审阅关系重绘丢字段，保原图、原FormData诊断及修复前源；原E生成准确ref、原T保存仍为权威，UI只补恢复字段。C3完整新轮重新检查所有批准项，未拼接旧候选PASS。缓存初始化、折叠历史与错误样例选择等测试适配失败另保原报告，见[集成与分类记录](evidence/integration-notes.md)。

72是采集与交互状态数，不称逐图全文目审；作者实际查看范围见索引。独立实际查看12张六宽双主题、5张关键原图与22张边界图，共39张；[PM抽样复读](evidence/root-final-visual-c3.md)单列。保留瞬时toast与full-page截图固定层位置，不修图掩盖现场。

## 证明边界

全部为合成材料和本地原型。浏览器对话/输入/草稿恢复、原业务服务本地修改及E本地材料属于实际本地交互；真实Pi/native SDK、模型理解与检索、Provider、GitHub任务市场、MCP/云发布、生产principal权限及远端ACK均未接通，模拟不当作生产验证。正式实现继续复用统一Pi和原生历史/工具循环/压缩/取消，不新建平行Runtime。

验证使用Chromium HTTP，file协议未宣称实测；应用脚本、console与意外外部请求无新增错误，静态favicon的独立记录不冒充业务问题。没有生产源码/SDK/依赖改动、真实任务外发、Git推送、PR或部署。其余S/G/K/O共30主项继续逐项讨论，工程验收不替代最终用户体验和生产实施。

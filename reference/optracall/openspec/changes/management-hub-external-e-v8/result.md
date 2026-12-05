# E65 v8 实施与验证结果

2026-12-04。用户确认E01–E14全部65项建议，已更新[确认规格](spec.md)、[产品讨论稿修订8](../../../docs/OptraCall_产品讨论稿_v0.5.md)、[功能模块清单修订8](../../../docs/OptraCall_功能模块清单_v0.1.md)及独立v8原型。批准65行逐字保留，分类为5项UI、13项spec、47项两者；累计290子决定、74主条目确认，112主编号不变，其余38主条目继续讨论。

- [打开v8单文件Demo](../../../docs/prototypes/management-hub-v8/index.html)
- [下载v8离线源包](../../../docs/prototypes/management-hub-v8/optracall-management-hub-v8.zip)
- [体验路径与模拟边界](../../../docs/prototypes/management-hub-v8/README.md)

本轮贯通市场开放/定向与任意外部工具的手工交接。准备、复制、已发送、收到、承接和实际开始分别记录；说明书当前保存版、本次交接版、对方采用版分开。修改要求、撤回、停止、改派、离线授权请求和未知结果保留准确对象及原请求，不启用第二有效执行者。

交付按准确委托及自身ID/版本接收，区分阶段、最终、历史迟到和本次本地核对依据。UTF8正文及浏览器选定的每份≤200KB小文件可实际保存原件bytes、核对长度/SHA256并准确下载；部分失败保留成功材料。验收支持仅本份通过、完成Task、要求补充、不接受及追加更正，原要求补交不强迫另改说明书。任务完成与Case/项目结束、目标实绩及知识发布继续分开。

## 最终候选与验证

固定 **C4 index SHA256 `0f1dd7af585bbfa7a6024510b1e5a27d21f54631439ff6ebc9fb541d73a50db4`，1,212,366 bytes**。32份JS和13份CSS全部内嵌，完整55个原型文件及3份固定canonical/spec文档在作者、继承及非作者复核前后匹配[候选清单](evidence/candidate-c4.json)，实际HTTP和浏览器加载HTML摘要一致。

| 检查 | 最终结果 | 证据 |
| --- | --- | --- |
| 作者功能验收 | 单次36/36组通过，65/65原ID覆盖 | [作者报告](evidence/author/author-report.md)、[行为机读](evidence/author/external-behavior.json) |
| 作者布局与键盘 | 1440/1024/390 × 浅深，96/96状态通过；实际查看6总览及11原图 | [布局机读](evidence/author/external-layout.json)、[实际查看](evidence/author/visual-review-c4.json) |
| 前六组及业务继承 | 11套158/158通过，实际另看6原图 | [继承报告](evidence/inherited/inherited-report-c4.md)、[严格汇总](evidence/inherited/summary-final-0f1dd7af.json) |
| 非作者完整复核 | 65/65要求通过；82个handler检查、18个UI场景及5个精确键盘反例均通过 | [独立报告](evidence/independent/review.md)、[逐项机读](evidence/independent/results.json)、[视觉范围](evidence/independent/visual.md) |
| 历史保全 | v1–v7库存219个原文件摘要不变，独立逐文件核同 | [库存](evidence/previous-preservation-before.json)、[独立核对](evidence/independent/static-review/c4-review.md) |
| 源码、离线包与文档 | 55个包内文件读回匹配、45份内嵌源核同、32份JS语法及编号/链接检查 | [打包读回](evidence/packaging/c4-readback-preparation.json)、[交付检查](evidence/document-checks.json)、[最终清单](evidence/manifest.json) |

离线包 **691,426 bytes**，SHA256 `dd8c496b5558107504a57791318dd764a4aed8561b4f70a249d027bef2296122`。完整源及3份固定文档验证结束后，仅将已核同ZIP放入原型目录并完成结果/状态索引；ZIP内55文件与冻结源逐一匹配。总入口为[final-evidence.json](evidence/final-evidence.json)，[目标清单](tasks.md)记录完成状态。打包后的额外纯交付闭合保留在[独立证据目录](evidence/independent/)，与浏览器行为验收分开。

## 失败保全与实际看图

C1旧轮澄清提醒误落当前委托、C2承接待开始的页头与内页徽标不一致、C3历史阅读窗Escape未回原准确入口，均作为真实产品RED保留。C4沿原反例分别复验，并覆盖同委托不同物理入口及拒绝验收按钮的焦点返回。见[C1原件](evidence/c1-preserved/candidate-c1.json)、[C2原件](evidence/c2-preserved/candidate-c2.json)、[C3原件](evidence/c3-preserved/candidate-c3.json)及[接线与夹具分类](evidence/integration-notes.md)。没有以旧候选通过项拼接C4结果，也没有覆盖原FAIL。

独立复核实际查看C4新6原图，明确关联C3已查看的7张承接/开始原图及C2未变结构24图；排除C2两张错误徽标图。差分摘要证明C4仅app焦点描述与生成index改变，完整C4 UI及六种宽度/主题边界另已实跑。作者96是采集状态数，非96张全尺寸逐字目审；[PM抽样复读](evidence/root-final-visual.md)也单独记录。瞬时toast和滚动后full-page截图的fixed导航位置如实保留，不修图隐藏。

## 证明边界

所有资料为合成样例。应用脚本异常、console错误及意外外部请求为空；静态favicon.ico的404按准确URL另记。验证使用Chromium HTTP，file协议受环境策略限制未宣称实测。本地bytes校验证明保存一致性，不证明外部来源可信、远端已保全或生产文件服务可用。

Pi继续作为统一管理辅助底座；真实Pi/模型、GitHub任务市场、云发布/MCP、principal权限、远端发送/领取/采用/停止ACK均未接通，演示不当作生产验证。没有生产代码/SDK/依赖改动、真实任务外发、Git推送、PR或部署。A/S/G/K/O其余38主项仍待逐项讨论；工程验证不替代用户最终体验确认和生产采用。

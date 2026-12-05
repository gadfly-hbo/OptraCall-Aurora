# G48 v11 实施与验证结果

2026-12-04。用户确认G01–G07全部48项建议，已更新[确认规格](spec.md)、[产品讨论稿修订11](../../../docs/OptraCall_产品讨论稿_v0.5.md)与[功能模块清单修订11](../../../docs/OptraCall_功能模块清单_v0.1.md)，完成独立v11交互Demo。原48行逐字保留（2项UI、6项spec、40项两者）；累计418子决定、95主条目确认，112主编号及顺序不变，其余K/O共17主条目继续讨论。

- [打开v11 Demo](../../../docs/prototypes/management-hub-v11/index.html)
- [下载离线源包](../../../docs/prototypes/management-hub-v11/optracall-management-hub-v11.zip)
- [体验路径与模拟边界](../../../docs/prototypes/management-hub-v11/README.md)

## 产品行为

目标定义、实绩、判断与跟踪分别留痕。定量支持≥/≤和零、负数，定性保存文字标准及准确事实。确认信息按需补充，外部确认人时与本地接收人时分开；旧资料缺字段或准确版时保未知。接收与修订不要求先建战略、Case或项目。

实绩始终沿准确目标版本，更正/撤销追加记录，原事实和原引用保留；同日冲突、未知时间和失效人工摘要指针明确待核。判断保原依据，不由数值条件、Task验收或Case结束代替。结束后可补录与纠错，恢复另记轮次；归档只收起，不重开/结束关联工作。

Case、首页、战略关系与搜索复用准确读模型。可准备原Case、Task及新周期稿；Task沿B明确输入保存准确Goal和所选观察快照，保存/阅读/新增提供重核资格，不自动换最新、创建知识或外发。来源picker草稿沿原完整业务身份，新周期锁原来源；Escape与取消都回原稿。管理助手沿统一A与未来Pi底座，建议只入原业务稿，不恢复内部专业分析或执行台。

## 固定候选及验证

最终C4 HTML SHA256 `4ef12ab2baa542fa06aa6883d45702b88e7dc7ab5c43e167de965e8488900f94`，**1,866,421 bytes**。完整77源及3份spec/canonical在作者、继承及非作者复核前后均匹配[完整冻结清单](evidence/candidate-c4.json)，实际HTTP身份一致。48份JS和16份CSS全部内嵌。

| 检查 | C4结果 | 证据 |
| --- | --- | --- |
| 作者功能 | 单次完整40/40组，原48ID全覆盖 | [行为](evidence/author/goal-behavior.json)、[报告](evidence/author/author-report-c4.md) |
| 布局与键盘 | 1440/1024/390×浅深，14模板×6，共84/84状态 | [布局](evidence/author/goal-layout.json)、[实际看图](evidence/author/visual-review-c4.json) |
| W/H/C/P/T/B/E/A/S继承 | 14套255/255 | [严格汇总](evidence/inherited/summary-final-4ef12ab2.json)、[继承报告](evidence/inherited/inherited-report-c4.md) |
| 非作者独立复核 | 原48项及六组合完整通过 | [独立报告](evidence/independent/report-c4.md)、[矩阵](evidence/independent/report-c4.json)、[实际看图](evidence/independent/visual-index-c4.json) |
| 历史与文件 | v1–v10共408原件hash不变，77包内文件逐字等于冻结源 | [旧库存](evidence/previous-preservation-before.json)、[打包回读](evidence/packaging/candidate-c4-readback-preparation.json)、[最终包复制](evidence/packaging/final-copy-c4.json) |
| 文档 | 48原行/分类、418/95/17/112、编号及链接一致 | [文档审计](evidence/document-audit/)、[最终交付检查](evidence/document-checks.json) |

所有在线读取关闭后才加入固定ZIP，目录共78文件；ZIP **1,071,730 bytes**，SHA256 `f58f1db7288d7b6a54a101cc8c5f707ef2de09843a9e19428cce07bb0f018cae`。入口见[最终证据](evidence/final-evidence.json)、[交付清单](evidence/manifest.json)及[目标完成状态](tasks.md)。随后纯磁盘交付闭合保存在[闭合证据目录](evidence/document-audit/)，不替代真实浏览器验收。

84是完整实际采集与交互检查数，实际看图范围由各索引明确，不冒充84张全部逐字目审。PM另[实际查看8张最终原图](evidence/root-final-visual-c4.json)，覆盖六组合、目录、定性接收、历史、摘要、结束、助手、来源及Case关系；原图保焦点、滚动与瞬时toast，不修图掩盖现场。

## 失败与修正保全

C1最外知识父集合拒读仍列来源、C2跨Goal picker草稿串选、C3共用followup表单漏kind及Escape返回漏接均保原完整候选/ZIP/原始报告，见[C1](evidence/c1-preserved/preservation.json)、[C2](evidence/c2-preserved/preservation.json)、[C3](evidence/c3-preserved/preservation.json)。root在保留C1另实际复现Task入口不存在并接回原T/B入口；共享S/E准确scope修复未选坏材料误挡所选原件，默认E行为不变。所有真实RED、测试前提/定位器、取景和停验中断分别记录于[集成与分类](evidence/integration-notes.md)，未拼旧正常PASS。

## 证明范围

实际证明范围是合成资料下的浏览器本地事务、个人稿/历史恢复、原C/T表单、B准确文本输入及E本地字节与回执模拟。Pi/native SDK、模型理解/检索、Provider、MCP/云、市场、真实远端ACK或执行、生产principal权限仍未接通；有限模拟不证明真实服务成功。使用Chromium HTTP，file协议未宣称实测。没有生产源码/SDK/依赖变更、真实外发、Git推送、PR或部署；本次工程验收不替代用户体验确认和生产实施。

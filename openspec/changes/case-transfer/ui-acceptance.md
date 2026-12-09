# CASE-TRANSFER 产品候选截图验收

**状态：用户已在本chat明确确认7e8c357；见[确认回执](ui-approval.md)。PR/head/main CI仍按实际交付阶段分别核验。** 受验产品提交 `7e8c3574d3c57672886d6d35dbdfed66b3e86541`，完整71文件摘要`f7917d6335b976fc9f5d5eb5baaeb7a0fbfe540f1046d7a2d5d2662fa39b359a`。本页与固定证据属于交付元数据，不改变上述运行时代码、构建配置、依赖或冻结输入。

依据[工程规范的PR前截图门禁](../../../docs/engineering-workflow.md#冻结基准逐项复核与-pr-前截图确认)：“适用的真实产品截图须在开 PR 前……展示并取得用户对明确候选的确认”。已确认04不能代替本次生产候选验收。确认后才按既有授权开PR、核实际PR head/main CI并完成交付；两台Mac仍仅由用户自行采用。

## 范围与已知差异

本包是Case节点／共同约定、新Case准确引用及旧Project退役的纵向产品切片。真实Case约定v2不改已保存Task／Brief／manual所选v1，旧Project身份、范围、负责人、日期、轮次和原关闭事实继续只读。成果接缝准确显示尚未开放，未用Task完成数冒充交付或验收。

本包对齐04的规划区双栏／≤1100px堆叠、约定740px／节点560px弹窗及准确旧版抽屉。共享工程外壳仍有旧导航和禁用项，完整邮箱壳／G/S／自办／星图／I04D/A按后续包实施；**这些截图不声称整04或整个0.1.0已完成**。原生日期输入按浏览器locale显示，存储为完整ISO日期。模板、留痕原因和准确任务依据是已批准合同所需的生产增量。

全部图片来自该提交的真实生产bundle、HTTP与SQLite，数据均为合成。每图旁同名JSON记录URL／视口／时间／环境／build与PNG hash；截图实际commit读回7e8c357。build的dirty=true仅来自原有未跟踪attachments/，受验71文件与提交逐字节一致，原附件未纳入本包。原Project演示使用明确标注的旧Aurora合成fixture，未读真实业务库。

## 实物清单

| 状态 | 实际产品截图 |
| --- | --- |
| 1440：共同约定、历史与人工节点 | [主页面](evidence/screenshots/xf-case-planning.png) |
| 740px共同约定弹窗 | [修订共同约定](evidence/screenshots/xf-agreement-modal.png) |
| 560px节点弹窗及事实登记 | [添加节点](evidence/screenshots/xf-node-modal.png)、[人工完成](evidence/screenshots/xf-node-fact-modal.png) |
| 当前v2仍能读取准确v1 | [约定旧版抽屉](evidence/screenshots/xf-exact-agreement-v1.png) |
| 1024：按04堆叠 | [单列规划区](evidence/screenshots/xf-planning-1024-light.png) |
| 390：明／暗及键盘可达 | [窄屏主页面](evidence/screenshots/xf-case-planning-narrow.png)、[深色表单](evidence/screenshots/xf-form-390-dark.png) |
| Task／Brief／真实原件／manual准确v1 | [真实交接材料](evidence/screenshots/xf-case-brief-manual-exact-v1.png) |
| 迁移保多来源、不盲选约定 | [同名来源并存](evidence/screenshots/xf-migrated-case-sources.png) |
| 旧Project退役后历史只读 | [原范围与准确历史](evidence/screenshots/xf-historical-project.png) |

## 独立复核与检查

[完整非作者报告与逐项矩阵](evidence/independent/review.md)最终通过，无遗留可操作问题。R1–R4原始失败／探针保留；187项核心与完整85项浏览器独立通过，随后最终R4影响映射及13项恢复链独立通过。作者最终187项/check/build/smoke、完整85项及R4新增/受影响9项通过；该提交真实分支push CI已完成：Node25.9.0与26.14.0均通过check及高危audit；Node26实际完整浏览器88/88 PASS、0skip，见[CI原始状态与日志计数摘录](evidence/ci-7e8c357.json)。这是分支push，不冒作PR或main CI。

[完整产品身份](evidence/product-identity.json)；[原始历史归档](evidence/raw-history.tar.gz)及[逐文件hash索引](evidence/raw-history-index.json)含原始FAIL，不修改旧记录。真实存量与Mac采用未验证；用户UI确认已记录，PR／合并／main CI以工单34实际回执为准。


[交付元数据核定](evidence/independent/metadata-handoff-review.md)与[实际CI状态补充核定](evidence/independent/metadata-ci-addendum.md)均由同一非作者独立只读核定通过；[固定证据SHA256清单](evidence/SHA256SUMS)不含自身。这里的通过不产生用户确认或PR/main交付。

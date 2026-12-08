# TASK-ALIGN 实施结果（交付门禁待完成）

Refs #32。基线86259f4d99a043c6b2992c9b271d88be95aad626；分支codex/task-align。root实施应用／UI，数据库作者见schema报告；最终非作者独立于两位作者。

实现空空间名称创建正式独立Task、可空Case的同一Brief／文件／manual链、双revision首次关联。复用Aurora已有根模型、CAS／可靠operation、I06F和准确reader，没有复制独立业务Store、迁入旧OptraCall业务Store或安装SDK。旧Project来源／JSON／正文／operation字节保持，schema1–9严格预检后事务迁至10；失败原地回滚，外部文件原件不重写。

## 验证与保留失败

- 作者基线check169通过。新整链测试先RED（旧实现INVALID_INPUT），迁移作者独立六项及原RED／中途夹具错误见[evidence/schema](evidence/schema/)。
- 新实现核心check178通过（typecheck／边界／178测试／build／隔离smoke）；首次检查曾因旧schema9断言及原null Case非法断言失败，修订为已批准schema10／独立Task契约，保留[first-check](evidence/author/first-check.txt)及[check-01](evidence/author/check-01.txt)，未删除旧数据保全反例。
- 新三项浏览器真实UI／HTTP／SQLite通过：独立创建并重开、首次关联／身份和Brief源保留、创建ACK丢失查原操作，以及独立任务Brief v2／实际文件／manual准确材料／人工事实重开。全套75项及最终构建身份待本候选固定后更新；此前74项通过仅说明当时版本。
- 作者亲看产品截图时发现无Case详情仍有旧整理项目入口，已收紧为有主Case才显示，并加真实浏览器断言；最终截图以修后候选为准。

原始失败／CI／非作者日志中的断言空行和时间戳尾空白保留原字节，完整原样输出路径与SHA见[原输出清单](evidence/raw-output-manifest.json)。Git差异格式检查仅排除该逐一列举的原输出；其余全部新增／修改文字及源码必须通过。首轮只列check-01的描述已更正；不修剪原日志来隐藏FAIL。

## UI范围与数据边界

已亲自操作04冻结输入，见[browser-reading](browser-reading.md)。本包映射新任务／首次关联最小表单与独立任务标识；旧生产App外壳及既有Task详情／manual仍为过渡UI，完整邮箱／目标／星图、Case约定承接及Project活跃入口退役分别在MAIL／G／STAR／CASE-TRANSFER。策略不可选，未提供伪成功。本文不表示全产品04已对齐。

所有运行在Cloud隔离合成workspace，未操作两Mac或真实业务库。schema10的源码回退不等于数据回退；采用前由用户保全旧数据副本，降级需恢复匹配版本副本，不直接用旧Host打开升级库。Pi／Semantica／模型／市场均未连接，原件／锁文件／冻结输入未改。

## 待完成门禁

完整候选非作者逐条NA01–07复核、真实截图展示及明确候选用户确认、PR／实际head CI／获准合并／main push CI仍待发生。未创建PR或宣称工程交付；Task整链完成不等于后续CASE-TRANSFER／MAIL／I04D完成。

## 首轮候选与修复

121b2236a7d78113750c725b428eb04c669d27cc已推送。真实push CI [48092121008](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48092121008)两Node均因迁移测试将夹具路径写死为Cloud绝对路径EACCES失败；未到audit／浏览器步骤。root将默认夹具改用系统tmpdir、测试结束清理，可显式AURORA_TASK_ALIGN_ARTIFACTS保留隔离证据，不放宽CI权限。原check步骤见[摘录](evidence/author/ci-121b-check-excerpt.txt)。

非作者独立反例发现首次关联后新选旧Project准确约定的使用清单漏项（误用Brief出生Case过滤），已改为稳定Task身份join当前Case且保全部准确ref筛选；并修复独立Task终止入口误受Case限制。补永久使用清单断言与真实UI终止／恢复链。schema六项和应用三项针对修复通过。原schema作者RED／中间夹具失败原字节补归档，旧声明仅对应其原候选。

先前WIP全套浏览器75/75通过（build为旧main＋dirty），原记录[evidence](evidence/author/browser-wip-75.txt)保留；不将它冒作修后源码身份的最终验证。修后完整check、生产构建、75项及截图／独立复验继续执行。

非作者在822216e进一步独立验证了首次关联Case冲突／ACK丢失、COMMIT未明隔离和重启原键恢复、无Case终止／恢复、manual原件与取消授权重置，均通过。实物对照指出Task模态圆角／字体栈细节偏差；root将仅本包模态从12px改为04实际16px、Inter优先系统fallback，不加远端字体请求，原12px记录更正但原日志／旧候选不覆盖。新视觉身份须再构建／截图及适用复验。

## 最终产品候选81a与验证

产品源码 **81a1c0ff7670e7722f55b4432c9a3c7f5a6fc4cf**，完整变更文件SHA和实际构建hash见[候选身份](evidence/candidate-81a1c0f.json)。tracked源码与提交相同；build.dirty=true仅因原未跟踪attachments/，构建不读取该目录。

| 检查 | 实际范围与结果 |
| --- | --- |
| 作者完整check | 81a typecheck／边界／178测试／生产build／隔离smoke均PASS，见[原输出](evidence/author/check-81a1c0f.txt) |
| 作者真浏览器 | 822功能候选75/75完整生产bundle PASS；81a只改TaskForm样式及两文档，14项I03T/TASK受影响真浏览器再PASS，见[75项](evidence/author/browser-822216e-full.txt)／[14项](evidence/author/browser-81a1c0f-affected.txt) |
| 真实push CI | [48094048138](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48094048138)，81a双Node25.9.0／26.14.0 check和audit success；Node26真实Chrome75/75 PASS。jobs147575213706／147575214591及[原验证摘录](evidence/author/ci-81a1c0f-verification.txt)、[回读JSON](evidence/ci-81a1c0f.json) |
| 非作者完整复核 | 独立于全部作者，源81a完整76变更文件、NA01–07矩阵、迁移／COMMIT未明／精确源／真实Host两次重开／实际04及产品明暗多视口，技术与适用实物PASS，无未解决代码发现。见[最终报告](evidence/independent/review-final-81a.md)及[首轮缺陷闭环](evidence/independent/review-121b-822216e.md) |
| 当前阶段 | 用户截图确认PENDING，尚未建PR（含draft）；PR head／获准合并／main push CI／Issue结案仍待实际发生，不将分支CI混成PR或main CI |

最新图为[evidence/product-81a1c0f](evidence/product-81a1c0f/)，独立最终图为[evidence/independent](evidence/independent/)。每图JSON有候选／运行health／HTTP资产hash／时间／视口／合成数据范围；原图没有注入样式。最终对齐16px和Inter优先系统fallback（不下载字体），完整邮箱外壳、SELF／策略仍属范围差异，详见非作者矩阵。

本次收尾仅归档原字节证据、更新任务和结果／索引，不改验收要求、产品代码、测试、构建、配置、依赖或冻结输入；受验产品身份始终81a，最终元数据提交身份另外映射，由同一非作者再查此差异后才沿用以上产品验证与截图。不把新证据hash冒作旧运行身份。

## PR前截图门禁完成

用户在本聊天看过最终81a新建／首次关联／manual截图及NA矩阵后明确“确认本候选，按流程开PR并合并”，[原意与展示身份](ui-acceptance.md)已记录。0093纯归档差异经[非作者核定](evidence/independent/metadata-0093baa.md)PASS，可沿源81a；此次确认回执／核定原件和任务状态追加也只为元数据，产品／验收／输入不变。较早PENDING是当时事实，当前UI门禁PASS；PR／实际head和main CI／工程结案以Issue32后续真实最终回执为准，不预填。

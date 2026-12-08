# TASK-ALIGN 实施结果（交付门禁待完成）

Refs #32。基线86259f4d99a043c6b2992c9b271d88be95aad626；分支codex/task-align。root实施应用／UI，数据库作者见schema报告；最终非作者独立于两位作者。

实现空空间名称创建正式独立Task、可空Case的同一Brief／文件／manual链、双revision首次关联。复用Aurora已有根模型、CAS／可靠operation、I06F和准确reader，没有复制独立业务Store、迁入旧OptraCall业务Store或安装SDK。旧Project来源／JSON／正文／operation字节保持，schema1–9严格预检后事务迁至10；失败原地回滚，外部文件原件不重写。

## 验证与保留失败

- 作者基线check169通过。新整链测试先RED（旧实现INVALID_INPUT），迁移作者独立六项及原RED／中途夹具错误见[evidence/schema](evidence/schema/)。
- 新实现核心check178通过（typecheck／边界／178测试／build／隔离smoke）；首次检查曾因旧schema9断言及原null Case非法断言失败，修订为已批准schema10／独立Task契约，保留[first-check](evidence/author/first-check.txt)及[check-01](evidence/author/check-01.txt)，未删除旧数据保全反例。
- 新三项浏览器真实UI／HTTP／SQLite通过：独立创建并重开、首次关联／身份和Brief源保留、创建ACK丢失查原操作，以及独立任务Brief v2／实际文件／manual准确材料／人工事实重开。全套75项及最终构建身份待本候选固定后更新；此前74项通过仅说明当时版本。
- 作者亲看产品截图时发现无Case详情仍有旧整理项目入口，已收紧为有主Case才显示，并加真实浏览器断言；最终截图以修后候选为准。

原check-01失败输出的断言空行含尾随空白，原字节保留（与临时原日志逐字节相等）；Git差异格式检查仅排除此一原始输出，其余新增／修改文字及源码必须通过。

## UI范围与数据边界

已亲自操作04冻结输入，见[browser-reading](browser-reading.md)。本包映射新任务／首次关联最小表单与独立任务标识；旧生产App外壳及既有Task详情／manual仍为过渡UI，完整邮箱／目标／星图、Case约定承接及Project活跃入口退役分别在MAIL／G／STAR／CASE-TRANSFER。策略不可选，未提供伪成功。本文不表示全产品04已对齐。

所有运行在Cloud隔离合成workspace，未操作两Mac或真实业务库。schema10的源码回退不等于数据回退；采用前由用户保全旧数据副本，降级需恢复匹配版本副本，不直接用旧Host打开升级库。Pi／Semantica／模型／市场均未连接，原件／锁文件／冻结输入未改。

## 待完成门禁

完整候选非作者逐条NA01–07复核、真实截图展示及明确候选用户确认、PR／实际head CI／获准合并／main push CI仍待发生。未创建PR或宣称工程交付；Task整链完成不等于后续CASE-TRANSFER／MAIL／I04D完成。

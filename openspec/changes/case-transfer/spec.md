# CASE-TRANSFER：Case节点与共同约定承接

Refs #34／#10。用户明确继续本包，基线main42aeb8e8c8c7054e7dcc3bd3e9ccff6679383e9f，分支codex/case-transfer，root单写。前置#32已交付，不据原pending重做。正式CA10–13／15–17及[保全合同](../case-gsa-alignment/transition.md)有效；已确认04原字节不改。

## 可观察目标（XF01–08）

1. XF01：现有Aurora精确schema1–10预检；在改动前固定可恢复SQLite与文件副本和原始清单，单事务增量迁11。原根／JSON／版本／事件／operation／内容不改，升级失败回滚、COMMIT未明隔离。只验证合成副本，真实业务存量未知。
2. XF02：Case关键节点稳定ID、不可变内容版，人工增改／完成／恢复／取消／纠错及人员／时间／原因。明确同Case Task准确revision可作依据并冻结实际基准；未实现交付拒绝伪依据。新节点／计划受closed保护，既有节点事实可收尾。
3. XF03：Case共同约定可空，明确保存成准确内容版；模板/候选仅草稿。旧Project节点／约定新增来源映射，原ID／版／正文／人时不改，不按名称合并；唯一无歧义约定可承接为当前，多份不同来源保分组与准确只读定位，不盲选覆盖。Project属性和结束事实只为原来源，不冒作Case事实。
4. XF04：新增case_agreement准确ref与reader，旧Project agreement ref/key/历史snapshot仍精确可读。Task可预填可移除的Case准确约定，正式保存/外发核所选版和当前Case权利；新版提示实际引用者，不自动升级旧选择／要求。缺版、外空间／伪归属拒绝，不回落latest。
5. XF05：Project活跃创建／编辑／关闭恢复／组织写入退役；原键先查历史回执，GET/准确reader不写。导航／搜索／表单去活跃Project；历史深链有退役标识及原范围、责任、日期、结束轮次、原记录可读。旧Task project_id保来源，不再作新工作父级或继承责任。
6. XF06：Case成果接缝明确暂不可用，未实现I04D/A不得以done、自办说明、缺正文／假0冒充交付或验收。
7. XF07：真实保存／重开、取消保稿、闭父／CAS／事件或文件失败、丢ACK／COMMIT未明／原键恢复／准确缺版及来源漂移。原FAIL保留；已被退役决定覆盖的旧活跃Project测试明确映射到Case服务和历史读/迁移反例，不跳过换绿。
8. XF08：UI编码前实施者亲自实际Chromium操作04，留DOM/CSS、原图亲看与最小生产映射；1440/1024/390及明暗/键盘真实对照。完整候选非作者、矩阵和职责/复用检查，PR（含draft）前真实产品图展示取得明确候选用户确认。实际head/main CI及回执齐备后关单，PR用Refs不自动关单。

## 范围与实现边界

允许相关src/server/shared/client、必要tests/历史合成夹具、smoke的同源退休适配、本change和活动docs/台账。复用现Aurora可靠operation/CAS、版本/事件、准确reader、草稿/UNKNOWN、I06F；不移入旧App/业务Store/JSON。旧准确来源与新Case当前约定分别有身份，不以当前Case属性重写原Project事实。

完整MAIL／G/S／SELF／星图／I04D另包；不改官方SDK/依赖/锁/冻结输入或启动/CI安全守门，不访问Mac、正式业务库或真实模型/云/市场。旧文档的TASK-ALIGN当前范围由本轮用户授权覆盖；原阶段和FAIL保历史。只遇真实不可无损的责任/范围/约定取舍才提交具体冲突给用户，通用映射/事务/组件选择自主。

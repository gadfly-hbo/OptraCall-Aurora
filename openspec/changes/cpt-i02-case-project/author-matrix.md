# 作者验收索引

本表为作者自检，不能代替非作者复核或用户截图确认。适用输入为spec CP01–09、冻结v13及品牌增量AV01–08；冻结11文件hash见baseline/input-hashes.json。实现源码固定后另归档production bundle截图和逐张身份。

更正：原候选42957e2的CP01/CP08作者PASS遗漏卡片字段和合法长owner溢出，由独立复核F01/F02纠正，原结论保留在该提交及下表，不追改历史。已补真实RED及修复，扩展browser7含C/P长名称/owner/所属Case在详情/列表/卡片/历史、目录字段同源显示；作者重验PASS，非作者最终重验待完成。

最终更正/复验：原CP02/CP04/CP07泛PASS还遗漏同名提示、草稿轮次和状态转换后UNKNOWN入口；F03–05已逐项保RED并修复。最新758产品作者core66及production browser12、真实branch两Node CI均PASS，非作者57项受影响检查与全部CP01–09/品牌矩阵见[evidence/independent-final/report-final.md](evidence/independent-final/report-final.md)，原五FAIL闭环。下表保初轮作者结论，不能覆盖上述更正；用户确认仍待。

| 条目 | 生产入口/代码与实跑 | 作者结果及边界 |
| --- | --- | --- |
| CP01 | /cases、?type=projects、C五页签/P单页；app.tsx目录投影、设备偏好；浏览器正常/读取失败路径 | PASS本切片；未接Task/决定页显示阶段边界，无演示seed/伪可用操作 |
| CP02 | forms→management-http→root-commands→SQLite；浏览器UI创建刷新；生产smoke停Host重开同根；v1/v2升级用既有数据验证 | PASS；空业务可用，不要求模型/目标/项目 |
| CP03 | typed update、CAS与事务事件；双窗口并发输入保留，仅写原稿已改字段 | PASS；冲突需明确选新基准，后台值不被未编辑字段覆盖 |
| CP04–05 | 状态/结束/重开API和真实UI；逐轮事实/未完快照、父级复核和名称纠错 | PASS本切片；无级联、无删除、无Task生命周期实现 |
| CP06 | 同源events查询、不可变closure/reopen；case-project-migration/root-schema/storage原测试与新增升级 | PASS；不支持旧OptraCall账本导入、不存在一致备份恢复 |
| CP07 | Host/Origin/Header/media/body/space/actor拒绝；精确资产/CSP；真实commit后丢响应、刷新核原operation | PASS；UNKNOWN保原键/载荷、不自动发模型或外部动作 |
| CP08/AV | 真实Chromium1440/1024/390、亮/暗/系统、空态、弹窗/焦点/导航、长文本纯文本；已亲自看产品与baseline图 | 作者PASS；蓝色/默认亮为批准增量；标题/数据/禁用状态按真实接线；新主题选择以简洁弹窗提供，完整设置页后续 |
| CP09 | core66、check/build/smoke、audit0、browser6；CI增Node26 Chromium真实浏览器 | 本地PASS；最终完整候选非作者、生产截图确认、真实branch/head/main CI待执行 |

图像捕捉修正：早期截图在响应式侧栏动画中或焦点自动滚动后截取，不作为固定候选视觉证据；修正焦点preventScroll与等待准确sidebar几何、等待短提示消失后重拍。业务实现无需临时注入样式。最终图使用真实生产bundle、HTTP/SQLite合成数据；逐张JSON记录commit/dirty/Host health/构建与资源hash/Chromium/视口/时间/主题/图hash。

四原则/复用作者检查：管理command治理数据、actor与权限，不编排Agent推理；Pi/Semantica未安装接入，未替代SDK能力。名称最小创建、owner默认/可空和可选补充减少输入；冲突/UNKNOWN所需用户动作针对具体未明或业务取舍。正式领域权威仍单库，不新增Demo业务Store。

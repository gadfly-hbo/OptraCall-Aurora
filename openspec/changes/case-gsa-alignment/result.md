# 第一步工程结果

2026-12-08 · Refs #30／#29／#10。作者Codex/root，分支 `codex/case-gsa-alignment-spec`，基线 `3c5fa0914a853d1fc698d1dbfb5150e127b9344c`。本文件的候选验证不预填尚未发生的PR／合并／CI；工程交付最终状态以[Issue30实际回执](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/30)为准。

## 已形成的候选

- 原字节固定04完整202文件（20,055,846 bytes，不含新增入口／清单），保153项原候选manifest、源码、AD／CT／SG／LC、作者／冷复核证据和原全屏迟到FAIL；HTML／manifest指纹匹配用户确认。原ZIP仅记录身份，本次不重复加入ZIP。
- CA01–24正式合同、写权／closed矩阵、[迁移保全](transition.md)、[下一TASK-ALIGN的NA01–07](next-slice.md)。无Case不等于缺父；S组织与准确材料分开；完整外部痕迹／未知、专用自办完成／纠错、Case承接及旧准确reader均明确。
- schema2覆盖保747原来源行／原文／原责任与精确来源；原交付与current新方案分列，P40／S37逐行定位，CA24单列不相加。原四个manual条目与I04H包依据最终实际回执同步已交付，BE04复用来源核验缺口不伪造完成。
- 43工作包（含退役历史S），无环且活跃包不依赖S；TASK-ALIGN／CASE-TRANSFER／MAIL／GCORE／CASE-S／SELF／STAR／KBASE明确责任。G不等独立S，邮箱不等完整I04A，本地知识基础无Task／模型前置；I04D待新链稳定，可与G／图并行，仍不在本步实施。
- AGENTS、工程／产品／品牌／来源／复用／UI／计划活动指针同源。原阶段结果和原交付事实保留；历史说明不再作为新建Project／独立战略的指令。

## 作者检查及原始结果

| 检查 | 结果／范围 |
| --- | --- |
| 覆盖校验及反例 | `python3 scripts/check-v010-coverage.py --write --self-test`通过；9组反例拒绝错误T/B列、仅闭包责任、无效CA、退役责任／依赖、遗漏CA、P静默保留、旧证据冒充新版完成、冻结内容漂移。 |
| 冻结与来源 | 校验747原来源、106旧批准快照、202完整04字节；独立验证原153项候选manifest对应当前副本。未执行原型脚本／生产服务。 |
| 范围／UTF-8／本地链接 | `python3 openspec/changes/case-gsa-alignment/evidence/verify-scope.py`通过；原来源正文／责任／source_access保留，四manual状态同步可追溯，当前链接可读，运行时／产品测试／旧冻结输入／依赖／构建／CI／启动器不变，公开内容有限模式扫描未发现匹配项。 |
| Git格式 | 原字节04三处尾随空白及原输出对应空白保留；独立原日志有原始EOF空行，也不改字节。格式检查仅排除冻结`candidate/**`、原空白输出和独立证据目录的原字节`*.log`；活动文档／脚本及独立报告／JSON清单均须通过。独立日志归档另核逐字节相等，未修剪冻结字节或失败日志。 |
| 真实产品回归／截图 | 本包无运行时或产品可见变化，仅复制冻结输入／写规格和规划工具；不重跑产品浏览器回归、不将历史169检查或Demo图当新版生产验收。截图门禁不适用待非作者核定，未来产品门禁原样保留。 |
| 完整候选非作者／PR／CI | 尚待本候选实际完成后追加；不以作者自测替代。 |

## 首轮完整复核及修正

非作者对完整候选 `90c57a26a506d39b19c993809d69aff997956028` 及234文件清单完成独立复核，CA24矩阵、Issue30六验收、9自测反例和5独立反例、202原ZIP字节／201交付清单／153候选清单均核。原[报告与需修结论](evidence/independent/90c57a2/review-90c57a2.md)及所有输出保留，不改成新候选PASS。

两项活动文档问题由root接收修正：I04D／WH／REFS的活跃验收去Project成果／第二首页／混用战略措辞；README及资料包当前指针同步04、新关系、第一步范围和实际已有CRUD／I04H交付，保原准备阶段历史。Issue30已补README最小允许范围并回读，spec／范围脚本同源更新；重新生成索引，747原正文／责任／交付分层与冻结输入不变。

首轮非作者已核本包产品截图N/A成立：运行时／测试／依赖／构建／CI／启动器不变，reference代码无生产接线；未来UI门禁不变。分支90c实际push CI [48079155278](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48079155278)双Node job147522141457／147522141957及其check／audit／Node26浏览器步骤success；该CI只对应旧候选，不替代修后实际head／PR／main CI。修后完整候选与进度／结果／证据差异仍须非作者重验。

修后预检曾因两份独立原日志EOF空行退出2（[原输出](evidence/author/format-evidence-blank-lines.log)）；同轮后续封装命令误在提交未成功时继续，产生旧HEAD路径集配工作树新字节的无效临时清单，未提交复核或PR、未创建新远端提交。已停止沿用该清单，保原错误，在格式检查成功并提交后重新固定真实完整候选；后续依赖操作只在前一步实际成功后继续。

## 修订完整候选复核

`65ecfc93a1a629442d3d6dcedcf97f224e9d55eb` 的247文件／清单SHA `22cfc625b5be70cee30193f852638fb09e3baa032bcf0d69cf6cf26703770100` 经[独立复验](evidence/independent/65ecfc9/review-65ecfc9.md)PASS，两项发现均关闭，无新增问题；747行及current、CA24正文、43包图／状态、202冻结输入和旧源不变，原报告8文件逐字节一致，两Python实跑通过（9反例、4489当前链接），截图N/A继续成立。

本次追加只持久接纳独立报告／日志／清单及进度状态，不改受验合同、规划源、输入或产品。归档后的完整最终身份仍由非作者检查此元数据差异；最终head／PR／main实际CI及交付回执以Issue30追加事实为准，不能从本段预填。覆盖包／Git清单是合并前快照：下次领取须先读Issue30最终回执并同步SPEC-ALIGN的实交证据，不按旧pending重复做本步。

原始记录见[coverage RED](evidence/author/coverage-red.log)、[coverage GREEN](evidence/author/coverage-green.log)、[范围脚本首次误判](evidence/author/scope-first-red.log)、[修正后范围检查](evidence/author/scope-check.log)、[冻结尾空白原输出](evidence/author/diff-frozen-whitespace.log)。首次范围脚本因Git对中文路径加引号误判，改为NUL分隔读路径，未改候选内容换绿。校验脚本随仓可重跑。

前轮只读评估原文保在 `evidence/resumption/`，仅说明当时范围；其临时绝对路径和原PASS不证明本候选／新检出的相同路径或产品已完成。当前实施必要输入、正式合同、校验与结果都有本仓相对入口。

## 状态、数据与后续

工作树原 `attachments/`保留未纳本单；未打开／迁移业务库，实际业务存量／冲突数仍未知，不声称两台Mac已采用。没有安装SDK、运行模型或启用云／市场。

本包只完成第一步。下一可安排TASK-ALIGN，依NA01–07贯通独立Task至manual，S=null首次关联；CASE-TRANSFER后续承接节点／约定，完整G／S／引用／自办／图与I04D等另包，不自动接着实施。正式转换先验可恢复副本，源码回退不等于数据回退。

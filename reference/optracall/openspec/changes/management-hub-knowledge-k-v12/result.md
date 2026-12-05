# K80 v12 交付记录

2026-12-04 · **已完成已确认80项的规格固化与独立离线UI Demo迭代。**

K01–K11覆盖知识接收、原件与确认正文、准确版本、来源与适用条件、修订比较、引用影响、发布与主体授权、多操作同步、只读语义MCP演示及四粒度撤回。管理助手沿原A入口准备K原稿，正式确认和云授权仍走原服务；外部专业执行边界保持。

## 交付件

- [正式规格](spec.md)、[完成清单](tasks.md)、[批准原文与授权](evidence/approval-source.json)。80行原要求逐字保留，3 UI／12 spec／65两者。
- [UI Demo v12单文件](../../../docs/prototypes/management-hub-v12/index.html)、[完整离线ZIP](../../../docs/prototypes/management-hub-v12/optracall-management-hub-v12.zip)、[源码与使用说明](../../../docs/prototypes/management-hub-v12/README.md)。
- [长期产品讨论稿](../../../docs/OptraCall_产品讨论稿_v0.5.md)、[功能模块清单](../../../docs/OptraCall_功能模块清单_v0.1.md)已同步修订12：498子决定、106确认主条目、6待讨论O、112总主编号。[K原稿](../../../docs/OptraCall_K01-K11_待决策清单_v0.1.md)只增加确认前缀。

## 同一C3候选的实际验收

| 范围 | 结果与证据 |
| --- | --- |
| 作者行为与80项覆盖 | 48/48行为组覆盖80项通过，[逐项矩阵](evidence/author/coverage-k80.md)、[完整结果](evidence/author/knowledge-behavior.json)。初跑46通过/2 helper失败及同C3受影响组完整补跑均保原，逐组rawResult可追；没有拼接C2通过。 |
| 布局与真实操作 | 1440／1024／390亮暗六组合×17模板共102状态通过。作者实际看17代表原图、6联系表与3关键行为图；[作者终验](evidence/author/author-report-c3.md)。短列表footer的六组合真实鼠标检查另通过，[原图与回执](evidence/views/d10-footer/visual-review-closed.json)。未声称102原图逐张看。 |
| 已有模块继承 | 同C3单一新批14套255/255通过，无重跑或helper改动；[继承报告](evidence/author/inherited/author-inherited-report-c3.md)。 |
| 完整独立复核 | 非作者80/80原型范围通过，0失败、0未证；[完整报告](evidence/independent/c3-report.md)、[80项矩阵](evidence/independent/c3-matrix-80.json)。同稿候选完整采用、有效/失效主体恢复、完整历史逐页和六组合真实鼠标均动态补证；云47/47、文档39/39通过。 |
| 静态交付闭合 | 独立34项通过，642读取输入前后稳定；[静态报告](evidence/document-audit/c3-static-report.md)。最终批准原文、501保护件、54 JS语法、单文件与完整ZIP及当前交付链接另见[最终核对](evidence/delivery-checks.json)。 |

作者主、布局、所有补证与继承，以及独立main／cloud／docs和静态读集均明确CLOSED，浏览器／上下文／进程关闭，受验86交付件＋5文档、manifest与HTTP身份前后相同，页面异常和外部请求均为0。PM实际查看原稿采用、主体恢复与窄屏footer代表原图，见[阅读记录](evidence/pm-c3/visual-reading.json)。

## 版本身份与原件保全

完整运行验收绑定[C3 manifest](evidence/candidate-c3.json)，SHA-256 `947a26d78592040843cda99b1fa4457a0074645716c421431435171706b35193`。

| 交付件 | SHA-256 | 大小 |
| --- | --- | --- |
| index.html | `c5a07ce38328732794dbdc283e2f6af20a018b385ff2d891c79c65c5d0423ff7` | 2,235,285 bytes |
| ZIP | `606debf1bcf9a9b518f28a15499a8d93173f340bd0cbc5fca5e3519b962a1bc1` | 1,262,577 bytes |

54份JS、17份CSS共85份源文件，ZIP准确包含这85份，ZIP自身另计为第86交付件。最终仅更新tasks/result的完成状态和证据索引，运行86件及spec、两长期稿、K确认稿未变；原受验5文档保在[c3-documents](evidence/candidates/c3-documents/)，新旧文档身份见[最终映射](evidence/final-document-closure.json)。新进度摘要不冒充原受验摘要。

v1–v11的486旧原型、12旧spec及3份预存WIP共501保护件不变。C1/C2完整原件、失败、截图和工具纠正记录保留，见[C1档案](evidence/candidates/c1/archive-note.json)、[C2档案](evidence/candidates/c2/archive-note.json)与[两处C2发现](evidence/c2-findings.md)。通过仅属于当前C3，没有追改旧结论。

## 演示边界

全部样例为合成数据。Pi／模型、Semantica语义质量、云主体鉴权、服务回执、索引与MCP均为明确标注的有限本地模拟；真实生产接入、外部执行、设备采用及专业内容正确性未在本轮证明。生产、SDK、依赖、Git、PR及部署均未改动。

浏览器原件每份200KB、每知识合计1MB；实际字节／SHA-256／准确下载与原始来源核真分开。MD/TXT仅可靠UTF-8解码后可预填，其他文件保原件。已向外返回或下载的字节无法远程收回。本轮验证使用本地HTTP与Chromium，file协议没有另行宣称实测。后续仍可在这些已固化文档和v12上讨论迭代，剩余O01–O06待讨论。

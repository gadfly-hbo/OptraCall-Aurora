# REFS完整候选05最终增量冷复核 — APPROVE

批准固定完整候选ff80cb893850bd760680c1659c876c167c48b4f2；P3只读失败文案已关闭。此结论由849完整逐项冷复核、04纯静态复核及本报告组成，保留原91/399 REQUEST_CHANGES、FAIL/UNKNOWN和849/04各自历史，不覆盖旧报告。不声称PR/main/squash或整个阶段3/4已完成。

## 候选完整性

base b1306fb60ab870f6886442f90fa7ceabdd40955f；05 HEAD ff80cb893850bd760680c1659c876c167c48b4f2；tree5b1f1f962965da5d310c2e37baab1ce39ad8c5c5。manifest05 SHA256 6277fd2ddf3027f6f967f0422a27617736b0530b29821b31bdbfdaa49728a49b，10,666全部tracked路径逐bytes/hash独立重算一致，Git树路径集合与manifest相等，tree实际值一致，status仅原受保护attachments（未读取/触碰）。849→05全部差异核完；src/tests/scripts/contracts/reference/package/lock/.github范围仅一处产品提示分支和一个浏览器测试。04静态树已commit c41cf1ef2116e9473c0b0bc38bd203967100d798；其内容复核和当前原归档hash仍通过。

## 产品增量及共享路径

唯一产品变动为src/client/material-work.tsx:20：PrepareKnowledge捕获OUTCOME_UNKNOWN时，使用“准确来源暂不可读，尚未准备接收稿或确认知识。原资料和当前工作保持，可以重试。”，不再引用通用保存未知文案。无preview的准确来源只读POST在本地saveKnowledgeDraft之前；materials.read使用原共享request，503/断网映射OUTCOME_UNKNOWN。后续本地稿槽/保存异常为原LOCAL_STORAGE处理，未增加任何业务写入/operation。共用request、错误码/回执、CAS、root_operations、已有保存未知文案均未改。

独立核了共享调用点：Goal观察/已有判断、Case记录准确版及MaterialReader无preview时均复用本组件；预览已有时仍复用原准确snapshot。材料身份/范围、读取权限、取消/迟到保护、本地稿槽、正式知识确认、Task/Brief/Case/manual/usage/节点状态warnings等原实现均逐Git对象确认不变。

新受控503回归在真实Host产品里拦截只读source响应，未伪称发生真实磁盘或服务故障：失败后核0知识本地稿、0 POST /api/knowledge、0正式可读知识；错误文字不含“保存结果待核对”；撤销HTTP拦截后重新点击，读取真实原观察正文，只进入原接收表单，仍0正式知识写入。测试先书写后局部修文案，本次没有已运行的Browser RED，原记录如实保留。

## 本人亲取实际运行与原图

正常head run48956998917确为completed/success/headff80；本人在整轮结束后顺序亲取两job原CLI，不用作者摘要替代：

- Node25 job150577230865，140423bytes，SHA256 ea9d060a12116beafe64561762eb59af972ed6d7e8d8398f28fe42b6dfddadee。
- Node26 job150577230492，32900497bytes，SHA256 9dcafe477f6419812e55a625db8f1137a6247173c7a86c21c86212287c5aa9b0。
- 两Node实际各465核心PASS，正常Node26浏览器246/246 PASS，fail/cancelled/skipped全0。新503测试实际通过（1911.515093ms），原REFS/共享消费者回归与本人独立脚本均实际通过。不是以总PASS替代下表或原248逐项矩阵。

本人从原CLI按parts重组14PNG并逐bytes/hash验证：原独立脚本13帧＋新P3帧；13 COLD_REVIEW_DOM原对象归档。P3原图135642bytes，SHA2563956f0aeebbddee2ac687c0c63e242717857c1c682cafffe10699bf7b6f29d36，1440×1000/sourceCommitff80。本人亲看：准确观察仍在原位置、无接收modal，新的只读失败提示完整可见、可重试，无保存未知文案；画面未改CSS/注入替代控件。新503测试由作者编写，本人独立读控制流/断言并亲取日志/看原图；不称该新测试由本人设计。

本人控制的1e8脚本原16702bytes/SHA1e8d353430cabd69027619da837c106d9803b242023514c35f857a488c9dc86f未变、随05正常CI再次实际操作；COLD_REVIEW_FROZEN_OK与PRODUCT_OK均存在：默认未选原要求、原编辑保留、历史v1/Unicode节选22–27、dirtyDraftPreserved true、knowledgeCreated0、errors[]。另亲看本轮恢复v3原动作/理由、未确认知识范围稿、Case未提交决定返回3图；其余本轮10帧重组/哈希验证但不逐张新增人工实读声明，沿用849本人已读同路径的既有正向实物证据。13DOM/CSS核结构：Brief1128/310两列→358单列，reader640→390独立滚动，K366/Case358，冻结650原读窗与生产640的既有壳差异未变；最终Goal主页面结构[]非modal的历史解释继续成立。

## 逐项增量与沿用矩阵

|基准/条目|预期|本次代码/真实入口/证据|差异及判定|
|---|---|---|---|
|P3 / RF03、RF09|只读失败不冒称业务保存未知，原稿/正式知识不新增|唯一产品提示分支＋实际受控503，0稿/0正式写、可真实重试；新原图本人亲看|P3 CLOSED / PASS|
|RF01–RF02、RF04–RF08、RF10|九来源、准确原版/范围、metadata-only、使用下钻、原消费者及后续Task等合同保持|原实现无差异；849完整矩阵及真实store probes继续适用；05正常回归含64全量后续、Case/manual、三主题宽度/usage等再次通过|沿用原逐项PASS及原有边界，不扩大结案|
|RF03、RF09其余项|获准业务材料准备、本地原稿/双窗/坏槽/迟到/取消/未知写保护保持|获准复制集合和knowledgeMaterialDraft/storage等未改；原独立脚本和共享反例实际重跑PASS|沿用849逐项结论，叠加P3已修|
|RF11|冻结实读/本人浏览器/产品一致性与品牌保持|原106+202/冻结04未变；本人1e8操作在05实际成功；13DOM/3本轮正向图及P3图本人已读|沿用849全部原正向图；新错误态另用本轮图补足|
|RF12|完整候选与实际工程出口分开|全manifest核验、正常head实际CI已查；PR/mainCI/squash仍待后续|产品/冷审PASS，Git最终交付尚未发生|
|CA01–CA24、四原则及复用|不扩专业执行/知识SSOT/Host-Agent职责，不新增平行Runtime|仅提示分支，所有对应正式实现/原矩阵不变；公共request/operation、官方依赖接缝/冻结输入不动|沿用849逐项PASS/有据NA/保留限制|
|248共同归属逐ID|验收逐ID保持，不按owner空统结|shared-248-matrix-final-849与closure原字节未变，04的R02/BE04/BE07映射修正仍有效；P3只补RF03/09失败态解释，无其他ID行为变化|83+R02仅真实main后闭当前适配；BE04/07 partial；162保原状态/后续|
|04纯静态归档/措辞|完整原证据保留、不假称已交付|10条source-index解压/原报告hash再次核无差异，04本人报告逐bytes同原件；05结果如实写低影响静态实证/等待回归历史|沿用04 APPROVE，不把旧待执行历史改成当时已成功|

完整逐项依据仍为final-review-849.md（RF01–12/CA01–24/原则/消费者）、shared-248-matrix-final-849.md/json（248行）及closure-248-final-849.md/json；它们与本报告合并适用于05，不将“源码小改/总测试数”单独作为逐项矩阵替代。最终Git/设备采用/真实Pi/模型/SDK/市场/发布不在该产品冷审批准中。

## 最终结论与限制

APPROVE完整候选05 ff80cb893850bd760680c1659c876c167c48b4f2。前三P2保既有实证关闭，新P3经局部代码、真实受控失败/重试、本人亲取日志/原图核验关闭；没有新增未决产品问题。849全部正向布局、真实操作图及逐ID矩阵可沿用，05新错误态用本轮新证据补充，不重写849原报告或伪称新图出自849。原FAIL/UNKNOWN/未逐张看图限制、BE04市场及BE07统一Pi等partial、KLOCAL/WH/OLOCAL/SEM/KC5/PI0/PIA后续责任均保留。可以继续授权内的PR及实际PR/mainCI/squash/精确回读工程出口；这些结果须实际发生后另记，不从本批准推导已交付或整个阶段完成。

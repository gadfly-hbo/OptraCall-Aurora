# STAR 最终 metadata 独立差异复核

**PASS，无未决 finding。** 固定最终Git候选 `fcdfc1f469fb83fdbfedc8efe7d954bf852b36d6`，唯一父 `0b5060316118e88779c933db96f600ecc655f4dd`，tree `3955cb63bfe8452964c8e2c9e4d386f25cc7adab`。可以沿用明确标注为0b的真实产品截图、完整产品复核与适用验证；不能把旧运行身份改写成fcdf，不能沿用旧CI冒充最终head/PR/mainCI。

复核者star_cold_review，独立于全部作者。只读完整53路径最终delta、受验0b完整151路径映射及证据；原仓HEAD准确fcdf，工作树仅原attachments/未跟踪，未改源码/测试/Spec或Git历史。临时检查/报告仅写independent/finalmetadata。未重跑浏览器或无关产品测试，未访问Mac/模型/真实业务渠道；最终外部报告将由PM原文与SHA256持久化到Issue44，不为复制该报告再制造metadata提交循环。

## 代码／输入映射

- 53路径全部限定为STAR evidence、manifest、gallery/result/tasks。最终相对SELF基线完整201路径 = 已复核0b151路径＋最终53路径，重叠仅gallery/result/tasks三份收尾记录；原151中的其余148路径SHA256全部不变（final-full-mapping.json）。
- `src`、`tests`、`scripts`、`.github`、`reference`、`docs`整树，以及AGENTS、package/lock、STAR spec/browser-reading的Git对象均与0b完全相同。没有产品代码、构建定义、配置、输入、验收阈值、SDK、依赖、冻结输入或CI变化。
- 因此原0b完整产品PASS保持有效。随仓独立完整报告SHA256仍为 `ade6ed0bb05340b4c220dc2f187c008be12d62a062e2abbed96715f8f0bd4ca4`，与外部受验原文逐bytes相同，未修改结论、矩阵、限制或原FAIL。
- 36个非raw差异文件的 `git diff --check 0b fcdf -- <明确清单>` 退出0。17个raw.log/.diff保原字节，不为格式检查改写日志。覆盖数据/索引整树未改，沿用0b的完整工程检查，不重复安装或运行无影响测试。

## 静态证据完整性

独立程序核manifest中的169个唯一路径：相对路径无越界、均为常规非symlink文件、均在固定fcdf tracked树中；size/SHA256全部相同。manifest集合与实际evidence文件集合完全相等（仅manifest自己不自列），无遗漏或额外文件，总静态证据10,848,242bytes。路径中没有clone、node_modules、SQLite/DB、附件或用户ZIP。

94份已归档a8/58/0b独立原件逐bytes对照各自原始获准外部目录全部相同。全部48个PNG通过逐chunk CRC和IDAT zlib解码；122个文本（含manifest）UTF-8有效，所有JSON可解析。新增交付文档9个相对链接全部可读。检查明细在checks.json、manifest-check.json、original-byte-check.json、png-check.json、text-check.json、history-ci-link-check.json。

## 最终8图与展示记录

product-0b50603的8个PNG、runtime/DOM、capture脚本/log共13文件均与原capture输出逐bytes相同。8图尺寸为1440×1000（global、long labels、Case/list、neighborhood、nativefullscreen）、1024×900（explicit system）、390×844（dark list/drawer）。两份runtime均明确 `runtime.commit=0b5060316118e88779c933db96f600ecc655f4dd`、schema14；真实HTTP JS `5c3ac9f1410cf88bcbca09fd95b83a4cb344aa5120777817f643d507d76845ce`、CSS `f82c85a63f3fe1427aece71db9ea668743a4c25adb683282865c7c8b2b71c24e`与独立0b实跑完全一致。host产物SHA256 `53ebcff614b4e1607480ae64d1fa59922969a96cc162643eb17911dc5e53b481`是二进制摘要，不是Git commit。

capture脚本直接调用实际mailHost/React服务并经真实commands建立隔离合成对象，没有图像替换、截图CSS或DOM仿制注入；runtime保Pi1.4.0/Semantica0.7.0 not_connected、cloud/external not_configured。独立本次重新亲看归档的long-label1440、native/list、dark390drawer原图，内容与受验0b呈现一致。gallery/result把这三项明确记为PM在PR前亲看并在chat展示，8份原图与其余状态可从同源文件访问；历史58 gallery明确标历史，不拿58截图替代最终0b视觉证据。当前六包授权只免中途逐候选确认，文档没有伪称用户产品验收。

此处沿用的实际运行与截图身份仍为0b。后续以fcdf构建时，服务编译注入的runtime commit/host摘要会按新Git身份变化；本报告不声称已运行fcdf Host，也不把0b host二进制摘要冒充最终构建摘要。

## FAIL保留与阶段准确性

| 事项 | 独立核定 |
|---|---|
| a8完整FAIL、58标签FAIL、精确10.5527×11.4761 RED | 报告/raw/hash原样保留；原FAIL未追改PASS |
| 58实际push CI两Node215/216FAIL | 原日志均含完整58 checkout、pass215/fail1和503实际值；原因与修正范围记录准确，未把该次browser/audit未运行算PASS |
| 0b独立完整产品PASS | 完整151路径矩阵、三P2闭合、无dist216/216、built5/5、真实7/7、pointer/fullscreen视图保持与业务表不变均完整归档；本次无影响source delta |
| 0b实际push CI48562436894 | 两份归档日志与原日志bytes一致，完整0b checkout；两Node各216/216、audit0/build/smoke；Node26 browser123/123，fail/skip0。Node25不虚标browser |
| finalhead／PR／mainCI／merge／receipt | result/tasks明确待执行；本metadata复核不提前宣称这些步骤完成 |
| Macs／真实集成／全产品验收 | 保持未实施／不在本包，不从工程PASS推导 |

最终结论：fcdf为对已受验0b的完整、可追溯metadata收尾，符合工程规范对无产品/构建定义/配置/输入变化的证据映射要求，准予沿用原0b产品复核及截图。最终head/PR/main等真实检查仍须由PM按新完整Git候选逐项观察与交付。此报告为独立差异核定，不执行或批准尚未发生的CI/合并、设备采用或用户产品验收。

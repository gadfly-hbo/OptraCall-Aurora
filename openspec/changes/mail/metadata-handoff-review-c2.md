# MAIL C2 交付元数据独立复核

**结论：PASS，无阻塞或待返工发现。** 本次46路径仅追加/更新交付事实与证据，不改变C2产品、验收要求、UI、测试、构建、配置、依赖或冻结输入；可以沿用明确C2的产品检查、独立影响矩阵和新截图。用户对新C2的实际展示/确认、后续新head/PR/main CI与工程结案仍分别完成。

复核者 `/root/mail_cold_review`。本阶段没有重跑产品/测试/build，没有启动浏览器或服务，没有读取/操作共享`.git`或改动候选/固定证据。只将核定结果写于隔离输出；本报告原字节复制到`openspec/changes/mail/metadata-handoff-review-c2.md`是唯一预期额外路径，无需循环修改固定40文件或再拍产品图。

## 范围与不变性

- 受验产品C2：`7ebccc0731ffe559f4ab428384bb97dd22323229`；原83路径manifest SHA256 `50a16ff5a935d8b6b4e8df004a684a629de6b38e53cea08f92a5b37e490dd1f3`。
- 元数据候选清单：`/workspace/artifacts/mail/metadata-candidate-c2.json`，SHA256 `c1ff54bdd487d62116571fa90803e751aa90e447d17b709ba2d2eea88f83352b`；46路径逐一hash相符，末尾再次核定仍稳定。
- 用复核者临时clone自身的C2 Git对象与共享工作区6487份tracked文件逐字节比较，只有`result.md`、`tasks.md`、`test-mapping.md`、原`ui-acceptance.md`四份记录变化，均在清单；42份新增元数据亦全在清单。未发现清单外非忽略新增或产品/测试/配置/输入变化。三个其他任务历史`.log`受既有忽略规则排除，没有纳入或改写。
- 已读四份历史/进度更新、`ui-acceptance-c2.md`、C2证据README、截图全部JSON、CI记录、两份archive-index以及原独立报告。原C1页有明确历史标识并指向C2，保留此前成功和7475ed4随后失败，不把原C1待确认卡当成C2授权。新增正文没有扩大产品范围或提前记用户确认/PR/main/设备完成。

## 固定文件、原报告与归档

- `evidence/c2/SHA256SUMS`的40份固定文件全部匹配；旧`evidence/SHA256SUMS`的C0/C1固定42份也全部匹配，原图/原归档/原失败未被覆盖。两套清单按说明均不包含自身或后续移交报告。
- C2 `independent/review-c2.md`与原隔离报告逐字节相同，SHA256 `f034464d236aabd23da5e18fd993974d69e0751d071723be1e680d4eeb9584f5`；原`evidence-index-c2.json`逐字节相同，SHA256 `6d0c361a6e61af932213218ea44441722de850f150fcb3617727201d56ecd569`。
- 作者归档`author-history.tar.gz`：2,010,252字节、45成员，SHA256 `c62d35d9e0887d2c55d5e7c7be511ade5cc1adc1436f934aa4b838b0e832b2d8`。独立归档`independent-history.tar.gz`：2,106,183字节、54成员，SHA256 `41b3fba9ba925a565475ddd35b716d2a4b425f660dfe3935ed4488415df0f8f8`。
- 两份归档均只读逐成员读取，与对应archive-index的成员集合/大小/hash全同；全部普通相对路径，无绝对路径、`..`、反斜杠、重复成员、链接或设备节点。全部45/54成员还与原artifacts文件逐字节核对一致，53份原独立索引引用全部可在归档定位，另加原索引形成54成员。
- 作者归档包含原CI FAIL、因果RED/GREEN、冷check193、完整100、实际CI及15图/脚本/身份；独立归档保留前后故障探针、读/存储拒绝、忙碌/原键恢复与两版诊断/夹具失败。原脚本只静态保留，没有重放历史错误环境命令。未纳入clone/runtime、SQLite、浏览器profile、原Git现场或原附件ZIP；文本凭据特征扫描无命中。

## 截图、CI与事实边界

- 全15组PNG hash、实际像素尺寸/viewport、完整C2 health.runtime.commit及build身份匹配；build的host/app.js/app.css/index.html四个hash与此前独立C2实际构建完全一致。无把C1旧图metadata重标C2；旧42原件仍固定。离线图明确health来自故障前，等待图明确hold真实Task GET及savePosts=1。
- 本阶段抽看C2恢复等待/恢复成功两张固定主图，与新页面说明、按钮禁用及正文恢复一致；并未声称本阶段重新操作产品。全部15图亲看责任由root已完成；此前独立C2真实操作、截图和影响矩阵按原报告保留。
- `ci-c2.json`的run/jobs与复核者上轮独立GitHub API读回逐项相同：精确C2分支push run[48316163532](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48316163532)成功；Node26 job148346010610实际193核心+100浏览器、0fail/skip/cancel；Node25 job148346011141 check/audit成功、193核心0fail/skip/cancel，浏览器按未改workflow条件不运行。CI是实际分支push，不是PR/main。
- parent7475ed4的193/98原FAIL、原C1成功及确定性修复前后结果均保留。作者完整193/100、独立MAIL12/共享Brief12/核心14及自导探针分开表述，没有把作者检查冒称非作者执行，也没有用新PASS擦除旧FAIL。
- 检查本次记录共44个本地链接，目标均存在；原报告绝对临时路径在新增archive中有固定相对成员映射，报告/原件可由接收者读取，临时目录不是唯一证据位置。

## 沿用与后续门禁

本次是C2验证完成后的元数据补充，未改变其受验输入/运行身份/原要求，故C2检查、独立PASS及新15态产品截图继续有效；原C1报告、矩阵和图片仅在C2明确不变映射与历史范围内沿用。受影响恢复状态已由C2实物替代，不能据原C1卡交付新产品。

`ui-acceptance-c2.md`和tasks仍明确：C2待实际向用户展示并取得确认，PR（含draft）未创建；后续元数据提交须核新head实际CI，满足用户新候选确认后再推进PR及届时PR/main CI、合并/回执/关单。两Mac、完整G/S/SELF/STAR/WH/知识/设置/I04D/A及完整0.1验收继续另包。没有未来PASS或新增权限推导。

允许按既有授权将本报告原字节作为唯一额外元数据路径复制、提交和推送，核实际新head CI；这不代替用户截图确认。独立只读审计结果保留于隔离输出`c2-metadata-audit.json/log`，本报告不要求改写固定40原件或重复无影响产品验证。无可操作inline评论。

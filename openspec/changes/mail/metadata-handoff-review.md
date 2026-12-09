# MAIL 交付元数据独立复核

**结论：PASS。当前46路径追加只影响证据与进度记录，不改变C1产品、验收要求、UI、源码、测试、构建、配置、依赖或冻结输入；可以沿用明确C1的产品检查、独立矩阵和真实截图。** 本结论不等于用户已确认截图，也不等于PR/main CI、合并、关单或设备采用已完成。

复核者 `/root/mail_cold_review`。本阶段只读检查，未运行产品/测试/build，未启动浏览器或服务，未读取或操作共享`.git`，未改任何共享候选路径。报告在隔离输出形成，由root逐字复制为本change的`metadata-handoff-review.md`是唯一预期追加路径，不纳入固定42份证据的循环复核。

## 候选与产品影响核定

- 受验产品：`483824263b4cf1c4502b0e478e2d5be2cb681c30`；完整38文件manifest SHA256 `900992e31ace78bf114445993cecc72b5536d08884cc086be34975e95a51d99d`。
- 本次元数据清单：`/workspace/artifacts/mail/metadata-candidate.json`，SHA256 `8e40e283c468eaa1387314e5ddfb26beebaf8ea8e5644bbdbc66c0302bd44074`，46路径的字节数/hash逐一相符。
- 使用复核者临时clone自身的C1 Git对象，与共享工作区6442份tracked文件逐字节核对；仅`openspec/changes/mail/result.md`、`tasks.md`两份既有记录有变化，均在元数据清单。另44份新增候选文件全部在同清单，未发现清单外非忽略新增或源码/配置/冻结输入变化。三个其他任务历史`.log`由现有`*.log`规则忽略，未纳入本候选，未删除或改写。
- 已读`ui-acceptance.md`、`result.md`、`tasks.md`、证据README、product-identity、CI记录、截图索引/全部JSON和两份原独立报告。新增内容仅固定C1事实与前后阶段，不新增产品能力或改原验收；仍保留G/S/SELF/STAR/完整WH、知识/设置、I04D/A、真实渠道/AI及Mac等未完成范围。
- C1产品实现报告仍为原独立PASS，非作者C0全193/97与C1冷193、MAIL11、受影响旧6及独立真实探针的影响映射没有扩大。作者最终全99与真实CI全99单独记，不冒称非作者独立重跑C1全99。

## 固定证据与归档检查

- `evidence/SHA256SUMS`列出的42份固定文件全部SHA256一致，校验和文件按说明不包含自身。13组作者PNG/JSON与product-identity/captures对应，每图PNG hash、实际尺寸/viewport、C1 health.runtime.commit、build.commit及构建资产hash一致；离线图明确health为故障前记录，未声称离线重新读取成功。
- 两组非作者补充图与原独立PNG逐hash一致；其JSON清楚给原探针/报告来源，并明确不声称每图有单独health JSON，没有补造新的运行或采样事实。
- 本阶段抽看主1440亮页、准确交接v1抽屉、390暗色阅读与离线故障图，图中文字/状态与本页标题一致；其余作者图的“亲看”由root承担，本次没有冒称重新操作产品。此前非作者真实C1操作及实物矩阵保持原证明范围。
- `independent/review-c0.md`、`review-c1.md`及两个证据索引与复核者原输出逐字节相同。C0失败、F1–F3、Git环境事故/INVALID以及夹具/探针错误没有被改写成初次PASS。
- `raw-history.tar.gz`为26,518,904字节，SHA256 `7f4bb38808f6e43192e39ae87345e328b62a9121fea9fcce1f1e8aaefb8e42a5`。只读流式读取全部465成员，与raw-history-index逐成员字节数/hash完全一致：180 PNG、177 JSON、67 log、17 mjs、21 exit、3 md；全部普通相对路径文件，无绝对路径/`..`/重复名/符号或硬链接/设备节点。
- 原独立C0/C1索引共329个文件引用均可映射归档`independent/`且hash/大小相同。归档没有临时源码clone、业务SQLite、浏览器profile、原`.git`索引/refs、依赖或附件ZIP备份。小型recovery收据是身份/附件摘要，不是Git现场或ZIP原件。历史脚本仅静态保留，没有重放错误Git环境命令。
- 文本凭据特征扫描未发现需处理的实际凭据；唯一初始命中来自两个`task-align-manual-confirmation-1440`截图文件名中的`sk-`尾缀，已核原JSON path字符串而非密钥。检查23个本次文档本地链接，目标均存在。临时审计首轮将三个已忽略旧log和该文件名误报，原输出保留，修正审计判定后无未决问题；未因此改动任何候选或证据。

## 实际C1分支CI独立读回

本阶段经GitHub连接器重新读取精确C1、`event=push`的run、jobs与两份完整原始job日志，未仅采信作者JSON：

- [C1 push run 48310528062](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48310528062)：completed/success，Engineering checks，run_number105。
- Node26 job `148326156069`：真实checkout日志固化完整C1；npm ci、check、audit、Chrome验证、test:browser均success。日志核心193/193、浏览器99/99，分别0fail/0cancel/0skip。
- Node25 job `148326156573`：真实checkout日志为同C1；npm ci、check、audit均success，核心193/193且0fail/0cancel/0skip。Chrome/浏览器两步骤按原workflow条件skipped，文档已明确没有Node25浏览器结果。
- 同时重新读取C0精确commit `de7522a83480e06dd43bcaf3242b405ef786dd41`的push run `48307327073`和jobs：两矩阵failure；Node26 job `148315059416`原日志191/193、2 fail、0skip，两处503!==200，与`ci-c1.json.previousFailure`一致，未删去或追溯改写。

这些是**任务分支push CI**；不是尚未发生的PR CI或main push CI。后续交付元数据提交形成新head后仍须核届时实际head CI，不能把C1运行记录重标成新提交的CI。独立API读回摘要与日志保留于隔离输出`metadata-ci-readback.json`、`metadata-ci-job-148326156069.log`、`metadata-ci-job-148326156573.log`；静态审计结果在`metadata-audit.json/log`。本阶段没有触发CI或任何写操作。

## 阶段门禁与移交

`ui-acceptance.md`明确“待用户对明确C1确认，尚未创建PR（含draft）”；tasks的用户展示/确认及PR/head/main/回执/关单仍未勾选，result追加的最终C1事实没有提前记未来PASS。本次独立元数据核定允许保留C1产品验证与截图有效性，随后由PM实际向用户展示该候选并取得确认，再按工程规则推进PR/CI/合并与回执；两台Mac和完整产品验收继续另记。

未发现需返工的元数据或inline问题。固定42份原件不需要因复制本报告而改写或重新拍图；本报告不授予发布、合并、关单或设备操作权限。

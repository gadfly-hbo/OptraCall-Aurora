# CASE-TRANSFER CI元数据增量核定

2026-12-09，独立非作者 `/root/case_transfer_cold_review`。结论：**PASS。** 本增量准确记录7e8c357真实分支push CI成功；原产品检查、截图与元数据核定继续有效。原固定review及旧阶段FAIL未修改。

## CI收据独立验证

通过GitHub只读工具重新查询提交`7e8c3574d3c57672886d6d35dbdfed66b3e86541`的push runs、run48199777214的jobs、Node26 job147948821690的完整日志及Issue34评论：

- run48199777214为Engineering checks，completed/success；job147948821214（Node25.9.0）及147948821690（Node26.14.0）均completed/success，check与`npm audit --audit-level=high`步骤成功。
- Node26日志实际检出完整commit及origin/codex/case-transfer；核心187/187、浏览器88/88，均fail0、cancelled0、skipped0。receipt的14条计数原行全部存在于真实工具日志，jobs数组与真实工具响应完全相同。
- Node25浏览器步骤按矩阵跳过；“0skip”只指已执行的Node26测试计数，不冒称所有CI步骤都没有跳过。
- Issue34评论7536499087实际可读，候选/分支CI/独立复核/等待用户回复的说明与当前记录一致。

工具读回摘要见`metadata-ci-tool-verification.json`。本run是任务分支push，不是PR或main run；未用它替代后续PR head/main CI。

## 45文件与运行身份

最新清单`evidence-files-ci-verified.json` SHA256：`0fef3110b908a110403ab89acdcdacf790addbead0495e9e987bb361f1d332ed`。实际45文件逐路径/hash/大小全部相同，无缺失或额外文件。新增CI收据SHA256为`4379c166c4b46b94512fad13f3665531558254e7348ce651ba707fd684661c42`；更新产品身份SHA256为`2439e3fb3ba18940cc13641514948ea6e696c94d724c867c515607271cfa3f39`。其build仍为已核7e8c357，branchCI新增状态不改变产品身份。

`git diff HEAD --name-only`仅result.md/tasks.md两个进度文档；其余69个候选文件逐hash均与原71文件manifest一致。新增/更新的ui-acceptance、result/tasks均只调整实际进度、CI与交付证据；链接实际可解析，未改变产品代码、测试、配置、输入或验收要求。展示页SHA256为`e09cf0483fcaa7bba76445ea6b5aac27e7ca8dd80d61354801539035678e8276`；result为`5750fb3600ced98972625806d16446f097a31723ec206ba1d9483edf85fa6b2f`；tasks为`b33182471176e50301c46ddc8342c84fb8074ca919026c55cbf0dc848b593bed`。

固定review仍为`0d67a7d91167af8989ab3e6f882c16d9714464aed3efb7709eacd5d0ba44a870`；raw-history归档与索引分别仍为`63200e4d0ed9b26df948d02db7407942de1cdd6c1685dfbbebc5e892b55e1c51`、`89aec01948343ae70787668ac73ee526f1be1d0d76a5dfc1dc892870f2fd6629`，保持上次实际核过的161项原字节。11组截图及其metadata未变，继续沿用。

## 当前交付边界

“截图已展示并发出确认卡、待用户回复”按主chat事实记录；确认卡发出不等于用户确认。状态仍明确pending/not_created，不声称已PR、合并、main CI、关单或Mac采用。本核定没有代用户批准候选，也没有发送任何评论或其他外部消息。

本增量仅元数据/证据，可继续沿用7e8c357产品检查与截图；后续元数据提交保留C1产品身份及用户截图确认映射，按届时实际PR/main阶段验证。前份核定中的“88项CI待执行”是其原阶段事实，由本补充更新为已核分支CI成功，原文无需追溯改写。

# #131 · v0.7 按单开发工程补丁

Mac mini Codex 在 codex/mail-development-131 写入。基线 90582b39b4bd86ca528bfe9a356fe82a849f8a6e，#127、#129 已合并且 main CI 成功。用户确认 R1，清单 SHA-256 为 2a48045e8cb1186df214398f5d15a8e83b72fd32d65a0e1e809e823e35fb62ca。沿[共用合同](../mail-permissions/contract.md)逐单收窄，不向日常授权目录添加试验项目。

## 交付范围

只支持本人单成员私有 GitHub 仓、本人开放工单、固定规则和规格、现有 Python 文本文件、单目录 unittest。只接受无工作流或精确核准的合成工作流，后一种才允许开 PR。未提供通用仓库、原生终端、依赖安装、多成员授权、合并或部署。最高权限是上限，每次发单从未选开始。非作者身份、费用、截图和原生证明由可信维护者逐项查实，程序校验确认动作、引用与候选绑定，无法代替人的判断。两个合成补丁不涉及界面、系统功能和原生验证。

## 复验矩阵

下列别名位于私有证据 mail-development-131。仓内不含私有分支、设备、邮箱、原始数据库、源码内容或凭据。

|编号|期望、实际与边界|证据|
|---|---|---|
|G71|登记、签发、读取、写入核对数字身份、单成员、工单、main 或指定提交和范围。替换仓库、责任人、工单、无测试目录、漂移与未准模型读取均拒绝。首发 409 是字段校验排序，核对未发布后原操作成功|access-red、access-green、independent/probe-5.log、identity-5.log、pub-codex、pub-codex2|
|G72|合成仓未跟踪文件和 HEAD 前后不变。独立文本快照与裸仓不共享工作树，路径越界、二进制、大小写冲突、链接、子模块、模式变化和未核准工作流拒绝。只读有无分享均留记录|wip-before、wip-after、stage-red、stage-green2、independent/sim-5.log|
|G73|两款工具在隔离客体编译和测试，先新增回归复现失败，再仅改源码。清除筛选和变更排序分别从第 3、5 页回第 1 页。已核原测试不变、排序未变保留原页。正式检查记录追加客体清单摘要和命令。未在原生系统跑合成源码|linux1、run-codex-b、run-qoder、两份 candidate.json、independent-patches|
|G74|读、补丁、提交、推送与开 PR 分级校验。前置取消清除下游。准确父提交和两处普通文件差异。禁覆盖分支、拒绝超次数和重跑。中间层用定向测试及模拟，完整链路用真实仓|ci-red、ci-green、targeted5、am-browser5、两份 external.json|
|G75|两份独立非作者复核通过后才重建提交。实际两次 Linux 工作流均一次成功，准确头和成功作业核实后开两个草稿 PR。发单端收到加密推送状态，自动接收单一正文，逐字核对允许的摘要及链接后验收，重开为完成。未合并试验 PR|independent-patches、progress-codex、progress-qoder、advance 两组、complete1、accept 两份|
|G76|模拟推送、PR、交付丢回执只核原请求。原分支冲突不覆盖，停后不续写。首轮遗漏停止后查回、只读登记与时限。第二轮复现同阶段 CI 失败未同步、未查分支的误报和撤销后无法查原市场回执。修正后复验状态由等待转失败、撤权只读查询一次|independent/review.md、recovery-red、change-red、change-green、status6、reconcile6|
|C01–02|使用原配对、60 秒检查、队列和市场。授权各最多三次，Codex 两次、Qoder 一次。首张 Codex 单在市场已受阻而本地保存未完成时试验进程退出，重开核实停妥，无交付。现改为先保存再登记，重启核原运行时段，脚本等待落盘。补测用新单。三单均已核停止|run-codex、receipt-codex、stopped-codex1、stopped-codex、stopped-qoder|
|C03|完整候选的检查、审计、浏览器、非作者矩阵、实际 Git 和 CI 链接、两端采用按发生顺序追加到 #131，未发生不预记通过|[工单](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/131)|

两端隔离实单从产品接口进入，使用专用腾讯邮箱、私有市场和专用工程仓。执行候选分别为 6be1778、ec4383f，工程提交、回传与验收使用 bd5a871。后续异常分支用隔离模拟，未重复调用模型。独立复核的首轮、二轮失败和全部原始回执分别留存。私有凭据与真实业务数据未提供给客体。

## 页面与差异

编码前实施者再次用真实 Chromium 操作 04、共用合同列出的信箱和定向任务页、R1 开发与异常、v0.6 产品。保留三栏、设置层级和约 730px 原生弹窗、独立滚动、16px 圆角及固定底栏。执行设置对应 DevelopmentFields，原任务对应 Hosting 与 PermissionRequest，接单端工程目录和审核对应 ProjectRegistration 与 ProjectReview。真实构建用合成目录、任务与回执核对 1440、1024、961/960、768/767、390 和三主题，验证键盘、返回、撤销与重开。真实渠道另证。R1 选择器收窄为已登记提交和已核客体，模型读取显式授权，人工复核及原生凭据在 Mini 登记，原任务显示权限并按需收取进展。独立检查不代替用户产品验收。

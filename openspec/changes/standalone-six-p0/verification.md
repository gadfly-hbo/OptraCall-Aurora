# P0.3 样例、首切片与回退

## 在隔离副本复现

以 [规格](spec.md) 的基线、独立任务工作区、仓内 Node 26.14.0、与锁文件一致的依赖及可用的本机 Chrome 为前提。按任务工作区脚本 verify 所用历史范围。构建使用 npm run build，浏览器与合成 Host 使用隔离 HOME、临时目录、空凭据与随机回环端口。不得沿用日常数据目录。运行前核只读输入，完成后只关闭本次进程。

以下命令在任务树根目录执行。A 指向本次私有审核目录的独立副本，B 指向冻结原包解开的 Aurora-六单元最终审核版。复制到新位置，保留原证据。指定正确的本机 Chrome 路径。

```sh
export A B
export AURORA_BROWSER_EXECUTABLE="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
export AURORA_BROWSER_BUNDLED=1
mkdir -p "$A/工作/home" "$A/记录" "$A/实物" "$A/基准"
env -i PATH="$PATH" HOME="$A/工作/home" TMPDIR="${TMPDIR:-/tmp}" A="$A" B="$B" AURORA_BROWSER_BUNDLED=1 node --input-type=module < "$A/工作/reproduce.mjs"
env -i PATH="$PATH" HOME="$A/工作/home" TMPDIR="${TMPDIR:-/tmp}" A="$A" AURORA_BROWSER_BUNDLED=1 node --input-type=module < "$A/工作/replay.mjs"
env -i PATH="$PATH" HOME="$A/工作/home" TMPDIR="${TMPDIR:-/tmp}" AURORA_BROWSER_BUNDLED=1 AURORA_BROWSER_EXECUTABLE="$AURORA_BROWSER_EXECUTABLE" node --test --test-concurrency=2 --test-name-pattern='ML01–06: default|ML03/04: real manual|ML04: lost Brief|KM01/03/04/06 real|KM02 real lost|BACKUP 04 download|BACKUP lost confirmation|STAR actual readonly' tests/browser/mail.test.mjs tests/browser/knowledge-management.test.mjs tests/browser/local-settings.test.mjs tests/browser/decision-map.test.mjs
```

初审后另以相同隔离环境运行 `node --test --test-concurrency=2 --test-name-pattern='failed metadata and Brief|exact-v5 synthetic draft|A01–08 one real panel' tests/browser/assistant.test.mjs tests/browser/mail.test.mjs`。仅使用回环合成提供方。

脚本仅作本地取证，原始数据和工具不提交。原始捕获与补测分段保留，reproduce 合并已验证的步骤。独立复测使用新目录，禁止覆盖初次证据。测试自建临时空间，按用例释放。样例可用下列入口重建。

|隔离样例|复现与观察|本地证据位置|
|---|---|---|
|空空间|无数据打开根入口，看到信箱和空阅读区。点撰写后 Esc|实物/first、quick|
|长列表|一件案内任务、一件独立任务再加 32 件。根入口 0，点全部 34，滚动区独立。390 深色打开后返回|实物/list、all、dark-open、dark-back|
|跨案引用|甲案的策略任务在乙案添加引用，查星图实线与参考边|实物/star、star-list，fixtures.log 的 STAR|
|共用目标|两案绑定同一定义 v1 后定义升 v2，按准确版查阅。单案换版仍待 P3|记录/浏览器.json、工作/live.mjs|
|已交接|人工准备、登记，保存 v2 后读回 v1|fixtures.log 的 ML03/04|
|旧知识版|创建、管理、比较和重开，保留原版|同日志 KM01/03/04/06|
|未明回执|截断说明书、管理或恢复确认，按原键恢复，不发第二笔|ML04 lost、KM02 lost、BACKUP lost|
|配置缺失|空环境访问设置，核未开启状态，手工建任务|实物/environment、ML01–06|
|恢复前快照|关本次 Host，复制数据到 before，从其副本 recover 重开。另以合成备份测坏包、取消、确认与重载|工作/replay-*/before、记录/replay.log、BACKUP 04|

## 首个切片的验收脚本（仅定义）

下一次获准后，以当时 main 重新核实。先复现当前差距并写失败断言，再实施。冻结 first、list、quick、long、arrange、saveFailed、pending 与 R003–005、R011–013 为入口。历史 mail.test.mjs 的 ML01–06 明确断言收件箱及撰写按钮。改版需按新规格更新默认路由断言，保留显式 /mail 和旧深链读写回归。不得通过跳过原断言制造绿灯。

1. 冷启动无偏好、无账号、0 件。核首屏只有任务必要入口，焦点能到输入，无欢迎卡、空阅读区、辅助或强制配置。app.tsx 原目录就绪后挂载，mail.tsx 保留范围与选择，app.css、mail.css 分别核外壳与内容滚动。
2. 输入一行，观察一次 Enter 及连按。task-forms.tsx 现有创建请求按原操作号经 task-api.ts、root-commands.ts，POST /api/tasks。拦截计数并从 GET /api/tasks/:id、全部任务列表、重启后三方核同一编号与数量 +1。本人、普通、无期限、独立，焦点回输入行，不跳详情。先看过别案或使用过滤器也不自动挂案。
3. 空白、中文输入法组字确认、粘贴多行分别断言 0 次正式创建。多行可重开本人稿。安排抽屉取消不落库。切换主题、设置返回、键盘逐层退出，核全文、选择、焦点、滚动。1360 × 860、900 × 740 浅色及 390 × 844 深色逐一验证。
4. 模拟断网前未发出、明确拒绝、已提交但丢回执、存储不可用、权限变化。保留原文与可恢复入口。未明只查同一操作，已成功不重建，不自动扩大读取范围。记录请求数、操作号、行数及重开截图。空输入、筛选和普通创建的模型调用为零。

5. S-partial、R011 分别注入 /api/mail 返回 complete=false、网络失败、完整空结果。未核全只展示已核实项并提示重读，未知计数不得当作零。失败保留原查询和选中任务，禁止误示空态。重试成功恢复可核计数和仍有效的选择，只有完整且确无匹配项时才出现零结果。回归定位 mail.tsx 的 mail-thread-list 与 mail.test.mjs 的 ML04/07、ML01/07。

**共用辅助的历史边界。** F06-14、S-history、R081 在 P1.3 核本人身份、既有对话编号及用量。assistant.tsx 的 recent 与本项记录按对象筛选，pi/assistant.ts 读取历史与用量。重开查看、复制本人输入、关闭和提交分别比对原会话、操作及模型请求数，单纯回看关闭不得新建、提交或计费。跨身份不显示原资料。全空间本人历史检索仍需补齐。

## 回读与撤退条件

**首切片操作顺序。** 在隔离环境记录基线 SHA、当前目录、工作空间 ID、任务数、偏好、原请求号及文件摘要。停写，完整复制数据与独立浏览器资料，保留只读前副本。候选在新副本写一件、留一笔未明、切一次偏好，再停写。另复制写后副本，用原 SHA 构建在独立端口打开此副本，明确进入 /mail?folder=all 和原任务深链。核编号与计数、本人稿、待核键、主题及旧读写可用，不重放。若不可读，停止，封存写后副本与新增事实，仅在另一副本恢复写前快照并比对，先解决前向兼容或补偿再放行。禁止覆盖日常库。P0 仅验证相同基线下的幂等与副本重开，跨版本需候选实测。

|切片|写前边界与写后回读|退回旧入口后禁止事项|
|---|---|---|
|P1.2–3|按设备、本人留偏好和许可快照，重开查安排、可见范围、停止后迟到结果与撤销|不重启模型、不重放创建，不丢待核记录，不复活撤销授权|
|P2|留任务修订、稿次与引用，核旧说明书、采用依据、完成及更正事件|不将本人稿外露，不重复完成|
|P3|留目标版本、主案、策略、引用与候选号，比对两案和部分成功清单|仅退展示层，不移动主责、不以重绘改关系|
|P4|按轮次留预览摘要、原件、外发及验收键，按原回执和事件重查|不重发、不将准备视为已交接、不代替停止外部工作|
|P5|保留原件摘要、准确引用、版本与授权回执，读回旧任务和远端真实授权状态|不删历史，不把本地隐藏当作远端撤回|
|P6|核空间、包清单、原件与权限，隔离预检和拒绝，确认后重开核代次、对象数与摘要|先留双份副本，未明查原操作。旧窗口禁写，旧凭据不复活|
|P7|按统一候选串联前述键、状态与故障证据，在独立副本验证全部回读|失败停受影响路径并保全现场，不用全库回滚掩盖外部事实|

本次文档自身回退只涉及七个文件。未合并可不采用该候选。合并后如需更正，按授权提交新修订，恢复旧指针并留存决定与原证据，禁止改写历史。

## 环境盘点

- package.json、锁文件与本次隔离依赖中 Pi coding agent 为 1.10.0。Linux x64 和 macOS arm64 锁文件均指定 Semantica 0.7.0。仅核锁定，未运行 Python 语义服务、升级或改造 SDK。
- 本段仅获本地合成验证。真模型的可用身份、预算、撤权与质量，真实邮箱收发、附件与服务商回执，知识云租户、读取、授权与撤回，外部执行方及跨设备采用均未授权实测。P1 先核模型条件，P4、P5 各自按届时授权准备专用对象与清理办法。缺项保留待验，不以合成结果替代。
- 独立树、依赖副本、构建、取证脚本、快照和失败日志为本次复核与回退留存。测试进程已退出。收尾按合并状态、引用及保留价值再盘点，不清理共享目录。

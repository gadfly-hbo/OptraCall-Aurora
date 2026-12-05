# Finder身份环境修复独立复核

结论：**PASS（固定代码及隔离跨环境验证范围）**。候选 `c06ce75026adc0445fc26d86791f4269747bd611`，基线 `d34f42c60b46a2919d7230a3f2d54202b01e1dcb`；开始/结束HEAD相符且工作树干净。全部9文件diff已独立读取，源码/测试/规格/固定证据只读。本轮未发现需返工的代码问题。

用户两台真实Finder失败仍按 **FAIL、待修复后重新实测** 记录；本PASS不是Finder验收或正式设备采用完成。原8da/1eaa代码及安全验证保留原范围，不覆盖后来暴露的locale/TZ问题。

## 验收预期与根因

先读新增L1–L3、result中的真实失败及本机原始 `macbook-actual-red.txt`、`locale-regression-red.txt`，再看实现/测试。独立预期：同一实例的身份写/读跨语言和调用者时区一致；只规范ps子进程，不改变调用者/Host；保留当前C语言/系统时区旧回执原字节，严格拒绝真正命令/时间/token/PID不匹配；日常仅一个正式仓库，临时环境清理须后续保全核验。

原始实跑和回归RED均为精确 `Live PID identity differs`。旧实现把 `/bin/ps lstart` 的受locale/TZ影响展示文本纳入精确身份，创建/观察环境不同便失配。修复不放宽matchesProcess，而统一创建/观察ps环境，符合这次已定位根因。仓内red.txt与原始locale-regression-red.txt经cmp一致。

## L1：跨语言/时区身份与环境边界

**PASS。** guards.mjs:15–21新建独立env副本，设置LC_ALL=C并移除TZ；instance.mjs:13写入、launcher.mjs:45/48的snapshot与processState都使用该函数。代码全局ps搜索确认没有遗漏的身份ps路径。Host spawn仍使用原process.env，未将归一化env传给Host，未改全局或用户配置。

- 本轮独立重跑永久真实入口：`bash scripts/run-with-node.sh node --test tests/engineering/macos-guards.test.mjs tests/engineering/macos-launcher.test.mjs`，**4/4通过**（`permanent-tests.log`）。新增断言覆盖中文/英文、UTC/Auckland/Los_Angeles下同PID及receipt原字节，中文停止、中文创建后C/default观察与workspace重开。
- 独立环境边界检查（`environment-scope.log`）：调用者LC_ALL=zh_CN.UTF-8、TZ=Pacific/Auckland；helper结果LC_ALL=C且无TZ，调用者process.env逐项不变。
- 两机作者完整check日志 `author-check.txt`、`mini-check.txt` 已实际读取：各40项/typecheck/边界/build/smoke通过。mini中文LC_ALL+TZ=UTC运行身份由PM提供；本复核未SSH操作正式服务，也未冒称独立设备实测。

## L2：真实旧回执兼容与安全不退化

**PASS（规格指定的C语言/系统默认时区存量格式）。** 增补独立 `legacy-receipt.mjs/.log`：

1. 临时clone固定c06并用已有本机Node26.14.0/依赖构建；从git show精确提取d34旧版instance.mjs到隔离目录，直接运行旧代码、C语言、移除TZ，生成真实旧式回执与真实Host（PID8626）。候选源码及正式回执未改。
2. 新启动器分别从中文/UTC、英文/Auckland、C/Los_Angeles运行启动命令；每次报告同PID和同workspace `6c4d5da1-0008-4544-b55f-c9f8e4aa4165`，每次对receipt Buffer原字节断言一致，SHA256 `bb613baaf3fe68f8ff1cbd10b8b3e15559029c27fca5c3305595d94a35959858`。没有靠重写回执或重启Host通过。
3. 同三环境运行真实更新入口，因fixture本地origin预检拒绝；失败回执均通过record/health确认原PID仍running，receipt原字节不变。此实验不证明真实GitHub CI或成功更新，也未走过所有更新预检步骤；更新主路径使用同一record/snapshot函数的关系经源码核对。
4. 中文/Auckland正常停止旧代码实例成功，重复停止幂等；只清理本次自有Host，隔离数据/日志保留。

matchesProcess未修改，PID、完整快照、worker/token比较无降低。独立断言真实命令字符串、启动时间、token任一变化继续返回false；永久真实入口继续覆盖陌生PID、端口占用、ps未知receipt保全、互斥/setup失败锁保全。既有F1/F2/F3/R1安全结论对未改路径继续有效；未扩大重做全部历史实验。

业务库/旧产品隔离：本次实现只改变ps的env参数，无业务存储/路径/迁移变化；独立实验只有本轮隔离数据，workspace持续一致，未访问正式库/旧产品或删除侧文件。receipt字节有直接断言，未把workspace身份验证冒充完整数据库字节审计。

## L3：单一日常仓库与证据保全

**待交付后执行。** docs/tasks/result已记录只保留两台各自正式main日常repo，临时worktree待源码/远端/证据/清洁核验后移除，不制造第二套长期安装。当前未预填清理或采用PASS。本复核未删除工作树；报告、脚本及原始日志位于本轮Documents隔离目录，交接/清理前需保全并核接收方可读。

## UI与四原则

**UI截图门禁有依据不适用。** 九文件中无页面/client/导航/样式变动，无新增产品UI；既有root404及影响分析对本次环境修复仍有效。Finder外壳的真实交互验收必须重新实测，但不因此变成产品页面截图门禁。

**四原则PASS。** 仅Host环境和进程身份治理，不改变Agent方法或SDK；不安装/修改第三方SDK，不调用模型，不增加正常用户维护第二套仓库或逐步确认操作。

## 后续与范围

本代码PASS允许继续适用交付流程。新候选的PR/head CI、squash/main push CI、两正式设备准确版本采用、跨环境真实启停/更新、存量workspace与receipt保全、用户真实Finder重新双击及临时worktree清理，均须单独实际回执。PM通知分支run47505629016成功；本报告未独立查询该远端run，不把它当最终main push CI。

本轮不操作两台正式服务、不安装依赖、不改写正式receipt/源码/证据。所运行的独立Host已正常SIGTERM结束；临时fixture和输出按任务保留。后续只补文档/证据时须固定最终候选并核运行代码/构建/配置/验收输入映射后沿用本结论；若这些内容再变，按影响重验。

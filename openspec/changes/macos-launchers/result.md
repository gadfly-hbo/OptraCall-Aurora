# macOS 启动器工程结果

工单 [#3](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/3)。初轮006e8bf仅为历史候选，独立复核FAIL，不能作为交付/采用通过依据；[完整初轮报告](evidence/review-initial/report.md)及[真实受控路径](evidence/review-initial/probe.log.txt)保留。

## 实现与修正

三个可执行根command自定位；本机隔离Node；真实Host后台运行；构建manifest和health固化提交；PID/启动时间/完整命令/token核验；正常SIGTERM和幂等启停；数据目录互斥，异常身份/日志/路径保全。更新预检完整origin/main/SHA/快进/真实最新main push CI矩阵，通过后才停止/快进/锁安装check构建/启动验版本。持久数据与代码/旧产品分离，不安装SDK、不调用模型、不创建业务Demo或UI。

初轮发现与修正：

- F1：setup超时有活子孙却释锁。改为独立进程组、记录setup PID/group、成功核组退出，任何失败/超时保留锁。受控永久回归确认真实sleep仍活时新启动拒绝进入。
- F2：ps观察失败被当已停删回执。改为只有明确PID不存在或已僵尸退出才认定停止；查询不可靠而PID可能存在则失败保留。新增真实Host故障注入先RED，见[ps-unknown-red](evidence/ps-unknown-red.txt)，修正后GREEN。
- F3：更新失败无当前HEAD/状态。失败回执独立查询currentHead及health确认running/确认stopped/unknown，并报告保留锁位置；覆盖预检失败、setup非零、超时。

## 验证与范围

两台原生基线setup与要求的Node/check各自完成，均arm64、项目Node26.14.0；MacBook M5、Mac mini M4。初轮两机39项及构建smoke通过，但不能掩盖独立复核的三发现。修正后作者MacBook完整check 40项/typecheck/静态边界/build/smoke通过；原始输出由任务保管人保存在Documents/Codex/2026-12-05/Aurora-launchers，最终独立复验与Mac mini修正回归另记。

初轮故障实验、SyntaxError、正常退出竞态与修正均保全，不将早期FAIL改写PASS。永久测试用临时含空格仓库、独立临时数据、动态端口和自有进程，覆盖精简PATH、重复启停/并发/占用端口/错origin/无关PID/workspace重开/ps未知/setup失败与超时。模拟CI/npm/本地Git transport只用于受控失败路径，绝不当真实GitHub CI或真实设备更新成功。

本轮无client/页面/导航变化，根路由仍404，独立初轮已核定UI截图门禁有依据不适用；四原则Host环境边界通过。真实Finder、正式两机采用、真实更新成功、PR/head/main push CI和最终运行身份均在工单#3的后续实际回执维护，源文件不预填未来结果。新云已由用户确认创建验证，不改云配置。

代码回退不回滚数据。更新预检失败原Host保持；通过后失败保全当前HEAD/实例/锁及数据，不自动回滚或重放。故障锁只能核清精确owner/setup进程组后清理，不删除库或待恢复侧文件。

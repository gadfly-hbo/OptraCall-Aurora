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

## 代码独立关闭与交付候选映射

最终受验运行代码 **8da42576be20d7402902cbd99eae01627187ce5b**，完整[非作者CLOSED PASS](evidence/review-closed/report.md)。e32d8da复验曾发现R1：未取得他人锁时误报锁不存在/已停止，原[复验FAIL](evidence/review-repair/report.md)及真实回执保留。R1已先RED后修正：实际他人锁回执true/路径，无法确认停机则unknown。正常停止中macOS偶发退出快照变化不再直接误报；只观察至确证退出，期间不再发送任何信号。非作者独立注入4次变化快照，确认只发1次SIGTERM、确认退出后才删回执，证据见[停止观察](evidence/review-closed/stop-observation.log.txt)。

[MacBook最终40项](evidence/macbook-final-check.txt)及[Mac mini最终40项](evidence/mini-final-check.txt)完整check均通过；独立永久真实入口4/4与R1、停止观察定向验证通过。最终代码分支CI：[47503774982](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/47503774982)，绑定8da完整SHA。锁安装审计两机均0漏洞（本轮实测，不承诺未来）。代码范围不含可见产品UI，最终非作者核定UI截图门禁不适用及四原则通过。

其后的证据/结果/tasks提交只归档原始复核与实际结果，不改变运行源码、测试、构建、配置或验收输入；最终文档差异另请非作者核定，再进入PR。PR实际head CI、squash/main push CI、两机正式同SHA采用与Finder真实结果只在工单#3后续回执维护；这里保留受验时点及代码SHA，不将未来动作预填PASS。

## 用户真实Finder失败与locale返工（2026-12-05）

用户在MacBook启动、Mac mini更新并启动都报告Live PID identity differs，实际Finder验收FAIL。之前两台终端/SSH同环境真实操作曾通过，但未覆盖创建与后续调用的语言/TZ差异，不能推导Finder通过；旧证据保持原范围，不覆盖本次失败。

两台原PID98373/51437仍在运行，health/workspace及原回执保持；未向身份不明进程发信号。以中文LC_ALL运行正式启动command在两台均稳定复现相同错误；原ps lstart的英文Sat Dec文本在中文变为六/12月格式，TZ亦可改变显示时间，而PID/完整命令未变。根因是把受调用环境影响的ps展示字串当稳定身份。

修正只统一ps子进程的LC_ALL=C并移除调用者TZ（使用系统默认时区），实例写入、读取/健康复核/停止观察共用；不修改用户环境、Host环境，不放宽身份匹配、不改写存量回执。永久真实入口跨中文/英文和UTC/Auckland/Los_Angeles，验证重复启保持同PID和回执原字节、中文调用停止、中文创建后C调用识别、workspace保持；新增断言先复现精确RED，见evidence/locale-followup/red.txt。最终回归、独立复核、CI与两机采用在工单#3继续回填。

用户补充两台只需一个日常仓库。本次修复交付后核源码/证据保全，移除两台临时OptraCall-Aurora-launchers worktree，正式main及外置数据保留；后续云端主开发，不建立双份长期维护义务。

locale修复代码c06ce75026adc0445fc26d86791f4269747bd611已完成[非作者PASS](evidence/locale-followup/review.md)。非作者另用d34旧instance生成真实旧格式回执/Host，新代码跨中英文及调用时区识别同PID/workspace，回执原字节保留，中文正常停止通过；完整命令/时间/token负例仍拒绝，环境不修改Host/全局。两台各40项完整check通过，证据见本目录locale-followup的两机check；分支代码CI run47505629016通过。这些仅证明代码及隔离跨环境路径，正式采用、Finder重新实测和单目录清理由工单#3实际回填，不预填。

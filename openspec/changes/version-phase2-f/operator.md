# 第二阶段操作手册

适用于独立端 aurora 和个人插件 workbuddy。遵循[发行规则](../../../docs/version-management.md)。本仓只有真实只读预演和隔离演练。普通验证与真实发行权限分离。

## 运行与复查

1. 在受控工具检出核实 main 和锁，按[工程流程](../../../docs/engineering-workflow.md)准备项目 Node、私有依赖和证据目录。下列输出保存在私有目录，含完整范围、决定及台账，不直接贴到公开渠道。
2. 每端分别确定上次有效基点和指定主线提交 S，按 [D 操作说明](../version-phase2-d/operator.md) 执行 plan 和 preview，核准各自的比较区间、兼容承诺与目标号。列出 Core、契约、工具链的直接与间接消费者，不能按目录过滤共享变更。未就绪的内容阻断相应产品，紧急补丁同样核全区间和 S 的完整 CI。维护分支例外须另定范围、真实 CI、安装和回合主线办法。
3. 按 [C 实物记录](../version-phase2-c/result.md) 在另一份干净 S 检出验证独立端固定文件和依赖，插件逐平台核 ZIP、清单与安装内容。按 [E 入口](../version-phase2-e/spec.md) 查实际加载身份。预演只出草案。生产占号、审批源和分发端尚未接入。
4. 在隔离环境执行以下命令。第一次演练读 split，再读后续演练的 events。两次决定独立。示例见[独立端](aurora.md)和[个人插件](workbuddy.md)。以当次输出为准。

```sh
umask 077
node scripts/release.mjs rehearse > "$PRIVATE/drill.json"
node --test tests/engineering/release.test.mjs tests/engineering/runtime-version.test.mjs
npm run build
AURORA_BROWSER_EXECUTABLE='' node --test --test-name-pattern='^S1 packaged|^E ·|^F ·' tests/browser/personal-link.test.mjs
```

PRIVATE 指向新建的私有目录。上例用于 macOS，按锁安装的 Headless Shell 和合成 HOME。完整验证另执行 npm run verify:full。工作流复用现有工程与浏览器清单。Linux 的合成插件记录只用于流程验证，运行核验保留 pending。

5. 第三次演练用当前程序和指定旧提交分别按锁构建。分开保留各自的 dist 和插件目录。对照 personal-link 的 surfaces，在独立临时 HOME 分别安装，启动真实 stdio 与本地 Host。替换一端时使用该端自己的构建入口、代码和资源，核对握手、确认范围和旧端未知。双新再试单端、刷新、联用、断连与撤权。复制用文档内替身。旧进程测试只在副本置换磁盘目录，并确认健康合同仍报告原提交。原生宿主、系统剪贴板和真实渠道另验。

## 故障与恢复

| 现象 | 动作和停止点 |
| --- | --- |
| 占号重复、权限或受众不符 | 查原请求、修订、独立审批和全部占用。相同输入复用原结果。拒绝另占同号或更改对象。 |
| 回读 unknown、标签或字节冲突 | 查原意图、注释对象、剥离提交、可见性和附件实物。未知先停写，冲突不移动、不覆盖。既有实物消失或出处不明停止处理。 |
| 意图已落盘且步骤只完成一部分 | 在同一受控台账重查，逐项区分已证实、确实缺失和不明。仅在确认原授权、同一计划和完整前置步骤后补缺。已占正式号且需换包时另走新版本。 |
| 撤回或台账故障 | 按授权追加原因、适用对象和替代关系，停止推荐。封存原件、决定、回执与失败现场。停写并关闭权威库，在独立目录从可信冷备恢复，核摘要、逐行事件及当前分发回读。不得启用第二份写入者。证据不齐保持阻断，不由标签或旧绿灯重造授权。 |

## 指定记录交接

[releaseRecord](../../../scripts/release/record.mjs) 只供持有受控 desk 的调用方查询。显式传入 line（产品/三段目标）、rc（正整数）、stage（preview 或 stable）、platform 和 arch。无网络写入或本地登记，回读经 Host，查不到、范围错误或修订变化停止。只能对可信台账使用，不能输入自报 JSON 充当权威。

- 来源和实物为 commit、tree、lockSha256、form、artifact、buildId。源码发行的 artifact 为参考实物摘要，设备重建另验。
- 适用范围为平台、架构、channel、audience、compatibility 和 limitations。accepted 是历史验收事实。revision 是该目标当前修订。status 记录指定阶段的 candidate、回读状态或 rejected、withdrawn。check 保留底层回读，reason 和 replacement 记录原因及关联，空值表示没有记录。
- recommended 仅表示该范围的稳定交付经当前台账回读符合推荐条件。另需核适用性、权限与时效。撤回时即使 check.state 为 verified 仍禁止推荐。禁止把私有输出直接当作本机可信回执。没有通道选择、设备动作、后台轮询或自动升级。

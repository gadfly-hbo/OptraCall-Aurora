# V1 验证基线 · Refs #306

## 复算

在仓库根用 Node 26.14.0 执行。省略最后一个参数统计整个窗口。命令只读，不访问网络。

```sh
node scripts/verification/report.mjs openspec/changes/verification-v1/runs.ndjson 2026-12-30
node --test tests/engineering/verification-report.test.mjs
```

[冻结导出](runs.ndjson) 为每行一个 run。列表采样截止 2026-12-31 03:18:09 UTC（导出落盘），所有运行均结束。仓库 gadfly-hbo/OptraCall-Aurora，REST 路径相对仓库。后续重跑不追改。再采样时核分页及轮次稳定性。

1. 取 actions/workflows/ci.yml/runs?created=2026-12-29..2026-12-30&per_page=100，保留 id、event、head_branch → branch、head_sha → head、created_at → created。全部时间为 Unix 秒。push 的 tested 取推送 SHA。PR 用首轮 checkout 日志的 Merge head into base 与 git log 完整 SHA 填 base 和 tested，逐条核对 head，不从 PR 当前状态倒推。未逐轮复核重跑的 checkout。按同分支和 head 匹配窗口内的 PR 与分支首轮，每个分支运行只计一次，不能据此相互替代。
2. attempts 按 1 至 run_attempt 取 number、run_started_at → start、updated_at → end、conclusion → result。末轮取列表记录，前轮取 actions/runs/{id}/attempts/{number}。首轮墙钟从 created 算，重跑从该轮 start 算，throughLast 另含轮间空档。时间戳精度为秒，更新时刻仅近似结束时刻。
3. actions/runs/{id}/jobs?filter=all&per_page=100 按 run_attempt 分配 jobs，保留 id、name、created_at、started_at、completed_at、conclusion，后三种时间依次为 created、start、end。steps 为名称（去 action 的 @提交后缀）、结论、耗时秒的三元组，跳过或缺时记 null，零秒保留。取消中的超时按 check-runs/{job}/annotations 明示超时标记 timeout，保留 cancelled。超时作业 162437977422、163716005292、163657968729。无明示证据不猜超时。
4. 相同 run 或同轮 job 的重复行按 ID 去重，冲突拒绝。重跑项须与本 run 先前成功作业同名、起止一致，并早于重跑开始或新作业创建时刻且届时已结束才算沿用。若两处时间均缺、与既往成功重合则不计入确定计算量。冲突时刻单列 unknownCopies。缺时仅汇总已知秒数，缺口见 n、missingJobTime、emptyAttempts 等，不以该部分合计宣称完整。工具用于计量，不能裁定候选资格。

## 实测

| 创建 UTC 日 | 分支 / PR / main | 运行 + 追加 | 实际作业 / 沿用 | Runner 秒 / 追加秒 | 追加占比 | 各轮成功 / 失败 / 取消（其中超时） | 全轮墙钟 P50 / P90 秒 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 12-29 | 22 / 15 / 10 | 47 + 4 | 98 / 4 | 81910 / 5705 | 6.96% | 35 / 10 / 6（1） | 1440 / 1759 |
| 12-30 | 9 / 8 / 7 | 24 + 9 | 57 / 9 | 50307 / 11865 | 23.59% | 22 / 7 / 4（2） | 1347 / 1787 |
| 合计 | 31 / 23 / 17 | 71 + 13 | 155 / 13 | 132217 / 17570 | 13.29% | 57 / 17 / 10（3） | 1390 / 1761 |

成功轮 57 次墙钟 P50/P90 为 1390/1737 秒。首轮失败 15/71，取消 7/71。排队合计 438 作业秒，P50/P90 均 3 秒。三次追加跨至 31 日，均归 30 日。独立用 run、名称和起止元组核历史样本，得到相同作业数及总秒数。23 个 PR 均找到相同分支及 head，配对分支首轮 39112 秒，30 日 12455 秒（207.58 分钟）。30 日计算 838.45 分钟、追加 197.75 分钟。未采人员阻塞或完整交付周期，不据此估算人员收益。

30 日首轮成功 Node 26 共 18 个，按最近秩 P50/P90 秒依次为 npm ci 4/6、Semantica 25/32、check 409/530、浏览器 900/1151、整个作业 1383/1784。取中间两值均数分别为 4、25.5、409、904.5、1388.5 秒，四舍五入复现立项数值。浏览器 16890/26248 秒（64.35%），check 7830/26248 秒（29.83%）。未把作业分位数当作工作流分位数。

## 重点样本

- [#297](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/297/files) 仅 version-phase2-a 四份 Markdown。[分支](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52756576004)、[PR](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52756808005)、[main](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52763427413) 均双版成功，墙钟分别 1227、1398、1787 秒，累计计算 5218 秒。head e1648c5，base 9018ee4，受测 03fa08a，squash 14e2378。历史成本不证明可降级。
- [#299 main](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52776541513) 的 Node 25 首轮成功后沿用。Node 26 [首轮](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52776541513/job/163354390537) F17a normal 在 buddy-s33.test.mjs 的 seen 等待「说明书 V2」可见超过 8000 ms 失败，#298 的延迟探针指向面板尚未解锁，原 CI 现场时序无法倒推。[二轮](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52776541513/job/163373349147) 注释明确同 main 并发组更高优先级等待请求取消。[三轮](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52776541513/job/163716005292) 作业 1806 秒，注释明确超过 30 分钟，原日志 02:31:04 UTC 已打印 539 通过、0 失败，随即取消，测试输出不代表作业通过。[四轮](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/52776541513/job/163729605077) 高危审计因 ws 失败，保留原 SHA 失败。依赖处理归 #304。

## 清单与恢复

[inventory.txt](inventory.txt) 取开工提交 package.json 四个原生 glob。下列命令应无差异。基线 148 server、42 client、32 engineering、77 browser 共 299 文件。新增文件继续自动纳入。文件清单不能替代运行期实际测试数、断言与跳过检查。

```sh
git ls-tree -r --name-only d38945b70b49f53b48e852c11e0947bd2cdc9fee tests |
  grep -E '^tests/((client|server)/[^/]+\.test\.ts|(engineering|browser)/[^/]+\.test\.mjs)$' |
  diff - openspec/changes/verification-v1/inventory.txt
```

V1 可直接停止报告。原路径按基线 .github/workflows/ci.yml 在 Ubuntu 24.04 分别运行 Node 25.9.0、26.14.0。main 核准确 SHA、完整首父历史和 node scripts/dev-version.mjs --main。两版 npm ci，26 先在新私有目录 bash scripts/semantica/setup.sh 并导出 AURORA_SEMANTICA_PYTHON 指向其 venv/bin/python。两版 npm run check（类型、边界、原生测试、版本与生产构建、smoke），npm audit --audit-level=high。26 另核 runner Chrome 和中文字体，执行 AURORA_BROWSER_EXECUTABLE=/usr/bin/google-chrome AURORA_BROWSER_BUNDLED=1 npm run test:browser。Mac 隔离复验用锁定 Playwright 默认 headless，不设置日常浏览器。工作流回退以原检查集合为准，保留后续 main 独立调度、审计门槛和必要修复，重新核对真实 PR、main 和消费者。

- scripts/macos/launcher.mjs 更新预检和 scripts/task-worktree.mjs closeout 均按 main push 与合并 SHA 查询工作流，调用 scripts/macos/guards.mjs 的 verifyCI。要求路径 .github/workflows/ci.yml、正确 main SHA、完成且成功的工作流及 check (Node 25.9.0)、check (Node 26.14.0) 两项完成且成功。缺失、取消、跳过或错误事件不放行。旧客户端不逐步审计额外子作业，后续必须让失败传播至关键作业和工作流。
- scripts/build.mjs 写构建身份及产物摘要，scripts/verify-candidate.mjs 独立核干净候选和固定产物，不能替代 main CI。版本管理 D1–D6 的 RC 另核固定 main、平台、兼容及授权。工程结案仍需非作者复核与 PR、main 准确结果。本包不触发运行采用、发布或产品验收。

## 执行记录

- 先固定规格和手算样例。空结果桩触发 4 个断言失败。实现首轮 3 过 1 失败，合成多运行误用了同一 job ID，修正样例全局身份后 4/4。追加真实 CLI 成功轮统计先见缺失，再加 successWall，含缺时反例 6/6。私有证据为本包 red、green、green2、red-cli、green-cli 日志，PM 保管。
- 工作区工具核范围，按锁 npm ci，独立 CPython 3.12.14、Semantica 0.7.0 验证通过。Mac Node 26.14.0 首轮 npm run check 在开工基线上带本包初版 4 项，1516/1516 无跳过，含构建、smoke。追加两项另测，完整最终候选结果随工单。初版 npm audit --audit-level=high 失败（ws 高危 1、中危合计 4），不绕过，不修改第三方版本。
- 原 IN01–07 行 74–80 与字节保持，来源 SHA-256 同步，python3 scripts/check-v010-coverage.py --self-test 通过。清单与开工树重建 diff 为空。无产品变更，浏览器全套与双 Node 以实际 CI 取证。未做设备采用、产品验收、发布或模型调用。
- 最终候选、独立复核、修复与回归、分支／PR／main、清理以 [#306](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/306) 回填为准。保留失败与不确定项，未发生的门禁不预填。统计不改变验证行为，尚无提效结论。

首轮独立复核树 b0d2362e 发现跨轮复制项保留旧创建时间或缺两处时间时可能重复计量。补反例先得 0 !== 1，改用重跑和作业双时间依据，无法区分记未知。原始 71 次运行复算值不变。私有 red-copy、green-copy 和 annotations 记录由 PM 保管。

# 浏览器启动成本与提前失败 · Refs #326

[前次整单](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/324#issuecomment-8252783130) 5210 作业秒，含 1759 首轮消耗。保留失败、重提、取消与原 5139 分母。#325 最终 PR 与 main 浏览器及回执 687、913 秒，双版 check 599、561 秒。采样沿用 [V5](../verification-v5/result.md)。新单的实际完整结果、独立复核和收尾回填 [#326](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/326)。

- 53 个浏览器测试文件直接导入 mail-host。即使只用打包进程，原夹具仍静态加载源码 Host。在 Mac mini 使用 Node 26.14.0，3 组各 6 个子进程仅加载夹具、同一编译缓存，每组墙钟中位从 0.813 到 0.125 秒。只量加载，不按文件数外推。
- 初红 2 项。解析钩子发现不应出现的源码导入，另一项缺少新夹具。源码模式仍可用真实临时 Host 访问健康检查。再用不存在的浏览器路径定向触发 standalone-five G01-08 失败，旧测试 7 秒未退，终止本次探针进程组后有 1 个 five 目录。新测试仍报告真实启动错误并自行非零退出，无 five 目录。仅回收各自隔离探针根。双版专项在没有 dist 时各 49 项通过。
- 6 个文件分别为 ux-review、ux-r8、ux-policy、assistant-w7、standalone-five、language。以打包模式、项目锁定 Headless Shell、AURORA_VERIFY_REUSE=1、node --test --test-concurrency=3 同机各一次，44 项均通过，墙钟 21.81 → 19.25 秒，user + sys 64.42 → 57.09 秒。编译缓存前者已暖、后者新建。保留原用例、请求观察、视口、截图、超时和清理断言。单机小样本不能证明整单。
- 隔离异常即阻断，保留失败。可单独恢复 mail-host 静态导入，或让 mail-browser 逐项独立启动并关闭浏览器，同时保留提前登记清理和失败反测。恢复后核源码与打包两条路径，完整双版、浏览器、真实 PR 与准确 main。不得回退其他任务改动。

# #157 · Aurora for WorkBuddy v1.1 · WB-A

用户确认 2026-12-20 开发准备校正版并只授权 WB-A。主线 2adb911e1779ff2d3afd14313b7dd3e228b3ffad（含 #146、#156）。输入 SHA-256 同 [工单](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/157)，9 个设计文件的摘要已核对。以 Checklist WB-A 和 Spec WB02-01 的本地运行前提为准。保留原版，进度只更新[执行记录](tasks.md)。

- Spec.md 33b9a85b9f1a588c5d280134f9acd263bef2479a6546c306d51eee2f8f1068fc
- Checklist.md 85e64ee403e8c03e520eb669aed287070d12e116e2d7dadacebf73417f8ab3f7
- Demo.html a7abc9eed49b1aca86b3e46ae8120fa1f6be6a8322e0cc8f557b1559646896d9

## 可观察边界

1. 可信本地进程可以只带 Node 和独立构建产物，在指定私有空目录打开纯空间。使用系统本人，创建并读取独立任务和正式知识。跨进程重开时原空间、内容、版本及操作一致，复用 Core 的资格、检查和幂等处理。无默认路径、网络入口、Host 凭据或模型密钥。
2. 初始化前持有与原端一致的 host-lease.sqlite 排他事务。只恢复本入口创建的纯空间。拒绝占用、外来目录、代次切换、缺失或损坏的库和身份不符，不能新建替代库。关闭停止接单，已进入的写操作结束且存储关闭后才释放。保留失败现场。
3. 原端不依赖本入口。禁止装载独立应用、Pi、模型配置服务、设备、市场或渠道执行器。复用锁定依赖、Core schema 与业务记录，独立构建不得覆盖原端产物。Host 不实现智能决策和会话调度。
4. 允许 src/server/workbuddy-runtime.ts、独立构建脚本、package.json 命令、相关 tests/engineering 与本目录。无界面影响，按工程规范第 123 节，Demo 仅固定设计输入，实际界面走查、映射与截图留到适用阶段。不接入 WorkBuddy、不设计真实宿主身份与工具、不操作原空间、升级或发包。不改 SDK、不碰正式服务，不进入 WB-B 或以后。

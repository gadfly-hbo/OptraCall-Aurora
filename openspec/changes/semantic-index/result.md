# SEM 本地候选 · [#82](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/82)

基线 `13a85a67b5ea921a70d6cc13e2ad5741420e3346`，分支 `codex/semantic-index`。限定本地目录。详见[作者实读](ui-reading.md)、[来源核对](reuse.md)和[逐项矩阵](source-matrix.md)。实际固定候选身份、非作者意见、截图展示、Git/PR/main CI 及清理在同单续记。本结果不认证用户设备、专业质量或云部署。

## 运行与回退

- [Semantica 0.7.0](https://pypi.org/project/semantica/0.7.0/) 原 wheel SHA256 `faf27d6259ae813ddb44c5213e2f8867592f27e6e3d6b47cea10f1844513799f`。CPython 3.12.14 来自 python-build-standalone 20260924 固定发行，双平台归档摘要见 [setup.sh](../../../scripts/semantica/setup.sh)。只用公开 API 和业务自有数据。没有启用官方原生 MCP、模型、HTTP 服务、向量库、插件或私有 API。
- macOS arm64 首次缺适配解释器，独立解压、uv venv 及哈希锁安装。70 项发行版来自 PyPI 逐项核 wheel，`-I -B scripts/semantica/verify.py` 现场核 10816 个带摘要文件、导入目录和依赖一致性。Linux x86_64 Ubuntu 24.04 另锁对应轮子，实际安装与执行结果看 Node 26 CI。CI 时限由 15 调至 20 分钟留给隔离安装。Node 25 保留无组件路径。
- 仅在新隔离工程目录缺依赖时用 `bash scripts/semantica/setup.sh "$new_dir"`。已有私有解释器只跑核验。显式给开发 Host 和测试进程传入 `AURORA_SEMANTICA_PYTHON="$new_dir/venv/bin/python"`，并用独立数据目录和临时端口。仓库运行需保留 scripts/semantica 与 dist 相对位置。健康状态仅报告本 Host 是否真实完成过组件核验路径，索引水位另核。普通启动不下载、不安装、不扫描依赖。
- 回退先取消并关闭隔离 Host，保留派生文件及全部业务数据，移除该进程的私有解释器配置即可用关键词和准确阅读。无业务库迁移。仅在获准隔离副本按原精确依赖和代码重开，派生文件可重建，不将旧文件当作当前授权。

## 证据与限制

作者保管 Mac mini 任务证据目录 `.local/sem-evidence`，结案转存同机 `OptraCall-Aurora-evidence/sem-82/author`。非作者在独立导出核现场。原始失败含缺实现、类型错、禁用语义入口、历史无回执及拒读提示缺失，保留 sem-red、types-1、web-red、history-red、deny-red。最初整站 514 核心、272 浏览器通过，审计 0。后加中途撤权及拒读回归，最末以工单固定结果为准。

手动进入知识目录，输入问题点击语义查询，按需重建。以同名「复购率」两份合成口径实测 30／90 天条件并列、准确版及版本与记录中的重建状态。失败或未配置可明确切换关键词。别名等匹配用规范化词项与一跳定向引用，正文只在 Host 端提供开头至多 180 字作为摘要，不宣称句页定位。无分数、业务结论或专业质量保证。每次重新核当前来源，缓存仅保存不透明 ID 与边、技术水位和时间。指标公式、脚本、自由结构声明不执行。

每一 Host 同时一个作业，45 秒超时。最多 512 个确认版本、4096 节点和 4096 边，投影行和快照各 8 MiB，输出 16 MiB。超限、未知、不可读、未连接与有效空命中分离。状态检查重新打开原生图，不取代独立业务授权。断网可读已确认原文。KC5 处理外部声明及多消费者，PIA 负责模型辅助，云侧单独按真实发布快照、主体和撤回权威建设。

## 首轮返工

680c75e 本机 515/515 与 272/272。独立实物复核发现搜索方式重开丢失、语义模式缺目录骨架，见 [UI 修正](ui-reading.md)。原记录不覆盖。补充历史修订、重建、刷新、设备偏好、准确旧版回链及关键词两版并列。新固定候选由同一无作者历史的复核人另行复验。

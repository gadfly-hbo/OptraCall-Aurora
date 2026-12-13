# Aurora 0.1.0 工程候选

2026-12-14 · [工单 102 与确切构建身份](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/102) · [逐项核验](../openspec/changes/release-candidate/source-matrix.md) · [完整台账](v0.1.0-task-index.md)

本版供隔离验收。工程交付以工单列出的合并提交和成功的 main CI 为准。分支、PR 与合并提交分别取证。设备采用、真实业务权限、产品验收和商业发布均需另行安排。

## 建议体验顺序

1. 打开任务信箱，收起侧栏，试用工作空间搜索、关注和稍后提醒。新空间从空业务开始。撰写独立任务，或新建 Case 并选定目标版本，在 Case 内记录策略、决定和反馈。用决策星图查看关系，全屏后按 Esc 返回。星图按 04 隐藏助手浮钮，避免挡住缩放。
2. 在知识资产接收正文或规范包。打开准确回执，区分材料、已确认知识与语义状态。中断后先核对原请求，已成功的项单独可查。打开 v1 后再修订，核对先前说明书仍引用原版和当时提供范围。
3. 在 Task 保存说明书，核对选材，再选择手工交接或已配置的市场。外发、对方采用、交付、验收和完成分别记实。专业执行由外部完成。没有交接的本人成果可以本地评估。历史 Project 保持只读。
4. 在设置的本地数据页导出备份，查看预检差异。在专用试用空间演练明确恢复、重开和失败后的原操作查询。勿用日常库做演练。

## 隔离运行

从上方工单读取获准的完整提交，在干净的专用工作树操作。先核 `git status -sb`、`git remote get-url origin`、`git rev-parse HEAD` 和磁盘空间。远端为 `https://github.com/gadfly-hbo/OptraCall-Aurora.git`。不要覆盖现有修改或自动切换已在用实例。

- 工程入口按 `.node-version` 使用 Node 26.14.0。全新环境缺隔离工具链时，在已获准安装的干净目录执行 `bash scripts/codex-setup.sh`，它会按锁安装依赖并运行检查。已有对应 Node、只缺本版依赖时使用 `bash scripts/run-with-node.sh npm ci`，它会替换本工作树的 node_modules。已满足要求时跳过安装。
- 构建与身份核对如下。检查最后一步要求干净的 Git 状态。清单覆盖本机 Host、云端入口和三个实际 Web 文件，核对版本和直接依赖。它不证明签名、服务在线或正式采用。

```bash
bash scripts/run-with-node.sh node --version
bash scripts/run-with-node.sh npm run check
bash scripts/run-with-node.sh npm audit --audit-level=high
python3 scripts/check-v010-coverage.py --self-test
bash scripts/run-with-node.sh node scripts/verify-candidate.mjs
```

- 真实浏览器回归用 Playwright 1.57.0。将 `AURORA_BROWSER_EXECUTABLE` 指向现有兼容的 Chromium 或 headless shell 可执行文件，执行 `AURORA_BROWSER_BUNDLED=1 bash scripts/run-with-node.sh npm run test:browser`。固定 Semantica 环境见下方，缺少时核对实际跳过项。CI 在 Node 25.9.0 和 26.14.0 分别运行 check 与审计，26 另验语义环境和浏览器。
- 在不带外部服务配置的终端运行以下命令。记录输出的数据目录，使用日志中实际分配的回环地址并追加 `/mail`。Ctrl+C 停止这个前台实例。重开时沿用同一数据目录，另核实际端口。更换端口会改变浏览器存储来源，设备偏好和未提交输入可能无法沿用。

```bash
trial="$(mktemp -d "${TMPDIR:-/tmp}/aurora-010.XXXXXXXX")" || exit 1
printf '试用目录 %s\n' "$trial"
AURORA_DATA_DIR="$trial" AURORA_PORT=0 bash scripts/run-with-node.sh npm start
```

临时目录只用于合成体验，系统可能回收。正式本机采用另见 [macOS 入口与配置](macos-launchers.md)。已在运行的服务不会随本次 Git 合并自动切换。请以实际端口的 `/api/health` 中 runtime.commit 和 `/api/workspace` 的空间身份核实。静态集成目标不能代替真实校验或调用记录。

## 选配能力与限制

- Pi 固定官方 1.10.0。仅由 Host 持有[凭据文件引用与模型配置](../openspec/changes/pi-host-runtime/result.md)。打开助手不会调用模型。发送前核对当前对象、资料范围与处理位置。合成请求仅验证接线及原生历史，不证明输出质量或价格。审计保留两项低危，未强制替换 SDK。
- 语义使用官方 Semantica 0.7.0 和独立 CPython 3.12.14，支持锁定的 macOS arm64、Linux x64 环境。仅在缺失且获准时执行 `bash scripts/semantica/setup.sh <新的私有绝对目录>`。把 `AURORA_SEMANTICA_PYTHON` 指向该目录的 `venv/bin/python`，用 `"$AURORA_SEMANTICA_PYTHON" -I scripts/semantica/verify.py` 验证。按需重建本地索引。未接入时仍可用关键词。支持范围见[语义说明](../openspec/changes/semantic-index/result.md)。
- [独立云身份](../openspec/changes/cloud-identity/operations.md)、[知识发布](../openspec/changes/cloud-knowledge/operations.md)和[只读 MCP](../openspec/changes/cloud-mcp/operations.md)需各自有效授权。仅提供指定快照和范围，撤回后核实服务回执。停止任务不会替代撤回。匿名画像试点与 Aurora 授权服务分开。
- [私有 GitHub 市场](../openspec/changes/task-market/operations.md)仅用于可信成员。定向领取不隐藏仓内正文，停止后历史仍可读，原件总量不超过 700000 字节。联调属于合成任务，未验证两名真人同时领取。
- 界面以中文为准。浏览器语言和时区回归不表示完整英文界面或手机远程访问。单机数据不自动跨设备同步。语义、模型、云和市场均不要求接入内部生产仓。

## 数据保护与回退

[本地备份](../openspec/changes/workspace-backup/operations.md)限同一系统操作者、同一空间、schema 31 的明确替换。单包上限 2 GiB，未加密，须存入可信位置。外部授权、凭据、设备外观及浏览器未提交输入不随包恢复。缺件、冲突或原操作待核对时先保留证据，勿重发。尚未证明断电容灾和极限容量下的性能。

1. 升级前记下旧提交、构建清单、配置位置和工作空间，另存可信备份。获准停止目标实例并确认完全退出后，独立保全完整数据根及一致的旧代码与依赖。不要只复制 SQLite 主文件。
2. 出现异常先保全新版完整数据和最新操作记录，查明受影响范围。若需退回，在隔离目录用旧构建打开升级前停机副本。核实健康提交、空间、原件、准确引用与回执。禁止旧程序直接打开新版目录或手改 schema、切换指针。
3. 回退副本不含升级后新增工作，先核对差异并单独处理。外部回执、授权和真实发送须回原服务核对，不能靠本地历史复活或撤销。正式切换另行安排。

# 新建 OptraCall-Aurora Codex 云环境

2026-12-05。本轮工具核对：可列出现有保存环境、查看/申请调整当前运行实例，**没有新建并发布可复用环境的工具**。当时保存列表只有Default和旧OptraCall，没有Aurora。当前会话可以完成开发和推送，但不会自动变成新保存环境；没有修改旧环境配置或代建新环境。

建议先让本轮工程骨架完成入仓，再由用户手动创建一次。创建后可在新环境继续对话，Codex负责核验和后续工程，不用先在Mac安装。

## 创建时填写

| 项目 | 值／做法 |
| --- | --- |
| 名称 | **OptraCall-Aurora** |
| GitHub仓库 | **gadfly-hbo/OptraCall-Aurora** |
| 起始分支 | **main**，实际取本轮已验证交付或之后获准的新提交 |
| 挂载位置 | 建议`OptraCall-Aurora`；以创建界面/实际checkout为准，不把两台Mac绝对路径填作云路径 |
| Node | 首选26.14.0；即使基础环境默认较旧，项目setup会安装隔离精确版本，不改全局Node |
| setup | 在仓库根运行`bash scripts/codex-setup.sh`；若界面提供setup脚本字段就填此命令，否则在环境设置会话运行它 |
| 网络 | setup需要GitHub、registry.npmjs.org及nodejs.org；保持平台代理和TLS配置，后续产品联网按真实功能再定 |
| 密钥／模型／业务数据 | 骨架不需要。不要为了跑通check复制旧凭据、真实企业资料或Pi会话；真实集成时另按有效授权配置 |

在环境设置中保存/发布可复用配置后，新建任务并选择该环境及新仓。不要仅修改旧OptraCall运行实例后就称新环境已创建，也不要误覆盖旧配置。

## 首个新会话核验

从实际仓库根开始：

```sh
git remote get-url origin
git status --short
git rev-parse HEAD
bash scripts/run-with-node.sh node --version
bash scripts/run-with-node.sh npm run check
```

先读根AGENTS、工程规范、[当前工程底座](engineering-foundation.md)和本轮任务结果。确认origin是新仓、基线来自实际main、工作树和工具链符合预期；`npm run check`会使用隔离临时数据并退出。若新环境没有保存项目安装产物，先重新执行setup，不从Linux/Mac搬node_modules或解释器。

后续两台Mac及三个command仍按[设备计划](initialization-and-devices.md)手动配合，且各自真实验证。新云环境可运行不证明macOS采用成功；原Mac路径、品牌、Pi/Semantica精确目标及任务/知识双核心不变。

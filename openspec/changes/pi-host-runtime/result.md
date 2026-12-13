# PI0 · 本地候选 · [工单 86](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/86)

[规格](spec.md) · [逐条责任](source-matrix.md) · [基准](ui-reading.md) · [来源与版本变更](reuse.md)。候选按本包本地实现更新，最终验证、固定 head、独立矩阵、实物、Git 和实际 CI 由同单后续精确回执确认。

- Mac mini arm64，Node 26.14.0，工作树 b0742a1 起，主树无 Pi。1.4.0 官方原包审计失败。用户精确改为 1.10.0 后官方锁完整性与 npm tarball 校验，实装 coding-agent 1355、pi-ai 955 文件逐字节一致，运行 VERSION 1.10.0。审计高危门禁通过，2 low 保留。Semantica 0.7.0 不变。
- 仅在本机开发 Host 进程配置 AURORA_OPENAI_CREDENTIAL_FILE 为专用文件的规范绝对路径。当前用户专有目录、单链 0600 普通文件。可选兼容服务用单独的 AURORA_COMPATIBLE_BASE_URL（HTTPS 或本机 127.0.0.1）、AURORA_COMPATIBLE_MODEL 和 AURORA_COMPATIBLE_CREDENTIAL_FILE。地址与模型由管理员预绑定，OpenAI 不重定向至兼容服务。只支持兼容 Chat Completions 文本，默认保守窗口 8192 与 1024 输出，能力和费用须向实际供应商核对。设置不写入凭据、地址或文件路径。
- 真实设置 → AI 辅助 → 选择提供方及模型 → 保存模型配置 → 显式校验。浏览器不收密钥。验证与助手分域，连接检查无业务工具，不在刷新时发请求。原操作核对后才更新状态，未取得最终回执留 unknown。新版本只影响下一次开始。空工具和已批准读取工具走官方公开 API，不注册 shell、通用文件工具、用户扩展或任意 MCP。原生消息、工具和压缩归 Pi，当前只支持相同绑定和当前格式，损坏及缺失阻断。管理对话与业务采用入口留 PIA。
- 首轮真实模型尝试经官方 openai / openai-responses，api.openai.com/v1，专用引用、合成资料、禁预热、关闭自动重试。gpt-5-mini 两次校验失败，一次受控诊断 HTTP 404 model_not_found / deprecated。目录仍有该模型，见 [12 月 11 日停用记录](https://developers.openai.com/api/docs/deprecations/)。未换用旧凭据。沿用户后续真实测试授权，在新隔离配置选择 [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna)，实际静态目录 reasoning 支持 off→none，窗口 272000，模型输出上限 128000，校验限制 160、管理请求 1536。设置校验 21/5，原生新开与重开后合成代号找回 38/5 和 61/12（输入/输出 token，缓存均 0）。成功用量按每百万 0.10/0.50 美元约 0.000023 美元，失败用量及实际账单未知。只证所测路径，未验收 PIA 或业务质量。保留早期 SDK 默认目录进入合成提示、合成 Provider 错误原文进入原生历史及修复证据。无真实凭据进入 CI 或仓库。
- 首轮全仓 535/536，空库表精确清单缺两新表。补完整清单及空表断言，后续 538/538 及构建、冒烟通过。原导入缺失不算产品 RED。原失败、诊断与实图在私有验证目录，固定版本检查另计。独立验证须使用合成服务和独立目录。
- 恢复策略：停止相应隔离进程并核实没有未结束操作，保留 v27 数据、原生会话与检查记录。原基线仅能读取独立 v26 副本，不可打开 v27，不得用旧库覆盖新增记录。v26→27 加表，不改原偏好、操作和业务行。原组合无 SDK，未授权回退至审计失败版，不改变日常安装或服务。

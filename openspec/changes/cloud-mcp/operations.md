# 隔离只读服务与回退

沿 [CLOUDK](../cloud-knowledge/operations.md) 数据边界、部署前备份与故障回退。仅更新独立测试单元，检查账号与内存、回环、数据库一致性、旧产物摘要、站点及画像对照。数据库更新仅增表和互斥触发器。出现写入后须先保全并核对差量，不以旧库覆盖新事实。外部应用不会获得管理凭据。

仅服务管理员可在测试单元以受限用户运行同一产物的 reader 命令，从标准输入提供 account、space、有效管理 grant、workspaceId、主体 subject、独立凭据号 id 和 32 个随机字节的小写 hex 字符串的 SHA-256（hash）。单独分发给调用者，原文不得进入参数、日志或业务库。revoke-reader 后接准确凭据号，撤销该凭据，不修改发布。每次测试使用一次性合成身份，结束后撤销。

[Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) 在服务基址的 /mcp。合成应用在私有非浏览器客户端用独立 Bearer 认证，握手后 tools/list，再按 [tools/call](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) 调用 knowledge_search、knowledge_resolve、knowledge_read、knowledge_relations。无会话，2025-11-25、2025-06-18、2025-03-26。拒绝浏览器 Origin。直接 API 为 POST /v1/read，传入上述工具去掉 knowledge_ 的 action 和同名平铺参数。管理端 /v1/preview 单列，按账号空间核对已提供范围，访问记录以 preview 前缀区分。

默认按可见的最高版查找，当版多次授权均可见。history 可纳入旧版。resolve 取最高版的最近可读发布，记录准确发布号、知识号、版本、内容水位和解析时间。后续必须固定三项身份。taskId 与 handoffId 同时提供才纳入对应任务资料。检索字段默认名称、编号、摘要，body 开启正文；semantic 仅匹配已核发布的概念、名称和条件，关系限获准的发布到词项一跳边。来源留空表示未提供。无原件与本地回退。每页最多 10 项、32 条关系或 8192 UTF-16 正文单元，沿 next 配相同条件继续，组合变化须重查。状态、范围和页边界见 src/shared/cloud-read.ts。未知请求不自动认定交付。撤回阻断尚未发出的响应，已发字节无法追收。

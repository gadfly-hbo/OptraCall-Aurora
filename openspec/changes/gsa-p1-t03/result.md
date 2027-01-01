# T03 首次隔离验证 · 开发中

2027-01-01，从 #338 主线 3b976acd92120086e758c48c418392609c37bd30 开始。Mac mini，Node 26.14.0。A02、A04、A17 部分工具边界与旧助手回归。

1. 将拟议 Topic 直接交给 turnTools，旧逻辑还给出了 aurora_prepare_draft。新增按名称的规划白名单。公开 collectSources 继续拒绝未绑定主题，旧 plan 与 daily 不改。此轮只证明收口，未证明公开 gsa 检索可用。
2. 首次迟到测试缺少输入，报 INVALID_INPUT。修正夹具并分开三种条件后，撤权原有校验通过，异步展开中取消或切换模型未按期拒绝。加返回前的资格检查，三者均拒绝且不写读取回执。使用现有助手和测试注入的展开函数控制时机。补检正常获准检索仍能取得选中摘要。无真实推理。
3. 首次类型检查发现助手及历史页依赖 workParts 全量映射，补上主题名。未添加客户端入口或改变现有界面。最终 npm run typecheck、npm run check:boundaries 通过。`node --test --test-concurrency=3 tests/server/{gsa-sources,assistant-sources,assistant-tools,assistant-index,assistant-w2,assistant-w3,pi-domain,pi-host-runtime}.test.ts` 共 26 通过、无跳过，含 6 项新增测试。日志及首次失败保留在 Mac mini 工程交付目录 340。

尚未启用公开 Topic。待 T02 契约接入后补齐绑定、提案、来源衍生依赖、位置与额度、跨会话和语义能力验证。旧主题通过不代表新主题授权完成。未运行完整工程、浏览器或真实模型检验。

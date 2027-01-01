# T02 首次隔离验证 · 开发中

2027-01-01，从 #338 主线 3b976acd92120086e758c48c418392609c37bd30 开始。Mac mini，Node 26.14.0。单元使用临时文件重开及内存 SQLite，Host 所有权和代际读取由试验注入。首步覆盖 A03、A04、A17 的部分存储条件。

1. 先建立测试，首次因模块尚未实现未加载。首版 3 通过。增加写入中断、头回拨和绑定校验后 2 失败，旧实现未识别被改的头且接受空身份。补上头与最新修订一致性、身份及绑定校验，5 通过。损坏检测仅针对已核字段，摘要不承担授权。
2. 跨空间、跨本人、代际不符和放弃均拒绝。过期写保留冲突副本，恢复新增版本。模拟头更新失败回滚，旧稿仍可读。隔离库未注册正式业务表。
3. 运行 `node --test --test-concurrency=2 tests/server/{gsa-drafts,storage,goal-management-migration,workspace-backup}.test.ts`，共 45 通过、无跳过。npm run typecheck 和 npm run check:boundaries 通过。日志在 Mac mini 工程交付目录 339，含首次失败。

schema 36 仍在使用。backup-archive、backup-snapshot 现按 32–35 及当前版本识别，workbuddy-personal-backup 识别 35 和当前版。未来升版前必须显式保留 36 并校验恢复后新代际、完整修订链、会话重绑及旧库兼容。此次既有备份回归不含新表。稳定节点、逐字段手改及来源、幂等回执、正式迁移、接口和实际并发仍待办。未运行完整工程、浏览器或模型验收。

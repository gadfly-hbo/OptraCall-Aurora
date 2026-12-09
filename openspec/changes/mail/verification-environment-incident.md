# MAIL 验证环境事件与保全

本事件不是产品验收通过记录。独立复核者误把指向原仓的`GIT_DIR/GIT_WORK_TREE`全局传给隔离archive中的check，工程测试Git子进程继承，原仓出现fixture提交`b74eb8813017d611addc41093886dc8badcf2a54`，父为C0 `de7522a83480e06dd43bcaf3242b405ef786dd41`。该提交仅新增追踪原附件ZIP，36份候选文件未改变；没有推送该提交、创建PR或合并。

已暂停该复核进程并中止可能固化错误Git身份的作者C0验证。污染的两轮独立check和作者中止记录原样保留为INVALID，不从其中沿用通过结论。原附件和Git现场先在隔离artifacts备份并逐hash核对；附件原路径与1430724字节保持，sha256仍为`39459f0da61480dfef1fe2dc49cdcb49021b36b564836655cd9e8f468166d11d`。

先在合成Git仓验证无工作树更新的恢复方法，再保留原`codex/mail`指向fixture历史，新建`codex/mail-safe`指向C0，只切符号HEAD并读取C0索引。未更新工作树、reset/clean、改写旧分支历史或覆盖附件。恢复后36文件hash全同C0，附件恢复untracked，main/origin未变。推送前另核fixture不是安全分支HEAD的祖先；只推送安全分支，不把原附件收入Git交付。

后续独立验证使用具有自己`.git`的临时本机clone，明确清除继承的Git环境，仅设置私有Node26 PATH；不引用原`.git`，不使用Git代理。原run-with-node.sh会cd其自身仓库根，因此临时cwd不调用原wrapper；作者在原仓调用原wrapper不受影响。未安装工具或修改环境策略。

安全C0的作者与非作者完整check193/193、浏览器97/97均通过，身份/源码hash重核；这些通过不能消除独立发现的3个产品/测试问题。无dist前置的503问题另经无Git污染的独立复现及真实push CI run48307327073确认。C1继续修复并核定，不将环境事故、原失败、后续修复或用户确认混写。

本地保全记录在`/workspace/artifacts/mail/recovery/`；附件备份与原Git索引/refs不进入公开证据包。非作者报告及原始失败证据按固定索引归档。两台Mac、正式业务库、SDK、模型、云与市场未操作。

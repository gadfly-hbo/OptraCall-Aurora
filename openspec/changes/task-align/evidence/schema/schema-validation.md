# TASK-ALIGN 数据库作者验证

唯一源码归属：src/server/root-schema.ts、src/server/storage.ts、src/server/task-alignment-schema.ts、tests/server/task-align-migration.test.ts。历史schema1–9 DDL常量未改；schema10新建与升级共用migrateTaskAlignmentSchema，仅重建11表、事务内原值复制、全表typed digest与最终FK/schema校验。

最终命令：bash scripts/run-with-node.sh node --test tests/server/task-align-migration.test.ts，exit0，6/6 PASS，见green-final.txt；差异格式检查exit0。覆盖可空Task/初次绑定后null历史与Brief origin不变、稳定FK与NULL绕过反例、非空schema9准确约定/Brief/草稿/handoff/manual事实与请求/回执/文件原bytes保全、schema1–9精确签名与升级、DROP原tasks真正执行后的中断逐bytes回滚及恶意schema/坏FK只读拒绝。

原始red.txt含metadata ref误传的夹具错误，修正后red-valid-fixture.txt为有效RED；green-initial.txt保内存参考库默认FK开启引发的失败（已显式关闭），green-second.txt保测试after重复close错误；green-third.txt及强化中断注入后的green-final.txt均6/6通过。首条shell重定向因目录尚未建立失败、首次fixture清单脚本遇失败后空库未判断workspaces，均为脚本错误，已修正，不作产品RED。所有fixture仅本实例合成，完整路径/行数/数据库hash见manifest.json，包含保留的RED/中途失败现场，不以全部fixture均schema10宣称成功。

未运行全npm check或浏览器；root统一集成检查。未访问真实业务库、Mac、SDK、模型或云，未提交/推送/切分支。作者辅助只读约束核查无具体缺口，不能替代后续冷上下文完整非作者。源码已停写，后续复核/集成由root推进。

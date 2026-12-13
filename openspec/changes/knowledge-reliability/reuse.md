# 复用与边界

RU20 核对旧 OptraCall 418a8f8a2d6c627cd1984a4e87924b1349228bb2 下 tests/ 的四份原始文件（字节、SHA-256 前缀，完整清单在本地 prep/ru20.json）。

| 文件 | 字节 | 摘要 | 本次取舍 |
| --- | ---: | --- | --- |
| member-operations-pack-store.test.ts | 122037 | 348a7cd53d04 | 同版去重、来源及重开 |
| metric-sap.test.ts | 7672 | 3644233a6927 | 定义与证据分别核对 |
| s4-graph-service.test.ts | 18237 | 9980cddc79c2 | 准确语义来源与失读 |
| sap-methods-store.test.ts | 14186 | 20a3066b7aa3 | 已确认版本、变更不偷换 |

仅取测试思路。复用 Aurora 的可靠请求摘要、SQLite 子操作、knowledge.confirm、材料接收、KC5 声明读取和原一致备份。无旧账本、执行链、内部绑定、依赖或 SDK 变更。

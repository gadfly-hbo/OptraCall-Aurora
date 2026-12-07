# 共享不可变内容与文件（I06F）

实现与交付阶段见[本单](../openspec/changes/cpt-i06-shared-content/tasks.md)。本服务提供实际bytes与准确内容定位，供I04交接/交付、知识材料及KC接收按各自规则使用；不会创建业务对象、自动选材/确认知识/验收、发布或授权。

## 写入与恢复

Host的`WorkspaceStore.contentsForActor(actor)`及`LocalHost.contents`提供同一typed port（[合同](../src/shared/content-contracts.ts)）；actor来自Host本机操作者，HTTP不接收actor或本机路径。

`save(input, bytesOrAsyncIterable, {signal})`冻结workspace、operation、文件名、预期长度/SHA256、media type与representation，在同一SQLite记不可变意图及另生成的content UUID。意图不是成功回执；正式回执继续使用已有`root_operations`，原请求摘要及COMMIT未知隔离由现有小原语等价抽离共用。operation UUID、内容UUID和bytes hash各有职责，不能相互冒充。

文件先独占写私有staging中的payload，核真实长度/hash、fsync文件和目录，再原子移动整个非空目录到contents/内容UUID。正式文件不覆盖；完整文件可靠发布后，短SQLite事务才提交内容metadata和原操作回执。流读取、文件复制/校验不放事务内。JSON保存的是已校验的不可变意图快照，不是并行正式文件账本。

失败/取消可能留下partial stage或已可靠发布但未关联的完整文件；原意图、可核事实保留，不凭超时造失败或删除原件。`operation(workspace,operationId)`返回pending/completed及准确原请求；不存在或无权各自表达。`resume`仅对原意图核完整的已发布bytes/容量/摘要，再沿原操作完成关联；文件尚未准备不能宣称成功。已完成操作返回原回执，即使后来文件缺失也不以重试悄悄覆盖原件，实际下载会单独报告缺件/损坏。没有自动GC、SQLite侧文件恢复或正式备份实现。

## 只读与范围

`get`读不可变metadata，不能证明当前bytes仍完整可读；`read`打开准确payload，核全部目录组件、无链接的普通文件、单链接、打开fd前后ino/dev/长度/纳秒时间及原SHA256，才返回bytes。缺件、漂移、损坏、无权、暂不可读不会换其他文件或归零。读取fd用非阻塞打开，目录fd要求目录，避免替换成特殊文件时无界等待。边界是私有Host目录和当前本机操作者，不声称进程沙箱可抵抗同UID任意本地改写者。

`representation`为`original_bytes`，或`text`带`coverage=full/excerpt/summary`。text只接受UTF8无BOM的text/plain或text/markdown，校验不改bytes/CRLF；原件可保存任意binary，不自动转码/解包/执行。mediaType是调用方声明，hash只证明一致性，不证明作者、许可或内容真实。普通链接仍走明确输入说明，不获得文件bytes/hash或自动获取正文。

## 本地HTTP接缝

沿现有127.0.0.1 Host/Origin检查，不增加跨域、远端身份或目录路径API。写请求另需精确同源Origin、`X-Aurora-Request: 1`，有Sec-Fetch-Site时只能same-origin。

| 入口 | 行为 |
| --- | --- |
| POST `/api/contents` | application/octet-stream原bytes；`X-Aurora-Content`为不带padding的base64url UTF8 JSON，字段见StoreContentInput，最多8192字符；结构UTF8无BOM、拒重复JSON成员（含转义等价键/嵌套），resume正文同约束。独立25MiB单文件默认，实际流/预期长度/hash均核，其他JSON业务路由上限不放宽。 |
| GET `/api/contents/:contentId` | 返回准确metadata，不访问其他路径或制造对象。 |
| GET `/api/contents/:contentId/bytes` | 真实准确下载；强制attachment、application/octet-stream、nosniff/CSP sandbox/no-store，声明MIME不会让浏览器执行内容。 |
| GET `/api/contents/operations/:operationId` | pending或原completed回执；未知404、无权403，不把unknown当无副作用。 |
| POST `/api/contents/operations/:operationId/resume` | JSON只带workspaceId，重核原意图和真实文件，不接受换版/新载荷或任意路径。 |

新schema8仅加法升级已有Aurora schema1–7，保旧workspace/根/历史/原回执；不导入旧OptraCall JSON。独立bootstrap客户端精确health guard同步8；实际产品app.js/CSS/HTML不含该guard且保持基线字节，无新产品页面/视觉变化。Linux/Node实际验证及Mac未操作/未验范围分别记录，不以公共fs API存在当跨平台验收。

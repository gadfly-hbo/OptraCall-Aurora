# 复用与权威回执

基线为当前Aurora main `10c2f96e038eee4ce06ec6c5ed284fa501d13a0c`。下列原语在Cloud源码实际可读，按该完整commit取源；没有访问Mac、假设旧Mac源码可读或迁入旧业务Store。原旧仓71组评估仍按原身份与后续责任保留，不把本包局部机制算全部RU/FE/BE完成。

| 来源与精确身份（SHA-256） | 本包采用及差异 |
| --- | --- |
| `src/server/reliable-operations.ts` · e6a1c368db94c693206c15e7b5433cbeaa25b7b069fe2461a1d6be0f3551b047 | 复用唯一root_operations、CAS短事务/COMMIT UNKNOWN隔离；RootCommands只加知识能力及receipt联合，不复制操作账本。原BE02 canonical仍是请求digest，不冒称KC内容JCS。 |
| `src/server/json-input.ts` · 4e13c38caee9c2c7a1fe8cc496b7bf2ad782af109b32af60261dbc37ec7477f2 | 同字节移至纯shared/json-input.ts，server保原路径re-export；JSON语法/UTF8/BOM/解码后重复键规则不改。新知识HTTP明确选择严格解析，不顺带改变其它management路由语义。 |
| `src/server/content-commands.ts` · 5b89fc515158136f3d8bb965d0e2291de2b23e60c9feeca824e7f0bfebc82f06；`content-files.ts` · 1c9deb2c5c092603c6b928692c69650e6ecd02a82b27385af55d5900253e00dd | I06F实际字节、原件身份、hash、actor/空间访问、原文件操作/恢复和安全私有目录不改；KB保存前在事务外核选定原件，内核CAS/元数据/FK，不把别的文件代替坏原件。原件后来失读不擦正文/原回执。 |
| `src/client/content-api.ts` · 1365b1d019907d69d79c5d4a43f3e9dd2d0259d5b3017cff2a59d9f8522018dc | 复用选定文件input/上传/原操作查询/补选同文件；KB本稿保file intent，失ACK重开后沿原文件操作恢复，再实际读取并校验MD/TXT正文，不重复上传。 |
| `src/client/markdown.tsx` · cc5fa2bc176c491a8d9af3921792488310ec7ccff5ef6356e84a8f79641f0222；`ui.tsx` · 9b193b625153ec7ae58ec17d4c154ecb44575259e633db78a3bcbedeacc6861e | 复用安全Markdown、不加载远程图、native Dialog/焦点/Tab/Esc叶；KB按04局部740表单/650reader样式和真实状态接线，不搬旧App/模拟Store。 |
| `src/client/self-completion-storage.ts` · 9341f764087e1b28e1b6824c365ae63e997f6f334dea2bf9def60058d18320e3 | 参考当前已交付“普通稿与冻结原请求分开、精准清理不删别窗新稿”小机制，KB按独立知识/窗口身份适配；跨导航/刷新保原键，不能借Root Task状态或新键重做知识确认。 |

新建严格输入域的RFC8785/JCS叶与其独立数字/Unicode/非法输入向量；新本地不可变表只归知识自身。local namespace/item/version指纹与未来外部producer指纹/映射分开，未知结构仅保存声明、不启用或执行。旧DomainReferenceStore（RU07）只按设计参考身份保留，旧同版补正文/嵌套JSON不是新KC48规则，不取其业务Store或迁旧数据；完整机器包/谓词/外部映射等RU/KC原语由KC1–4继续核定，没有伪称本包已迁。

已用当前服务验证真实HTTP接收/重开、no-op/CAS/历史不可变、原件byte/资格/缺失、SQL回滚/提交未知及原结果、schema16→17原DDL/61表/文件/回执/备份及中断回滚、真实UI/多窗/存储失败/原件失ACK。结果与后续完整候选/非作者/截图/GitCI门禁见result.md，不以本复用表代替实际验收。

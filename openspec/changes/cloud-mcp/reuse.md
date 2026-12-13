# 精确来源和适配

按 reference-index、provenance/source-manifest.json 及 historical-reference-gaps.json 从 gadfly-hbo/OptraCall@418a8f8a2d6c627cd1984a4e87924b1349228bb2 实取。九个 SHA-256 与登记原件相同。

| 路径 | Git blob | SHA-256 |
| --- | --- | --- |
| src/host/personal-context-reader.ts | 9df7ee2a85152c87a1cffd2f924283580ecc042f | 27447286623753e6972b74485c601592ab3adb51bfe1fe5418e458f2c673e8d3 |
| src/host/case-sources-service.ts | 485310aa20ff8e87c83c8f9af5bb2995808a4565 | e9239360e1911cd3a4a15db30cd983f731c4ef34280b79dd5fba47fd1a3a7b10 |
| src/host/enterprise-materials-context.ts | fd3630cdc9899ed65167e13cfedc354e3805d953 | 9ca69f1f999353c595340746cfc990860098d414aecaedd9ac48c1c223da6bb8 |
| scripts/fourbase_l2/query.py | ce48ff4ee774ad1ed63db4d7ae2c7cfd5998a12d | 727dd29d28cbcbfb0907d98b53eb429d06517d7d12c9fa01c31648901fb2b696 |
| src/host/semantic-graph-service.ts | b4b7b9d13b7958d60cb8983b1c545e8abbd21542 | dab151934d4ab1141c20e9a48de43ee68a6ec8afb1851a2b13ce4ce6c5d61238 |
| src/host/semantic-graph-authority.ts | cbf4bc194296dd256aea77b164a54e11d408d7af | e7a2dcf38043d398a58ea947ab76c528289e883e3f7243fc2514c759d7bdd7c1 |
| src/host/semantic-context-service.ts | 52dde1bd373f0c8be4a1384aa334f4cea30734fd | b947f2f8b56ebcbda5d8322c86b606b7353bd2db2a2bbed01d4c1eebe43af6a8 |
| src/agent/events.ts | da8b2efc607fd7e4107c21f70e7acd7aef68e0df | 51f7df714af9e65d364d7c7266d4b4fb24e25d5a4a58e064341f8f045a09feb2 |
| src/agent/sdk.ts | 090e6f302fadb2332637093d329ba2f073394dd9 | 3707010ce40099bba80a64232699211a64ac1d389d5d4d5c688d5032553abc8d |

RU09 只取准确旧版、续页和供给范围机制。RU13/14 使用按查询和授权视图绑定的续页、读前后复核、单跳来源边及撤权拒绝，不移植旧 Project/Task 的允许条件。BE14 原 SDK 是客户端封装，独立云端只提供严格只读服务，沿用现有 HTTP、严格 JSON、云授权表、规范摘要、官方 Semantica 0.7.0 已核发布投影和本地 Dialog。外部验证使用既有隔离依赖 mcp 2.3.0，无新增包，不改 Pi 或 Semantica。

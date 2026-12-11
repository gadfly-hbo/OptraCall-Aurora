# KC2 合成知识交付样例

全部内容为公开工程验收而编写的合成材料，不连接真实数据库、三仓、模型或云，不代表企业制度、专业质量或真实经营效果。生产者/namespace/许可/外部语义均是声明，接收侧资格和实际确认另记。

每个子目录是一份真实同结构离线包，根部 manifest.json；archives/ 下是对应 ZIP。expected.json 记录实际文件长度/hash、manifest JCS、准确条目指纹和本包预检预期。它放在包外，不是生产者可自填的接收结果。单个规范包不含本文件、expected.json 或 receiver-scenarios.json。

| 目录 | 作用 |
| --- | --- |
| normal-minimal | 批准最小示例，真实 `# Example\n`10 bytes，无语义也有效 |
| normal-three | 合成定义、规则、字段映射，带实际来源 JSON、声明式语义、准确依赖及只读验证材料 |
| same-version-different | 与 normal-minimal 同生产者/包/条目/版号、不同正式 bytes/指纹；两个单包均格式合法，跨次冲突仍须 KC4 真验 |
| unsupported-semantics | 独立正文有效，未知语义保原 bytes/unsupported，不假报ready |
| missing-body-dependency | 正文必要准确v7依赖未随包提供；当前声明预检有效，真实本地闭包/正文资格由 KC3/4 核 |
| missing-semantics-dependency | 仅语义必要准确v7依赖未随包提供；独立正文不自动一起失败 |
| link-only | 实际只有链接metadata，无主正文/所指原件；规范条目不完整，不自动抓取 |
| partial-items | 一项声明合格、一项准确正文缺失；保对应索引/异常，不伪造整包成功或回滚 |
| legal-semantic-cycle | 候选/推断的合法关系环，只保存声明，不递归造事实或执行 |

normal-three-repacked.zip 使用 DEFLATE level0 并反转条目顺序；其他ZIP使用STORED，固定DOS时间1980-01-01仅为可复现运输元信息，不是业务生效时间或真实确认时间。二者实际运输bytes/摘要不同，manifest/条目/内容版本完全相同。文件均为实际普通文件，CRC、字节和清单可由标准ZIP工具独立复核；不会自动解包或执行其中代码形似文本。

使用现有Node25/26即可复算：`bash scripts/run-with-node.sh node scripts/generate-knowledge-delivery-fixtures.mjs --check`。显式 `--write` 仅重建本目录已知合成交付物，不删除其他文件，不挂产品入口；不把Python/系统unzip变成日常check前置。生成器调用Node原生crypto/zlib，ZIP头构造只为fixture，**不是生产读包器**。生产安全ZIP/目录/准确E读取与有界依赖由KC3承接；正式知识/权限/CAS/事务/原operation与回执由KC4承接；语义启用由SEM/KC5承接。

receiver-scenarios.json 为明确未执行的合成接收侧情境。并发准确基准改变应阻受影响项，丢ACK保持unknown并查询原operation，不盲重放或生成新号；这些是后续消费者的验收预期，不能据文件存在称机制已通过。当前库预检仍payload/dependencies not_checked、source unverified、knowledge/semantics not_requested。

并发/UNKNOWN情境现在包含完整合成冻结请求：workspace、原operation、准确包/运输摘要、所选外部条目/指纹、动作、材料digest、范围与语义意图、准确本地目标/版/revision/fingerprint及可复算种子快照。并发另有同对象v3/revision5准确观测，定位受影响index0和可独立继续index2；UNKNOWN保完全相同的retryRequest/摘要与原查询键。摘要复用既有BE02 requestDigest对fixture.knowledge.receive的纯计算，与KC27内容指纹分开；该fixture动作没有注册生产command，种子计划/接收/查询均未执行。KC4须据这些数据真正搭建consumer验证，不能直接把本包摘要或expected当生产回执。

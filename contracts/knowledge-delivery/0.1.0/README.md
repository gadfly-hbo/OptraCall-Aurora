# 知识交付合同 0.1.0

本目录实现批准 KC-I01 的机器格式。`manifest.schema.json`、`semantics.schema.json` 使用 JSON Schema 2020-12，`compatibility.json` 是产品固定的准确兼容表，`semantic-dictionary.json` 列出语义字段的必需性、结构和含义，`errors.json` 给出错误与恢复说明。`src/shared/knowledge-delivery-contracts.ts` 是声明、预检结果和未来接收回执的共享 DTO；本包没有创建回执的 command、路由、数据库或 UI。

仅接受 `knowledge-delivery/0.1.0` 与 `urn:knowledge-delivery:manifest:0.1` 的准确组合；语义仅支持 `urn:knowledge-semantics:0.1`、`0.1.0`。不自动接受后续小版本，不加载包内或远端 Schema。未知核心标记 unsupported；未知语义保留原始材料，只影响相应语义启用。`extensions` 的键必须带命名空间，值作为不透明 JSON 保留，不解释其脚本、权限、状态或自定义 Schema。

字段及数组长度以固定 Schema 为准。条目身份为生产方声明的 UUID URN namespace、ASCII 小写稳定 item_id 和正整数准确版本；它不是认证或本地写权。同名不合并，缺版本不取 latest，版本最大为 JavaScript 安全整数。来源原件、节选、链接与元信息分别声明；缺失来源、许可、确认人或日期不补造。外部确认与实际本地操作者和确认时间分开。category 未映射时保留原值并提示，不把它伪造为已确认本地分类。

manifest 的 UTF-8 字节必须无 BOM、无重复的解码后键、无非法 Unicode、注释或非有限数。先有界解析，再按固定 Schema 校验；官方 Ajv 8.20.0 和 ajv-formats 3.0.1 full 模式执行标准格式检查，不强转类型、不补默认值、不删除字段。接收侧另外检查安全相对路径、NFC/大小写路径冲突、外部身份冲突、清单引用、指纹、准确依赖声明、来源标识、页码和时间范围。日期与带时区的时刻区分；混合精度、未知偏移和闰秒不猜测排序。保留原时区、声明精度和小数位。

指纹均为小写 SHA-256。文件摘要针对真实原始 bytes，manifest 摘要针对完整 manifest 的 JCS，外部条目指纹针对 `JCS({namespace,item_id,item_version,snapshot})`，排除 item 的 `declared_fingerprint`。文件路径属于交付清单，不加入条目身份。ZIP 原始 bytes 摘要与上述摘要各自独立；修改打包路径可以改变 manifest 摘要，而不改变相同条目快照的指纹。发送方指纹须由接收侧重算，不作为信任凭据。

工程默认容量沿批准值：ZIP 50 MiB、展开 250 MiB、2000 文件、单文件 25 MiB。manifest/语义 JSON 各最多 4 MiB、深度 64、100000 节点，条目和对象各最多 2000、关系声明最多 10000；这不意味着允许扩大 ZIP 限额。KC1 只核声明，没有读取 ZIP、目录、E 文件或真实载荷，`payload`、`dependencies` 始终 not_checked，来源 unverified，知识和语义 not_requested。实际文件校验及依赖闭包由 KC3 承接，正式接收和回执由 KC4 承接。

语义对象和关系保持准确引用、条件、适用期、来源及 explicit/candidate/inference。缺来源保持 unknown，外部引用未解析保持待核；公式、IR、规则、字段映射和验证材料只是声明数据。无 SQL、公式、脚本、OWL、模型、网络或 Semantica 执行，图和专业质量均未被证明。接收回执 DTO 仅定义接收侧输出，不接受包内自填 accepted/ready、操作者、workspace 或本地 refs。

最小测试 fixture 直接承接批准示例及 `# Example\n` 的实际 10 bytes，摘要独立复算；它不是 KC2 全套交付包，不证明导入器、实际知识质量或生产者身份。

媒体类型保留合法 token/quoted 参数与原大小写，按标准 MIMEType 的 essence 比较正文类型，不改变原声明或其指纹。固定 Schema 拒绝非法 token、未闭合参数和 CR/LF/NUL/DEL；语法允许参数中的标准空白。HTTP(S) URL 先检查无非法控制字符/反斜线和非空 authority，再用标准 URL 检查实际 host/port；保留合法国际化主机/路径与原文，不将标准解析后的编码或默认端口改写进快照，也不联网。标准 URI 格式仅覆盖 ASCII URI，故不借它拒绝合法国际化 URL。公开 Schema 与这些接收侧交叉检查合读，和路径/时间范围检查一样，不声称 JSON Schema 单独能完成所有领域约束。

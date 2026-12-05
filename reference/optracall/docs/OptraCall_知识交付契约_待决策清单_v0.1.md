# OptraCall 知识交付契约：48项确认清单

v0.1 · 确认修订1 · 2026-12-05 · PM-agent：Codex

依据[整份v0.1确认基线](OptraCall_知识生产与应用解耦方案_v0.1_确认基线_2026-12-05.md)。**用户已确认KC01–KC48全部按建议，6组48项全部确认、0项待决策。** 正式依据为[知识交付契约Spec](../openspec/changes/management-hub-knowledge-contract/spec.md)，固化见[契约确认基线](OptraCall_知识交付契约_确认基线_2026-12-05.md)。文件名保留稳定引用，批准原文/字段/示例不改；KC48独立记为交付工程合同，不并入112主/542产品子决定或CPT38。JSON Schema文件、导入器与API等后续工程产物未实施。

## 1. 沿用的8项约束

1. 生产侧与应用侧双向独立，专业内容生产外部完成，Pi保留统一管理辅助。
2. 本地为正式知识编辑源，云仅承接选择发布的准确内容、授权及派生读取。
3. 规范包与通用轻接收并存；后者继续名称＋可读正文，分类/来源/结构可后补。
4. 七类与未分类保持；参考、企业权威、来源证据、就绪度、冷热及访问权分开。
5. 生产包/条目、本地知识、云发布实例分别定位；准确版不覆盖、引用不换latest。
6. 接收材料、确认知识、语义启用、云生效分别记录；批量保逐项结果。
7. 上游升级不自动覆盖企业适配，私有反馈不自动回流，引用不转授权。
8. 首期云MCP只读，普通知识读取不要求Task；导入不自动发布、建Task或执行包内内容。

以下48行原推荐具体设计已全部采纳，按批准原文保留“建议”等措辞，作为正式要求；已选具体字段/格式/版本/流程不再待定。后续工程仅形式化并兑现合同，不借此扩大业务、权限或执行范围。

## 2. A组：格式、载体与身份（KC01–KC08）

| 编号 | 需要决策 | 推荐具体设计 |
| --- | --- | --- |
| KC01 | 首期交付载体 | 接受ZIP或同结构本地目录，以及E中已实际接收的准确包文件；统一离线合同。首期不自动Git拉取、URL抓包或生产者直写云库。普通文本仍走轻接收。 |
| KC02 | 包内布局与元数据入口 | 根部固定`manifest.json`，正文建议`content/`、语义`semantics/`、证据`evidence/`、验证材料`verification/`。清单使用相对路径，目录建议不约束生产仓内部布局。清单是机器元数据入口；Markdown Frontmatter保正文身份，不覆盖清单，显式ID/版号矛盾阻对应规范条目并可明确转轻接收稿。 |
| KC03 | 文件编码及解析 | 清单/结构采用标准JSON、UTF-8无BOM；拒重复键、注释、NaN/Infinity。正文首期UTF-8 Markdown/TXT，推荐LF；按实际bytes保全，不为校验改换行/转码。PDF/Office等先作证据原件，可靠正文另行接收。 |
| KC04 | 契约与schema身份 | 固定`contract_id=knowledge-delivery`，首版机器格式建议`contract_version=0.1.0`，`schema_id=urn:knowledge-delivery:manifest:0.1`，用JSON Schema 2020-12。合同文件v0.1与机器版分开；只使用随产品支持的固定schema，不从包内URL自动下载。 |
| KC05 | 生产者身份与核验 | `producer_id`用稳定UUID URN，展示名另存。自填ID是声明，核验状态/依据由接收侧记录；未核验内容可作材料或明确来源的知识接收，不冒称已核真。首期不强制签名；同一自称ID来自不同未核来源时隔离来源记录，不串入受信来源映射。 |
| KC06 | 包、条目与命名空间 | `package_id/item_id`用1–128字符ASCII稳定标识：`^[a-z0-9][a-z0-9._-]{0,127}$`。条目显式带原生产者`namespace`，包可代装其他命名空间条目，但不获得原作者权威；名称、路径、hash不充当主体身份。 |
| KC07 | 根清单必需与可选字段 | 必需`contract_id/contract_version/schema_id/producer_id/package_id/package_version/files/items`；可选`producer_name/package_name/version_label/created_at/description/extensions`。非空条目/文件数组；实际接收人/时间/空间及信任状态由接收侧另记，不能由包声明写入。 |
| KC08 | 文件清单、ZIP与容量边界 | files仅列载荷文件，不列manifest自身；每项`path/sha256/size_bytes/media_type`。ZIP≤50MiB、展开≤250MiB、≤2000文件、单文件≤25MiB，作为可调整工程默认。拒绝越界路径、链接、加密/嵌套解包、规范化重名覆盖；不执行内容。未声明文件仅留原包，不自动解出入库；超限明确受阻，可保原包或另走适合的材料入口，不谎报完整导入。 |

## 3. B组：条目、正文与来源字段（KC09–KC16）

| 编号 | 需要决策 | 推荐具体设计 |
| --- | --- | --- |
| KC09 | 条目最小字段 | 必需`namespace/item_id/item_version/snapshot`，snapshot必需`name/body`；条目按准确外部身份独立，不要求对应Case/Task。`declared_fingerprint`可选，接收器独立计算校验。规范要求不扩成轻接收必填项。 |
| KC10 | 正文引用与内容范围 | 一个条目一份主正文；`body`记`sha256/media_type/coverage`，coverage为`full/excerpt/summary`。用digest定位清单文件，路径不进入正式条目身份；其他原件另列来源。不以摘要冒充全文。 |
| KC11 | 分类和标签 | `category`可选，七类固定代码映射中文：`business_context/metric_definition/business_rule/strategy/experience/data_description/method`；省略为未分类。`tags`为可选业务标签，个人筛选不进包。未知分类保原值并提示未映射，不悄悄改为其他已知类。 |
| KC12 | 其他内容元数据 | snapshot可选`version_label/summary/language/tags/applicability/limitations/maintainer/extensions`。维护者是外部声明，不自动分配本地负责人；缺项不生成虚构人员或默认判断。正文和这些正式字段纳入内容指纹。 |
| KC13 | 时间与未知值 | 业务有效期放`applicability.validity`，start/end各带value和precision：已知日期用ISO日期，已知时刻用RFC3339带偏移，不猜时区/时分；不把接收时间当生效时间。可选字段缺省为未提供/未知，不以空串、0或null代替；`end_open=true`仅表示明确无结束日期，不能表示未知结束日期。无效期信息也能接收。 |
| KC14 | 来源与准确位置 | `sources[]`每项至少有本条目内稳定`source_id`和`representation`；其余按实际提供标题、出处、issuer、准确版、位置、文件digest或URL、已知局限。representation为`original_bytes/excerpt/link/metadata`；页码区分PDF物理页/印刷页，章节/段落/字段指针保准确范围，不凭URL声称已保存原件。 |
| KC15 | 许可与可提供范围 | 来源`rights`可声明`status=unknown/asserted`、许可标识、允许用途、范围及依据；按来源原话保留，实际读取/给模型/云发布/原件与metadata再提供资格由接收侧分别核。公开链接和自称许可不自动授权；权利不足不增加普通本地知识表单必填，但新提供的待核范围不能放行。 |
| KC16 | 外部确认与企业效力 | `external_confirmation`可记生产侧确认人/时间/依据，全部为外部声明；本地`confirmed_by/confirmed_at`由实际动作产生。通用参考即使外部已确认，也不自动成为企业制度；企业适配另保本地准确版、范围及来源。 |

## 4. C组：语义、依赖与验证材料（KC17–KC24）

| 编号 | 需要决策 | 推荐具体设计 |
| --- | --- | --- |
| KC17 | 可选语义的交付形式 | snapshot的`semantics[]`引用JSON文件digest及`schema_id/schema_version`；首期建议独立`knowledge-semantics/0.1.0`，表达概念/实体、指标/方法/规则、关系和字段映射。它是业务语义交换，不是Semantica原生存储；完整谓词/字段字典随该固定schema形式化，不接受任意OWL或可执行DSL冒充已支持。 |
| KC18 | 概念和实体标识 | 语义对象有稳定ID、类型和名称，可带别名/准确外部引用；默认在条目命名空间内定位。同名或高相似度仅作为候选关联依据，不自动合并实体、企业或制度。 |
| KC19 | 声明、候选与推断 | 每条语义陈述有稳定`statement_id`、`assertion_kind=explicit/candidate/inference`、主体/关系/客体或相应定义、来源引用、条件及局限。explicit仅表示生产侧明确声明，本地是否正式接收和企业效力另记，不以机器抽取改为已确认事实。 |
| KC20 | 指标、规则与字段映射的边界 | 指标可带公式文本/声明式IR、单位/粒度/期间，方法带输入/条件/局限，规则带成立前提，映射带数据来源/字段指针/业务含义。首期按数据保存和结构校验；公式、IR、代码块和验证脚本不因导入获得运行/数据读取资格，不恢复内置专业计算。 |
| KC21 | 语义来源、条件与时间 | 语义声明引用本条目source_id或准确依赖，条件/业务时间能提供多少记多少；缺来源/范围标未知或候选，不借同级好材料顶替。语义质量/投影就绪与正文接收分开，后台不得凭未知关系补成企业事实。 |
| KC22 | 准确依赖字段 | `dependencies[]`含目标`namespace/item_id/item_version`、可选`expected_fingerprint`、所需范围及`required_for=body/semantics/verification`、`strength=required/optional`。禁止latest/版本范围；主条目不转授依赖权限，不自动联网补材料。 |
| KC23 | 缺依赖、环和未支持语义 | 正文必要依赖不足时保稿待补；语义必要依赖不足只阻对应启用；可选关联提示即可。用有界准确依赖闭包校验，关系环本身合法，不递归生成内容。未知语义保全为unsupported；所选坏语义不静默跳过，可明确改为仅接收独立正文，其他合格项继续。 |
| KC24 | 示例、探针与反例 | `verification[]`引用验证材料digest、用途/范围和准确知识依赖；可描述输入、预期依据、边界反例及局限。只作材料，不自动执行脚本、调用模型或把样例答案升为企业规则；真实质量评价另行记录。 |

## 5. D组：版本、指纹与兼容（KC25–KC32）

| 编号 | 需要决策 | 推荐具体设计 |
| --- | --- | --- |
| KC25 | 机器契约如何升级 | 0.1.x只作不改变字段含义/默认值的兼容勘误；新增必需信息或不兼容行为进入0.2.0并适配。接收器声明固定支持集合/兼容表，不只比较数字猜兼容；未知核心版本保包并可明确转轻接收，不宣称完整导入。 |
| KC26 | 包/条目内容版本类型 | `package_version/item_version`各自用从1起的正整数，允许跳号，最大`2^53−1`；不能按到达顺序倒推版本。生产者原v0.2/2026Q4等放`version_label`，业务口径版另在内容中表达；内容修订号不等于协议兼容性。 |
| KC27 | 哈希及自引用 | 文件为原始bytes的SHA-256、小写64位hex；条目指纹为`SHA256(JCS({namespace,item_id,item_version,snapshot}))`，JCS沿RFC8785。正文/证据按digest引用，存储路径和接收状态不进条目指纹。manifest的JCS摘要在包外回执保存，不把自身摘要写回自身；ZIP摘要只核运输。 |
| KC28 | 哪些改动必须升版 | 条目名称/正文/正式元数据/来源/条件/声明变化升条目版；包集合、路径清单或正式包metadata变化升包版。改ZIP时间戳/压缩方式不改包版；重打包未变条目不升条目版。本地个人标签/查看状态不造知识版。 |
| KC29 | 同版冲突怎么处理 | 同生产身份/条目/版号同指纹返回已有接收结果或无变化；同版不同指纹为硬冲突，保双方材料、不覆盖、不代生产者加版号。原包同版不同正式清单也报包冲突；若只是运输bytes不同且清单/文件一致，不算内容冲突。 |
| KC30 | 外部版到本地版映射 | 回执追加外部准确条目/指纹→材料→本地知识准确版及原样/适配关系，可一对多，不把外部版号当本地版号。企业已自行修订后重导旧外部版不回滚；另建独立用途知识需明确新动作并保来源。 |
| KC31 | 未知字段与扩展怎么处理 | 首期核心字段按固定schema校验，未知核心字段报错防拼写歧义；扩展放命名空间化`extensions`并保留，不默认执行或解释。未知语义schema仅阻对应启用；未知核心schema不能假装新版本兼容。 |
| KC32 | 新版、撤回通知与默认入口 | 首期手动登记新包，准备准确差异；企业基于本地准确基准明确采用/适配，不自动合并。上游停用/撤回是来源通知，记录后核本地影响，不等于云端已撤权；云发布、授权和默认入口仍按各自明确操作/回执管理。 |

## 6. E组：接收与确认流程（KC33–KC40）

| 编号 | 需要决策 | 推荐具体设计 |
| --- | --- | --- |
| KC33 | 用户选择什么接收意图 | 两种明确动作：“保存为材料”“接收为知识”。后者可以一次建立正式v1；不要求保存原包后再重复确认同义勾选。默认先预览，不自动把所有条目入知识库。 |
| KC34 | 标准接收流程 | 固定准确材料→结构/完整性预检→展示所选正文、版本差异及异常→确认冻结请求→重核资格/基准→逐项保存→回执。预检/准备草稿不写正式知识；原件保存事实单独呈现。 |
| KC35 | 批量确认与所选异常 | 一次确认所选合格项，不逐字段逐边审批；明确所选异常保留并列原因，不能自动换latest/同名好材料或悄悄取消选择。必要依赖分组处理，独立合格项可继续。 |
| KC36 | 对已有知识如何应用 | 提供新建、基于准确本地版修订、另建派生知识等明确动作；按既有来源映射预填，不凭同名自动合并。外部新版本只准备比较稿；本地正文/正式来源有变化时按K06确认新版，无正式字段变化不造版。 |
| KC37 | 并发与确认前重核 | 请求带`base_local_revision`、准确条目/来源与选择范围；提交时重核workspace、写权、资料资格及本地基准。变化只阻受影响项，保稿与差异，不最后写入覆盖；无变化保持no-op。 |
| KC38 | 单项事务与文件保存 | 一份知识的正式正文/字段/已确认声明/来源引用整体保存；文件按真实bytes校验可靠落盘后关联。批量不设全包回滚，独立项分别事务；网络、模型、长解析不放DB事务，不留半份正式新版。 |
| KC39 | 操作幂等与请求身份 | 系统生成`operation_id`，冻结workspace、意图、所选外部指纹、动作/范围、本地基准的请求摘要；同ID同请求查原结果，同ID异请求报冲突。双击/刷新/续办不另造操作号，用户不用填写机器身份。 |
| KC40 | unknown、失败与重试 | unknown先自动查原操作；查不到或当前无查询资格仍保待核，不推断未执行。只重试明确未生效/可安全重试的步骤，保已成功项。修改选择或换版属于新明确操作，不能改原请求载荷。 |

## 7. F组：回执、权限与交付范围（KC41–KC48）

| 编号 | 需要决策 | 推荐具体设计 |
| --- | --- | --- |
| KC41 | 接收状态怎样拆分 | 材料保存、知识确认、语义启用三维记录。知识结果`accepted/unchanged/blocked/conflict/failed/unknown`；语义`not_requested/ready/pending/unsupported/blocked/failed`。未选择不伪造失败；无语义正常接收，材料已保存不显示知识已确认。 |
| KC42 | 最小接收回执字段 | `receipt_id/operation_id/request_digest/workspace_ref`、包/条目准确身份与指纹、逐项状态/原因/实际范围/下一步、真实bytes/摘要、材料/本地知识准确refs、外部来源映射、语义状态、实际操作者和时间；外部确认信息另记，未知不补今天。技术字段默认折叠。 |
| KC43 | 谁能接收/确认，入口是否共用 | 沿现有本地workspace管理资格，由Host核验，UI/Pi/API共用知识领域command；不因包声明、签名或外部确认自动给本地写权。不增加首期多人共同编辑或RBAC系统；云MCP读取资格不是本地修改资格。 |
| KC44 | 资格与质量问题如何呈现 | 完整性、来源核验、专业质量、企业效力、语义就绪及可云提供分别标记；校验通过不叫“内容真实”。来源不可读/许可未知/语义未支持给不同原因，正文独立接收与新一轮提供分别判断。 |
| KC45 | 取消和“撤销导入” | 取消未提交预检/草稿不造正式知识；进行中先查原操作，保已保存材料/已成功知识。首期不做一键抹除整包正式历史；已确认内容沿现有修订/归档，云撤回另行操作，不回滚其他正常新增工作。 |
| KC46 | 备份与恢复覆盖 | 包原件/已保全正文、接收回执、映射和未明操作身份纳入新版一致备份实际覆盖；恢复后查询原操作不盲重放，不复活云授权，凭据不导出。实际缺项明确说明，不据契约存在冒称覆盖已实现。 |
| KC47 | 首期验证样例与验收 | 先用合成的定义/规则/字段映射三条正常样例，配同版异文、未知语义、缺依赖、只交链接、部分成功、并发和unknown等反例；分别验接收机制、准确回源和内容质量。真实领域仍待选，会员运营仅候选，不以合成通过代替真实效果。 |
| KC48 | 首期范围与后续扩展 | 首期做离线规范包/轻接收、校验/预览/明确提交、逐项回执与来源版本映射；只实现确认后选定的语义支持。自动订阅、联网抓取、强制签名、包内执行、生产者直写云及新云管理接口不作为本契约前置。云发布另沿已批准方案，具体云/SDK选型不由本轮默认决定。 |

## 8. 已确认字段总表

以下配套字段结构已确认；完整机器JSON Schema文件尚待工程编制。字段必需性仅针对规范包，不转嫁给通用轻接收。

| 对象 | 必需 | 可选/接收侧另记 |
| --- | --- | --- |
| manifest | contract_id、contract_version、schema_id、producer_id、package_id、package_version、files、items | producer_name、package_name、version_label、created_at、description、extensions。 |
| files中的文件 | path、sha256、size_bytes、media_type | 只描述实际文件，不记接收资格；同digest可供多个条目引用。 |
| item | namespace、item_id、item_version、snapshot | declared_fingerprint；它是发送方校验声明，接收器仍重算。 |
| snapshot | name、body | version_label、category、summary、language、tags、applicability、limitations、maintainer、external_confirmation、sources、dependencies、semantics、verification、extensions。 |
| body | sha256、media_type、coverage | MIME首期text/markdown或text/plain；coverage全文/节选/摘要。 |
| source | source_id、representation | title、origin、issuer、source_version、location、sha256、url、limitations、rights。字段组合按实际形态校验，缺正文/原件不补造。 |
| dependency | namespace、item_id、item_version、required_for、strength | expected_fingerprint、scope；必要范围必须明确，未知保待补。 |
| semantics引用 | sha256、schema_id、schema_version | 兼容表及实际启用状态由接收侧记录，不允许包预填ready。 |
| verification引用 | sha256、purpose | scope、准确依赖和局限；不自动执行。 |
| 接收侧记录 | 操作/请求/回执身份、workspace与资格核验、逐项实际结果 | 本地refs/版本/实际操作者/时间/映射/原件保存及语义状态，均按实际产生，不采用包的自填成功值。 |

日期时间/数组长度/字符串长度、声明各类型的正式JSON Schema与错误码表按已确认KC形式化；已明确的ID/容量/版本边界不改。未编制的Schema不当作已完成代码，也不表示KC48仍待批准。

## 9. 目录与清单示例

此为合成示意，非真实企业资料。目录仅描述交换包，不规定生产仓结构：

```text
membership-reference.zip
├── manifest.json
├── content/net-sales.md
├── semantics/net-sales.json       （可选，须列入files）
├── evidence/policy-excerpt.md     （可选，须列入files）
└── verification/cases.json        （可选，须列入files）
```

下列JSON是“只有正文”的完整最小清单示例。所列正文为UTF-8无BOM的`# Example`加一个LF；原件bytes已知时可复算，示例未交语义/证据/验证文件，未省略一个必需的语义步骤：

```json
{
  "contract_id": "knowledge-delivery",
  "contract_version": "0.1.0",
  "schema_id": "urn:knowledge-delivery:manifest:0.1",
  "producer_id": "urn:uuid:11111111-1111-4111-8111-111111111111",
  "package_id": "reference-example",
  "package_version": 1,
  "files": [
    {
      "path": "content/example.md",
      "sha256": "8ef0b048ad51a9d2ccaf9177716d7c83159a1d8c22fd37aa2b7d03c11b21b40d",
      "size_bytes": 10,
      "media_type": "text/markdown"
    }
  ],
  "items": [
    {
      "namespace": "urn:uuid:11111111-1111-4111-8111-111111111111",
      "item_id": "example-definition",
      "item_version": 1,
      "snapshot": {
        "name": "示例定义",
        "body": {
          "sha256": "8ef0b048ad51a9d2ccaf9177716d7c83159a1d8c22fd37aa2b7d03c11b21b40d",
          "media_type": "text/markdown",
          "coverage": "full"
        }
      }
    }
  ]
}
```

## 10. 建议接收流程及后续输出

```text
选择准确包/材料
  → 保存范围明确、冻结输入
  → 预检：包格式、bytes/hash、版本、依赖、资格
  → 预览：正文/准确版/差异/能力缺项，选择材料或知识意图
  → 明确提交（可以批量；不逐字段/逐边审批）
  → 重核本地基准与权限，逐条完整保存
  → 回执：材料结果＋知识结果＋语义状态
  → 未明查原操作；失败保稿；独立成功项保留
  → 如需云提供，再选准确本地版与范围，另走发布合同
```

KC48已确认，正式契约Spec已输出并固化；后续编制机器JSON Schema、错误码/兼容表、正常反例包和受影响K/B/E/O接口映射。需要新增交互时再迭代适用Demo。本轮固化文档与示例，不实现导入器、接通云MCP或新增产品必填操作。

依据：[已确认解耦方案](OptraCall_知识生产与应用解耦方案_v0.1.md)、[K80](../openspec/changes/management-hub-knowledge-k-v12/spec.md)、[CPT38](../openspec/changes/management-hub-cpt-model-services/spec.md)、[KC48确认Spec](../openspec/changes/management-hub-knowledge-contract/spec.md)。[原讨论准备记录](../openspec/changes/management-hub-knowledge-contract-design/spec.md)保历史身份。

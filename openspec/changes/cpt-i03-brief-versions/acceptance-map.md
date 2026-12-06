# I03B B40 逐项实施映射（WIP作者，不是独立结论）

来源已确认B v7目标列，冻结v13＋品牌蓝；没有删除目标或把后续K/A/E包装成当前PASS。BV01–12/代码/真实测试与候选图最终另固定。18个后续消费者边界在同一行标清，其余也须完整固定候选实跑/冷上下文复核，不能由文件存在或118核心PASS推导UI验收。

| ID | 已确认目标 | 当前生产入口与职责 | 实际阶段/限制 |
| --- | --- | --- | --- |
| B01-1 | 保留Task说明书页签，阅读以正文为主，参考资料单列。 | brief.tsx BriefBody/Document/Sidebar＋markdown.tsx＋brief.css；正文/单列资料/保存版与稿/目录；Task右列主Case与Project按原根详情 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B01-2 | 保留四类信息为建议章节，允许自行增加章节，不强制四字段或四段表单。 | brief.tsx BriefBody/Document/Sidebar＋markdown.tsx＋brief.css；正文/单列资料/保存版与稿/目录；Task右列主Case与Project按原根详情 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B01-3 | 清楚区分当前保存版、未保存修改和已交接版，均有准确入口；未保存草稿不冒充当前保存内容。 | brief.tsx BriefBody/Document/Sidebar＋markdown.tsx＋brief.css；正文/单列资料/保存版与稿/目录；Task右列主Case与Project按原根详情 | 部分，后续真实消费者；I04H真实已交接版入口/差异保持后续；当前仅准确never/unknown，不伪造采用。 |
| B01-4 | 精简呈现Case/Project及决定准确来源，按需展开，不将全部背景自动复制进正文。 | brief.tsx BriefBody/Document/Sidebar＋markdown.tsx＋brief.css；正文/单列资料/保存版与稿/目录；Task右列主Case与Project按原根详情 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B01-5 | 支持Markdown标题、列表、表格及轻目录，适合长文阅读。 | brief.tsx BriefBody/Document/Sidebar＋markdown.tsx＋brief.css；正文/单列资料/保存版与稿/目录；Task右列主Case与Project按原根详情 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B02-1 | 一份Markdown正文编辑，四类信息为建议章节，保留用户自定义结构。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B02-2 | 改为Task内阅读/编辑模式，大正文区可同时查看资料，替代编辑弹窗。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B02-3 | 自动保留未提交编辑草稿，用户明确点保存才形成版本；所有来源进入同一保存入口。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B02-4 | 正文不完整也可保存，已知缺项明示；不将外发完整性作为编辑保存门槛。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B02-5 | 支持外部人工或agent全文粘贴，原文不丢段；文本里的资料名称、链接或声称版本不自动变为可信绑定。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B02-6 | Pi全文/选段建议先预览，采用只进入编辑稿，用户可继续修改再统一保存；取消直接保存的旧路径。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 部分，后续真实消费者；PIA未来真实建议预览/采用，Pi未接线；本单不造模拟AI。 |
| B02-7 | 恢复正文、选材和准确refs；来源或默认版本变化不覆盖用户输入与选择。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 部分，后续真实消费者；知识资产来源与本地/云默认版变化由KLOCAL/REFS；现有C/P准确选择已接。 |
| B02-8 | 人工、导入、AI均基于准确Task、保存版和编辑稿；任一基准变化保留双方内容并提示处理，不静默覆盖或自动合并。 | brief-state.ts＋BriefBody/ImportDialog＋brief-commands.saveDraft/save；自动草稿/明确保存/外部全文/三基准CAS/原请求与双方副本 | 部分，后续真实消费者；人工/导入同基准；真实AI候选由PIA消费同合同。 |
| B03-1 | 首次Task保存可建立不完整v1；说明书版本表示保存，不额外增加发布或审批状态。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B03-2 | 正文或准确refs变化才新建不可变版，人工/AI/导入共用no-op；Task本地属性变更不另成说明书版本。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 部分，后续真实消费者；人工/导入正文及refs-only/no-op已接；PIA同保存入口为后续消费者。 |
| B03-3 | 每版冻结完整正文及准确ref manifest，包括知识、项目约定、相关决定和明确输入；保存的版本不靠当前Task来源回填。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 部分，后续真实消费者；当前manifest含真实C/P及input；正式知识/原文件引用待KLOCAL/I06F/REFS。 |
| B03-4 | 保存人、准确时间、修改说明属于新version；外部提供者另记。修改说明可选，旧未知元数据不补造，不给旧版挂新说明。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B03-5 | 整体保存成功或整体失败，双击不产生重复版；失败保留编辑稿与原保存版，不部分改正文或引用。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B03-6 | 主阅读页提示当前新版与已交接版差异并能准确看旧版；新保存不追改既有交接，重新交接留E。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 部分，后续真实消费者；准确handoff和采用事实待I04H，保存不改外部状态或未来交接。 |
| B03-7 | 同一助手可检查整稿缺项、歧义、冲突及引用问题并提出具体建议；不替代E外发完整性门槛。 | brief-schema.ts/brief-commands.ts＋root-commands Task创建同事务；不完整v1、不可变全文/manifest/新元数据、正文或refs变化成版、no-op/原子/重开 | 部分，后续真实消费者；真实整稿检查待PIA，当前准确禁用而不冒充已运行。 |
| B04-1 | 当前与历史统一列表，显示version、保存人、准确时间、修改说明和已知采用位置。 | brief-commands.history/version＋BriefSidebar/VersionReader/Compare/Restore；准确历史分页/actor/time/reason/两版正文与refs比较/旧版仅回填稿并再存新序号 | 部分，后续真实消费者；已知采用位置待I04H，当前显示暂不可核，不当作0。 |
| B04-2 | 历史读回当时正文与准确refs；旧未知明确未知，不用当前正文、元数据或refs冒充。 | brief-commands.history/version＋BriefSidebar/VersionReader/Compare/Restore；准确历史分页/actor/time/reason/两版正文与refs比较/旧版仅回填稿并再存新序号 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B04-3 | 可选择两个保存版轻量比较正文与引用，默认与上一保存版比较。 | brief-commands.history/version＋BriefSidebar/VersionReader/Compare/Restore；准确历史分页/actor/time/reason/两版正文与refs比较/旧版仅回填稿并再存新序号 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B04-4 | 对可编辑Task，旧版只回填到编辑草稿，再保存成新版本；保准确旧refs和原history，不直接覆盖或倒拨当前版本。 | brief-commands.history/version＋BriefSidebar/VersionReader/Compare/Restore；准确历史分页/actor/time/reason/两版正文与refs比较/旧版仅回填稿并再存新序号 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B04-5 | 版本有序、可继续加载并关联已知handoff；已被使用版本保留，不倒拨版本号。 | brief-commands.history/version＋BriefSidebar/VersionReader/Compare/Restore；准确历史分页/actor/time/reason/两版正文与refs比较/旧版仅回填稿并再存新序号 | 部分，后续真实消费者；真实handoff关联待I04H；保存版不可倒拨已由DB/命令守卫。 |
| B05-1 | 区分知识、决定、项目约定和Task输入；可用临时材料说明/链接，不强迫所有资料企业知识化。附件storage/upload留K/O。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 部分，后续真实消费者；正式知识与原件能力待KLOCAL/I06F，当前普通说明/链接不强制入知识。 |
| B05-2 | 资料可搜索、预览、显式选材且可空，不默认勾整个Case资产；P新项目任务共约默认可移除规则保持。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B05-3 | 新引用默认本地当前确认版，另显云端可读性；已有准确旧ref不自动升级。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 部分，后续真实消费者；知识默认本地确认版/云可读性待KLOCAL；不将C/P版本或链接充作知识。 |
| B05-4 | 新增、移除、换版先进入编辑稿，保存时属于新说明书版本；不直接改当前保存版或已交接引用。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B05-5 | 创建与编辑共用picker；已缺失/不可读的原refs保准确占位，只有用户明确移除才移除，承接T草稿/准确来源原则。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B05-6 | 仅对实际refs提示新版、缺版、撤回或读取失败，保身份且不静默升级/删除；恢复读取原准确版本。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 部分，后续真实消费者；已引用C/P新版/撤回/缺版/暂败/无权表达；真实知识撤回权限待KLOCAL/REFS。 |
| B05-7 | 资料与项目约定不无条件覆盖任务正文，冲突由助手指出、负责人澄清；当前外部执行依据准确handoff，不因本地说明书变化自动改变。 | brief-sources.tsx BriefPicker/References＋brief-api.ts＋Brief references规范化；真实Case决定/项目约定/临时输入；共用picker/换版先稿/已有失读ref保留/变化提醒 | 部分，后续真实消费者；正文/资料分别冻结；助手冲突建议PIA、外部依据I04H后续，不擅自覆盖。 |
| B06-1 | 在Task内准确预览，关闭后继续原阅读/编辑位置及草稿。 | ExactReferenceReader＋BriefVersionReader＋TaskProcess/HistoryView入口；当前/历史/过程同准确reader，原元数据、范围、empty/missing/unavailable/forbidden与返回 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B06-2 | 展示所选版本metadata，不取当前title/category冒充；旧版缺字段明确未知。 | ExactReferenceReader＋BriefVersionReader＋TaskProcess/HistoryView入口；当前/历史/过程同准确reader，原元数据、范围、empty/missing/unavailable/forbidden与返回 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B06-3 | 当前说明书、历史版及Task过程中的refs均可点击并打开同一准确reader。 | ExactReferenceReader＋BriefVersionReader＋TaskProcess/HistoryView入口；当前/历史/过程同准确reader，原元数据、范围、empty/missing/unavailable/forbidden与返回 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B06-4 | 无正文、缺版、暂时读取失败、无权分别表达，保留引用和准确定位并提供相应恢复。 | ExactReferenceReader＋BriefVersionReader＋TaskProcess/HistoryView入口；当前/历史/过程同准确reader，原元数据、范围、empty/missing/unavailable/forbidden与返回 | 部分，后续真实消费者；当前范围空正文/缺版/HTTP暂败/显式FORBIDDEN；真实细粒度K ACL待K/O，不把合成403当实际ACL验证。 |
| B06-5 | 全文、节选、摘要分别标明所见范围，摘要不冒充正文。 | ExactReferenceReader＋BriefVersionReader＋TaskProcess/HistoryView入口；当前/历史/过程同准确reader，原元数据、范围、empty/missing/unavailable/forbidden与返回 | 当前实现，待完整候选验收；本单范围实现中；须由固定完整候选/真实产品证据及非作者逐项核定，尚非工程交付。 |
| B07-1 | 复用K准确reader读取所有已保存准确旧版，取消Task仅current/previous的旧限制；缺失版仍如实降级。 | 准确record history服务＋ExactReferenceReader＋未来KLOCAL/REFS；全部实际保存旧record版可读，不限current/previous；知识正式asset/version消费者后续 | 部分，后续真实消费者；所有实际C/P准确record旧版服务与统一reader已接；K资产由KLOCAL接同一准确边界。 |
| B07-2 | 跳到K的准确asset/version，并可返回原Task、页签及编辑稿。 | 准确record history服务＋ExactReferenceReader＋未来KLOCAL/REFS；全部实际保存旧record版可读，不限current/previous；知识正式asset/version消费者后续 | 部分，后续真实消费者；KLOCAL/REFS尚无正式知识页面，未造假准确asset/version路由。 |
| B07-3 | 本地可读、云端已发布、外部已授权分开；绑定不自动上传、发布或授予MCP访问，本地路径不表示外部拿到文件。真实交接与授权协议留E/K/O。 | 准确record history服务＋ExactReferenceReader＋未来KLOCAL/REFS；全部实际保存旧record版可读，不限current/previous；知识正式asset/version消费者后续 | 部分，后续真实消费者；绑定无上传/发布/外部授权；真实本地/云/外部三维回执由E/K/O完成。 |

职责：Brief独占草稿/正文/manifest/版本表；Task单一根写权由受限port联动；无外部模型/网络副作用持DB事务。精选FE06从固定来源仅抽lexer→React/安全链接，额外依赖仅markdown.tsx叶组件可导入，其他边界负例不放宽。Mac/SDK/模型/知识云/市场未操作。

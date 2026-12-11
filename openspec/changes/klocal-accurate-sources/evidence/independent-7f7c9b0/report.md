# KLOCAL-A 固定完整候选非作者冷复核

结论：固定候选 7f7c9b03bd792a715d14117c63c1ae36187c5534 的本包实现复核 PASS，未发现需修复的可行动代码问题。此结论只覆盖 KS01–07 与 KS08 中本复核实际完成的工程/UI子项；明确候选用户截图确认、实际候选/PR/main CI、合并和工单结案仍由root后续完成，不在本报告虚填PASS。

## 身份、输入及范围

base ad985758004c0263d5dca1e50ea4418888a0158f，root唯一代码作者；本review实例独立、未参与产品实现。先独立读取当前工程规范（含任务清单、独立复核、冻结门禁、职责及Git/证据边界）、当前UI基准和品牌增量、正式Issue56全文、KS spec/tasks/reuse/browser-reading/result、K04–06和KC48后，在查看产品实现前输出 expectations.md。不是从作者测试数倒推验收。

完整固定diff共68路径，1962增加/67删除，candidate.diff与candidate-files.json保存全差异及逐路径SHA256。分类为server9/client10/shared5/tests23/fixture7/OpenSpec8/docs4/AGENTS1/scripts1；fixtures包含原17合成SQL/metadata/3份payload及说明/属性，不含实际业务数据。运行时只扩准确来源叶、Delivery选定材料只读原语、唯一Knowledge确认及schema18组合接缝；健康/smoke断言随18更新。既有迁移测试继续保留全部原表/行/DDL断言，变化主要为当前schema17→18；新增严格来源表清单而非放宽断言。前单KBASE关闭事实及活动台账没有把整个KLOCAL/第3步/KC48改成完成。

未改工程规范、冻结reference、原批准来源、SDK/锁/CI、上游资产仓或attachments；没有第二Store、root_operations替代账本、Runtime/语义引擎/模型/云/Mac操作。最后再次逐68路径hash核当前产品及固定输入仍与7f7一致；root另外追加的静态证据在本候选外，后续最终候选仍需其差异复核。临时脚本、合成DB、图片、HTML和报告全部在本隔离artifact目录；源码/测试/spec均未修改。

## 独立命令和结果

环境Node26.14.0、现成Chromium156/Playwright1.57；使用现成依赖，没有安装。按cloud-desktop技能允许的项目headless路径执行，单Chromium、串行，子进程经 aurora-subreaper.py 及 GOMAXPROCS=2 UV_THREADPOOL_SIZE=1 NODE_OPTIONS=--v8-pool-size=1；未清理系统或无关进程。

1. `node independent-probe.mjs`：exit0。新source-bearing完整相同正式字段no-op/指纹不变；明确移除来源形成v2，原v1完整不改；sources:[]规范为absence；真正schema17 fixture升级后原v2+sources:[] no-op/原指纹/原operation回执精确保留。首次脚本导入原SQL未关闭FK，触发前向表引用错误；independent-probe-first.log保留，纠正为原fixture导入协议后通过。这是review准备错误，不作为产品RED/FAIL。
2. `node --test --test-concurrency=1 tests/server/knowledge-sources.test.ts tests/server/knowledge-sources-http.test.ts tests/server/knowledge-sources-migration.test.ts tests/client/knowledge-source-api.test.ts tests/client/knowledge-storage.test.ts`：18/18，fail/cancel/skip0，exit0；原始 targeted-tests.log。
3. `AURORA_BROWSER_BUNDLED=1 node browser-review.mjs`：exit0；独立编写真实浏览器路径，见 browser-review.log、browser-manifest.json、23份原PNG及HTML。先操作冻结04，再新建built Host合成库，health runtime7f7/schema18；dist/build.json完整身份/host与client摘要留manifest。dirty=true如实保留（attachments/静态证据不当产品变更），68产品路径独立hash一致。正常页面没有DOM/CSS/Store注入；只为失败路径显式将一次source GET响应注入503。实际业务创建均走本地公开HTTP，正式派生知识由UI提交，只有1次confirmPOST，零pageerror/外部请求。
4. `AURORA_BROWSER_BUNDLED=1 node --test --test-concurrency=1 tests/browser/knowledge-sources.test.mjs`：5/5，fail/cancel/skip0，exit0。独立串行实际执行永久用例而非接收作者PASS；覆盖实际交付、lost ACK后原键恢复/源丢失、晚到取消、存储故障、实际repair同bytes新content/receipt后的409/保稿/明确重选、三主题键盘；原始browser-regression.log和browser-regression图。

没有独立重跑全核心/全站/类型/边界/构建/audit；root报告的274核心和165整站不作为本review独立执行数量。额外读取了作者实际旧17服务恢复日志，其证明范围为升级前副本恢复，未声称保留升级后新增写入。

## KS01–08 逐项矩阵

|基准及条目|独立预期/代码与真实入口|独立证据与差异|结论|
|---|---|---|---|
|KS01；K04-2/4、K05-1/4、KC14/37/43|`knowledge-sources.ts`先核可信workspace；knowledge按workspace确切版本/指纹；delivery目录限定Task同空间、实际content/current actor/原hash与receipt，selectedMaterial再重核Task/交付/版本/材料/content/receipt。HTTP只读、严格query/JSON/duplicate keys；无latest/同名回落。|18项中HTTP拒重复/未知类型/跨空间、领域拒foreign actor/错父级/content/receipt，client拒伪数量/版本/指纹/body/hash；custom浏览器真实来源目录。metadata目录不做全文件IO，实际缺字节在选中读时明确报错，不将未选坏文件拖进读。|PASS|
|KS02；K04-9、KC33/34/45|`KnowledgeSourcesField/Picker`只prepare；单份空正文可预填，已有不覆盖、多选不拼；portal保父稿，Dialog隔离cancel；storage按窗口保基准/输入/sourceRefs/sourceNames/originals。|custom frozen→actual740/366选择、650/390预览/返回，三主题×3视口Tab循环/Esc后准确焦点；实际多选已有正文、关闭/重开/刷新来源仍在，选择期间0POST；永久浏览器晚到取消和存储失败0POST通过。稿失败不会派发正式确认。|PASS|
|KS03；K06-1/2、KC27/28/34/37–39/42|唯一`knowledge.confirm/root_operations`；先原键查回执，sources.read只所选IO在事务外，operation内baseline/source.verify/metadata资格重核，可信snapshot与正文/来源/原件原子入库；来源不可变关系。|独立18项探针断言db.isTransaction=false、未选坏无IO、预检后repair拒绝、source SQL故障无半份知识/operation；额外no-op/移除来源新版/旧版不变probe通过。可信actor/time/范围/hash/原receipt从Host领域生成，外部未知保null。|PASS|
|KS04；K04-4、K05-3/4/5、KC15/21/44|selectedMaterial精确单材料，不借好同级；合法接收后独立正文/历史source snapshot/原receipt不因原源当前失读消失；原源预览/原件下载另核当前资格。|领域删未选payload好来源仍可确认；选坏含好整体拒绝。永久真实浏览器先实际201+committed再失ACK/删source，原键恢复仅1POST；正文可读/原源缺失明确；custom503原源预览返回原稿不覆。|PASS|
|KS05；K04-2/3、KC03/10/14|严格UTF8 MD/TXT/已保存文本；snapshot保实际representation/full/excerpt/summary/original bytes及文本hash，PDF/Office无可靠正文不称解析全文；沿content原服务安全路径/25MiB，编辑200000字符。|独立领域PDF body=null/hash=null、摘要coverage原样、非法UTF8拒绝；client核body SHA256与25MiB；代码无外链抓取/任意路径/片段编辑器。原件与正文分列，新增reader范围提示准确。|PASS|
|KS06；K06-4、KC27/38/46|schema17→18仅追加知识来源不可变关系；旧metadata/hash/fingerprint/op/receipt及raw稿/pending不回填sources；备份全部文件可验证、DDL中断回滚。|18项迁移实际64旧表逐DDL/rows/files/旧知识回执全部保留，备份manifest原bytes/hash验证，DDL中断DB原bytes回滚；client旧raw稿byte-identical与别窗不删。独立旧17empty-sources no-op/旧fingerprint/operation再证；作者旧17真实服务恢复日志只作补充。|PASS|
|KS07；K06-7、KC29/31/37/39/40/45|严格Ref字段/类型/重复/空间；操作同键先原receipt/CAS/UNKNOWN原意图；源变化/失权/取消/存储失败保稿，不另造队列/账本、不改原冻结请求。|18项及5browser分别覆盖错Ref、事务内变化、原键先查且失源重放无IO、旧pending/多窗隔离；实际repair同bytes新content/receipt UI409完整原稿、无不存在新知识current读取，明确重选新operation后成功。lostACK/latecancel/storage失败实跑通过。|PASS|
|KS08；冻结04/AV01–08/工程独立复核|冻结和产品同视口层级、导航、默认范围、状态、主题/键盘；完整候选非作者；用户明确候选截图门禁/CI分证。|custom独立操作frozen04准确交付v1、空稿、preview/return和390，实际查看原PNG；真实产品built7f7与作者11张delivery实物证据可达、3张delivery图已实看。自己独立23图及永久5browser验证三主题×1440/1024/390、失败/保存/重开/焦点。完整68差异审查，无未处理代码问题。用户新候选确认与PR/mainCI未由本review执行。|复核子项PASS；出口余项待root|

## 实物对照和已知差异

已直接查看冻结picker1440/390、冻结preview1440及产品light1440 picker/preview、dark390 picker/preview、system1024 picker、503错误/正式source proof，并查看作者实际delivery picker/稿中source/original/正式source proof原PNG；不是仅核控件innerText或PNG存在。确认740px中心弹窗、16px圆角、header/body/footer分区、9px来源行圆角/多选、主次动作、可滚动正文、650px右侧只读reader/窄屏全宽与返回原稿层级。生产来源目录新增类型筛选/查找/分页/明确数量，只提供本切片两个真实支持领域；冻结混合Goal/Case模拟项按Issue56明确后续范围不造连接。真实来源更少时模态高度不同；生产有准确版/范围/实际接收与未知信息，背景保留原稿；不是冻结原件改写或用模拟业务数据补齐列表。这些差异与本包正式合同一致，未发现阻断差异。

## 职责/复用/限制及下一门禁

实际沿Delivery原选定材料/补件binding、I06F bytes/actor/路径/哈希，Knowledge唯一确认/JCS/root_operations/CAS、现成Dialog/Markdown/window草稿，新增部分是准确来源薄适配和知识自身不可变关系；无平行运行时、专业执行或管理推理编排。正常用户操作为表达知识、显式选择实际材料/必要确认，未增加先建Task/三仓/模型的普通前置。

本review不覆盖Mac、Firefox/WebKit、真实客户资料、模型/云/语义/三仓标准化、完整Case/Goal/REFS/比较/归档停用/影响/导出/KC机器包。故障注入与合成数据验证机制，不能证明真实业务内容质量或用户已验收。新确认截图不能沿用KBASE“确认”。请root把本完整矩阵和真实候选图向用户展示后取得7f7明确确认，再按实际head/PR/mainCI和最终静态差异复核推进；缺项仍保持未交付，不因本报告PASS提前结案。

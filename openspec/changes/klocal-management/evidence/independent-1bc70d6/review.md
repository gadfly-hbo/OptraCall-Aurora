# KLOCAL-M 冷上下文非作者复核（进行中）

独立复核者 /root/klocal_m_cold_review，没有参与本包任何实现。工程、测试、规格、冻结及作者证据全部只读；仅本目录写临时报告/清单。未操作 attachments、两Mac、上游仓库、SDK、模型、云或 GitHub 写入。正式工单58正文已经 GitHub fetch_issue 独立全文读取。父级授权依工程规范安排非作者，最新用户连续授权仅免第3/4步逐包候选等待，截图展示/非作者/Git/实际CI仍需要。

原候选 `4d0b2701802dbf492442bfdc9c45e770b70e724e`，基线 `39633eb536392ac15615564efc723bf18f433c8e`，132路径，完整文件SHA-256见 candidate-hashes.json。首次工作树仅未跟踪 attachments。后续作者在同工作树修正 reader/tests WIP；旧候选判断以 git show/diff 固定SHA为准，不将修正混入旧身份。

## 原候选发现（FAIL，等待修复候选重验）

1. P2 /src/client/knowledge-reader.tsx:39：“复制准确正文”直接使用已经载入的 data.version.snapshot.body 调剪贴板，不重新请求准确版并核当前资格。新增“复制准确快照”有 api.version + fingerprint + abort 守卫，但旧按钮仍能绕过。当打开后来源资格/Host可用性改变，它仍复制旧缓存且提示“当前可读”，违反KM06。作者已接受，拟去除重复旧入口。
2. P2 /src/client/knowledge-reader.tsx:53：管理说明/事件仅输出“当时所看准确版 v{e.version}”，该面板没有 onVersion/open，无法从事件直接回链当时准确上下文，违反KM04正式回链要求。内容版本组有按钮不能代替相应事件回链。作者已接受，拟补直接准确版按钮。

## 从正式输入独立导出的矩阵

| 条目 | 预期与生产映射 | 当前独立结论 |
|---|---|---|
| KM01 | 知识领域唯一管理command，actor/time可信，追加不可变事件，不造正文版，归档/停用/云权分别处理。knowledge-management.ts/schema及root composition。 | 源码符合；独立运行待执行。 |
| KM02 | root_operations原键优先、共享revision CAS，未知隔离，稿/冻结请求空间对象窗口绑定，存储失败零POST，取消/迟到不乱序覆盖。management/form/storage/recovery及原root operation。 | 源码链与定向测试设计已核；独立运行待执行。 |
| KM03 | 默认未归档，同源准确计数/分页/排序/组合偏好，历史命中准确原版，失败不假零。knowledge-query/preferences/page/history-search。 | 源码总体符合；tag/owner defaultValue随偏好/清除切换的显示待浏览器核。 |
| KM04 | 两准确版独立读取，正式字段/正文双列、窄屏堆叠、失败不换版；版本及管理历史分页和准确回链。tools/reader/css。 | 原候选事件回链FAIL；其余源码符合，独立冻结/产品浏览器待执行。 |
| KM05 | 当前已实现准确知识来源关系，精确fingerprint/空间过滤，真实计数/原版标题、未知跨域范围，不改原消费者。management.references及references reader。 | 源码符合；独立运行待执行。 |
| KM06 | 复制/MD导出重新核资格/指纹，保准确身份及原正文/来源范围，无原件/依赖bytes、无发布ACK。snapshot/tools。 | 原候选旧复制旁路FAIL；新动作源码符合；独立实跑待执行。 |
| KM07 | 真实旧18/65表输入、所有旧DDL/行/bytes/hash/回执，先备份，加法19，DDL中断回滚，旧服务拒新版，隔离恢复不覆盖新增工作。 | 独立校验原18 SQL hash/65表/FK0/3件原件bytes及55份证据hash通过；升级/故障/旧Host复开运行待执行。 |
| KM08 | HTTP/client严格输入、返回绑定、GET无正式写，原子/CAS/取消/UNKNOWN/错误路径。 | 领域/HTTP/client校验与测试设计已核；独立运行待执行。 |
| KM09 | 冻结04和原K05–07/KC48独立推预期，650抽屉/560弹窗/390宽366、三主题与Tab/Esc焦点、真实产品图完整矩阵、后续Git/CI分证。 | 已读正式来源/冻结原码并实看冻结比较/说明原图；独立浏览器及明确产品运行身份待执行。 |

## 职责及复用专项

实际代码复用唯一 root_operations/短事务、knowledge asset revision、不可变版本/准确来源/原件服务、本地稿与pending命名空间、native Dialog/portal与Markdown叶。管理状态由唯一事件表派生，没有第二搜索事实Store、调度队列、业务JSON账本、Pi Runtime或语义引擎。Host负责当前空间/actor/事务/取消/原件；无新增模型/网络调用、专业执行、来源转授权或强迫用户填写机器身份。源码专项暂未发现越界；运行证据待补，不能凭文案或作者PASS宣称完成。

## 已独立执行

- git rev-parse身份、完整132路径范围、diff --check（exit0）。
- Python只读 git blobs，对全部132文件生成SHA，核证据manifest的55份全部匹配。
- Python SQLite内存执行固定原18 SQL：SHA `1736242926c5820e323201aa8c98bd1ef41110d288ea6f408ac3072271bf4cff`，schema18、65旧表、FK0、无管理新表，3件payload实际长度/hash匹配stored_contents。
- 实际查看冻结03比较与05说明PNG。此项不是独立浏览器实读，更不是产品截图通过。
- 一次shell进入时 /etc/profile fork资源重试（会话41793后来exit0），保留环境事实；改login:false，未清理PID1或他人进程。

作者自测294核心/全站浏览器等为作者证据，未冒称本人执行。目前按父级通知等作者单Chromium退出后才独立启浏览器或core；全部运行未覆盖均保持NOT_RUN。本包不是完整KLOCAL/第3步/第4步/0.1或用户产品验收。

## 后续已知证据（仍待固定修正候选）

作者通知：原4d0实际headCI Node25 job149832381076检出NUL前缀管理说明读取被SQLite TEXT绑定截断，Node26本地未出现；属于产品兼容FAIL，不能改作准备错误。作者保原head-4d0-node25-fail.log并拟在新management/event/current-state和目录退休原因投影CAST为BLOB后显式UTF-8解码，不改存储字节或schema。独立已读WIP调用链，修复范围限受影响新投影，最终须真实双NodeCI验证。

作者另通知：旧built4d0全站仍在运行时更改了尚未加载的M测试文件，因此该次不具有“完整4d0输入候选PASS”身份；保原log，后续完整固定新候选CI及受影响M/Knowledge独立验证必须重做。独立不会将混合输入结果登记为固定旧候选全量PASS。

## 1c65596 完整候选复核（本轮结论：仍有一项P2）

新完整候选 `1c65596de4a859b1ea2aede7d49aab3a58ee5fc7` 对同main基线为138路径，61份evidence manifest全部hash匹配；完整blob SHA见 candidate-hashes-1c65596.json。工作树仅未跟踪attachments；diff --check exit0。独立核6个产品/测试修正调用链和原FAIL证据归档，没有改变冻结/SDK/锁/CI。

旧两P2已独立实际关闭：管理事件“查看管理上下文 v1”直接准确回链，未改latest；移除“复制准确正文”旁路，剩余复制准确快照在已显示v1后再次GET遇403不复制替代内容、提示当前无资格。tag/owner真实清筛/显式查询恢复控件与范围一致。管理取消后Esc正确恢复原按钮focus；三主题及三个视口重复验证通过。

新增P2 /src/client/knowledge-management-form.tsx:43：普通本窗口未提交管理稿缺可丢弃入口。独立从K07-6“未提交稿可丢弃”推导适用本包新增管理普通稿；已在真实built创建说明、取消、返回目录，保存列表只有“继续管理稿”，丢弃控件为0，截图 product-management-draft-no-discard-1c65596.png。永久普通稿会重新占用该窗口/知识/动作slot，用户无法表达丢弃。应仅丢安全普通稿，保未知原请求和他窗原稿；现非own继续生成随机window slot的副本，修复也需保证本窗口新副本有可识别归属、不覆盖已有稿，不应让复制后取消的稿仍永远不可丢弃。父级已接受修正，等待新候选。

### 本人独立实际执行结果

- Node26.14.0，GOMAXPROCS=2 / UV_THREADPOOL_SIZE=1 / NODE_OPTIONS=--v8-pool-size=1，subreaper，test-concurrency=1，7个server/client管理测试文件20/20，0fail/cancel/skip，exit0，domain-client-1c65596.log。涵盖65表DDL/行/原件/回执备份、18→19迁移和中断字节回滚、事件不可变、CAS/幂等/失ACK/UNKNOWN/SQL原子、HTTP拒非法输入/响应绑定及本地稿保全。
- 本人自编 browser-review.mjs 真实Chromium独立操作冻结04：知识a01准确版→比较2/3→历史→准确v3→说明，1440与390。保存冻结比较/说明3张原PNG，并实际查看冻结说明与实际同视口说明，记录字段上下文多出的真实CAS/所看准确版说明是生产事实增量，650抽屉/560弹窗/366窄屏、header/body/footer/双列和窄屏堆叠一致。
- 自编脚本实际产品health/build身份均1c65596/schema19（runtime.json），build dirty仅原未跟踪attachments，实际Host/client摘要保留。合成数据只经真实HTTP，Host随机端口，未注入CSS/DOM/Store；独立准确v1实际MD下载保完整CRLF原正文、准确id/版/来源/范围、不含v2替代正文；原导出 exported.md。
- 自编脚本三主题×1440/1024/390说明与比较、10次Tab焦点约束、Esc原按钮焦点、清筛恢复、403复制拒绝、事件回链全部PASS，无pageerror；18张产品图+3张冻结图。实际查看 product-note-light-1440/frozen-note-1440、product-note-dark-390/product-compare-dark-390及普通稿缺丢弃复现原图。
- 再独立实际执行固定候选M浏览器7/7，0fail/cancel/skip，exit0，browser-suite-1c65596.log。实际失ACK保原键全局恢复、存储失败零POST（故障测试限定Storage方法拦截；未拿该状态生成截图）、历史准确关键词/坏偏好、并发CAS/另一窗原稿字节、三主题/视口/Tab/Esc、单边403比较保可读v1/原v2选择、已提交迟到响应与显式/mail导航不互相覆盖均通过。该7项是本人运行，不是复制作者PASS。
- 普通own稿缺丢弃真实独立复现，脚本 draft-discard-repro.mjs/log/txt与原截图保留。全部浏览器/自有Host已正常close，数据留隔离host-data，未处理PID1/其他进程。

本人未执行全294核心或全172浏览器；作者25项与实际CI另属其证据。Node25原NUL兼容失败须新真实CI日志确认；本地Node26不能替代。1c范围内除上述普通稿P2，独立源码/真实运行未发现其他待修问题。KM01/03/04/05/06/07/08/09受验本地范围通过；KM02普通稿可丢弃仍FAIL，当前不能给完整候选PASS或开PR门禁完成结论。

### KM07 独立旧Host与备份补验

准确旧main39633eb536392ac15615564efc723bf18f433c8e的src/package经git archive只解至本隔离目录 old18-source，未安装/修改SDK依赖。用实际旧 openWorkspaceStore 拒绝已升级schema19，拒绝前后19数据库字节hash相同；升级前备份由实际旧18服务重开，原知识v1/v2与准确来源版、原operation/验收回执及相同confirm原键回执逐值匹配；隔离旧备份重开未覆盖升级DB。old-host-backup-second.log exit0，结果 old-host-backup.json。

首独立脚本安装SQL dump遗漏先PRAGMA foreign_keys=OFF，遇按dump表顺序插入时root_operations尚未创建而失败。是复核脚本准备错误，不是产品RED；首script old-host-backup-first.mjs、原失败old-host-backup.log和old-host-probe半成品保留。第二轮新隔离old-host-probe-v2先禁FK后执行，未删除/改写原失败。

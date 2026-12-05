# 工程骨架完整候选非作者独立复核

2026-12-05。**初轮结论：FAIL／CHANGES REQUIRED，不能 CLOSED PASS；PR／合并须暂停。** 独立确认无可见产品UI影响，适用截图门禁为有依据不适用；这不消除下列存储及检查阻塞。

## 固定范围与独立性

- 候选：`cc1fd8587758ec048b198973bce009a64b58a2a5`，tree `772cb014a6cd38fbc5d59989165cb4878ec66ad3`；基线 `40227516d7a7b09e794f3acaf7394b53518ecb96`。
- 全候选manifest：`/workspace/aurora-skeleton-evidence/candidate.json`。1090个跟踪文件路径、blob与SHA256逐个核对，源repo及原字节archive副本均匹配；源repo初轮核对时无staged/unstaged/untracked。完整49文件增量由主复核者及两个独立子检查员覆盖，不以作者自报PASS替代。
- 受保护reference、provenance、批准确认记录、品牌视觉增量、产品与来源索引均未修改。新骨架未改写冻结v13/已批准Spec或旧仓。
- 主复核者 `/root/aurora_skeleton_independent`，子检查员 `security_storage`、`toolchain_ci`；全部独立于作者 `/root`、`aurora_skeleton_architecture`、`aurora_skeleton_ui_scope`。先读取根AGENTS、完整工程规范、本轮spec/tasks/result、engineering-foundation和cloud-environment-setup，由验收导出预期。
- 主repo源码、测试、规格及Git只读；安装/构建仅在原字节git archive副本 `/workspace/aurora-skeleton-independent-checkout`，合成探针及数据仅在review-work，报告仅在review。未push、开PR、合并或访问设备/凭据/模型。

## 必须修复

| 发现 | 等级／验收 | 原因、复现与影响 |
| --- | --- | --- |
| F-S01 外来库热journal被恢复后才拒绝 | P1／SK02 | `storage.ts`默认可写打开既有库，读PRAGMA识别前SQLite会恢复hot rollback journal。合成外来库经中断事务留下journal，候选虽报Unsupported schema，DB SHA256已由63455479…变为0f705e73…且journal被删除，破坏“拒绝并保全”。Node25及Node26/archive均复现。 |
| F-S02 祖先symlink绕过末级检查 | P2／SK02 | 只lstat数据目录末级，不检查祖先；传`ancestor-link/aurora`时在链接目标创建DB和四个目录。与符号链接保全拒绝承诺不符。修复须兼顾macOS系统真实路径语义。 |
| F-T01 server绝对路径导入绕过层边界 | P2／SK06 | checker只对`.`开头的路径应用source-root/layer限制；server导入src外绝对路径返回空问题列表，真实TypeScript7退出0。当前生产源无该导入，但本轮交付的已知边界控制可被直接绕过。应拒绝或归一化核对绝对/file URL路径并保留受控反例。 |

完整原因、源码位置、命令及保全现场见 [security-storage.md](security-storage.md) 和 [toolchain-ci.md](toolchain-ci.md)。热journal原始完整合成fixture在`review-work/security/hot-fixture-original/`，不要原位打开；测试应复制后操作。所有初始失败及复核探针预期纠正均保留。

## 逐项验收矩阵

| 条目 | 从规格导出的预期 | 实际入口与证据 | 初轮结论 |
| --- | --- | --- | --- |
| SK01 工具链 | Node最低25，首选官方26.14 LTS；精确锁，统一运行/检查 | 两版本完整check、Node26 cold/warm setup均exit0；官方Node索引、包/锁/实际安装及精确esbuild脚本许可核对 | PASS |
| SK02 本地存储 | 单SQLite只含schema/application身份与稳定workspace，无业务seed；失败现场保全 | 原测试普通损坏/外来/高版/元数据/末级symlink通过；独立hot journal与祖先symlink反例失败 | FAIL：F-S01、F-S02 |
| SK03 本地服务 | 127.0.0.1；严格Host/Origin/方法；只读JSON、错误脱敏、取消及关闭 | 真实HTTP/CLI/信号/重开及额外原始重复Host/Origin、absolute target、HEAD、缺Host探针通过，无任意CORS或文件API | PASS |
| SK04 前端接缝 | 显式React context/bootstrap、typed只读API，安全错误/合同/Abort；无产品UI冒称 | 客户端12项、真实HTTP及独立无markup/无自动请求、JSON routes、解析中Abort探针exit0 | PASS（浏览器/v13/I07未实现） |
| SK05 职责接缝 | 域写权施工说明；Pi1.4/Sem0.7只保留目标且未接线；无平行Runtime/专业执行 | 实际源仅Host/SQLite/DTO/client，健康返回not_connected/not_configured，包未安装两组件，无旧库或专业业务链 | PASS（施工边界，非业务完成） |
| SK06 工程检查 | 适用TDD、完整check/产物smoke/高危审计、有效边界反例；CI不调用模型/设备 | 两版本32/32、构建smoke、audit0；原始行为RED与工具失败分列；额外绝对路径反例揭示guard缺口 | FAIL：F-T01；实际远端CI另核 |
| SK07 云环境准备 | 可复用setup/清单，工具不支持创建保存环境时明确用户手动创建 | cold/warm setup实际完成；清单明确本轮入仓后用户创建/保存新Aurora环境，不冒称已代建；未改旧环境 | PASS（创建仍待用户执行） |
| SK08 交付 | 完整非作者复核、UI适用性、实际CI/PR/合并/main读回 | 本轮完整复核及无UI影响核定已完成；发现待修复，PR/head/main CI及合并由PM后续真实核验 | NOT_CLOSED |

## UI门禁独立核定

**当前固定候选没有可见产品UI影响，截图确认门禁有依据不适用。** 这不是按client目录或“后端”名称推断：逐读全部client/shared/build/HTTP源，只有provider与显式bootstrap，未创建DOM节点、HTML入口、导航、主题、页面或诊断面板；构建输出是供未来React入口组合的导出模块，服务器只路由两项JSON读接口。独立实跑React服务端渲染输出空串且零网络请求；`/`、`/index.html`、`/client/index.js`、`/dist/client/index.js`及`/api/tasks`实际全部404 JSON，未形成可供用户操作的页面。证据见client-ui-probes.json/txt。

该核定不表示实际浏览器操作、冻结v13布局/交互、蓝色视觉增量、I07或产品验收通过；本轮无需启动无关旧产品或浏览器。后续增加可见UI仍执行原规则。

## 实际检查、结果与限制

主复核者独立执行：

1. `bash scripts/codex-setup.sh`（冷环境，先确认无node_modules及私有Node）exit0；32/32、类型/边界/构建/隔离CLI smoke均通过。日志setup-cold-independent.txt。
2. `PATH=/workspace/.aurora-tools/node-v25.9.0-linux-x64/bin:$PATH npm run check` exit0；32/32、构建/隔离smoke通过。日志node25-check-independent.txt。
3. 再次`bash scripts/codex-setup.sh`（warm）exit0，完整检查通过。日志setup-warm-independent.txt。
4. `bash scripts/run-with-node.sh npm audit --audit-level=high` exit0，found 0 vulnerabilities。日志npm-audit-independent.txt。
5. Node26独立client/UI探针exit0，所有读路径无DB hash或业务资源变化，JSON解析期间取消仍为脱敏ABORTED。
6. `git diff --check <base> <candidate>` exit0；49增量全部UTF-8，70个本地Markdown引用无缺失。完整树身份见identity-initial.json。
7. 两子检查员额外安全/边界反例及必要原测试实际执行，详见各自报告；发现探针exit0表示成功观测缺陷，不代表产品通过。

本报告未核定远端CI、Issue/PR/合并/main最终状态；这些不是从CI文件或本地check推导的。macOS仅配置分支单测，未实际采用；无模型、Pi/Semantica、云、市场、设备、业务CRUD、KC导入或正式UI实跑。静态检查不能证明任意执行隔离；额外schema view接受目前仅列观察，未来写能力须重核。

修复后请固定新完整候选与manifest，保留本初轮FAIL；对存储路径/恢复和导入guard做受影响复核及相称全套检查后再关闭。后续若仅补交付元数据，须单列原受验候选与最终交付候选映射并做有限差异核定。

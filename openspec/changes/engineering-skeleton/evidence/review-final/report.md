# 完整候选受影响独立复核：CLOSED PASS

2026-12-05。**固定v2完整候选的独立工程复核 CLOSED PASS，初轮3项发现均已关闭，无新增未关闭发现。** 本结论允许PM继续适用PR/CI交付；远端head/main CI、合并及工程结案须由真实结果另核，不由本报告推导完成。

候选 `eeea22d16ea4397dd5b28ba8784b33d866cdea2c`，tree `27f747050413e1917c31b735f9f49dc008f2e3d7`；基线main `40227516d7a7b09e794f3acaf7394b53518ecb96`；初轮受验候选 `cc1fd8587758ec048b198973bce009a64b58a2a5`、tree `772cb014a6cd38fbc5d59989165cb4878ec66ad3`。初轮FAIL继续有效描述旧候选，未追改为PASS。

## 完整身份、范围与历史保全

主复核者及两位子检查员持续独立于全部作者，按原工程规范、本轮SK01–SK08及初轮真实失败导出修复预期。主repo/Git只读；从原字节archive `/workspace/aurora-skeleton-independent-checkout-v2` 安装、构建、执行；探针仅写review-work，报告仅写review-followup，未push/PR/合并。

新manifest `candidate-v2.json`的**1105个文件**逐项核对完整路径、Git blob、SHA256，源repo与archive全部匹配；最终执行后再核无hash差异，HEAD/tree正确，工作树干净，详见identity-v2.json、identity-final.json。v1→v2全部23项差异已审：仅storage及其3项回归、边界guard及其1项回归、对应工程说明/任务/结果、新RED/check日志与初轮报告归档。client/shared、HTTP/CLI、构建、setup/wrapper、依赖/锁、Node pin、CI和适用Spec字节未变，保护的reference/provenance/批准资料/v13仍无改动。

原11份独立报告及日志已逐字节比较与repo内`evidence/review-initial/`一致，初轮FAIL、具体复现和范围均保留。新增4回归的RED是可运行行为断言失败，非缺模块/解析失败；新结果明确区分初轮32与修复后36，不把旧绿跑当最终验收。见delta-and-preservation.json及toolchain-ci.md。

## 初轮发现关闭依据

| 发现 | 独立验证与结果 | 结论 |
| --- | --- | --- |
| F-S01 hot journal校验前自动恢复 | 在任何SQLite打开前拒绝-journal/-wal/-shm，包括孤立侧文件；既有库只读打开。分别在Node25/26把初轮原始完整hot fixture复制到新目录后执行，DB8220672字节/hash63455479…、journal8533520字节/hash9516995f…及完整文件集前后全部不变；原fixture也不变。新回归通过Node子进程真实SIGKILL构造hot journal。 | CLOSED PASS |
| F-S02 祖先symlink重定向写入 | 创建前逐组件检查全部现有祖先；两版Node独立验证多级新路径遇祖先symlink立即拒绝，目标原文件hash/目录集不变。macOS仅真实系统/tmp或/var且readlink目标精确匹配/private对应路径时规范化，随后照常全祖先检查。Linux没有假模拟成Mac实际采用。 | CLOSED PASS；真实Mac仍NOT_RUN |
| F-T01 server绝对路径逃逸 | guard先拒绝绝对路径与非node:URL；旧绝对import从空问题列表改为明确拒绝。4/4永久边界测试及11项独立probe exit0；file/data拒绝，Node builtin/裸包/同层/shared import type/React正常控制仍过，旧禁止控制仍拒绝。 | CLOSED PASS |

具体命令、原始输出、hash和复现脚本分别见[storage报告](security-storage.md)、[toolchain报告](toolchain-ci.md)及review-work/security-followup、review-work/toolchain-followup。未删除断言、扩大白名单或修改官方包来换取通过。

## SK逐项矩阵

| 验收 | v2证据与范围 | 核定 |
| --- | --- | --- |
| SK01 | 精确依赖/锁及官方Node不变；v2独立cold setup采用Node26.14.0并完整check；Node25.9.0完整check。包装器26.14.0，默认Node仍24.22.1。 | PASS |
| SK02 | 单SQLite/schema/application与一个稳定workspace；新建/重开无业务seed、旧库读取或元数据重造；原失败保全路径及新增hot journal/侧文件/祖先链接真实反例均通过。 | PASS |
| SK03 | HTTP/CLI源未变，存储修复接入真实HTTP后36项完整检查与产物CLI smoke通过，loopback/Host/Origin/方法/脱敏/取消/关闭覆盖保持。 | PASS |
| SK04 | client/shared源未变；12客户端项与新候选独立React/HTTP/解析期间Abort探针通过；无DOM挂载、页面或自动请求。 | PASS；未声称浏览器/v13/I07 |
| SK05 | 只实现Host/bootstrap/DTO/client；Pi1.4.0与Semantica0.7.0仍为未接线目标，健康状态not_connected，云/外部执行not_configured；无平行Runtime、专业执行或业务写链。 | PASS（骨架职责范围） |
| SK06 | 新4项真实RED保留；Node26 cold setup与Node25完整36/36、typecheck、边界、build及实际编译CLI/HTTP/SIGTERM/重开smoke均exit0；audit0。边界逃逸已关闭；CI内容未变且无模型/云/设备调用。 | PASS（本地及配置；实际远端run另核） |
| SK07 | setup实际cold运行成功；云清单未变，明确工具不支持创建/发布保存新环境，由用户在骨架入仓后手动创建一次。无代建或旧环境改写冒称。 | PASS（准备完成；创建待用户） |
| SK08 | 完整候选身份、独立复核、三发现关闭、历史FAIL保全及UI不适用核定完成。 | 独立门禁PASS；PR/head CI/合并/main CI/结案仍待PM实际交付 |

## UI不适用核定继续有效

**v2仍无可见产品UI影响，PR前截图确认门禁有依据不适用。** UI相关client/shared/build/HTTP代码字节未变，storage/guard修复没有新增页面。再次从v2 archive独立执行：React bootstrap SSR输出空串且零请求；真实`/`、`/index.html`、`/client/index.js`、`/dist/client/index.js`、`/api/tasks`均404 JSON；真实typed只读API不改变DB/file集，JSON解析期间Abort仍返回脱敏ABORTED。见client-ui-probes.json/txt。

此核定不表示浏览器操作、v13/品牌视觉、I07或用户产品验收通过；没有以Node HTTP/SSR冒充浏览器，也未启动无关旧产品。后续加入可见UI须执行原门禁。

## 主复核者实际执行与局限

- v2 cold `bash scripts/codex-setup.sh`：exit0，36/36、typecheck/边界/build/实际产物smoke通过；执行前确认无node_modules及私有Node。日志setup-cold-independent.txt。
- v2 `PATH=/workspace/.aurora-tools/node-v25.9.0-linux-x64/bin:$PATH npm run check`：exit0，36/36、build/smoke通过。日志node25-check-independent.txt。
- v2 `bash scripts/run-with-node.sh npm audit --audit-level=high`：exit0，found 0 vulnerabilities。日志npm-audit-independent.txt。
- v2独立UI/client探针：exit0；源/archive全部1105文件初始和最终身份核对exit0。
- `git diff --check cc1fd858… eeea22d…`：exit0；23增量均UTF-8，新改说明的4个本地Markdown引用无缺失。归档初轮报告的相对/外部原路径保持历史原字节，未为改链接重写原报告。

子检查员两版后端20/20、保全探针与边界4/4及11控制probe另有实际结果，不以主复核者或作者PASS替代。

没有未关闭的本候选阻塞。真实macOS采用、云环境创建、Pi/Semantica/真实模型/云/设备、业务CRUD/KC导入、浏览器/v13/I07及最终用户产品验收仍未实施或未现场验证。未把路径检查当并发攻击沙箱；初轮额外view可接受的观察未影响当前只读切片，未来写能力须重核schema/触发器。远端CI及Git交付请按明确候选实证核验。若后续只追加交付元数据，须保留本受验SHA与最终交付SHA映射，再做有限差异复核。

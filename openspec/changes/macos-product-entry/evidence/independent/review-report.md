# macOS 产品入口完整候选独立复核

## 身份与结论范围

复核者 `/root/macos_product_entry_independent_review`，独立聚焦上下文，未参与任一实现/规格/测试作者工作。2026-12-05 UTC；云Linux，项目Node26.14.0。只读源、测试、规格、证据及既有dist；全部自写报告、定向probe、测试临时目录和截图限本报告目录。未访问两Mac、真实模型、凭据、业务数据；未改SDK、依赖、dist或仓库；未创建PR或发送GitHub评论。

首轮固定完整候选 `7b32697273e6d6de06d1888e13a2323174401904`，相对 main `bb8d42ad64dffe2f1bafffed67707823eb1dde00`，31个文件，清单/摘要见 candidate-7b-files.json；工作树clean。该候选相对原MUI01字面要求 **FAIL一项：真实旧launcher首次update终端回执不含URL**。其它受核实现范围PASS；不得把原7b追写为原规格全通过。实施方已收到该发现，拟准确澄清新版回执与旧首轮host.log的输出边界，待固定新候选复验。

## 先验基准

先读 AGENTS、工程流程、工单15正文及唯一最新评论7440581374、macos-product-entry spec/tasks/result，独立导出 expected.md，再详细审实现、真实调用及作者输出。并读工程底座/骨架Spec、产品/品牌、开发计划/参考索引、品牌增量、初始化设备、继承规则与I02-B实际结果/截图元数据。验收不从作者测试数导出。

## MUI逐项矩阵（原7b/原Spec）

| 条目 | 独立预期与实际路径 | 证据与差异 | 结论 |
| --- | --- | --- | --- |
| MUI01 | 新worker等待真实runLocalHost完成，helper核准确commit health和/cases HTML；新版health回执带固定实际URL | targeted-tests、native-path；实际端口单参数open通过。旧first-update stdout只有preflight/stopped/running且无url；URL在唯一product_page host.log | **FAIL：旧首轮终端URL字面缺口**；其余PASS |
| MUI02 | 首次打开归新版instance，旧update内存的start加载新磁盘worker；重复start只沿健康既有PID | 真实旧源本地Git受核更新、workspace/commit/HTTP/唯一事件通过；probe把目标worker换旧原件时0≠1为确定性RED | PASS |
| MUI03 | URL只接受整数1–65535和127.0.0.1/cases；execFile系统绝对路径，无shell，5秒；两HTTP请求各2秒且redirect:error | helper正反测试；原launcher身份/ps/token/源码/锁/CI/快进保护diff未放宽；native-path实录单参数。未增加其他URL、模型或业务权限 | PASS |
| MUI04 | stop及失败分支不接打开路径；native失败回manual原因/URL，不关Host、不回滚/重放 | 真实command锁/陌生PID/占用端口/locale/CI预检/安装失败/超时保全；模拟darwin真实重复启动native ETIMEDOUT返回running+manual且PID/health保留。新实例浏览器结果写host.log，成功只叫requested | PASS受控范围；原生Mac未验 |
| MUI05 | 新worker自动一次；显式重开再请求，配置后来改端口仍取receipt实际端口；Linux只manual | command7项及额外native-path一次/重复、异端口断言；打开仅GET，无Case或业务写 | PASS |
| MUI06 | 保留因果RED/非产品失败；完整检查与生产路径；独立完整差异/四原则/UI沿用；CI和设备另记 | 作者WIP完整check86；独立types/boundaries/86核心及实际生产包浏览器定向1通过；固定作者build/smoke/全21浏览器日志及实际候选CI待最终映射。原7b规格差异待处理 | 部分已验；交付阶段待执行，不假全完成 |

## 实跑命令与结果

以下命令均从仓库执行，TMPDIR设为本目录/tmp；测试中构建仅发生于其隔离临时repo，不动本仓dist。

- `bash scripts/run-with-node.sh node --test tests/engineering/macos-product-entry.test.mjs tests/engineering/macos-launcher.test.mjs`：7/7 PASS，targeted-tests.txt。
- `bash scripts/run-with-node.sh bash -c 'npm run typecheck && npm run check:boundaries && npm test'`：类型、边界、86/86 PASS，core-checks.txt。
- 独立复制原test到 old-update-stdout.test.mjs，唯导入/源路径改绝对及打印update stdout；`node --test --test-name-pattern='first update' ...`：原首次更新功能1/1 PASS，原stdout确无url，old-update-stdout.txt；此PASS不关闭MUI01差异。
- native-path.test.mjs在隔离command/worker预载中显式模拟process.platform=darwin并拦截/usr/bin/open，另提供隔离darwin Node symlink；断言首次仅一请求、重开第二请求、native ETIMEDOUT不影响running/PID/实际URL：1/1 PASS，native-path.txt。只是受控调用，绝非Mac原生/Finder采用。
- `AURORA_BROWSER_BUNDLED=1 AURORA_SCREENSHOT_DIR=<本目录>/product-browser bash scripts/run-with-node.sh node --test --test-name-pattern='browser: real C/P save' tests/browser/case-project.test.mjs`：1/1 PASS，实际Host生产包+Chromium操作C/P创建/保存/重开/关闭恢复/亮暗/1024和390窄屏/键盘；product-browser.txt、11组PNG/JSON。11份元数据均核7b dirty=false及health=7b、PNG hash，browser-identities.json；已亲自查看empty-cases-1440和project-390-dark图。
- `git diff --check bb8 7b`：exit2，仅10行原始失败日志的空白缩进，diff-check.txt。原始输出保全不按格式修写，无产品/规格/代码格式错误。

## 因果与原始失败审计

evidence/manifest.json所列13原件bytes/SHA256全部重算一致（source-manifest-check.json）。helper不存在ERR_MODULE_NOT_FOUND仅导入RED，**不算产品因果RED**；入口缺URL实跑RED和最终旧worker 0≠1是目标错误证据。first-update早期green/red标签中的setup组生命周期保护拒绝、node_modules重复symlink EEXIST均是夹具失败，result准确保留；不能由它们声称产品修复或真实setup采用通过。

两份macos-api fixtures逐字节等于bb8原生产脚本：launcher SHA256 `6b726e2618712d59746b7e536f068578e9241b167bc324eeba1bad73ecf15afe`，instance `e35948a37a609666c46217abe4ccb73738d6c5daeb1123e06effc8cdb2049d11`。它们来自本Aurora基线，不是旧OptraCall业务兼容。已独立diff old-worker-probe（probe-vs-current.diff）：除绝对源路径外仅把publisher目标instance替换为该精确旧原件；旧launcher及实际Git快进/HTTP/workspace不变。合成CI、Git本地传输、预构建复制setup和native stub范围均明确，不能证明真实托管CI、锁安装或Mac采用。

## UI与四原则核定

7b相对bb8，及相对已批准产品 `bc6e7d0d285700eee715e5f0bce896245d806854` 的src/冻结reference/品牌增量/依赖/产品构建输入零差异。实际dist commit7b、dirty=false、Host SHA256 `8eebc7d7cb153f8bb82c87123a0efbab13c26ef2bb5e1af2ac4ade7730fad60f`；app.js `a7f05cd2564eb033cb6d10dc93baf4f70ce774fd2e942dfe31cef5de5cb28c66`、app.css `27196f94b34fb01ae34e62e66d77a3cadbf39f9a2a36b2703a0c879d5992f5de`、index.html `61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01`与批准bc6真实截图元数据全等。contracts-assets-check.json包含实核结果。

据真实差异/字节与定向生产浏览器，I02-B已批准页面/布局/主题/数据接线/原图和用户视觉确认可沿用，本任务无需新页面设计或重新视觉确认；这是实际影响核定，并非按scripts目录豁免。新增浏览器打开/终端回执行为仍另验，Mac系统浏览器窗口和Finder效果为NOT_RUN。若后续改src/产物/输入，此沿用结论须重核。

Host治理只管本实例就绪和系统浏览器交接；无Agent业务推理编排、Pi/会话/插件接缝变化或重复Runtime，无SDK/依赖改写。自动打开减少第二次点击，保留手动URL；不修改默认浏览器、全局locale/TZ或设备配置，不创建Case。首次/重复责任各一处，不引入legacy开关或额外用户身份输入。四原则受影响范围PASS。

## I02-B同源交付记录

已回读GitHub PR14确实merged，时间2026-12-05T15:35:49Z，main bb8/head `912e84068ad0e8a78cb3948909896e6278d5236d`；已读工单11最终评论7440633530，main CI47537121736的实际head_sha=bb8、push、main、ci.yml、completed/success，仓内CI原件两Node job成功。结案记录与这些事实一致，旧FAIL及待执行文字以历史身份保留。

coverage JSON逐字段差异仅状态/证据和I02C添加I02B依赖，未改条目身份、要求原文/计数/范围。7要求行delivered：C11-2/C12-2/C12-3/C13-1/C13-2/DM05/BE03；5行partial：C11-1/C12-1/DM01/DM04/R13；C11-3/Task准备、外部准确refs、完整P08/I02C及其它0.1.0未冒称完成。Markdown与JSON状态投影一致。BE03保留的source_access历史标签implementation_not_yet_checked_for_this_slice不能当新复核结论，实际交付以最终证据为准。I02-B本次记录同步有工单15明确归属，不改变冻结合同或设备采用。

## 限制与后续

真实macOS /usr/bin/open/Finder/用户浏览器实见、两台Mac最终main采用均NOT_RUN且禁止Agent代办。真实候选CI/PR/head/main交付按后续事实回填，不从本地合成成功推导。原7b发现保留，规格澄清及测试补强后须固定新完整候选/证据并复验；本报告此刻不批准开PR或声称工程完成。

# 73a 完整候选复验结论

**PASS：完整候选 `73a290bb59597b182211d9f2241de27a2740a46b` 对准确澄清后的MUI01–06及已到阶段工程要求，无遗留可操作发现。** 相对main `bb8d42ad64dffe2f1bafffed67707823eb1dde00` 共36文件；受验实际产品为 `7b32697273e6d6de06d1888e13a2323174401904`。最终PR/head/main CI及用户Mac/Finder采用仍未在本复核内发生，不能称最终工程交付或Mac通过。

复核者/root/macos_product_entry_independent_review独立于全部作者，源/规格/测试/证据只读；全部输出位于本目录，未改仓库、dist、依赖或SDK，未访问两Mac。原7b初轮报告review-report.md保持原字节，SHA256 `05c3ee35026ed89f38d93102c42d4915585e6d687f78bbdf57c0faf985770dc8`。该报告及原old-update-stdout.txt仍明确记录7b相对旧MUI01“全部终端同时URL”字面FAIL。

## 新规格与差异处理

重新读取工单15正文和评论7440914560，核同源spec/result/tasks。新MUI01只承诺新版launcher终端URL；MUI02准确说明旧首轮内存保原running/port输出，新worker自动打开并在host.log给实际URL/结果。用户核心目标是command自动打开本机前端；未要求改旧终端JSON格式。本次是工程输出边界澄清，不追认原7b通过，也不声称用户另批新格式；自动打开、安全、数据和失败保全要求均保留。没有增加TTY探测、第二控制通道、legacy开关或新人工步骤。可按此准确合同复核，无须为自拟过宽字面引入额外机制。

7b→73a仅10文件：5新证据原件、manifest、Spec/result/tasks及永久测试两行。源代码/启动器runtime/构建/依赖/CI/冻结输入零改。新增永久断言真实旧stdout的port与url undefined，保留原目标commit、health、同workspace、唯一product_page、实际log URL、非product_unavailable和stop不新增事件全部断言，未通过删除或削弱覆盖换绿。targeted-tests-73a.txt为独立复跑2个真实command集成+5个helper，共7/7 PASS。

## 证据映射与沿用

candidate-73a-mapping.json列全36文件/bytes/SHA256。作者manifest所列18原件全部重算吻合；新归档independent-7b-old-update-stdout.txt与本复核原始old-update-stdout.txt逐字节相同。7b clean build、smoke及实际生产浏览器21/21日志可读；作者新断言7项日志可读。原helper导入失败、夹具setup组保全拒绝/EEXIST、旧worker0≠1和原7b回执差异全部保留，未按文件名追写结果。

原7b生产验证继续有效：独立类型/边界/86核心PASS，定向实际生产包浏览器1/1 PASS及11组7b dirty=false/health=7b截图，独立模拟darwin真实command native单次/重复/失败保全PASS。最终73a相对7b无runtime/产品输入改变，故不重复构建或全量浏览器；独立重跑变更所触达7项永久回归。此检查选择基于实核影响，非按文件名自动豁免。

UI沿用结论仍成立：批准bc6与实际7b客户端app.js/app.css/index.html三hash全等，bc6→73a产品src/构建/依赖/冻结基准零差异，当前仅打开既有批准/cases。原I02-B视觉确认与原图可沿用，无需另造视觉候选；新增自动打开行为已独立验。四原则、Host/Agent/SDK边界、必要权限及操作减负受影响范围PASS。I02-B同源交付记录与GitHub真实PR14/mainCI及未完范围对应，需求原文/计数未改，详见原报告和matrix-73a.md。

## 完整矩阵、命令及限制

matrix-73a.md逐条给预期→代码/真实路径→证据→结论。expected-73a.md记录本次复验预期；原7b命令、范围、发现、来源hash和限制继续见review-report.md。本次新增实跑命令：`TMPDIR=<本目录>/tmp bash scripts/run-with-node.sh node --test tests/engineering/macos-product-entry.test.mjs tests/engineering/macos-launcher.test.mjs`，exit0，7/7；`git diff --check 7b 73a` exit0；工作树clean。原bb8→7b diff-check exit2仅原失败日志10行原始缩进，不改原件。

本PASS只覆盖此固定完整候选及已到阶段复核：实际最终head的CI、PR/squash/main push CI需后续独立核事实；真实Mac系统open、Finder双击和默认浏览器窗口实见均NOT_RUN，只能由用户手动采用后反馈。合成CI、本地Git、预构建setup复制与native stub均不冒称真实托管CI/锁安装/Mac采用。公开清单排除tmp、数据库、浏览器存储状态与凭据，仅报告、日志、probe源和合成产品截图；public-manifest.json给全部公开原件hash。后续纯证据收口若不改验收/运行/构建/配置/输入，应固定最终完整提交并核本报告及原件映射；新记录身份不能替代原产品7b身份。

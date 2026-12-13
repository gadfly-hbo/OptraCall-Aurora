# OLOCAL 本地设置候选 · [#78](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/78)

基线 9736d0e。WH 已随 [PR #77](https://github.com/gadfly-hbo/OptraCall-Aurora/pull/77) 交付，[main CI](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/49057480179) 双 Node 各 503，浏览器 259。

## 实施与证据

- [作者实读](ui-reading.md)和[复用](reuse.md)。App 原设置入口、返回、情境帮助、三主题及四分区。1440／1024／390 内容实测 1128／752／358，1440 表单 435+16+435，390 单列 322。设置中不显示重复的禁用悬浮助手，避免遮住渠道状态。正式入口不含演示工具，未接入能力显示实际范围。
- src/server/local-settings.ts 与 tests/server/local-settings.test.ts。main v25 原库由现有 v24 合成样本通过未修改的 main 存储入口升级，固定新增表、触发器及数据增量 tests/fixtures/olocal-v25.sql。26 新增个人设置，85 张旧表逐表内容保留，沿原 Host 事务与回执，校验空间、本人、严格输入、版本及请求身份。原迁移目标、健康契约与空库表单同步到 26，仍查原库与精确清单。底层只读、真实 SQLite 限页写满、触发器失败、冲突、重开及原操作重试有定向测试。
- src/client/local-settings.tsx、local-settings-api.ts、collaboration.tsx 和 tests/browser/local-settings.test.mjs。偏好保存与业务变化分流，当前标签页存可编辑输入，浏览器按空间、本人、operation 留未决偏好，核对未命中才显式同操作重试。人工与复制／导出共用既有准确材料，方式只作准备提示，在发送 Host 请求前剥离。旧稿缺方式保留手工。任务、历史交接、发送、授权和知识范围保持原权威。
- 原失败保留在工单同名持久证据的 author 目录。red-host 为设置读取 404 和版本仍 25，red-ui 为侧栏禁用。check1 原空库表清单未列新表，504/505，补精确表名及空表断言。中间 all2 核心 506、审计 0、浏览器 262。闭页补测第一次 Playwright 上下文配置失败，修正后 red-close2 确认待核操作丢失，改按原操作持久化后 ui4 四条通过。临时并行构建 local3 缺 contracts 属验证环境错误，回到项目入口运行。原失败未改写。
- 四原则。Host 持有存储、权限与版本，用户切换不混用。无 Agent 代决或外部执行。原 SDK 待相应包核验，未自建替代或改包。一次设置只预填新稿，明确操作才保存与交接。无需重复选择，无配置可继续本地工作。

## 适用范围

[逐项归属](source-matrix.md)按现行责任，未改历史项。模型与会话、云身份、市场、同步、只读访问、全量备份各由后续包取证。v26 库不可由 v25 Host 打开，回退须保留 v26 原件并使用升级前独立副本，不降版本号。未触及任何日常库。

完整候选非作者结论、实图、失败及修复、分支／PR／main CI 和清理以 #78 对应固定提交的后续回执为准。包状态只表示本地实施范围，不能替代合并、采用或产品验收。

CA22 沿原 MAIL、STAR 及实读 04。首次覆盖校验发现 CA22 尚未结论，补测重现收起后设置图标无可访问名称（red-collapse），恢复 aria-label 及 title 后，ui5 五项通过。键盘进入设置、设备主题与收起状态合并、保留既有 language 和未知字段、重开、窄屏抽屉及写入失败提示均实跑。语言合并保全不宣称英文界面上线。原星图全屏、Esc、拒绝回退及离页清理由既有 STAR 与全站回归覆盖。台账 --write --self-test 通过，保留 747 条、24 CA、43 包及冻结输入。

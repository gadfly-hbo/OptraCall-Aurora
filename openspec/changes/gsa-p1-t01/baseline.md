# 2027-01-01 · 开发前对照

先看 Mac mini 实机，再操作冻结原型和隔离主线。项目 Playwright 1.57.0 默认 Chromium Headless Shell 143.0.7499.4，桌面 1440×900，窄屏 390×844。输入身份以 [#335 归档](../../../docs/gsa-phase1/README.md) 的清单为准。计划 Markdown SHA-256 为 fc2fca681068a8ce956a10ea56f48b0d2120b16db384640a63cbc9020a57e3d9。

## 实机与基准

实机 /api/health 返回 d38945b70b49f53b48e852c11e0947bd2cdc9fee。新上下文关闭 Service Worker，只放同源 GET，拦截 2 个请求，切换首页、Case、日历、知识、任务再回首页。仅记录布局和遮蔽业务数据的首页。未在实机新建案或发起讨论。以下样本均非日常数据。

| 状态 | 实际操作与差异 | 对应生产位置及待验 |
| --- | --- | --- |
| 首页 | 实机 sx-rail 232 px，sx-main-area 1208 px，vfield 单行 combobox 200 字。V2 保留五入口，浅灰蓝侧栏 #f5f7fb，主栏居中 652 px，textarea 1200 字，独立任务和目标另列。 | five-home.tsx / Landing、five.css、quick-note.tsx、five-goals.tsx。保留检索和键盘选择，明确已选项与默认项。原型字数不直接作为产品限制。 |
| 案内与讨论 | 实机见 Case 目录和新建框。隔离案内有速记。V2 从首页发送，主区左对话右要点。390 下导航收起，16 px 边距，讨论与要点纵排。 | six-cases.tsx / CaseDirectory、CaseDesk 与 case-plan.tsx。须区分原速记、单项拆解、当前案讨论。对话读统一会话，侧区读同一稿。 |
| 生成与审阅 | V2 点确认讨论生成初稿，目标、策略、行动分组，编辑 A2 拟接收人，保存。桌面底栏 83 px。窄屏另测稍后提交，目录分待审阅与讨论中。 | 审阅树、历史和固定操作区待后续实现。正文滚动不得遮挡确认后果，窄屏键盘、冲突、离线和撤权提示尚需补足设计证据。 |
| 提交之后 | V2 模拟确认后到 Case，查看任务和日历。V3 经讨论调整、改交店长、发送、查看变更、模拟确认、次月数据、复盘到下一轮。 | 正式对象与日历须另验。V3 仅作后续追溯边界。模拟回复、按钮可达、固定数量不能证明模型、建档、外发、恢复或业务效果。 |

## 隔离基线和待转绿预期

主线 69bc13c377c5dbf22c73a5fbdb44e09e4c570b40，Node 26.14.0。独立依赖副本，锁文件一致。运行 npm run build 后执行以下回归。5 通过，0 失败，0 跳过。覆盖 G01–08、H01–08、H06、案内切换及 W3 模拟 Provider 拆解、保护手改、未知回执与部分创建。

```sh
node --test --test-name-pattern='H01-08|G01-08|H06|01 switching tasks from a Case|W3 plan' tests/browser/standalone-five.test.mjs tests/browser/assistant-w3.test.mjs
```

另起 tests/browser/mail-host.mjs 临时空库，两次使用「下个月把单店沉睡会员召回率提高到 15%，先核对历史动作和预算」。读取 /api/tasks 的 item 及请求路径，结束关闭 Host 和浏览器并移除合成库。

1. [首页输入](evidence/home-before.png) 未主动选中，按一次 Enter。[结果](evidence/home-enter.png) POST /api/tasks，正式任务 0 → 1，原句为任务名，caseId 为空。按现行 H 回归通过，按新 01 预期失败。T04 应验证只发一次讨论、正式对象零增量，保留显式快捷创建的 16。
2. 新建「单店召回」并录入「核对旧口径」。[案内填入同一句](evidence/append-before.png)后按一次速记 Enter。[结果](evidence/append-after.png) 同案 1 → 2，原行在，另有独立任务 1。没有独立规划入口。新预期为显式进入案内讨论，展示已覆盖工作，未提交前同案仍为 1。速记本身继续可用。旧 W3 拆解单独回归。

两次均未见 /api/assistant/send。这里记录新行为缺口，未把旧路径写成失败的 CI 用例。后续 T04 获准后另交永久断言并复测真实界面。当前不推定用户理解两种确认或操作已减少。04 跨代际重启、17 中断和撤权另验。首份真模型输出待处理位置、获准材料与额度明确后采集。

Mac mini 工程交付目录 337 保留 live、shell、demo1、demo2、probe 脚本，实测布局、截图、构建及回归日志和 SHA256SUMS。新 UI 截图确认不适用本规格提交。

# 四项迭代 · 第一批本地记录 · Refs #302

2026-12-31，基线 a4b906f87d9ac6a7c5e254eac81d3a2a2ca907b8。分支 codex/four-iterations-v02。本次仅实施 01、04，另附 02、03 交互设计。未操作真实业务、外部模型、日常服务配置和设备版本。尚未开 PR、执行本次远端 CI 或完成产品验收。

## 作者实跑与映射

编码前在 Mac mini 日常服务（4319，4cb705984423192915c876f0549393b7c6c8838c）只读打开首页、任务、阅读、设置、模型与权限及使用范围。Chrome 1360 × 860。五入口 V1.2 已批准审核版 Aurora.html 的 SHA-256 为 baf3f4be683bc08e0cad3335925e0ae3ca722fc193947e982f34ad323e18e9ce。实点任务、详情、另一行、示例空间、设置。基准的 tasklist 内 button.row 选中后左列约 366 px、右侧阅读，导航 232 px。现有 SixWorkspace 保留浅色侧栏，TaskHome 的 sx-row 和右侧 td-reader 在桌面并列，窄屏隐藏列表。设置沿用右侧 464 px 层。没有重画既有产品页面。

| 验收 | 基准预期及入口 | 真实验证和差异 |
| --- | --- | --- |
| 01 任务 | Case → 甲 → 换选乙，只有主动返回或选择案名才回 Case | 初测路径错误回到 /cases。修正 TaskHome.read 和 SixWorkspace.go，换选更新 /tasks/ 身份并保留来源，题名及 aria-pressed 同步，任务数据未变。01-before、01-switch、01-case。 |
| 01 所属案 | 点案名查看对应 Case | 补测原 td-meta 打开详情，未进入 Case。按 v0.2 拆开 TaskDesk 中原有元信息点击目标，案名在标题下和详情内均指向可读主案，其他属性入口保持。标题下点击已实测。 |
| 01 搜索与日历 | 日历周视图打开独立任务，经搜索换选，再返回原周；任务列表 Escape 保留筛选。窄屏从搜索进入关联任务 | 真实 Chrome 路径通过。首次切换视口即刻截屏出现重绘残影，等布局稳定后核对唯一工具栏及单栏阅读，见 01-mobile。 |
| 08 语言 | 品牌区、目标页，英文完整译文，中文不变 | 初测旧译失败。english.ts 更新两项，04-rail、04-en、04-cn，GOALS 栏目保留，英文品牌允许两行。沿用现有 /goals 页面布局。 |
| 02、03 | 交互稿 0.1，未批准 | 示例文件、关联已结束 Case、解除占用、改目录、旧按次授权、改档、共享额度、排除、暂停跨月及撤权。首轮学习状态函数重名报错，修正后复跑通过。仅离线 Demo。 |

## 验证与复现

- Node 26.14.0，Chrome 159.0.8154.113，npm ci 离线，task-worktree verify standalone-five-v12。以 AURORA_BROWSER_BUNDLED=1 和本机 Chrome 跑 node --test tests/browser/{standalone-five,standalone-six,language}.test.mjs，最终 106 通过、0 跳过。新增 4 项在 standalone-five.test.mjs。均使用隔离临时空间，未发送助手请求。
- node scripts/task-worktree.mjs run check standalone-five-v12 退出 0。类型、边界、构建、smoke 均通过，1492 通过，10 跳过（原生语义组件相关），0 失败。未执行全部浏览器套件、真实模型、真实邮件、全设备或正式验收。
- 原图于北京时间 01:12:20–22 来自合成数据和 dist/server/main.mjs，隔离回环端口 58820。运行身份为上述基线 dirty，git diff src/client 的 SHA-256 为 62aca2b94b8ae99095eeb6f98dfbe903f4321bb12bea47a217cbce638af3a31e。构建 app.js d6d83c92de098a0a26f2fdecd01a7f28c06addd118f4330da45b56dc158c8f54，app.css d5bdf96338dc8f78b92352620dc3b95a4650f5e80342f59f6c0ae1334d268b3d，Host 4679f5afd2f9dd8764b09ef728a308b627d572df6f99eb7894bab21fea205807。正常 1360 × 860，窄屏 390 × 844，无样式注入。
- 复现时创建“提升会员复购率”，记入“核实渠道口径”和“会员流失分析”。从前者换选后者，缩窄后点案名，恢复宽度切英文，进入 /goals 后切回中文。原图与摘要在本会话审阅目录，工单跟踪审核状态。作者原始日志留在隔离工作区父目录供本批复核，日常实机私有资料不进入 Git。

# #171 · WB2-D Case 任务管理

承接 #170 完整本地树 9a86b5d9718002b3747611dc31f9d836344e45d2。适用矩阵 M01–M06、联合评审版 SHA256SUMS fb715784a8f22e8a9b46e51eb8b9b8f5472f4c1804ca1799965ac8a6c82960dc、WB05-01–07、AC01–10、旅程 A，原目标见 tasks.md。止于本地阶段候选。

## 编码前实物对照

本人以 Node Playwright 在 Chrome 打开冻结 Demo，1240×820 选 819 档，面板 819×772。走查空态、任务操作、计划、起草与比较、登记报告和自办完成、移除备注并模拟导出、缺件补交、记录决定与反馈及结束。见 WB2-D/demo2.log、baseline。首轮在新建弹层后定位底层按钮受阻，已先关闭弹层后操作。

|基准|实际生产映射与核验|
|---|---|
|品牌蓝 56px header，双栏目录、详情、43px tabs，底部动作|personal.html 原 #panel、.column、#tabs、#actions，信箱按同源行去重，保留 C 记录页|
|blank、home、draft、compare|任务操作与 540px dialog，保留本人稿，已有稿默认比较，编辑建议可追加或采用并保存，空稿直填可撤销|
|handoff、delivery、report|实际准备、核对文件与导出、手工事实及补交分开。沿用 Core 版本、读回和权限，模型不获正式命令|
|decision、feedback、end|Case 四页签，显示来源与未结项，反馈提示复看，结束和重开由本人决定|

面板经原 MCP Apps 分段通道调用私有白名单命令。Host 固定路径、租约、对象、来源、版本、回执和下载文件，Agent 复用 WorkBuddy 自主起草，无新增 Runtime 或 SDK。仅验个人空间。合成数据，真实宿主最多六次请求，验证后撤下。保留失败与限制。回退保留数据和本地证据，停止使用 D 候选。未授权集成、正式发布或 WB2-E。

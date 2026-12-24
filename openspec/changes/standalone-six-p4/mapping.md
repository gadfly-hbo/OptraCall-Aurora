# 改前阅读和映射

#211 领取前已用 Chrome 打开冻结原件的 17 个入口，1360×860、900×740 与 390×844 深色，点击到下一步并按 Escape 返回。记录在本会话 Aurora-P4-阶段审核/记录内 demo、interact、act、more JSON，保留输入框和折叠联系人补读。P3 改前实测经空交付区才能外发。

|冻结场景|真实路径与约束|
|---|---|
|outside、check、import|TaskHome 范围、QuickNote 输入选项。mailSignals 只汇总本地回执。ReplyButton 按用户操作读取邮件头。DispatchImport 先预览。|
|send、manual、unknown、failure、version|TaskDesk 与 DispatchDialog 共用准确保存版，550 px 居中窗口、折叠可选项、单个主操作。原件、账户及版本交由既有 Host 再验。准备与登记分开。|
|book、collab、auto|MailBook 复用 MailAccounts 和 Contacts，主动查信不授予代收代发。限额由 CheckPreferences 与统一 Pi 政策管理，交付监听只处理新回执。|
|direct、spam、reply|ReplyButton、Feedback、RequestDialog 和 RequestMail。可疑来源须另核，原文与本人意见分离。已发、送达、承接、采用、停止各自留证。|
|accept、missing、gap|LatestDelivery 和 AcceptanceFacts 读取同一任务、轮次、版本和材料，原命令判断资格，更正追加，验收不代转达。深链和全部往来保留原始审计入口。|

实际与示例不同处包括按实显示来源和收取权限、附加核对依据及手工补录，缺少外部能力只保留本地路径。自测先复现旧入口，更新 P2 焦点测试到实际窗口并保持 Escape 回原稿断言。资格、退信和未明按服务返回，不用 Demo 模拟成功。

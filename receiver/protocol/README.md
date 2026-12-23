# OT1 私有候选互操作配置（历史回归）

仅供离线验证旧记录和公开向量。独立端已停止接单和协议分发。

[结构](ot1.schema.json) · [固定公开向量](public-vector.json) · [独立双向核验](../../tests/engineering/open-task.test.mjs) · [业务约束](../../openspec/changes/open-dispatch/protocol.md)

沿用双方已经核对的邮箱和 SPKI 公钥。签名挑战和接单状态仅使用 [AM1 第二代控制信](../../tests/server/legacy-dispatch/mail-native-wire.ts)。双方使用独立 UUID v4 挑战，hello 携带本方 source，availability 用 source 回应对方的 target。只有两端角色相反、签名和当前两个随机挑战匹配，才会协商 OT1。状态正文在原 at、role、paused 之外传 protocol 等于 OT1。单独启用自选后传 delegate 随机配置代次及 validUntil，默认有效七日，接单端运行时提前一天重发状态。过期和撤权不得启动。旧版无自选字段继续按原点名方式处理。既有绑定可在「核对与解除」重发状态。旧授权不转换。

业务邮件主题为 Aurora OT1、空格及 eventId。控制件使用无 BOM 的规范 JSON，文件原件另附。按 Schema 全量校验后核对单一收件人和发信人、双方指纹、relation 等于本方签名者的 source，epoch 等于对方挑战。禁止抄送。签名输入为协议名、换行符和规范化 body 的 UTF-8 字节，Ed25519 使用无填充 base64url。orderHash 为去掉该字段的订单 body 规范字节 SHA-256。控制件最多 262144 字节。title、brief、taskRef 和材料都只在本轮有效，taskRef 由发单端随机分配。补交和澄清使用 parent 指向上轮签名事件。

每方向从序号 1 开始。发单方向 order、stop、received 或 settled。接单方向 claimed、started、progress，最后是 delivery、question、blocked、stopped 或 unknown。delivery 的 kind 区分 stage 与 final。received 确认原件已入原任务，验收另记。settled 只用于已结清的提问或阶段稿。重复事件不执行，缺序等候核对原件，停止先行。交接、模型与邮箱密钥互相隔离。其他主版本和未知必需字段一律拒收，不协商降级。

| 本地诊断 | 行为 |
| --- | --- |
| MAIL_UNAVAILABLE | 身份、授权、版本、邮箱或消息核对失败。根据界面提示核对原记录 |
| throttled | 腾讯 429，按 1 至 15 分钟退避。提交结果不明只查原件 |
| blocked | 本轮明确未执行或已受阻，需纠正前提并新授权 |
| unknown | 旧进程或提交状态未知，阻止重放 |
| stopped | 已确认未启动或已停妥 |

公开向量只含合成地址和一次性公钥，可离线验证。候选阶段未注册第三方接入，不声明任意宿主已获认证。

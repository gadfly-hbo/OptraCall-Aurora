# PM 操作说明

在独立、已审工具检出中按锁安装，使用项目 Node。从仓库根执行。将标准输出重定向到已获准的私有目录，权限限定给操作者。下列命令不会向 GitHub 写入。真实内外占用、受控审批和发布后端未配置，真实预演始终输出 draft，不给出可用 RC 号。

```sh
node scripts/release.mjs plan aurora "$BASE" "$S"
node scripts/release.mjs plan workbuddy "$BASE" "$S" "$REVIEW"
node scripts/release.mjs preview aurora "$BASE" "$S" "$REVIEW" "$DIST" "$REFERENCE"
node scripts/release.mjs preview workbuddy "$BASE" "$S" "$REVIEW" "$PACKAGE_DIR" "$ZIP_REFERENCE" "$ZIP"
node scripts/release.mjs rehearse
```

- BASE 是该端上次已核发行，首次可用已说明身份的历史基点。S 固定在 main 第一父链。均用完整 SHA。先核 origin/main 与 GitHub 一致。保持独立工具检出及固定 S 的构建检出分离。只在可信干净的完整 S 检出按 C 包生成参考文件。独立端传 dist 和单独留存的 verify-candidate 输出。Buddy 传经核实的解压目录、另存的 ZIP 回执及对应 ZIP。不运行包内脚本，不把任意同名 JSON 当成来源证明。
- plan 列出每个主线提交相对第一父的全部路径，包括共享代码、依赖和未分类项。PM 回查 PR、原单和兼容承诺。REVIEW 为私有 JSON。previous 是同端前版三段号。items 按 changes 顺序覆盖每个 sha，填 impact（none、patch、minor 或 major）、topic（tasks、knowledge、link、install、core 或 other）、reason 和 evidence。未知或阻断项留空会阻止预演。none 必须说明无影响理由。major 要填迁移路径。补 compatibility 的 host、upgrade、data、restore、pair 及适用 migration，evidence 的 engineering、independent、platform、ui，以及 limitations 和 exercise。字段为非空说明或索引，实际证据由 PM 与独立人员核实。可看 rehearse 返回的 events 中 register.object.packet.private.report 合成例。
- preview 同时核实 C 的实物和固定 S 的指定仓库主线检查，要求同轮完整作业。工作流改名、混用重跑前后作业或来源不足时停止。packet.private.summary、原记录和检查输出均属私有。只有经审核的 changelog 和 release 投影可用作公开文案草稿，二者同源，不接受自由文本透传。无发布或采用推断。
- rehearse 只在新临时目录创建合成 Git 历史、注释标签和模拟接收方。没有真实远端或写凭据，不接受额外参数。两个产品的同号为合成样例。台账重开后核回执。保存输出作复核，结束时清理本次演练目录。模拟附件不是产品包。

## 受控执行边界

`scripts/release/desk.mjs` 提供同步的登记、决定、预演、执行和回读接口。与发行环境分开管理代码。演练的 Host 是唯一随仓提供的适配器，不能改接真实账号。真实接入须另获位置、权限与产品授权并独立验证后端，不向普通 CI 加写权限。运行时不得加载待审代码或把候选输入、环境变量、命令行开关当作 Host。

1. 指定 PM 独占受控私有 SQLite 位置和保全责任。只允许本机可靠互斥文件系统，不在多份副本或网络共享上各自占号。每个产品目标读取 history 长度作 expected。核对完整的内部登记、外部标签和分发历史，取最大已占序号加一作为 rc。登记绑定 line（产品/目标）、expected、rc、id、candidate。冲突重读。相同操作返回原结果，退回后须新对象新号。备份台账与实物原证。
2. Host 的 verify 必须从独立来源按 key 复核候选、干净检出、来源、工具链、实物与当下 CI、范围及全部证据，再交回相同快照。inventory 提供完整性、最高已占号及正式号占用。decision 从受控授权源按动作及完整输入摘要查指定操作者和出处。会话回复由 PM 对照原文核实，不从字符串猜测。缺证据即停止。产品决定 accept、reject、withdraw 或 correction 绑定 line、rc、key、reason。撤回保留替代关系，勘误附 noImpact，均不改旧记录。
3. plan 固定 line、rc、stage（preview 或 stable）、channel（internal 或 public）及 audience。首期同一阶段限定单一目标。公开计划核注释标签对象及指向、发行正文、附件、可见范围。内部只做相应文件和交付回执。分发计划绑定 executor 摘要、operator、destination 及动作。核对独立来源的产品验收和完整计划逐项发行授权。未授权动作不执行。真实渠道、公告、设备须另核。
4. execute 先保留意图，再用只创建不覆盖的接收方。Host 的 tagId 固定注释对象，read 核标签实际对象和剥离提交、发行文案、下载字节、完整文件集合和受众。只有可证明不存在才返回 null。超时或不明返回 undefined 或抛错。禁止读失败当作空。readback 先读，状态 absent、partial、unknown、conflict 均不推荐。核实后仅以同份计划与有效授权补缺，不移标、不换包、不重复公告。正式号占用后变更需新版本。撤回停止推荐，保留原件和接收方记录。实际通知或外部限制另办。

恢复时 inventory 若报告正式号已占，必须从受控登记独立确认 stableOperation 等于原完整计划摘要，且至少一个对应步骤仍经回读匹配。来源不明、已证实的对象消失、下游已存在但必要前置件缺失都停止写入。多个附件之间允许乱序存在，仍须逐一验字节。每步独立持久化回读结果。

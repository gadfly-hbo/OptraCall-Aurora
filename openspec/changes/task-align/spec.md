# TASK-ALIGN 独立任务整链

Refs #32／#10。用户明确“继续下一包TASK-ALIGN”，base86259f4d99a043c6b2992c9b271d88be95aad626，codex/task-align。#30已实际交付，不重做其pending快照。沿CA05／06／09／15–17及[NA01–07](../case-gsa-alignment/next-slice.md)。

root写应用类型／command／HTTP／UI／集成及本包文档；数据库Agent仅写root-schema/storage/task-alignment-schema及独立迁移测试。同目录文件不重叠；最终复核独立于全部作者。

- 空空间名称即可创建正式Task，caseId null、projectId null、owner默认Host操作者且显式null保留，编号／CAS／幂等沿原权威。
- 有无Case均走原Brief／文件／manual；Brief document.origin Case保持发生时值，旧保存版／事件／handoff／operation不因首次关联重写；准确材料源必须符合当前实际Case权利。
- 新associate命令需Task与目标Case双revision，当前Task无主Case、draft/ready且birth来源可核，无任何handoff/协作/执行痕迹或未明请求。目标Case须本workspace可读未结束。重复原operation回原结果，未知先查原操作。禁止跨Case、解绑和非空策略输入。
- schema10只演进Aurora受影响表，保持旧schema1–9预检，稳定Task身份FK、历史Case语境、触发器与全库完整性；副本验证原行／JSON／回执不变与失败回滚。不读旧OptraCall或Mac库。
- 最小真实UI：名称、可选主Case、owner、说明正文；独立任务明确标识、首次关联入口、保稿／错误／原请求恢复。旧外壳和旧Project兼容暂保留，完整MAIL／CASE-TRANSFER／G/S／SELF／I04D不在本包。

实施前真实浏览器阅读见[browser-reading](browser-reading.md)，产品候选将核真实保存／重开／错误、非作者全候选和截图确认后才开PR（含draft）。官方SDK／依赖／原件payload／旧冻结输入及两Mac不改。普通实现选择自主，真实数据无法无损处理才提交具体冲突。

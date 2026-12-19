# v0.5 · 实施记录

[工单 #127](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/127) · [规格](spec.md) · [任务](tasks.md) · [共用合同与映射](contract.md)

2026-12-19 用户确认 R1 三阶段，依次实施。本单只交付 v0.5。Mac mini / Codex 主会话，codex/mail-permissions-127，基线 4c222c8335bc6341c415f1569c1e2dc1dd3c05cc。私有审核包及副本逐文件校验。SHA-256 如下。

- f3862170c895ca585cefd7742803676bef3020c4c64d575abc577873bc0f5b55  contract.md
- eed5d59f535aca69555534963d5644073b2969ffbee3ae1ff9561d48e54c09f4  demo.html
- 33f635e2765ed9d8680a0b09a00d0edb8e2856d7b9509a99e80b26c75f8f1342  openspec/changes/mail-permissions/spec.md
- d1a00cb742638d7c808d4dc13a598926becad22cb84632df06ec731acd9978c1  openspec/changes/mail-permissions/tasks.md

## 编码前读取

同一实施者已用 Chromium 阅读及操作冻结 04、v0.3、v0.4、main 与 R1。基准原图、DOM、操作路径及生产映射见 contract.md。R1 在七个宽度实操并重验授权、审批、撤销与接收。审批卡放入任务往来，目录沿外部协作，执行设置沿原生折叠与确认窗，不引入演示切换器。私有证据 mail-permissions-review 和 mail-permissions-127/design.log。

## 第一轮双端试验

e32ca07 为试验构建，非交付。隔离的两端完成配对和签名加密目录交换。Qoder 真实发布、收到邮件提醒、领取、启动、检索 MDN 与核对 AbortSignal.aborted、进展、签名交付、接收、重开与合成验收完成。Codex 读取工具清单后未调用，Host 拦截，市场无交付。两单均另核对 stop 和 stopped。原始账本与诊断只留私有证据目录。

Codex CLI 0.171.0 两次早期探针也未调用。离线模拟首次使用无模型元数据的占位模型，未能覆盖 Code Mode。固定 CLI 的内置目录和本机账号可选模型均要求 Code Mode。重现关闭调度组件后不可用，首个增补诊断也未调用。保持基本模式和 Qoder 原外层隔离，增强模式额外核对并只放行同包固定摘要的 Code Mode 调度组件，保留主机 Shell 禁令和逐工具白名单。合成离线传输再现工具调用，第二次增补实测取得随机样本编号。保留首次检查的 5 项跳过，启用既有 Semantica 0.7.0 环境后重测。

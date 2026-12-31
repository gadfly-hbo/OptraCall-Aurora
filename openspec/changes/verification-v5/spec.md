# V5 · 统一入口与实证

Refs #310，#305 E1–E6。基线 47626792892f67e19c9c76bf28460502cb3ef531。PM 01a2ca18 独占本目录、package.json、scripts/macos/guards.mjs、scripts/verification/、tests/engineering/verification-*、工程规范相应段与覆盖摘要。只改工程入口、权重与证据，不改行为、UI、设备、发布、第三方、CI 事件或门槛。

- V5-01 统一 npm run verify:quick、verify:affected、verify:full、verify:browser、verify:report。复用现有命令，快检支持开发中修改，受影响计划明确报告不确定性，未启用减量时执行完整本地验证。Node 26 本地全量含范围、高危审计、官方 Semantica 校验、check、构建身份及生产浏览器。原生整套入口保留；按实测评估 Linux 两片权重。与 Actions 双版本资格分开。
- V5-02 每次本地验证唯一回执，绑定准确 SHA、树、锁、环境、范围、耗时与结果，失败非零且保全首次失败。只读比较旧证据与现场，禁止跨身份或用本地自报代替复核、main、发行。实际核工作区、启动器、结案、错误采用及回退。
- V5-03 复用 V1 窗口报告，支持实际连续 GitHub 采样，保留异常和未覆盖；逐项对照效率和质量，不足 20 个实际 PR、10 次 main 合并须明确缺口、命令及后续。R0/R1 自动减量继续关闭。
- V5-04 非作者复核完整候选、PR 和准确 main 全套、双机仅安全同步源码。交付和清理按 #310，综合结果与剩余自然观察在 #305，工程完成与效果、采用、产品验收分开。

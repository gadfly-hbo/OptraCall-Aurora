# 合成验收单 · 个人插件

**演练一，保留候选。** 仅为操作样例。演练二另作模拟决定。

| 核对项 | 本次示例 |
| --- | --- |
| 对象 | workbuddy/2.1.0，rc.1，darwin-arm64。合成前版 2.0.0，基点 7971f56d68fcea66e75945e9dd19f8f39f2bbb8a，S 为 0979cab4f5b28417e3ef4a3872069a2fe2c4a8ef |
| 实物 | 模拟 ZIP 载荷摘要 b697cf62459411273fbbc2f4f35782caf365eea506ea6102731a1bc4799845a0。无真实 ZIP 分发。 |
| 变化 | 共享底座兼容增强，经连接器间接消费。无其他新增、修复或界面变化。来源为 [F 合成用例](../../../tests/engineering/release.test.mjs) 及 [#329](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/329)，无真实产品 PR。 |
| 体验 | 查 split.records[1] 第 1 修订及 split.runtime[1]。预期 candidate、preview，实测一致。只显示候选，不推荐。任务、Case、知识与联用另见[真实程序演练](result.md)。 |
| 升级和恢复 | 单独决定，隔离备份仅保护合成资料。旧端不提供版本摘要。样例未证明真实宿主、最低配对版本或升级迁移。 |
| 模拟决定 | events[1] 第一条仅登记，未验收，限制待接受。没有获准的渠道、受众、文件或设备操作。另一端通过不改变本端状态。 |

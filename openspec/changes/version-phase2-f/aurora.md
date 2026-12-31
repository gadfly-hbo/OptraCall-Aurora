# 合成验收单 · 独立端

**演练一，模拟内部源码交付。** 仅为操作样例，数字与记录均无真实发行效力。

| 核对项 | 本次示例 |
| --- | --- |
| 对象 | aurora/2.1.0，rc.1，darwin-arm64 参考构建。合成前版 2.0.0，基点 7971f56d68fcea66e75945e9dd19f8f39f2bbb8a，S 为 0979cab4f5b28417e3ef4a3872069a2fe2c4a8ef |
| 实物 | 源码参考摘要 5cb88e185d53d657ee5a90f2d472a973e714976c18192b542c6352d1df4ab507。登记与交付相同。只交付固定提交，未分发本机重建物。 |
| 变化 | 共享底座兼容增强，独立端直接消费。无其他新增、修复或界面变化。来源为 [F 合成用例](../../../tests/engineering/release.test.mjs) 及 [#329](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/329)，无真实产品 PR。 |
| 体验 | 核对 split.records[0] 第 4 修订与 split.runtime[0]。预期 verified、stable，实测一致。任务、Case、知识与联用另见[真实程序演练](result.md)，此合成件没有业务功能。 |
| 升级和恢复 | 允许样例单端决定。仅合成数据，恢复靠隔离备份。配对最低能力、真实升级起点与迁移未证。 |
| 模拟决定 | 仅本对象通过模拟验收并接受上述限制。仅 internal 的 fixture 受众获准接收 S。出处为 events[0] 的 accept、intent 及 receipt。无公开、设备或插件授权。 |

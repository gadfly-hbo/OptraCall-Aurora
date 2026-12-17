# Refs #121 · 验证索引

- 合成浏览器用例在基线因缺少「复制接单 Prompt」失败。首次实现后，模拟领取数据缺少租约引起 Invalid time value，补齐模拟承接时间及次数后重跑通过。原日志按 market-prompts/author 的 red、green、green2 保全。
- 安装版绑定已发布标题、job 和版本前缀。免安装版在点击时走原单签发与找回，返回前再次刷新。剪贴板拒绝时保留可手动选择的全文。复制并不代发消息或证明承接。
- 固定候选的截图、真实私有市场合成验证、独立矩阵、CI 及设备回执由 PM 在 [#121](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/121) 按实际结果登记。私有原件留受控目录。

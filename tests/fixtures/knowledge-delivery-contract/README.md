# KC1 最小批准示例

manifest 直接承接原 KC48 已批准最小 JSON，content/example.md 是实际 10 bytes 的 `# Example\n`。expected.json 的文件/manifest JCS/条目指纹由独立 Python 复算（本示例键均为 ASCII、安全整数、中文值，不涉及排序或数值表示差异），长期测试另用实际 JS JCS 与 SHA256 核对。

仅用于 KC1 机器合同测试；不是 KC2 完整正常/反例交付套件，不是已保存知识、可信生产者或专业质量证据。无真实客户资料。

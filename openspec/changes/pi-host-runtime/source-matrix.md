# PI0 · 逐条责任 · #86

[索引](../../../docs/v0.1.0-task-index.md) · [版本和基线](reuse.md) · [实物映射](ui-reading.md) · [验证与回退](result.md)。当前只核本包职责，冻结旧版本原话按 #86 明确授权更新。

| 条目 | PI0 实现与依据 | 回归定位 | 其余责任 |
|---|---|---|---|
| A04-1 | 订阅只投影准备、正文、工具名、收尾，使用实际 usage | pi-domain、pi-native、pi-host-runtime | PIA |
| A04-2 | 按所有者和本次请求停止，先撤资格再 drain | pi-domain、pi-native、pi-host-runtime | PIA |
| A04-3 | 模型、权限、额度、网络与写入错误分开 | pi-domain、pi-native、pi-host-runtime | PIA |
| A04-4 | 保存及校验原操作核对，未知保留 | pi-domain、pi-native、pi-host-runtime | PIA |
| A04-5 | 同对话占用跨 opening 至关闭，不阻无关对话 | pi-domain、pi-native、pi-host-runtime | PIA |
| A04-6 | 准入快照只影响本轮，原生记录保留模型和版本 | pi-domain、pi-native、pi-host-runtime | PIA |
| A08-1 | 本包保持普通导航，侧面板及焦点留 PIA | pi-domain、pi-native、pi-host-runtime | PIA |
| A08-2 | 原生工具消息保存与重开，轻索引及草稿留 PIA | pi-domain、pi-native、pi-host-runtime | PIA |
| A08-3 | 会话与对象版本、操作者、空间绑定，列表留 PIA | pi-domain、pi-native、pi-host-runtime | PIA |
| A08-4 | 隐藏不取消，显式停止和 Host 退出排空 | pi-domain、pi-native、pi-host-runtime | PIA |
| A08-5 | 不向会话授予业务删除，清理交互另核 | pi-domain、pi-native、pi-host-runtime | PIA |
| A08-6 | Pi 原生恢复、压缩及受限工具，历史本身不授予资格 | pi-domain、pi-native、pi-host-runtime | PIA |
| O01-1 | 沿设置四区、AI 默认和折叠高级选项 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-2 | 显示名和个人默认模型独立保存 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-3 | 私有凭据仅 Host 读取并固定目的地 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-4 | 官方静态模型目录与已绑定兼容入口 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-5 | 显式合成校验、错误分类和费用提示 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-6 | 版本比较、校验意图及旧回执保全 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-7 | 无配置、离线时其余管理继续 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O01-8 | 无升级按钮或平行 Runtime | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| O06-1 | 业务根库 v27 递增迁移，原生文件独立 | pi-settings、pi-host-runtime、model-settings | BACKUP |
| O06-2 | 实际写入、保存失败与冲突不覆盖原选择 | pi-settings、pi-host-runtime、model-settings | BACKUP |
| O06-3 | 历史不转写为业务正文 | pi-settings、pi-host-runtime、model-settings | PIA |
| O06-7 | 正式设置不提供演示重置 | pi-settings、pi-host-runtime、model-settings | BACKUP |
| O06-8 | 无演示数据重置，原外观偏好保留 | pi-settings、pi-host-runtime、model-settings | BACKUP |
| O06-9 | 停止需查原操作，重开不重发 | pi-settings、pi-host-runtime、model-settings | BACKUP |
| DM20 | 运行 Ref 不序列化，持久目录按真实绑定派生 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| SB05 | 先持久意图，出事务再发请求，最终结果独立提交 | pi-settings、pi-host-runtime、model-settings | CLOUDK、MARKET |
| SB17 | 原生消息、工具、压缩由官方维护，业务只持轻关联 | pi-domain、pi-native、pi-host-runtime | PIA |
| IN01 | 接口及责任见规格与复用 | boundaries、pi-upgrade、pi-credential | PIA |
| IN02 | 静态管理与校验域、能力和内存资格隔离 | pi-domain、pi-native、pi-host-runtime | PIA |
| IN03 | 共享生命周期，取消及失败隔离 | pi-domain、pi-native、pi-host-runtime | PIA |
| IN04 | 业务读取工具在适配器，公共层不决定业务 | pi-domain、pi-native、pi-host-runtime | PIA |
| IN05 | 路径、凭据、工具权限及异常脱敏 | boundaries、pi-upgrade、pi-credential | PIA |
| IN06 | 公开 SDK 接缝与本项目配置合同 | pi-domain、pi-native、pi-host-runtime | PIA |
| IN07 | 合成第三域、真实消费者与绕过负例 | boundaries、pi-upgrade、pi-credential | PIA |
| R06 | 未开放旧执行器或任意 shell | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| R15 | 统一管理 port 提供自由输入，实际面板留 PIA | pi-domain、pi-native、pi-host-runtime | PIA |
| TA01 | 业务创建无模型或会话门槛 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| TA08 | v3、调用快照与本次精确版本授权 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| RU17 | 凭据、快照和原生恢复按旧白名单重接 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| FE15 | 设置组件沿本项目个人配置和 HTTP 校验 | pi-settings、pi-host-runtime、model-settings | 本包收口 |
| BE07 | 无需独立战略或旧业务 Store | pi-domain、pi-native、pi-host-runtime | PIA |
| BE13 | Host 配置及原操作保全 | pi-settings、pi-host-runtime、model-settings | CLOUD0 |
| BE15 | 一个域工厂，独立 owner、busy 与生命周期 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| EN04 | 导入门禁含官方现包及历史范围、负例和恢复 | boundaries、pi-upgrade、pi-credential | 本包收口 |
| EN05 | 合成流式 Provider、工具、错误与原生重开 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| EN06 | 真实 Host、浏览器及进程退出验证 | pi-domain、pi-native、pi-host-runtime | 本包收口 |
| EN10 | Node 与官方包精确锁；旧分析运行环境不引入 | boundaries、pi-upgrade、pi-credential | RELEASE |
| CA23 | 四原则与版本新指定，业务采用不从会话直接写入 | pi-domain、pi-native、pi-host-runtime | PIA |

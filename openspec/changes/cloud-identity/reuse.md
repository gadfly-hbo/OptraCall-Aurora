# 复用核对

按 reference-index 的固定上游 418a8f8a2d6c627cd1984a4e87924b1349228bb2 核实 BE13 src/host/config-store.ts L153、287。复用隔离凭据与配置修订、原操作恢复的边界。Aurora 复用 Host 私有文件读取、原事务、回执、操作者隔离及标准请求体检查，不搬旧文件配置、业务 Store 或旧连接。独立服务只用 Node 内置 HTTP、crypto、sqlite。Pi 1.10.0 与 Semantica 0.7.0 不参与身份认证。

# macOS 启动后打开真实前端

工单15，基线main bb8d42ad64dffe2f1bafffed67707823eb1dde00；只改启动器、测试、说明及实际交付记录，src/依赖/CI/冻结UI不变。用户要求本机command体验；两台Mac均不得由Agent访问或采用。

| 验收 | 可观察行为 |
| --- | --- |
| MUI01 | 启动成功核真实实例、构建/health及/cases存在后，macOS既有默认浏览器收到实际端口的固定/cases打开请求；新版launcher终端回执同时给URL。 |
| MUI02 | 新instance bootstrap负责新实例的一次打开，因此旧launcher进程首次受核更新也会生效，不要求再次点击启动。旧进程终端仍保原running/port格式，URL及打开结果在新worker的host.log可读；不承诺旧内存新增终端字段。重复启动只在健康既有实例路径打开，不重启Host。 |
| MUI03 | URL只由合法端口和127.0.0.1固定路径构造；直接execFile系统open、有界超时、不拼shell/任意URL。健康/页面读取不跟随重定向。原PID/时间/token/源码/锁/CI预检和数据规则不放宽。 |
| MUI04 | 停止/锁冲突/错误身份/端口占用/更新预检或启动失败不打开。浏览器请求失败/超时不停止健康Host，不回滚数据；回执或host.log保明确手动地址与原因。系统open成功仅称请求已发出，不代用户浏览器实见。 |
| MUI05 | 新实例只请求一次；已有实例显式再启动可再次打开，始终沿真实回执端口而非后来配置。Linux验证不真实打开系统浏览器。 |
| MUI06 | 原始RED、真实隔离command/HTTP及旧launcher首次受核更新回归、正常/失败/重复/并发/陌生PID/locale保全。native open用受控调用验证，不能冒充实际Mac/Finder回执。完整候选非作者核UI资产/截图沿用与四原则，再PR/head/main CI。 |

唯一数据写仍为现有Host；打开页面不创建Case/业务操作，不导入原型资料。现有I02-B UI及用户确认有效性须按实际差异由非作者核定，不按脚本目录自动免门禁。真实Mac采用由用户手动进行。原Issue3安装/历史FAIL保持，不重新初始化设备或旧项目。

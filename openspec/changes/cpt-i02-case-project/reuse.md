# 本切片复用与依赖

本单接续I01已核定的自有单库、根repository、actor/workspace能力、revision/幂等短事务和事件机制，不再整搬旧Store。旧BE02固定来源、blob/SHA-256及双方实际读取证据沿[I01回执](../cpt-i01-root-models/reuse.md)；本次扩展在新权威内完成，未引入旧JSON、项目内Task、模型或会话前置。

UI按冻结v13的C/P壳、目录、布局、弹窗/响应式要求重新组合React组件。只取已确认布局/行为作为设计输入；原型的mock资料、window.Demo业务Store、内存/浏览器正式账本、模拟ACK及SDK调用不迁为生产。实际阅读/映射和11份源码指纹见[ui-mapping](ui-mapping.md)。本轮没有声称迁入FE整组件或额外旧源码。

新增精确开发依赖`playwright@1.57.0`及其同版playwright-core（npm官方registry、锁integrity），版本与本云环境已有验证工具一致；没有升级React/TypeScript/Node/Pi/Semantica。云端先用既有Python Playwright＋系统Chromium阅读冻结v13，再用项目Node Playwright验证真实产品。npm安装未改全局工具链或安装浏览器；云端用已有`/usr/bin/chromium`。CI最初安装对应Chromium，经历Ubuntu26不支持及Ubuntu24下载后安装挂起达job超时，原日志保留；最终在Ubuntu24 Node26核验并复用runner已有Google Chrome，执行生产bundle browser suite并记实际版本（[官方软件清单](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md)已实际读取含Chrome/Chromium，实际采用仍以CI日志为准）。常规`npm run check`不要求Mac额外浏览器安装。

构建保原typed client模块，新增独立React DOM产品入口及固定静态资产；静态导入规则仅新增官方`react-dom/client`精确入口，未放开通配SDK/平台访问。产品依赖仍只有React/ReactDOM。Host仍只绑定loopback；不因UI或截图开放公网、访问Mac、模型/云/市场。运行状态与实际构建manifest由候选及证据另核。

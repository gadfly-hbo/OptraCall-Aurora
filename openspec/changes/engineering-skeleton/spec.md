# OptraCall-Aurora 工程骨架初始化

2026-12-05。用户明确要求开始骨架初始化、按确认方案执行并推送新仓；同时询问新Codex云环境是否可代建。本任务承接开发计划第2步，不把业务切片提前标完成。

基线：main `40227516d7a7b09e794f3acaf7394b53518ecb96`；工作分支 `codex/aurora-engineering-skeleton`。原批准资料/reference/provenance、旧仓与两台Mac只读。

| 标识 | 可观察交付与验收 |
| --- | --- |
| SK01 工具链 | Node最低25，实际首选官方26.14.0 LTS；精确依赖/锁、React+TypeScript+esbuild、统一check/build/test/start/dev入口。官方Node校验后装入独立用户目录，不改旧环境全局Node。 |
| SK02 本地存储 | 单SQLite+独立文件根；仅schema版本及唯一workspace元数据，事务幂等初始化、重开沿用ID、无业务seed；损坏/高版本/不兼容库明确失败且不覆盖，不回退空库、不读旧数据。 |
| SK03 本地服务 | 默认127.0.0.1，配置严格校验；只读health/workspace JSON、Host/Origin限制、无任意CORS/文件路径API、错误脱敏；可干净关闭。GET不创建数据库/任务/会话。 |
| SK04 前端技术接缝 | 可编译的React context/bootstrap及typed API client，真实HTTP读健康/workspace、取消及无效响应/错误处理；无产品DOM、导航/主题/业务页/诊断面板，不交付空白页面当产品。浏览器产品交互与I07仍未实施，Node HTTP客户端验证不冒称浏览器实跑。 |
| SK05 职责接缝 | Case/Project/Task/Brief/协作/知识写权及云发布/外部执行边界有施工说明；Pi1.4.0和Semantica0.7.0保留精确目标，但本轮不安装/启动两组件，不伪造ready或创建平行Runtime。 |
| SK06 工程检查 | 适用TDD先固定持久化/错误/生命周期反例；统一check涵盖typecheck/边界/真实HTTP与持久化测试/生产构建及构建产物隔离启动smoke；依赖高危审计。CI用无凭据临时数据，核实际head/main结果。 |
| SK07 云环境准备 | 可复用setup及执行包装脚本、精确环境填写清单；当前工具仅list/调整现有instance，不支持新建发布可复用配置，当前列表无Aurora。用户在本轮入仓后手动创建，不能冒称已代建。 |
| SK08 交付 | 固定完整候选非作者复核，包括实际无产品UI影响核定；按工程规则建立Issue/PR、实际CI、获准squash合并与main读回。用户本次已授权完成后推送，无新业务决定不再索取确认。 |

范围采用简单 `src/server`、`src/client`、`src/shared`、tests/scripts/.github；不创建大量空领域实现。SK02是workspace基础，不完成CPT I01独立业务根表；Case/Task CRUD、manual闭环、KC Schema/导入、正式v13 UI、云/市场/真实Pi/语义引擎/设备command均在后续切片。

UI适用性：本次只构建无可见布局的React接缝和CLI/JSON API，未形成可操作产品页面；不要求无关产品截图，也不声称实际阅读/实现v13或新视觉通过。若实现范围加入可见页面，须回到正式规则；由最终非作者核定当前无可见影响。

写入归属：root负责根配置/锁/共享合同/scripts/CI/工程文档/本任务与集成；backend agent仅src/server及tests/server；client agent仅src/client及tests/client。各Agent不执行Git写入、不改其它归属。独立非作者后置只读候选，报告写本任务指定位置。

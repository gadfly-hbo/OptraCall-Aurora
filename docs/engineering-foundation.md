# 工程骨架与本地运行

2026-12-05。本轮实现已确认开发计划第2步：可安装、检查、构建、启动并保存初始化元数据的底座；业务闭环和正式产品页面在后续切片实施。实际验证/交付状态见[本轮任务](../openspec/changes/engineering-skeleton/tasks.md)。

## 目录与工具链

| 路径 | 当前职责 |
| --- | --- |
| `src/server/` | 唯一Node本地Host、配置、SQLite bootstrap、I01根模型及内部typed command和只读HTTP |
| `src/client/` | 浏览器目标的typed client及显式React provider/bootstrap，无可见页面、自动请求或DOM挂载 |
| `src/shared/contracts.ts` | 当前真正使用的health/workspace/error DTO，无Node或领域存储依赖 |
| `tests/` | 真实SQLite/HTTP/生命周期/取消与静态导入反例；只用临时数据 |
| `scripts/` | Node检查、边界、构建、产物smoke、独立Node包装及环境setup |
| `.github/workflows/ci.yml` | 锁安装、统一check、高危依赖审计；Node25.9.0与26.14.0矩阵 |
| `reference/`、`provenance/` | 批准方案及其历史完整性，保持原字节；原包manifest在批准包提交解释 |

最低要求Node≥25，首选精确版本 **26.14.0 LTS**，记录在`.node-version`/`.nvmrc`。它满足既定最低边界；初始化时已核官方发布及SHA256，未机械套用旧Node25环境。React19.3.1、TypeScript7.0.2、esbuild0.28.2等均精确锁定。TypeScript7主入口不再提供旧compiler AST，导入检查使用公开Babel parser API，不修改官方编译器。仅允许精确esbuild包的标准安装脚本。

Pi1.4.0、Semantica0.7.0保留为已批准目标；本轮未安装、接通或调用它们，不建立替代Runtime。API如实返回not_connected，云与外部执行not_configured。

## 安装、检查与运行

在仓库根执行一次：

```sh
bash scripts/codex-setup.sh
```

脚本按当前Linux/macOS及x64/arm64选择官方Node归档，核官方SHA256后安装到本项目忽略的`.local/toolchain/`；不改全局Node、shell profile或旧OptraCall环境。然后按锁`npm ci`并执行统一check。setup中的smoke会短暂启动隔离本地进程并关闭，不留下常驻服务。

后续即使默认shell还是Node24，也可使用项目包装器：

```sh
bash scripts/run-with-node.sh npm run check
bash scripts/run-with-node.sh npm run dev
```

若已自行选择`.node-version`的相同Node版本，可直接运行对应npm命令。`dev`执行真实TypeScript Host并监听源文件；生产命令是先`npm run build`再`npm start`，同样可通过包装器运行。Ctrl+C正常关闭本实例。

默认监听 **127.0.0.1:4319**。只有只读`GET /api/health`和`GET /api/workspace`；根路径/任意文件路径/业务CRUD均未实现，返回明确JSON错误，不存在产品首页。浏览器目标模块输出为`dist/client/index.js`，依赖由将来的React产品入口组合；本轮没有把Node HTTP测试称为浏览器或v13验收。

| 配置 | 默认及规则 |
| --- | --- |
| `AURORA_DATA_DIR` | 显式指定时必须绝对路径；默认Linux为XDG_DATA_HOME/OptraCall-Aurora或用户`.local/share/OptraCall-Aurora`，macOS为用户`Library/Application Support/OptraCall-Aurora` |
| `AURORA_PORT` | 默认4319；整数0–65535；0用于隔离测试时让系统分配端口 |
| `AURORA_HOST` | 仅127.0.0.1；本轮不开放远程HTTP或认证服务 |

代码与持久业务数据分离，默认不使用仓库内或旧`.optracall`数据。I01将`aurora.sqlite`扩展到schema2：一个稳定workspace、独立Case/Project/Task根、编号、事件和操作回执，初始业务为空。完整核验的Aurora骨架schema1可事务升级，保原workspace身份；这不是旧OptraCall数据迁移。`contents/`、`staging/`、`native/`、`derived/`当前无会话或知识内容。高版本、损坏、外来/零字节库及非预期schema明确失败并保全，不静默重建。

任何SQLite打开前先拒绝待处理的`-journal/-wal/-shm`侧文件，防止验证身份之前自动恢复并改写现场；既有库先只读核验身份/schema/完整性，再打开写连接。I01采用SQLite默认回滚日志短事务，没有自动恢复/WAL流程，后续由I06明确处理。目录祖先仍拒绝自定义符号链接；macOS仅规范化实际匹配的系统`/tmp`和`/var`别名。无备份/恢复实现，不把初始化当I06完成。

## 服务与未来领域接线

Host先完成bootstrap再监听，GET无创建副作用；端口失败释放存储。Host/Origin限定实际loopback端口，拒绝任意CORS和任意文件/数据库路径；错误不返回底层栈或绝对路径。关闭正常排空，未完成客户端连接有界回收；不产生任务操作或盲目重试。

I01在Host内部组合根创建/读取/名称CAS，actor取本机实际操作者；每个根repository守表写权，应用command协调根、事件、编号和回执短事务。未开放业务HTTP/页面，也未实现Brief；内部Task根不代表完整I03创建。后续领域沿同一command边界接UI/Pi/API，无泛型JSON仓库或任意status PATCH。Pi、知识准确版、云发布副本、Semantica派生图和外部执行各守权威。静态导入约束不替代I05真实集成验证。[I01规格/验收](../openspec/changes/cpt-i01-root-models/spec.md)单独追踪。

正式v13布局/导航/主题/Case和Task页面留I07。后续有可见UI时照常实际阅读冻结基准、映射生产组件、截图对照和执行PR前确认门禁。本轮React层没有可见DOM，因此没有新的产品视觉可验收。

## macOS 手动运行

完成本机 setup 后使用仓库根的三个可执行 `.command`；详细行为、配置、日志和失败处理见[macOS 启动器](macos-launchers.md)。正常启动不安装或构建；初次采用新启动器代码须在干净版本运行 setup 生成带完整提交身份的构建。

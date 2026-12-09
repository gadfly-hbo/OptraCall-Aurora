# 工程骨架与本地运行

**MAIL当前候选（工单36）：** 默认产品入口演进为`/mail`，根`/`进入信箱并可恢复合法上次位置，原Case/Task/Project历史深链保留；新增只读`/api/mail`，不新增业务根/表/写权或改变schema11。仓库command固定URL同步，不自动更新两Mac。以下I02及原阶段说明保历史身份；完整交付以工单36为准。

2026-12-05。本轮实现已确认开发计划第2步：可安装、检查、构建、启动并保存初始化元数据的底座；业务闭环和正式产品页面在后续切片实施。实际验证/交付状态见[本轮任务](../openspec/changes/engineering-skeleton/tasks.md)。

## 目录与工具链

| 路径 | 当前职责 |
| --- | --- |
| `src/server/` | 唯一Node本地Host、配置、SQLite bootstrap、I01根模型、领域typed command与同源HTTP |
| `src/client/` | 保原typed client/provider/bootstrap，另有I02-A显式React DOM产品入口、C/P页面、主题、受控表单及I02-B决定/反馈/摘要 |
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

默认监听 **127.0.0.1:4319**。I02-A产品入口为`/cases`及C/P深链，静态JS/CSS/HTML白名单；根`/`仍404，工作台未实现。保留health/workspace只读接缝，新增management目录/详情/原操作查询、Case准确记录及受同源保护的显式写命令。普通模块`dist/client/index.js`保持无DOM副作用，产品`app.js/app.css/index.html`独立构建。实际浏览器与UI门禁见[Case/Project切片](case-project.md)，不能从旧骨架HTTP检查推导视觉一致。

| 配置 | 默认及规则 |
| --- | --- |
| `AURORA_DATA_DIR` | 显式指定时必须绝对路径；默认Linux为XDG_DATA_HOME/OptraCall-Aurora或用户`.local/share/OptraCall-Aurora`，macOS为用户`Library/Application Support/OptraCall-Aurora` |
| `AURORA_PORT` | 默认4319；整数0–65535；0用于隔离测试时让系统分配端口 |
| `AURORA_HOST` | 仅127.0.0.1；本轮不开放远程HTTP或认证服务 |

代码与持久业务数据分离，默认不使用仓库内或旧`.optracall`数据。I01建立schema2根/编号/事件/回执；I02-A扩展到schema3，添加C/P变更事件和逐轮结束/重开依据。I02-B候选扩展到schema4，添加不可变决定/反馈版本、准确摘要更替及同源事件。I02-C候选扩展schema5，添加Project节点/约定不可变版本及同源事件。初始业务为空；完整核验的Aurora v1/v2/v3/v4可事务升级，保workspace及已有根/历史/回执，这不是旧OptraCall迁移。文件职责目录当前无会话或知识内容；高版本、损坏、外来/零字节库及非预期schema明确失败保全，不静默重建。

CASE-TRANSFER当前实现将精确Aurora schema1–10增量升到11，新增Case节点／共同约定和准确引用，保留原Project表、旧JSON与原身份。写锁内、任何升级DDL前固定SQLite和contents/staging/native/derived副本，校验表行摘要与文件hash，完成同步后才发布副本目录；失败停止升级并保留原库／部分副本。仅在隔离合成数据中验证恢复；完整备份管理、自动恢复及真实设备采用仍未交付。`/api/cases/:id/planning`提供真实读取／写入，准确历史沿recordId/version读取；原Project API只读，历史原operation回执可核，新写入返回PROJECT_RETIRED。


任何SQLite打开前先拒绝待处理的`-journal/-wal/-shm`侧文件，防止验证身份之前自动恢复并改写现场；既有库先只读核验身份/schema/完整性，再打开写连接。I01采用SQLite默认回滚日志短事务，没有自动恢复/WAL流程，后续由I06明确处理。目录祖先仍拒绝自定义符号链接；macOS仅规范化实际匹配的系统`/tmp`和`/var`别名。原骨架阶段无备份/恢复实现；当前仅有上述升级前固定副本，不把初始化或该副本机制当完整I06备份产品完成。

## 服务与未来领域接线

Host先完成bootstrap再监听，GET无创建副作用；端口失败释放存储。Host/Origin限定实际loopback端口，拒绝任意CORS和任意文件/数据库路径；错误不返回底层栈或绝对路径。关闭正常排空，未完成客户端连接有界回收；不产生任务操作或盲目重试。

I01建立Host内部根能力，I02-A让C/P轻管理UI与HTTP复用同一typed command；actor取本机实际操作者，每根repository守表写权。应用command协调根/事件/编号/回执及结束依据短事务，无泛型JSON账本或任意status PATCH。Brief与完整Task创建未实现；Pi、知识准确版、云副本、Semantica与外部执行各守权威，静态导入检查不替代I05真实接入。[I01](../openspec/changes/cpt-i01-root-models/spec.md)、[I02-A](../openspec/changes/cpt-i02-case-project/spec.md)与[I02-B候选](../openspec/changes/cpt-i02b-case-records/spec.md)验收分别追踪。

I02-A包含首批v13壳/主题及C/P轻管理页面，已实际浏览器阅读冻结基准；原型数据/模拟逻辑不迁入正式账本。生产截图、独立视觉矩阵与用户PR前确认仍按当次候选核验。Task及其他领域页面留后续I03/I07；首批UI不代表完整v13、完整I02或manual闭环。

## macOS 手动运行

完成本机 setup 后使用仓库根的三个可执行 `.command`；详细行为、配置、日志和失败处理见[macOS 启动器](macos-launchers.md)。正常启动不安装或构建；初次采用新启动器代码须在干净版本运行 setup 生成带完整提交身份的构建。

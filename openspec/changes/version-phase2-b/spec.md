# B · 目标声明与开发编号

[工单 #298](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/298) · [正式规则](../../../docs/version-management.md) · [A 包结论](../version-phase2-a/result.md) · [执行清单](tasks.md)

产品负责人已确认第二阶段 v0.1 P1–P6、A 结论及仅 B 的开发、隔离验证和 GitHub 工程交付。输入 SHA-256 为 `00f32f29b43d015638b3eb325d6106e421b339e2bf74dd58e5fd23c956bd7f52`，§3.2、§5 B、§6–7。基线 main `14e23788057aa0e9472b89be6fe7dfb1a44c872c`。Codex PM 单写入。

- T02　仅可信 main 第一父链上的干净提交 S 可编号。N 从根到 S 含两端，后续推进不影响。同一 S 在两处实测。仅官方 main push 补提交历史且必须验证当前 SHA 和序号，保留 CI 作业名、权限、检查及预算。记录耗时和增量。
- T03　普通构建离线读本地证据，无隐式 fetch 或受跟踪写入。任务分支、PR 临时合并、浅历史、来源不足、脏树或目标未定输出开发身份和原因，保留可证提交，不分配 RC。短 SHA 仅展示。
- T04　根 versions.json 只允许格式与两产品目标，每项为规范三段非负整数或 null。aurora 规划 0.2.0，workbuddy 规划 2.1.0。独立端工程包与两处锁根一致，目标未定保留工程包元数据。插件单独变化不联动。候选检查保留五文件、Pi 与依赖约束。握手误改应能检出。

仅改根声明、package.json、package-lock.json 根版本、scripts 共用版本读取和 verify-candidate.mjs、对应 tests/engineering、CI 与本目录。复用现有 npm、Git、构建和检查入口。Host 负责确定性校验，正常构建无需手工编序号，不接管 Agent 方法，Pi 和 Semantica 无接入变化。不调整 UI、协议、数据或 SDK，故无 Demo、截图及设备操作。止于命令行开发身份，清单与安装核验、发行登记、真实标签和运行展示不在本包。回退须一并还原声明、工程包、校验和集成入口。

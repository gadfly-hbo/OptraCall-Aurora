# 双 Mac 初始化与手动启动器

输入：2026-12-05 用户本轮明确请求；工单 #3。基线 eaeaf2402221bd66bb6e4de6fbe717e0a7e0e32d。用户已授权本机必要 macOS 实施、SSH mini 初始化、适用工单/PR/CI/main 交付及两机采用；后续开发以新云环境为主。

- M1：两台各自原生 setup、精确 Node、完整 check，main 单向采用；不复制安装产物、不改旧产品。
- M2：三个根 command 自定位、可执行、Finder 精简环境可用；启动不 pull/install/build，真实后台 Host，重复启动报告真实身份。
- M3：正常 SIGTERM 停止；核 PID、完整命令及启动时间，身份未知保留；重复停止幂等、不动其他 Node。
- M4：更新前核唯一 origin、干净 main、最新远端完整 SHA、对应 ci.yml/main/push 的最新 run 及矩阵作业成功、可快进。预检失败原进程保持；通过后正常停止、仅快进已核 SHA、setup 按锁安装/check/build、启动并核 health、workspace、构建身份。中途失败明确报告当前 HEAD 和状态，不回滚数据或盲目重放。
- M5：按数据目录互斥，重复双击和并发不产生重复实例。日志/锁/身份在持久数据的 launcher 子目录，配置 .local/macos/config.json；异常锁保全，不据超时猜测安全。端口默认为 4319，与旧产品分离。
- M6：两台真实验证首次/重复启停、更新、端口占用、无关进程、workspace 重开；Finder 实际操作另记，不以终端/SSH 替代。
- M7：固定完整候选，由独立于全部作者且不继承作者历史的只读上下文复核；PR/head CI/squash/main push CI，然后两台采用同一已核版本。

允许路径：三个根 .command、scripts/macos、构建身份所需 scripts/build.mjs 与 server/shared 合同最小接缝、tests、package.json（测试入口必要时）、本目录、设备说明。无业务功能、无模型/SDK 安装调用、无可见产品 UI；API 仅增加可选构建运行身份，根路由仍 404。UI Demo/截图门禁本轮预判不适用，须非作者核定。

四原则：均属 Host 环境治理；未接线 Agent/SDK 保持原状；用户日常仅双击一次。失败保全业务库、侧文件与原始日志，不导入旧库或 Demo。

## 2026-12-05 用户真实双击失败返工

用户在两台的真实command均遇到Live PID identity differs，Finder验收为FAIL，不能沿用先前终端同环境的PASS。L1：同一真实实例跨中文/英文locale和调用者TZ读取，重复启动、停止、更新预检均应正确识别；创建和观察使用一致的ps展示环境，不改Host或用户全局环境，不降低PID/完整命令/token/启动时间比较。L2：当前存量C语言/系统时区回执仍可读取，保全原字节及业务库，不人工改回执规避身份检查；陌生PID及真实命令/启动时间变化继续拒绝。L3：两台仅保留正式main日常仓库；本次临时工作区交付后经清洁/源码远端/证据保全核验后移除，不要求用户维护第二套安装。云端继续主开发。

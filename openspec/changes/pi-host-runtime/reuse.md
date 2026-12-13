# PI0 复用核对

官方 [1.4.0 发布](https://github.com/earendil-works/pi/releases/tag/v1.4.0) 与 npm 精确版本，校验 tarball 的 SHA512 和内含变更说明、公开 SDK 类型。初始依赖无 Pi。macOS arm64 Node 26.14.0，隔离任务树；保留原树工具链和现用依赖。

gadfly-hbo/OptraCall@418a8f8a2d6c627cd1984a4e87924b1349228bb2 经 GitHub 逐一读取 11 份旧源码，全数与 platform-reuse-assessment/evidence/source-inputs.json 的 SHA256 一致。作者 prep/ru-inputs.json 保留路径、Git blob、大小及比对。RU17、BE13/15 抽取 config-store 的限权和配置快照、native-session-snapshot 的所有权与限界、agent-sessions 的不透明资格和占用思路。project-runtime 仍装配旧业务，按职责重接公开 SDK。FE15 的 ModelSettings 旧 DTO 不迁用。EN04/05/06 沿 check-agent-session-boundary、check-pi-sdk、synthetic-provider、tool-provider、host-process、session-events 的边界和异常场景，以 Aurora 现有门禁和真实 Host 路径适配。旧默认模型、凭据、业务执行和旧 owner 均不迁移。

[2026-12-13 新指定](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/86#issuecomment-7667658723)为官方 [Pi 1.10.0](https://github.com/earendil-works/pi/releases/tag/v1.10.0)。初始 1.4.0 实装后审计高危门禁失败，3 critical（含聚合）、1 high、1 moderate。原锁和失败留存，不使用 override。1.10.0 沿 npm 原件重新核，审计通过高危门禁，仍有 minimatch 11.0.9 及上游聚合 2 low（[GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)）。不开放任意 glob。历史台账及冻结 CA23/EN10/BE15 原述保留，版本按本次指定。

对照官方 1.5.0 至 1.10.0 CHANGELOG 及公开声明。新开和恢复始终显式指定 sessionDir，避免 open 后 fork 默认目录变化。网络失败与重试不能按 after_provider_response 次数推断成功。复用静态目录和实际模型能力，不跟随默认模型变化。空工具清单禁用 MCP，高级配置不授予扩展或命令权限。

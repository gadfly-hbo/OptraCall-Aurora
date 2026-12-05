# 独立存储修复复核：PASS，F-S01/F-S02 CLOSED

固定v2：`eeea22d16ea4397dd5b28ba8784b33d866cdea2c`，tree `27f747050413e1917c31b735f9f49dc008f2e3d7`。对初轮FAIL的受影响复核；初轮报告和原始fixture保持原字节，没有追改历史结论。主repo/Git只读；实际执行从原字节archive `/workspace/aurora-skeleton-independent-checkout-v2` 导入，探针、数据及输出只写`review-work/security-followup`，报告只写本文件。

先读取v2的storage实现、永久测试及result/tasks相对初轮差异，再按SK02独立导出恢复写入之前拒绝、全部现场保全、路径创建前检查的预期。作者新增3个回归的PASS没有替代独立验证。

## F-S01 CLOSED：验证前自动恢复写入

实现现于任何SQLite打开前用lstat拒绝`aurora.sqlite-journal`、`-wal`、`-shm`（包括孤立侧文件）；既有无sidecar数据库用readOnly打开。明确报需显式恢复，不回退空库、不在本骨架自动修复或删侧文件，符合SK02保全边界。

独立Node25.9和26.14分别把初轮完整未动原始fixture复制至新目录，调用v2，并递归记录调用前后文件集、类型、长度、SHA256。结果均拒绝且全部完全不变：

- `aurora.sqlite`：8220672字节，SHA256 `63455479caf128b60b5de594202f9f7c93d6f4a264d46a33e55432de251fd4bb`。
- `aurora.sqlite-journal`：8533520字节，SHA256 `9516995f4fc2d9537be04989a107d5ffc8f211eba0da610e1a3a42918af401da`。
- 文件集仍仅以上两项，没有创建四个存储目录，没有删除或重写journal；未动原始fixture也另核完全不变。

独立对无DB的journal、wal、shm孤立侧文件逐项构造，均拒绝且文件集/字节不变。正常新建再重开也独立验证：workspace身份稳定、所有文件字节不变，未因只读策略破坏本轮已实现读服务。

## F-S02 CLOSED：祖先symlink重定向写入

实现现先逐组件lstat完整dataDir祖先，从根开始拒绝symlink/非目录，在此之后才mkdir及触碰DB。独立两版Node均构造祖先symlink→含原文件的目标目录，传入链接下尚不存在的多级子路径，结果在创建前拒绝；目标原文件SHA和递归文件集不变，没有新建子目录或DB。

macOS仅在真实`process.platform === 'darwin'`时，候选path确实位于`/tmp`或`/var`之下、该绝对系统alias确为symlink，且其readlink解析结果精确等于`/private/tmp`或`/private/var`时才做前缀归一化；随后仍执行全祖先检查。普通用户symlink没有白名单，假alias/不符目标不会被归一化。静态设计符合修复要求。此次Linux环境未执行真实macOS别名路径，保持NOT_RUN；未声称macOS采用通过。

## 实际命令及结果

- Node25.9运行`review-work/security-followup/probes.mjs`：exit0，结果`v25.9.0/results.json`，日志`probes-node25.txt`。
- Node26.14运行同一独立探针：exit0，结果`v26.14.0/results.json`，日志`probes-node26.txt`。
- 在v2 archive用Node25.9执行`node --test tests/server/*.test.ts`：exit0，20/20，`server-node25.txt`。
- 在v2 archive用Node26.14执行同一命令：exit0，20/20，`server-node26.txt`。
- 只读核主repo`git status --porcelain=v1`：exit0，无输出。

两版探针均从最初保全fixture复制，彼此独立，没有把经旧实现恢复过的损坏后现场当原始输入。新增永久测试通过Node子进程自SIGKILL构造真实hot rollback journal，并校验hot header与所有字节保全；可持续运行且不依赖Python/私密材料，测试覆盖有意义。

## 范围及限制

没有新未关闭的受影响发现。初轮extra view接受的边界观察没有因本修复改变，仍未证明本切片产生额外真实写入/破坏，不升级为阻塞；后续新增写能力需重新核schema和触发器边界。未验证并发文件系统攻击/TOCTOU，不把本检查当敏感数据沙箱证明。

此结论仅关闭F-S01/F-S02并验证存储修复及后端回归；完整候选、工程边界F-T01、UI适用性、远端CI和最终Git交付由主独立复核另核。Pi/Semantica、真实模型/云/设备及产品UI仍未实现或未现场验证，未推导完成。

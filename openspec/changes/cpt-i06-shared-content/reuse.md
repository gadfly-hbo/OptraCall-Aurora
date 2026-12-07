# I06F 复用来源与实际采用

沿参考索引/provenance/旧评估，固定旧仓gadfly-hbo/OptraCall提交418a8f8a2d6c627cd1984a4e87924b1349228bb2；实际GitHub base64来源回执7452947922。

- BE10 src/host/project-data-context-io.ts：6430bytes，blob4d959e84df422366df76cfc7010bcfec1788e74f，SHA25666ee0ffac45d6c3a9671217080af34707bf3b54ff6284e575443f840b7f95554。本轮已再次读完整原文件，拟抽bounded fd read/前后身份/独占写/fsync，剥离canonicalDataContextValue、旧relative目录与JSON写账本。
- RU03 src/host/enterprise-materials-store.ts：29725bytes，blob7cf3d47acbc92b1ac1425dd0f5d48be335e46042，SHA25664d29f6fd6e138700470622ac68595233dd5b115e09aac0e3c8203da702ca936。前序已读相关safeRead/writeExclusive/verifiedFile/freezeExact闭包；本单仅参考“先核已有准确目标和原载荷再看当前”原则，较弱的同步安全读和catalog/index/旧企业材料/Case sidecar不迁。
- 本仓BE02可靠operation/CAS/COMMIT未知隔离已有新验收，拟仅等价抽离以供内容服务共用root_operations；意图是未提交请求定位，不是第二正式回执/业务账本。正式关联仍同一本SQLite短事务。

当前尚未迁入或完成新验收；最终补实际文件/改造/依赖/验证与不采用项。无新增第三方依赖、官方SDK或真实服务。FE07/08没有当前可见UI消费者，此单不迁空组件；后续真实I04/K入口按需核源。


实际采用：src/server/content-files.ts精选BE10的O_NOFOLLOW/打开fd前后dev/ino/nlink/size/纳秒时间、有界chunk读、独占写和文件/父目录fsync；增加生成目录身份检查、读O_NONBLOCK/目录O_DIRECTORY、信号资格、真实SHA256/长度、整个非空目录原子发布与不可覆盖目标。未搬旧relative目录、canonical/atomicJson账本或旧业务错误名；原件已按原字节/hash公开封存于evidence/reuse-source，原JSON记录仍是读取当时的状态不追溯改写。

src/server/reliable-operations.ts从本仓BE02抽离canonical/requestDigest/短事务/root_operations/COMMIT未知隔离，root-commands等原消费者继续共用；schema8内容意图仅占位原请求和独立target，不存第二正式结果。新增互斥操作号保留检查，现有根和内容共用一份receipt/connection quarantine。14抽离时漏typeof字符串检查的真实反例已保留，恢复原严格校验；无盲目新弱化。RU03仅参考freezeExact先核已有准确目标原则，不迁其JSON Store或弱于BE10的safeRead。

依赖/锁/官方SDK/CI未变，没有新增SDK或自造Agent Runtime。产品布局/样式/JS实际字节仍与main基线相同，仅独立bootstrap API schema guard 7→8。最终完整候选与非作者实际验证另核；不能从迁入或旧PASS推导新服务验收。

完整候选5868的实际复用/四原则已由冷上下文非作者核定PASS（evidence/independent/5868d32/report.md）；旧原件bytes/blob/hash一致、完整闭包读取及采用边界已独立复查。此结论限当前实际共享文件调用链，不代表后续I04/K/Pi/Semantica/备份消费者完成。

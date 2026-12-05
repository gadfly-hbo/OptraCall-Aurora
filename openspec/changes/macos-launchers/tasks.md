# 任务清单与结果入口

- [x] M1 设备、空目录、SSH、当前main核实与两机原生setup；精确Node26.14.0和要求的check完成。
- [x] M2–M5 确定性负例、最小实现、两机完整40项及隔离真实入口；初轮FAIL与修正保全。
- [x] M7 最终代码8da42576be20d7402902cbd99eae01627187ce5b非作者CLOSED PASS；UI无可见影响门禁不适用，四原则通过。

PR/head CI/main push CI、正式两机main采用/真实成功更新、M6正式启停与Finder实际结果属于源码冻结后的交付/设备阶段，逐项实际状态在[工单#3](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/3)回填，不从上述代码PASS推导。正式设备首次采用前本轮默认数据目录均不存在；仅初始化Aurora自己的稳定workspace。

原始本机证据保存在用户Documents/Codex/2026-12-05/Aurora-launchers，由本轮工程Agent保管；可复核脱敏结果与原复核报告在本目录evidence，报告内引用的本机临时fixture不冒充公开附件。独立复核者已实际读取必要作者证据，最终报告核原报告/日志摘要一致。后续完整提交、实际CI、设备运行与Finder结果由工单维护。

## 真实Finder失败后的返工

- [x] L1–L2 跨locale/TZ真实负例、最小修复、两机40项回归、c06代码独立PASS；旧回执跨环境实测保全。
- 正式PR/head/main CI、两机受核采用、L3移除两台临时worktree及最终运行/数据身份由工单#3在实际执行后回填；源码冻结时未执行，不推定完成。
- Finder重新实际双击结果仍按用户反馈/工单单独记录，不以修复后的终端回归冒充Finder通过。

# C2 固定证据

产品为`7ebccc0731ffe559f4ab428384bb97dd22323229`；base→C2完整83路径manifest SHA256 `50a16ff5a935d8b6b4e8df004a684a629de6b38e53cea08f92a5b37e490dd1f3`。本目录为交付证据，不重新标记原C0/C1运行，也不改变产品/测试/构建/配置/冻结输入。

- `screenshots/`：15组实际C2 PNG/JSON及index；全为合成数据，root逐张亲看。Task GET等待与恢复状态为真实请求时序，不是样式注入；离线health为故障前记录。
- `ci-c2.json`：真实C2 source push CI与7475ed4原98/99 FAIL；不是PR/main CI。Node26核心193/浏览器100、Node25核心193（浏览器按原workflow不运行）。后续元数据新head仍须核实际CI。
- `author-history.tar.gz`与index：45份作者静态原件，包括原CI FAIL、因果RED/GREEN、无dist冷check193/完整100日志、实际CI完整日志、截图脚本/图/身份。归档成员为`author/`下相对路径。
- `independent/review-c2.md`与`evidence-index-c2.json`：非作者原报告与53份静态证据原索引，逐字节复制；本地定向MAIL12/共享Brief12/核心14、前后反例/读失败/存储读写拒绝/忙碌与原键恢复，完整193/100是作者及实际CI，不混记。
- `independent-history.tar.gz`与index：53索引成员（已含报告）加原索引共54份，成员为`independent/`下原相对路径；含初版/二版夹具及脚本错误，原失败保留，不当产品RED。短暂390侧栏过渡图明确不用作稳定视觉结论。

固定文件hash见本目录`SHA256SUMS`（不包含自身及后续移交元数据复核报告）。归档已逐成员字节数/hash读回；排除临时clone/runtime、SQLite、浏览器profile、原Git现场及原附件ZIP。root为持久证据保管责任方，接收者可从Git取固定文件、校验后提取相对路径原件；本地临时路径不是唯一保留位置。当前候选用户确认、PR/最终head/main、合并/结案、设备采用均另记，两Mac未操作。

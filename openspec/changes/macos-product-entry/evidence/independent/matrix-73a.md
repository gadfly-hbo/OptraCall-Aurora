# 73a 独立验收矩阵

完整候选73a290bb59597b182211d9f2241de27a2740a46b；基线main bb8d42ad64dffe2f1bafffed67707823eb1dde00；实际生产受验7b32697273e6d6de06d1888e13a2323174401904。新Spec来自工单15正文/7440914560；原7b/原MUI01字面FAIL仍在review-report.md及old-update-stdout.txt，不追写PASS。

| 条目 | 独立预期 | 代码/真实路径 | 运行或原件证据 | 结论 |
| --- | --- | --- | --- | --- |
| MUI01 | 核已建Host与准确health/cases后，用本机实际端口默认浏览器请求；新版终端有URL | instance在runLocalHost后调用openProductPage；launcher health加入productUrl | 新73a目标7项PASS；原command真实端口/URL；native-path首个系统open单参数；7b实际生产/cases浏览器 | PASS受控范围，Mac实见未验 |
| MUI02 | 旧launcher首次更新加载新worker，一次自动打开，无需第二次点击；旧stdout保原格式，log有URL结果；重复start不新开Host | 旧内存update/start→实际Git快进→新版instance；既有launcher分支单独reopen | 精确bb8旧fixture bytes/hash；同workspace/目标commit/health；新永久断言oldRunning.port正确、url undefined；唯一product_page实际URL/有效结果；old-worker替换probe0≠1因果RED | PASS新准确合同；原7b字面FAIL保留 |
| MUI03 | 有限loopback固定URL，无shell/任意URL；HTTP不redirect；身份/锁/CI/源码/保全不削弱 | productUrl1–65535整数；execFile /usr/bin/open [url] 5s；fetch2s redirect:error；原guard/更新路径不改 | 5个helper正反测试；真实command身份/锁/locale/CI等；native-path实录 | PASS |
| MUI04 | stop/冲突/错误身份/占端口/预检/构建启动失败不打开；native失败保Host/数据，给手动URL/原因；成功只说requested | 成功路径外无helper调用；helper catch返回manual，无close/kill/业务写 | command真实负例及setup失败/超时保锁；模拟darwin真实既有实例ETIMEDOUT返回running+manual，PID/health仍在；unit ENOENT/ETIMEDOUT | PASS受控范围，Mac原生NOT_RUN |
| MUI05 | 新实例一次；显式重开可再请求，取receipt实际port；Linux不native；无业务改写 | instance单次await；既有分支用current；固定GET及open | 新73a 7项；native-path初次1、重开2；其它配置端口仍实际port；Linuxmanual | PASS |
| MUI06工程验证 | 原始失败真实保全，因果RED有效，核心/构建/smoke/生产路径完整，非作者范围核定，CI/设备分开 | 86核心/类型/边界；真实本地Git/HTTP；作者7b固定产品；新增断言不削弱 | 独立86 PASS、73a目标7 PASS、生产定向1 PASS+11组身份图；作者7b build/smoke/21浏览器日志；18作者manifest均重算、原stdout逐字节归档 | PASS已到阶段的工程验证；最终PR/head/main CI待实际完成 |
| UI门禁 | 按实际差异核，不按目录豁免 | bc6→7b→73a src/HTML/CSS/build/依赖/冻结输入零改；固定/cases已批准 | 7b三客户端产物hash=bc6批准截图；独立实际浏览器/图片；原I02-B确认和非作者回执 | 旧视觉确认/原图可沿用；无需新视觉候选确认；新增打开行为单验 |
| 四原则/权限 | Host环境治理、Agent自主、复用Pi、减少操作 | 只对本Host默认浏览器交接；无会话/模型/业务编排、无SDK/依赖改写或第二Runtime | 全调用链与runtime diff；测试数据隔离；没有新legacy/TTY探测/第二控制通道 | PASS受影响范围 |
| 同源I02-B | 仅真实已交付范围提高状态，其余留未完 | 7行delivered/5行partial；I02C依赖I02B；合同、计数不改 | GitHub PR14 merged/head912/mainbb8同树、mainCI47537121736成功、工单11最终回执；JSON字段diff | PASS |
| Mac设备 | 用户手动采用；Agent禁访问 | 无设备操作，无全局默认浏览器/locale更改 | 无访问/更新/安装/切换记录；全部native为受控stub | NOT_RUN，不属于此PASS范围 |

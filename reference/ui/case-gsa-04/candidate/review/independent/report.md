# LC-04-c1 冷独立复核

结论：本轮「左侧栏收起＋星图全屏、Esc返回」设计候选可交付用户审阅，未发现本范围阻断。具体UI仍待用户对本候选确认。此结论不恢复生产／正式迁移／产品对齐回归与截图验收／I04D／两Mac／PR／CI，也不将前身SG或B40/E65/G48/KC48整体验收记为通过。

受验HTML SHA256：`d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2`；manifest：`8fb1eae1d06251e92db339ab88e430db87c77e20b6399601240343dbca4c4038`。153固定项只读；独立新增仅在本目录，scratch仅保运行脚本／隔离重建副本。作者已停写，复核者未参与实现／方案评估；先读工程规范、spec、README并写[独立预期](expectations.md)，其后才读作者记录。

| 验收 | 独立结果／实际证据 |
| --- | --- |
| LC01 | PASS。1440桌面240→76px，主区获得164px；名称title/aria、数量、全部9个原导航、键盘展开与品牌恢复可用；路由保持收起。1024亮暗画面已核。 |
| LC02 | PASS。dark/en/收起合并保存，reload恢复；当前04及03原设备／业务key隔离。受控setItem拒绝后只本页展开并显示未存，重开仍原收起。900/390为255px抽屉，正反Tab焦点圈、关闭及Esc回导航按钮通过。 |
| LC03 | PASS。真实点击调用原生API，4次均记录激活为true、目标HTML；真实`document.fullscreenElement === document.documentElement`。工具、筛选、图例、对象列表、详情和退出保留。拒绝及fullscreenEnabled=false分别受控验证，仅明示“页面专注”。 |
| LC04 | PASS。Esc、按钮、真实document.exitFullscreen三种退出同步；选中c:c01、范围c01、查询“新客”、过滤、120%缩放、平移、临时拖点保留；焦点恢复全屏按钮、滚动135px恢复。390详情Esc仅退出全屏，选择保留，详情退出按钮等价。刷新不申请。 |
| LC05 | PASS。原生中选择／过滤／主题与resize重绘保持HTML原生全屏；打开原Case／回信箱清掉全屏布局和overflow。foreign sg-shell原生全屏不被接管／退出。pending离路由和Esc取消后，由诊断真实点击原API模拟迟到grant，两者均退出且不拉回星图。 |
| LC06 | PASS（本次Demo环境）。1440/1024/390亮暗普通／全屏，900/390抽屉；键盘路径与390详情可用。控件内部scrollWidth/clientWidth及视口边界断言通过，代表截图已亲自查看。小屏图形标签较小，可经对象列表及详情阅读，沿原星图模型。 |
| LC07 | PASS（增量影响）。103 source＝98原字节＋app/base/global-state三变＋两新；star-map及读取资格／业务命令未变。隔离重建2,629,942字节完全相等。侧栏单独及全屏正常／失败操作前后非personal/lastSaved业务快照不变。未安装依赖／SDK，未调用模型／云／渠道／设备／GitHub。 |

[独立证据索引](review-results.json)整合17组本轮焦点检查，保留各组原始来源；不以计数代替上表范围。[最终三组原始结果](browser-results.json)、[首轮原始探针](browser-first-probe.json)、[完整浏览器脚本](browser-review.mjs)。页错及外网尝试均为0。执行入口为主仓`bash scripts/run-with-node.sh node <script>`；浏览器为已有Chromium 156、Node 26.14.0，经私有127.0.0.1 HTTP提供固定HTML原字节并阻断外网。

首轮三项断言失败保持原raw：英文既有翻译把提示“保存”替为“Save”；焦点在下一帧恢复但探针过早读取；遍历知识页触发既有asset懒归一化。针对性复验明确提示／等待实际焦点，并以[03与04同导航对照](navigation-inheritance.json)验证10条asset差异逐项相等；新侧栏单独及全屏路径仍断言业务不变，未删除数据覆盖来换绿。[后续探针](browser-followup-probe.json)的旧`businessUnchanged`标签仅指侧栏动作，不指跨导航全部state；最终结果已明确拆分。[序列化探针](browser-serialization-probe.json)保留undefined字段在JSON省略导致的断言失败，比较序列化后相等。初始脚本语法错误未启动浏览器，不作为产品RED。以上均未修改候选。

[静态来源／重建报告](static/report.md)和[153项原始清单核验](static/integrity-results.json)另列。03原HTML仍29ed1c2f…；当前history中56021ae…真实迟到RED及旧03 FAIL保留，不挪为PASS。首次静态inventory探针误排嵌套manifest，也在其报告保留并纠正。

四原则专项：新增只治理设备阅读空间／浏览器展示与取消，复用原Demo设备偏好、投影及浏览器能力；不编排专业方法，不新增Agent Runtime或用户逐项维护步骤。全屏不存为授权或业务状态。

[图片查看回执](image-review.json)列出已亲自查看的代表原图与观察；[末次固定身份与链接回读](final-check.json)记录交回前153项、source及报告相对引用检查。未跑Mac file://、操作系统原生屏幕、真实触屏、跨浏览器、屏幕阅读器或生产路径，以上不从本次Chromium结果推导。

复核交回后停止写入。

# 已确认04：实施者真实浏览器阅读

2026-12-08，root在UI编码前亲自操作并查看原图。输入HTML d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2，完整随仓04原字节不改。

Cloud Desktop控制入口两次返回 `the gaas-browser node_repl sandbox cannot be disabled`。本项目已装Chromium实际启动；file协议被管理员策略拒绝后，按普通Web资产方式在Cloud的127.0.0.1:4320只读提供冻结目录，浏览器经HTTP正常加载；未修改浏览器政策／权限，不访问Mac。使用独立合成profile与1440×1000视口，headless模式明确记录，不冒作共享桌面交互。

真实点击撰写任务：默认Case为空、策略空且disabled、名称必填，owner可空、正文可后补；填合成名称／正文后创建，同一Task详情显示独立任务和Brief v1，刷新保存仍在。经全部任务→阅读区→完整任务页进入该Task，点击关联Case，确认表单显示主Case、可选策略、保留身份／说明书／历史且不自动带约定／交接的提示，并实际提交S=null关联。

DOM/CSS：modal wide宽740px，普通关联modal560px；header/body/footer分区，任务名称、form-grid两列Case／策略、hint、owner及textarea，底部取消／蓝色主按钮；Inter／系统中文字体、蓝色边框焦点、浅背景、16px圆角。来源为实际DOM、computed CSS和亲看截图，不读取mock Store替代交互。

生产映射：TaskForm名称先行、可选Case（默认独立），策略本切片不接；主Case关联使用同表单/命令和原请求恢复；TaskDetail明确无父与失读分态；Brief／manual继续实际API。旧App外壳、Project兼容及完整邮箱布局在后续包，不能把本包称全04已实现；自办完成／G/S不提供伪成功。真实产品截图仍须本包候选另行展示和确认。

原始阅读日志见[evidence/author](evidence/author/)，设计截图与产品截图分开归档；首次关联脚本因仅点阅读卡、未进完整Task页而超时，已按真实入口修正，原失败保留。原型浏览器保存仅为设计证据，不是SQLite／产品验证。

视觉记录更正：首次作者文字误记圆角为12px，非作者直接读取04实际DOM/CSS为16px，已按16px及Inter优先的系统fallback栈对齐本包TaskForm。保留首轮原阅读日志及旧截图身份；产品不新增远端字体请求，实际字形使用设备已装字体。

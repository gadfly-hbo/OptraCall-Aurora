# I04A 实物与冻结映射

产品来源固定 `cf030b305b9359a4182e99d010202029309fab3d`；[21张原图与身份](evidence/product-cf030b3/identity.json)保留实际URL、1440×1000/1024×900/390×844、浏览器、时间、schema16、Host及三份客户端资产hash。root实际查看这些状态并对照[实施前04阅读](browser-reading.md)，不用文字或总PASS代替看图。构建dirty=true仅因原上传ZIP仍未跟踪，tracked代码固定；独立clean clone同源资产核验另见冷报告。后续纯记录提交不改变运行代码、构建、依赖、配置或冻结输入。

| 冻结及条目 | 生产入口/真实接线 | 实物/操作与差异 |
| --- | --- | --- |
| 04交付页签；AC02/03 | Task/MAIL的DeliveryPanel→AcceptanceFacts；准确delivery/version及原Brief/交接来源 | 01/02/06/07：沿740px居中dialog、header/body/footer、原要求折叠、三种结论、通过可空、仅本份/完成选择；实际bytes/权限不足禁止通过，阶段/旧轮不冒充当前完成。 |
| 04补充与传达；AC04/05 | 同准确交付追加gap，再记录copied/sent/reply；原范围补交沿现receive command | 03/04/05/14：保原要求/原件/缺口/独立人工事实。最新换合同则原范围补交独立保留，不替换新成果。原型模拟发送不迁入生产，未连接渠道准确说明人工登记。 |
| 04验收更正；AC06 | 同dialog追加corrects/原因，保持状态或显式reopen | 08/08b/09：原因必填、原事实不改，实际完成来源和closed准入重核；重开不表示外部重新执行，验收不自动Case/G/知识生效。 |
| 04专业审阅；AC07/E11-5 | 同TaskForm保稿；标准Task创建原子绑定原交付；实际审阅意见准确关联 | 10：保持新Task表单布局；冻结mock只开空稿，生产按批准合同预填来源/名称/正文。打开稿不创建Task/发送/分析，Task done不冒充审阅意见。 |
| 04Case成果/节点；AC08/CA11 | Case成果metadata及现节点可选依据折叠区→准确delivery/version reader | 11/12：准确版固定不追latest；节点完成不代验收/Task/Case/G。04节点mock只有说明，生产落实已批准可选准确依据，不新增必填步骤。 |
| 04信箱/过程；AC08 | Task保存后App只读刷新同源mail metadata；Task过程/Case成果/准确原件一致 | 07/13：完成后侧栏归档1、SPA归档同一Task；metadata失败显示未知/—，不回滚已保存验收结论，不从本地猜计数。 |
| 04三主题/响应式；AC09 | scoped acceptance-dialog与共用原生Dialog、滚动/键盘/焦点 | 15/16/17：dark390/system-dark1024/light390；header关闭按钮不掉行，固定footer与内部滚动、无横溢出。永久3×3视口主题与Tab/ShiftTab/Esc/返回焦点实跑。 |
| 04保稿/错误/原请求；AC09/10 | 普通draft与冻结pending分开；按原workspace/operation查询后同键恢复 | 18/19：丢ACK保原稿/原请求，核已保存只展示原结果，原POST1次；存储拒绝0POST、多窗各自副本、CAS原稿保留。原型内存状态不作持久化规则。 |
| 原件准确资格；AC02/10/KC边界 | I06F真实bytes/权限与共享representationIsFull逐必需材料核定 | 20：关键excerpt/summary不能被辅助完整文件冒充；仍可查看或记补充，不准完整通过/完成。 |

图号对应[evidence/product-cf030b3](evidence/product-cf030b3)。2026-12-11（Asia/Shanghai）本chat在PR前展示明确cf030b3的07桌面完成/归档及15窄屏更正原图；此前fdfd原图留历史。按用户本轮“开发过程中不暂停确认、每包PR合并后继续，完成1/2停住”执行，没有虚称取得本候选用户产品验收。完整冷非作者报告/矩阵与实际Git/CI以工单48最终回执为准；本文件为合并前固定记录。

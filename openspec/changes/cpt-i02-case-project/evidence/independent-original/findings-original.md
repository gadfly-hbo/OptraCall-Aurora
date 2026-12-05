# 固定候选原始 FAIL

受验候选 42957e269c79846af0251ce5b84f7df064245959；相对 main e4bf57f0c5b43a22edef2f93e1a5f64598cd4b46。

## F01 / P2 目录卡片与项目列表遗漏已确认信息

C04-2 明确名称/状态/负责人/优先级/待处理与任务数/最近变化；P01-2 明确列表/卡片名称、状态、负责人、Case、期望日期、任务单位数、最近变化。CP01/CP08承接冻结布局行为。

实际产品：创建高优先级Case与2027-01-18期望日期Project后切卡片；Case卡片没有优先级和最近变化；Project卡片没有期望日期、最近变化。项目列表把唯一日期列用来显示dueDate，遗漏最近变化。

代码：src/client/app.tsx:60 卡片分支、:61 列表分支。实物截图 product/cases-cards-1440-light.png、product/projects-cards-1440-light.png；真实SQLite读取 card-content.json证明相关值已保存。冻结基准 baseline/cases-cards-1440-light.png含优先级与最近变化，baseline/projects-cards-1440-light.png含日期与最近变化，原误命名project-cards文件实际为列表，明确不作为卡片证据。

影响：用户在已经确认的目录视图内无法比较优先级或交付日期，也不能了解最近业务变化，必须逐条打开详情，增加操作；不属于移除原型数据造成的自然空态。

结论：FAIL。未修复前CP01/CP08的目录信息一致性不能判PASS。

## F02 / P2 合法长负责人导致390px详情/目录溢出并裁掉列表状态

CP08要求390响应式和长文本实跑。真实UI创建name='Name'.repeat(50)（200字符）、owner='Owner'.repeat(40)（200字符），两字段均符合maxlength及Host允许长度，背景为连续文本。

实际：详情documentElement.scrollWidth=1286（viewport390），Case卡片=1305；列表=1193并且table被overflow:hidden裁切，状态、任务数和打开箭头落在右侧不可见。截图 product/long-owner-detail-390.png、long-owner-directory-list-390.png、long-owner-directory-cards-390.png；测量与实际溢出元素在long-results.json，复现脚本long.mjs。

根因：固定候选app.css .person white-space:nowrap且无max-width/min-width/wrap，详情flex子级被不可断词owner撑开；mobile-meta也无断词规则，auto table因长owner扩宽而由外层overflow:hidden裁切。

结论：FAIL。需处理合法长负责人、Case/Project名称/所属Case名称在详情/列表/卡片/历史前后值中的收缩与断词，不应只对背景文本作wrap。

## F03 / P3 创建时无同名提示

C05-2与P02-3明确“重名提示不阻止／同名提示不阻止”。真实创建第二个已存在名称“独立HTTP同名”时，输入后dialog没有任何同名提醒，正常保存产生新ID；允许同名本身符合要求，但冻结已确认的提示丢失。product/duplicate-name-form-390-light.png、duplicate-name-form.txt及edge.mjs保留实际输入状态。forms.tsx仅拼接字段与提交，不读取directory.cases/projects作名称提示。Case/Project共用该创建分支。

结论：FAIL（轻微）。应保留不阻断的同名提醒，不能把名称当唯一键或阻止正常创建。

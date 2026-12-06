# I03T 冻结基准与生产映射（UI编码前）

实施者Codex `/root` 已亲自用真实Chromium/Playwright在获准Cloud读取并操作冻结v13。输入为仓内原字节、原批准manifest与T44目标列＋品牌增量；未访问Mac。原型是浏览器合成资料，不是实际Task/外部服务。完整92文件hash、逐张已查看原图hash及读取回执先固定在 `/workspace/scratch/i03t-baseline/i03t-ui-read-final.json`，最终候选封存时纳入可访问证据。UI实施尚未开始，不以此宣称产品视觉一致。

实际路径：中心列表↔看板/默认未结束/四Task项指标/全部状态；轻量创建空Case默认→明确来源；Task详情三页签、轻属性、同Case项目组织实际保存、终止→恢复draft、源过程右抽屉；done仅准备关联后续未提交稿；Case准确决定准备Task稿，输入名称/清空owner后换Case保稿；先在Project实际保存合成约定v1，新Task默认选中准确约定，打开准确reader、返回草稿并实际去选；设置Demo边界触发目录读取失败和局部重试；1440亮暗、1024双列、390暗色详情/编辑/完整过程/中心。listed actuallyViewed各原图均已通过view_image实际查看。

| 冻结骨架/行为 | 本切片生产映射 |
| --- | --- |
| 全局sidebar/topbar、蓝色增量/默认亮 | 复用已交付App/UI与外观，不重建第二App或导入旧原型页面 |
| 任务中心heading→四等宽指标→本地/外部边界→两页签→query卡→结果单位→表/看板 | tasks.tsx TaskRoute/TaskCenter；四项基于当前空间真实Task。列表与看板用同一查询；每页签偏好独立。未接W05需我处理如实未知，不筛成假空态 |
| .tt-query搜索/排序/列表看板，scope+status、来源人员渐进展开；.tt-kanban六组 | Task查询偏好/typed Task根与来源投影；状态明确命令改变，无拖拽或任意PATCH |
| 创建.modal.wide约730px、Case/可选Project两列，名称，渐进责任/日期/摘要 | task-forms.tsx复用Dialog宽表单；仅名称与明确Case必填，可留普通草稿或轻建Case；不恢复提交或外发确认 |
| Task页heading/编号/状态/优先级、编辑/过程入口、全宽本地-外部状态块、三页签、主侧列 | TaskDetailPage，Task本地根/父来源/准确refs分开；约800/310桌面主侧层级，1024仍双列，窄屏单列。Task自己的数据不因父/refs局部错误丢失 |
| 侧列准确资料→管理信息/owner-executor/源Case-Project→待处理→状态处理 | 来源准确读取、属性与组织同command。未接Brief/外发/交付/提醒者如实未开放/暂不可得，不用模拟资料或假v1/0份填充 |
| 轻属性宽居中表单；终止/恢复为独立理由表单 | 各自typed命令及普通稿/CAS/事务当前父守门；留痕纠错不改外部事实 |
| 完整任务过程右侧640px全高，390满宽；准确资料也是右侧reader | 复用Dialog.drawer，按eventId/准确ref读取；历史保发生时项目，新到旧/继续加载，同事件进C/P |
| 项目约定默认勾选/准确版本可去选，查看准确版再回原稿 | Task创建context保存准确ID/版；不静默换latest/覆盖已输入。正式Brief immutable manifest随I03B，不建立第二份全文账本 |

品牌紫只按已批准增量改蓝，状态保语义。T/B以确认目标列为准；v13显示的Markdown区完整编辑/历史属于紧随I03B，本轮不复活旧四段表单，也不让用户输入正文后悄然丢弃。专业执行与模型、云、市场继续未接线。真实产品候选形成后须另跑逐项验证/非作者复核并向用户展示截图，当前只证明实际读基准。

读取失败保全：初次选不存在draft种子超时；restore/followup/case-tab两个同动作入口引发严格定位；case-tab误用data-value、reader误用.drawer；原脚本和日志保留，按实际DOM纠正。stage4c的390首次resize原图有sidebar动画中间态，保原图但不用作稳定窄屏依据；stage5重新等待几何稳定并实际查看。均不是产品RED，不改冻结输入迁就实施。

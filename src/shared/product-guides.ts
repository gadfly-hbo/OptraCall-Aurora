/** Versioned product instructions, also available to the later unified Pi consumer. No generated answers or business facts. */
export interface ProductGuide {id:string;version:string;title:string;summary:string;route:string;steps:{title:string;text:string}[];related:string[]}
export const productGuides:ProductGuide[]=[
 {id:'guide-concepts',version:'1.0',title:'理解 Case、目标、策略与行动',summary:'Case 组织工作，Task 承载具体行动。',route:'/cases',steps:[{title:'先记录一件事',text:'Case 只需名称即可建立，目标和策略可以逐步补充。Task 可以独立创建，也可以归属一个主 Case，并可选择其中一条策略。跨 Case 的只读参考不改变主归属。'},{title:'区分工作与结果',text:'任务完成、成果验收与业务目标达成分别记录。Case 引用准确的目标准确定义版本；新定义或任务完成不会自动改写原实绩和判断。Project 与独立战略模块已退役，原历史保留只读。'}],related:['guide-case','guide-goals','guide-task-brief']},
 {id:'guide-case',version:'1.0',title:'持续推进 Case',summary:'从目标与策略组织行动，保留每轮依据。',route:'/cases',steps:[{title:'组织行动与依据',text:'在 GSA 与任务页添加策略、创建或组织 Task；在决策与反馈、约定与节点中保存实际决定、观察和共同约定。准确材料按需选入，归属变化不扩大已授予权限。'},{title:'结束与重开',text:'可在仍有未完成工作时说明理由并结束 Case。结束不会替你取消外部工作或完成 Task；重开新一轮保留原结束判断和原交付。待处理继续回到原对象处理。'}],related:['guide-inbox','guide-task-dispatch','guide-goals']},
 {id:'guide-task-brief',version:'1.0',title:'准备准确的任务说明书',summary:'可独立建任务，保存与外发是两回事。',route:'/tasks',steps:[{title:'先保存任务',text:'从撰写任务、任务中心或 Case 打开同一表单；名称可以先保存，目的、范围、交付和验收要求逐步补充。可以先不关联 Case。'},{title:'保存准确版本',text:'编辑稿、保存版、已发出要求和对方明确采用版分别保留。选入材料时明确完整来源、节选、用户摘要或仅元数据。已有新版本不会自动替换原交接要求。'}],related:['guide-task-dispatch','guide-knowledge','guide-recovery']},
 {id:'guide-task-dispatch',version:'1.0',title:'manual 外发、交付与验收',summary:'真实外部行为由人工完成，产品保留准确事实。',route:'/mail',steps:[{title:'准备后再登记真实外发',text:'从已保存说明书准备准确交接包，核对接收方、资料范围和可理解性。经你自己的外部渠道发送后，再登记实际发送、承接、开始或阻塞等事实。复制和导出不代表已发送，对方采用另行记录。'},{title:'收回与验收分别处理',text:'导入已有成果，保全原件与其准确要求。核对完整关键材料后记录验收；补充缺口、实际传达和回复分别留据。Task 完成需要明确选择，不推导目标效果或自动关闭 Case。'}],related:['guide-task-brief','guide-inbox','guide-recovery']},
 {id:'guide-inbox',version:'1.0',title:'理解信箱与待处理提醒',summary:'Task 项、交付份与提醒条使用各自单位。',route:'/mail',steps:[{title:'回到来源处理',text:'信箱按真实任务状态组织收件、草稿、已外发、全部与归档。需我处理依据本人负责或登记的未解决来源，铃铛未读与业务待处理不同。提醒可切全部相关、类型、紧急或时间排序。'},{title:'个人提醒不是业务动作',text:'已读不会完成验收；稍后和隐藏只改变本人的可见提醒，可恢复。到期后再次进入或刷新应用内列表时重新显示未解决事项。没有后台轮询、系统通知或邮件；远端未连接时不表示远端没有事项。'}],related:['guide-task-dispatch','guide-case','guide-recovery']},
 {id:'guide-goals',version:'1.0',title:'核对准确目标与结果',summary:'同一 Case 的策略与 Task 形成 GSA。',route:'/goals',steps:[{title:'固定定义',text:'目标定义保留口径、期间、标准与准确来源；Case 主目标引用明确版本。更新定义由你明确选择，不把原观察静默套用到新版。'},{title:'保存观察和判断',text:'实际观察、已有判断及后续更正分别留据。缺数据保持未知，不补零，不根据任务完成数推算目标达成。'}],related:['guide-case','guide-knowledge']},
 {id:'guide-knowledge',version:'1.0',title:'管理知识与准确材料',summary:'原件、材料接收、知识确认及云发布分别保留。',route:'/knowledge',steps:[{title:'保留来源与版本',text:'可以接收已有材料或创建知识稿，核对后显式确认新知识版。比较、管理说明、归档和停用各有含义；引用保持准确版本和内容身份，来源摘要不能冒充原完整正文。'},{title:'区分本地与对外',text:'外来知识包先安全读取并保全材料，再明确接收映射与逐项回执。正式知识接收不自动启用语义，不代表向云发布。Aurora 消费受支持资产契约，不依赖特定三仓或内部数据库。云知识与市场尚未连接。'}],related:['guide-task-brief','guide-recovery','guide-goals']},
 {id:'guide-recovery',version:'1.0',title:'读取失败、冲突与原结果核对',summary:'保留原件和原稿，核对原操作。',route:'/mail',steps:[{title:'读取与保存分开',text:'读取失败时已有内容、原筛选和定位保留，重试原读取；数量未知不当成零。并发基准变化时核对原稿与当前值，不自动覆盖另一窗口。'},{title:'结果未知时保留身份',text:'保存结果待核时使用原结果核对入口，不另建操作或盲目重复外发、接收、验收。浏览器存储失败时保留可见原稿，恢复存储后继续。实际外部结果未知仍保持未知。'}],related:['guide-task-dispatch','guide-inbox','guide-knowledge']},
 {id:'guide-settings',version:'1.0',title:'设置本地偏好',summary:'管理助手名称、交接提示和设备外观。',route:'/settings',steps:[{title:'按需配置',text:'助手名称和模型连接分开。未连接时仍能管理任务和知识。外观在本地数据中调整。'},{title:'准备交接',text:'协作偏好仅预填新稿。核对接收对象和分享范围后再手工交接。已保存的交接不会追改。'},{title:'核对保存',text:'本地保存结果待核时，回到设置核对原操作。导出当前输入只包含偏好文字。'}],related:['guide-task-dispatch','guide-knowledge']},
];
// Keep v1.0 immutable for previously bound source digests and precise guide links.
const priorSettings='模型在 AI 辅助中配置，交接偏好在外部协作中设置。旧助手记录从工作空间搜索找回，不再设置助手名称。';
export const priorGuides=productGuides.map(g=>g.id==='guide-task-dispatch'?{...g,version:'1.1',title:'任务外发、交付与验收',
 summary:'保存说明书，打开「外发与进展」中的「外发任务」。核对对象、版本和本次选材。',
 steps:[
  {title:'发给邮箱',text:'填地址或选联系人，预览后确认。默认手动收信，普通回复由你核对后登记。在联系人内选「仅邀请」不会附带任务内容。'},
  {title:'交给 Agent',text:'选择本机或已绑定的接单对象，按授权点选工具或交给对方。核对材料、时限与回传后提交。本机不发邮件。换人或换工具请重新选材。'},
  {title:'更多方式',text:'在 GitHub 任务市场定向安排或开放领取，私有仓成员都能读材料。也可手工交接，复制或导出后自行转交，再如实登记发送。'},
  {title:'先核对原记录',text:'结果未知时不要重发或改派。回到原任务核对往来，承接、开始和交付分别记录。'},
  ...g.steps.slice(1)]
 }:g.id!=='guide-settings'?g:{...g,version:'1.1',
 summary:'配置模型、交接提示和设备外观。',steps:[{title:'按需配置',text:priorSettings+'外观在本地数据中调整。'},...g.steps.slice(1)]});
export const currentSettings='模型在 AI 辅助中配置。邮箱和联系人在外部协作中管理，外观在本地数据中调整。';
export const currentGuides=priorGuides.map(g=>g.id==='guide-task-dispatch'?{...g,version:'1.2',steps:[
 {title:'邮件外发',text:'绑定邮箱后，输入一个收件地址或选联系人。核对说明书版本和随信材料，预览后再确认发送。未绑定也可直接选择人工交接。'},
 {title:'人工交接',text:'复制或下载说明书。有原件时导出交接包。实际转交后，按准备记录核对对象、时间和附带文件，再登记交接。'},
 {title:'导入说明书',text:'在任务中心或任务信箱粘贴说明书、选择 Markdown 或交接包。预览并确认后只创建本地草稿，是否承接由接收人判断。'},
 ...g.steps.slice(3),
]}:g.id==='guide-settings'?{...g,version:'1.2',summary:'管理邮箱、联系人、模型和外观。',steps:[
 {title:'按需配置',text:currentSettings},{title:'外部协作',text:'不绑定邮箱也可人工交接。新委托单独选择接收人。'},
]}:g);
export function contextGuide(path:string):string {return path==='/settings'?'guide-settings':path.startsWith('/tasks')?'guide-task-brief':path.startsWith('/cases')||path.startsWith('/projects')?'guide-case':path.startsWith('/goals')?'guide-goals':path.startsWith('/knowledge')?'guide-knowledge':path.startsWith('/starmap')?'guide-concepts':'guide-inbox';}

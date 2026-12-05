(function (D) {
  'use strict';
  const h = D.h;
  const guides = [
    {
      id:'guide-task-management',version:'1.0',title:'找到任务并管理推进',category:'任务协作',icon:'tasks',
      summary:'区分本地管理与外部进展，轻量记录责任、来源和后续工作。',keywords:['任务中心','任务市场','终止任务','恢复任务','任务过程','优先级','我负责','需我处理'],
      steps:[{title:'找到要推进的工作',text:'总览固定当前空间；点击指标进入对应任务。全部任务和任务市场分别记住筛选与排列，市场只是外部协作视图，不表示任务已经对外发布。'},{title:'先轻量记录',text:'填写名称并明确一个Case即可保存。项目可选，其他信息逐步补充；未提交表单仍只是草稿。负责人、外部执行者与保存人各自记录。'},{title:'管理状态与外部事实分别看',text:'外发、已接收进展和验收推动管理状态。外部最后已知记录带来源与时间；离线、读取失败和旧线索不会被当成实时结果。'},{title:'终止、恢复与后续工作',text:'从未交接的任务可带理由终止和恢复。已完成任务出现新需求时，先准备一个关联的后续任务草稿。已外发工作的真实停止另需外部协作确认。'},{title:'回看完整过程',text:'基本信息、归属、说明书及协作记录都能从任务过程回看。准确版本和发生时的归属保留，未知历史不会用当前值补齐。'}],
      notes:['已结束Case或项目的遗留交付继续处理；扩大要求或开启新工作前先恢复来源。','管理优先级与计划日期不会追改原外发约定。'],related:['guide-task-brief','guide-task-dispatch','guide-inbox'],route:'tasks',routeLabel:'打开任务中心',
    },
    {
      id:'guide-project-management',version:'1.0',title:'管理项目交付与共用约定',category:'业务管理',icon:'folder',
      summary:'组织同一Case的共同交付，保留准确约定、节点进展和每轮结束依据。',keywords:['项目管理','项目结束','恢复项目','共用约定','里程碑','组织已有任务'],
      steps:[{title:'按需组织工作',text:'在Case内创建项目。同Case、从未外部交接的任务可以加入或移出项目，原说明书与引用继续保留。'},{title:'采用准确约定',text:'保存项目约定会形成版本。新任务可移除默认引用，已有任务通过编辑说明书明确选择；保存约定不代表协作者接受或已云发布。'},{title:'记录关键节点与交付',text:'里程碑由用户确认完成；成果只聚合已接收的准确交付版本，验收在原任务进行。'},{title:'结束与恢复分别留痕',text:'项目可因完成或终止结束，未完成任务继续保留。新工作先恢复项目；所属Case已结束时，先回Case重新推进。'}],
      notes:['草稿、正式保存、外部交接和验收分别记录。','项目结束、任务完成与Case业务结果各自判断。'],related:['guide-concepts','guide-task-brief','guide-task-review'],route:'cases',routeLabel:'打开Case与项目目录',
    },
    {
      id: 'guide-concepts', version: '1.0', title: '理解 Case、项目与任务', category: '概念与入门', icon: 'cases',
      summary: '分清业务事项、交付组织和具体委托，按工作需要选择管理层次。',
      keywords: ['概念', '区别', '什么是', 'Case', '项目', '事项', '目标', '开始'],
      steps: [
        { title: '用 Case 承载持续事项', text: 'Case 记录业务问题、预期结果、判断、决策和实际反馈，可以在一次决策之后继续推进。' },
        { title: '需要协调一组交付时再用项目', text: '项目是可选组织层。Case 可以直接建立任务，也可以通过项目组织一组任务。' },
        { title: '用任务交接具体工作', text: '任务保存说明书、负责人、外部执行者、交付和验收；AI 辅助会话为管理工作提供支持。' },
      ],
      notes: ['战略和正式目标可以后续按需关联，不是建立 Case 的前置条件。', '任务交付、项目完成、目标实绩和 Case 结束分别判断。'],
      related: ['guide-start-case', 'guide-task-brief'], route: 'cases', routeLabel: '打开 Case',
    },
    {
      id: 'guide-start-case', version: '1.0', title: '从一件值得推进的事开始', category: '概念与入门', icon: 'flag',
      summary: '轻量创建 Case，逐步补充背景、任务和业务反馈。',
      keywords: ['创建', '新建', 'Case', '开始', '背景', '预期', '目标前置', '结束'],
      steps: [
        { title: '创建 Case', text: '在工作台或 Case 页面选择“新建 Case”。先填写名称，业务背景和预期结果可以逐步补充。' },
        { title: '安排下一步工作', text: '在 Case 内选择“新建任务”。需要共同交付的工作可以先组织成项目，再建立项目任务。' },
        { title: '记录判断与实际反馈', text: '在“决策与反馈”记录选择、理由和实际观察；有明确结果或终止决定时，再记录结束判断。' },
      ],
      notes: ['创建 Case 无需先选择正式战略、目标或模型。', '结束 Case 不会自动取消外部执行，也不会自动修改目标实绩。'],
      related: ['guide-concepts', 'guide-task-brief'], route: 'cases', routeLabel: '打开 Case',
    },
    {
      id: 'guide-task-brief', version: '1.0', title: '写清一份任务说明书', category: '任务协作', icon: 'file',
      summary: '说明目的、交付、上下文、范围和验收要求，让协作者接得住。',
      keywords: ['说明书', '编写', '要求', '编辑', '上下文', '口径', '补齐', '草稿', '任务'],
      steps: [
        { title: '先把任务记下来', text: '从工作台、Case、项目或任务中心建立任务。任务可以先保存，再逐步补充具体要求。' },
        { title: '补充交接内容', text: '在任务详情的“任务说明书”中说明背景与目的、交付物、范围与约束、验收标准，并选择相关知识与准确版本。' },
        { title: '按需使用 AI 辅助', text: '选择“请助手补齐”可以获得说明书建议。检查建议后采用，才会保存为说明书新版本。' },
        { title: '外发前再核对完整性', text: '说明书尚未满足交接要求时可以继续保存；外发前需要把必要要求补充清楚。' },
      ],
      notes: ['修改说明书保留历史版本；正在执行的外发工作仍依据当时确认版本。', '采用 AI 建议不会自动外发任务，助手结束也不表示任务完成。'],
      related: ['guide-task-dispatch', 'guide-ai-assistant', 'guide-knowledge-publish'], route: 'tasks', routeLabel: '打开任务中心',
    },
    {
      id: 'guide-task-dispatch', version: '1.0', title: '外发任务与跟进协作', category: '任务协作', icon: 'send',
      summary: '确认工作要求和执行者，分别查看云端进展、本地接收与业务验收。',
      keywords: ['外发', '派发', '发单', '交接', '承接', '接单', '执行者', '进展', '拉取', '任务市场'],
      steps: [
        { title: '核对说明书', text: '在任务详情查看说明书和上下文版本，选择“外发此任务”。缺少必要要求时，先编辑说明书或请助手补充。' },
        { title: '确认本次交接', text: '核对交付要求、范围与约束、验收标准、外部执行者、交接渠道和知识版本，再确认外发。' },
        { title: '查看外部协作', text: '进入任务的“外发与进展”，查看外部承接和交付记录；通过“拉取最新进展”更新本地记录。' },
        { title: '把新要求重新交接清楚', text: '说明书有修订时，检查当前外发仍引用哪个版本；需要补充交付时，保留旧记录并确认新的交接。' },
      ],
      notes: ['外部已交付、本地已接收和验收通过是不同事实。', '“演示外部承接”“演示外部提交交付”只改变原型中的模拟记录，不会实际派单或执行工作。'],
      related: ['guide-task-review', 'guide-external-collaboration', 'guide-troubleshooting'], route: 'tasks', routeLabel: '打开任务中心',
    },
    {
      id: 'guide-task-review', version: '1.0', title: '接收交付并完成验收', category: '任务协作', icon: 'inbox',
      summary: '对照准确说明书和实际交付，记录接受或补充要求。',
      keywords: ['验收', '交付', '接收', '补充', '退回', '完成', '通过', '文件', '成果'],
      steps: [
        { title: '接收准确交付', text: '外部提交后先拉取最新进展，再在“交付与验收”查看交付正文、版本及已接收记录。' },
        { title: '对照本次要求', text: '核对交付是否覆盖对应说明书的范围与验收标准，查看已做、未做和仍有局限的部分。' },
        { title: '记录验收决定', text: '符合要求时记录验收通过；需要补充时填写具体问题和补充要求，再按更新后的交接继续跟进。' },
      ],
      notes: ['任务验收不会自动关闭 Case、修改目标实绩或发布知识。', '待处理中心中的已读、稍后或隐藏只改变提醒偏好，不替代验收。'],
      related: ['guide-task-dispatch', 'guide-inbox', 'guide-concepts'], route: 'tasks', routeLabel: '打开任务中心',
    },
    {
      id: 'guide-knowledge-publish', version: '1.0', title: '发布知识并区分本地与云端版本', category: '知识与版本', icon: 'cloud',
      summary: '发布选定的确认版本；离线时保存意图，云端收到确认后才生效。',
      keywords: ['知识', '云端', '发布', '撤回', '同步', '版本', 'MCP', '口径', '外部读取', '离线'],
      steps: [
        { title: '先查看本地确认版本', text: '在“知识资产”查看名称、来源、本地版本及云端提供版本。接收新的确认内容会形成独立的本地修订。' },
        { title: '选择要发布的准确版本', text: '在资产详情选择“发布选定版本”，核对版本和发布范围，再确认本次发布。' },
        { title: '确认云端是否生效', text: '在线时查看模拟发布回执；离线时先保存待同步操作，云端仍提供此前确认的版本。恢复连接后再核对并同步。' },
        { title: '按需要撤回外部提供', text: '撤回后本地知识仍保留。离线撤回只表示意图已保存，收到云端撤回确认后才停止对外提供。' },
      ],
      notes: ['知识新版不会自动升级既有任务引用；任务需要明确核对其适用版本。', '准确历史正文不存在时，界面会说明缺失，不用当前正文替代。'],
      related: ['guide-local-cloud', 'guide-troubleshooting', 'guide-task-brief'], route: 'knowledge', routeLabel: '打开知识资产',
    },
    {
      id: 'guide-local-cloud', version: '1.0', title: '理解本地资料与云端读取范围', category: '知识与版本', icon: 'shield',
      summary: '本地管理完整业务，云端提供明确选定的知识发布版本。',
      keywords: ['本地', '资料', '原始', '权限', '范围', '账号', '登录', '数据', '空间', '身份'],
      steps: [
        { title: '本地管理可以独立开始', text: 'Case、任务和本地资料的日常管理不以云端登录为前置。当前操作者、任务负责人和外部执行者分别表达。' },
        { title: '对外内容按发布范围提供', text: '云端知识入口提供选定的确认版本与来源。发布知识不表示整个 Case、完整原始资料或会话都已上传。' },
        { title: '连接云服务时核对身份与状态', text: '云端账号和连接在设置中单独管理；当前原型只展示模拟绑定和在线状态，不完成真实认证。' },
      ],
      notes: ['一个本地工作空间起步；更改名称不会新建空间或迁移数据。', '窄屏可用不代表手机已经能够远程访问本地业务库。'],
      related: ['guide-knowledge-publish', 'guide-external-collaboration', 'guide-troubleshooting'], route: 'settings', routeLabel: '打开设置',
    },
    {
      id: 'guide-external-collaboration', version: '1.0', title: '理解外部协作者的工作边界', category: '任务协作', icon: 'people',
      summary: '工作交给所选外部执行者，要求、进展与交付回到同一任务。',
      keywords: ['协作', '协作者', '外部', '人工', 'Agent', 'GitHub', '渠道', '执行', '停止'],
      steps: [
        { title: '选择合适的执行者', text: '任务可以交给外部通用 Agent、专业服务或人工协作者；执行者在自己的工具中完成实际工作。' },
        { title: '保留清楚的交接', text: '外发时固定本次要求、上下文版本、交付标准与渠道。外部进展和本地管理状态分别留存。' },
        { title: '按实际回执判断', text: '外部完成声明不替代交付接收或业务验收；结束 Case 也不等于外部工作已经停止。' },
      ],
      notes: ['目前是单人管理、多外部协作者的演示，不提供真实团队权限或实时共同编辑。', '原型中的名称和状态不能证明执行者已真实登录、接单或访问知识。'],
      related: ['guide-task-dispatch', 'guide-task-review', 'guide-local-cloud'], route: 'tasks', routeLabel: '打开任务中心',
    },
    {
      id: 'guide-ai-assistant', version: '1.0', title: '使用 AI 助手协助管理工作', category: '概念与入门', icon: 'sparkle',
      summary: '讨论要求、补充说明书、理解进展；操作帮助可以引用正式指南。',
      keywords: ['AI', '助手', '模型', 'Pi', '生成', '建议', '采用', '操作问题', '帮助'],
      steps: [
        { title: '从当前工作打开助手', text: '页面上的 AI 助手入口保留当前工作上下文；任务详情中可以请助手补齐说明书。' },
        { title: '核对并采用管理建议', text: '说明书建议先展示供检查。采用后保存为新版本；暂不采用或停止生成，不改变正式任务要求。' },
        { title: '询问当前页面怎么操作', text: '通过页面帮助或指南中的“询问操作方法”进入帮助问答。回复引用相应指南名称、ID 和版本，可以继续打开来源。' },
      ],
      notes: ['Pi 继续承担产品的统一 Agent 支撑；具体业务任务由外部执行者完成。', '当前原型的回复依据本地指南和示例规则生成，没有调用真实模型。'],
      related: ['guide-task-brief', 'guide-concepts'], route: 'settings', routeLabel: '查看集中配置',
    },
    {
      id: 'guide-search', version: '1.0', title: '查找对象与准确历史版本', category: '全局与排障', icon: 'search',
      summary: '区分六类对象、本地与云发布范围，以及名称摘要和可选正文历史。',
      keywords: ['搜索', '查找', '编号', '正文', '历史', '结果', '定位', '找不到'],
      steps: [
        { title: '打开全局搜索', text: '点击顶栏搜索，或使用 Ctrl／⌘ K。可以查找 Case、项目、任务、战略、目标和知识。' },
        { title: '选择检索范围', text: '默认查名称、编号和摘要；正文与历史版本按需加入。本地范围与云发布范围分别展示。' },
        { title: '打开准确结果', text: '核对结果类型与版本，再进入对应对象或版本内容。历史正文缺失时按缺失状态处理，不冒用新版。' },
      ],
      notes: ['云发布检索只包含选定发布的知识，不表示云端有完整的 Case 或任务库。', '离线时需要留意提示的范围；没有结果不等于已搜索全部远端内容。'],
      related: ['guide-knowledge-publish', 'guide-troubleshooting'], route: 'home', routeLabel: '返回工作台',
    },
    {
      id: 'guide-inbox', version: '1.0', title: '处理提醒而不改变业务记录', category: '全局与排障', icon: 'bell',
      summary: '待验收、澄清、阻塞和知识变化由来源产生，阅读偏好单独保存。',
      keywords: ['提醒', '待处理', '已读', '稍后', '隐藏', '通知', '刷新', '阻塞', '澄清'],
      steps: [
        { title: '查看需要处理的来源', text: '从待处理入口查看验收、澄清、阻塞或失败、关键知识变化和发布撤回待同步事项，按类型与相关范围筛选。' },
        { title: '在来源页面完成业务动作', text: '打开对应任务或知识资产完成验收、补充、修改或同步。源问题解决后，相应待处理记录随之消除。' },
        { title: '单独管理提醒偏好', text: '已读、稍后、隐藏与恢复只影响个人提醒，不会验收任务、接收正文或发布知识。远端提醒通过明确刷新更新。' },
      ],
      notes: ['刷新提醒不会自动拉取完整交付，也不运行后台轮询。', '离线时保留上次记录及同步时间，不能把旧记录称为刚刚刷新。'],
      related: ['guide-task-review', 'guide-knowledge-publish', 'guide-troubleshooting'], route: 'home', routeLabel: '返回工作台',
    },
    {
      id: 'guide-troubleshooting', version: '1.0', title: '处理离线、缺失与状态未更新', category: '全局与排障', icon: 'help',
      summary: '先区分数据范围、是否接收、准确版本和云端确认，再选择下一步。',
      keywords: ['故障', '排障', '失败', '不能', '不更新', '没变化', '读不到', '不可读', '缺失', '离线', '异常'],
      steps: [
        { title: '本地工作是否仍可继续', text: '云连接离线时，本地 Case 和任务记录仍可使用；外发、发布和撤回要留意连接提示及待同步状态。' },
        { title: '外部进展是否已经接收', text: '外部已有交付但本地未变化时，到任务的“外发与进展”拉取；提醒刷新不替代交付接收或验收。' },
        { title: '当前读取的是哪个版本', text: '核对本地版本、云端提供版本和任务引用版本。历史正文缺失或云端没有生效发布版时，按明确提示继续处理。' },
        { title: '恢复连接后核对原操作', text: '发布或撤回待同步时，恢复连接后核对并同步；收到确认前保留原云端版本状态，不假定操作已完成。' },
      ],
      notes: ['搜索空结果、内容不可读、离线与未刷新是不同情况。', '帮助回答说明操作方法，不宣称已经修复连接、完成交付或执行外部动作。'],
      related: ['guide-knowledge-publish', 'guide-task-dispatch', 'guide-search'], route: 'settings', routeLabel: '检查设置',
    },
  ];
  const briefGuide=guides.find(g=>g.id==='guide-task-brief');briefGuide.history=[structuredClone(briefGuide)];Object.assign(briefGuide,{version:'1.1',updatedAt:'2026-12-04',title:'编写和修订完整任务说明书',summary:'正文、编辑稿、保存版本与准确资料分开管理，采用建议后统一保存。',keywords:[...briefGuide.keywords,'Markdown','全文','选段','比较','回填'],steps:[{title:'在任务内编辑全文',text:'说明书页签选择编辑正文，以一份Markdown记录背景、交付、约束、验收和自定义章节。参考资料单列，可部分保存。'},{title:'导入或采用建议到编辑稿',text:'粘贴外部全文，或请同一Pi模拟助手提供全文、选段、整稿检查建议。采用只进入未提交稿，基准变化时保留双方而不覆盖。'},{title:'明确保存才形成版本',text:'编辑稿自动保留；保存时正文或准确引用有变化才生成新版本，保存人、准确时间及修改说明属于新版本，不追改交接快照。'},{title:'比较与回填旧版',text:'选择两个准确保存版比较正文和引用。旧版回填只准备编辑稿，已有修改时明确保留原稿副本，之后另行保存新序号。'},{title:'回看准确资料',text:'资料按准确版本预览，历史元数据缺失保持未知。可到知识模块准确版查看并返回原Task和编辑稿；绑定不发布或授权。'}],notes:['本地保存、云端发布、外部交接和协作者接受各自记录。','有正文只表示本地基本准备；实际外发条件继续在交接节点核对。','已结束任务或父级的新要求仍遵守恢复与后续任务边界。']});
  const categories = ['全部指南', '概念与入门', '任务协作', '知识与版本', '全局与排障'];
  const byId = id => guides.find(guide => guide.id === id);
  const guideVersion = (guide, version) => guide && (!version || guide.version === String(version)) ? guide : guide?.history?.find(g=>g.version===String(version))||null;
  const contextMap = {
    home: { label: '工作台', ids: ['guide-start-case', 'guide-inbox', 'guide-concepts'] },
    cases: { label: 'Case', ids: ['guide-concepts', 'guide-start-case', 'guide-task-brief'] },
    case: { label: 'Case 详情', ids: ['guide-start-case', 'guide-concepts', 'guide-task-brief'] },
    project: { label: '项目', ids: ['guide-project-management','guide-concepts', 'guide-task-brief', 'guide-task-review'] },
    tasks: { label: '任务中心', ids: ['guide-task-management','guide-task-brief', 'guide-task-dispatch', 'guide-task-review'] },
    task: { label: '任务详情', ids: ['guide-task-brief','guide-task-management', 'guide-task-dispatch', 'guide-task-review'] },
    management: { label: '战略与目标', ids: ['guide-concepts', 'guide-local-cloud', 'guide-start-case'] },
    knowledge: { label: '知识资产', ids: ['guide-knowledge-publish', 'guide-local-cloud', 'guide-troubleshooting'] },
    settings: { label: '设置', ids: ['guide-local-cloud', 'guide-ai-assistant', 'guide-troubleshooting'] },
    help: { label: '帮助中心', ids: ['guide-concepts', 'guide-search', 'guide-troubleshooting'] },
  };
  const tourSteps = [
    { title: '先记录一件值得推进的事', text: 'Case 持续承载业务问题，正式目标与项目可以后续按需关联。', guideId: 'guide-start-case', route: 'cases', label: '看看 Case 页面' },
    { title: '把工作写成可交接的任务', text: '说明书把目的、交付、上下文和验收标准说明白，AI 助手可以提供建议。', guideId: 'guide-task-brief', route: 'tasks', label: '看看任务中心' },
    { title: '分别跟进执行、接收与验收', text: '外部协作者完成工作；接收交付后，再对照要求记录验收决定。', guideId: 'guide-task-review', route: 'tasks', label: '了解外部协作' },
    { title: '把确认知识提供给协作者', text: '本地保存完整内容，云端提供选定发布版；离线待同步与已生效分开。', guideId: 'guide-knowledge-publish', route: 'knowledge', label: '看看知识资产' },
  ];
  const currentRoute = () => String(D.ui.route || 'home');
  const pref = () => {
    if (D.ensureGlobalState) D.ensureGlobalState();
    D.state.personal = D.state.personal || {};
    D.state.personal.guide = D.state.personal.guide || { dismissed: false };
    return D.state.personal.guide;
  };
  D.helpGuides = guides;
  D.helpContext = function (route) {
    const exactRoute = String(route || 'home');
    const context = contextMap[exactRoute.split(/[/?#]/)[0]] || contextMap.home;
    return { label: context.label, route: exactRoute, guideIds: context.ids.slice() };
  };
  const originRoute = () => currentRoute().split('/')[0] === 'help' ? (D.ui.helpOriginRoute || 'home') : currentRoute();
  const selectedGuide = () => byId(D.ui.helpSelectedId) || byId(D.helpContext(D.ui.helpOriginRoute || 'home').guideIds[0]);
  function rememberHelpOrigin(route) { if (String(route || '').split('/')[0] !== 'help') D.ui.helpOriginRoute = String(route || 'home'); }
  function guideRows() {
    const query = String(D.ui.helpSearch || '').trim().toLowerCase(), category = D.ui.helpCategory || '全部指南';
    const filtered = guides.filter(guide => (category === '全部指南' || category === guide.category) && `${guide.title} ${guide.summary} ${guide.keywords.join(' ')} ${guide.steps.map(step => step.title + step.text).join(' ')}`.toLowerCase().includes(query));
    return filtered.length ? filtered.map(guide => `<button class="help-guide-row ${selectedGuide()?.id === guide.id ? 'active' : ''}" data-action="help-open-guide" data-id="${guide.id}" data-version="${guide.version}" aria-pressed="${selectedGuide()?.id === guide.id}"><span class="help-guide-row-icon">${D.icon(guide.icon, 16)}</span><span><strong>${h(guide.title)}</strong><small>${h(guide.category)} · v${guide.version}</small></span>${D.icon('chevron', 13)}</button>`).join('') : '<div class="help-no-results"><strong>没有匹配的指南</strong><p>试试“外发”“验收”或“知识发布”。</p><button class="btn btn-secondary btn-small" data-action="help-clear-search">清除筛选</button></div>';
  }
  function guideArticle(guide) {
    const requestedVersion = D.ui.helpSelectedVersion;
    if (!guideVersion(guide, requestedVersion)) return `<section class="card help-article"><div class="help-missing-version">${D.icon('file', 28)}<h2>该指南版本暂不可读</h2><p>请求的是 ${h(D.ui.helpSelectedId || '未知指南')} ${requestedVersion ? '· v' + h(requestedVersion) : ''}。不会用当前版本替代旧引用。</p>${guide ? `<button class="btn btn-secondary" data-action="help-open-guide" data-id="${guide.id}" data-version="${guide.version}">明确查看当前 v${guide.version}</button>` : '<button class="btn btn-secondary" data-action="help-home">返回指南目录</button>'}</div></section>`;
    guide=guideVersion(guide,requestedVersion);
    return `<article class="card help-article" id="help-guide-article" tabindex="-1"><header class="help-article-header"><span class="help-category-label">${h(guide.category)}</span><h2>${h(guide.title)}</h2><p>${h(guide.summary)}</p><div class="help-guide-meta"><span>${h(guide.id)}</span><span>v${guide.version}</span><span>更新于 ${guide.updatedAt||'2026-12-03'}</span></div></header><div class="help-article-body"><ol class="help-step-list">${guide.steps.map((step, index) => `<li><span class="help-step-number">${index + 1}</span><div><h3>${h(step.title)}</h3><p>${h(step.text)}</p></div></li>`).join('')}</ol><section class="help-boundaries"><h3>${D.icon('help', 16)}需要分清的状态</h3><ul>${guide.notes.map(note => `<li>${h(note)}</li>`).join('')}</ul></section><div class="help-article-actions"><button class="btn btn-primary" data-action="help-route" data-route="${guide.route}">${h(guide.routeLabel)}${D.icon('arrow', 15)}</button><button class="btn btn-secondary" data-action="help-ask-ai" data-id="${guide.id}">${D.icon('sparkle', 16)}询问操作方法</button></div><section class="help-related"><h3>继续了解</h3><div>${guide.related.map(id => byId(id)).filter(Boolean).map(related => `<button data-action="help-open-guide" data-id="${related.id}" data-version="${related.version}"><span>${h(related.title)}</span>${D.icon('chevron', 14)}</button>`).join('')}</div></section></div><footer class="help-article-foot">操作指南说明当前界面与管理边界。原型中的执行、模型和云服务均为模拟。</footer></article>`;
  }
  function tourMarkup() {
    if (!D.ui.helpTour) return '';
    const index = Math.max(0, Math.min(tourSteps.length - 1, Number(pref().step || 0))), step = tourSteps[index];
    return `<section class="help-tour card" aria-label="入门指引"><div class="help-tour-top"><span class="help-tour-label">${D.icon('sparkle', 15)}简短入门指引</span><button class="btn btn-quiet btn-small" data-action="help-skip-onboarding">跳过指引</button></div><div class="help-tour-progress" aria-label="第 ${index + 1} 步，共 ${tourSteps.length} 步">${tourSteps.map((_, i) => `<span class="${i <= index ? 'done' : ''}"></span>`).join('')}</div><div class="help-tour-main"><div><span class="help-tour-count">${String(index + 1).padStart(2, '0')} / ${String(tourSteps.length).padStart(2, '0')}</span><h2>${h(step.title)}</h2><p>${h(step.text)}</p><button class="help-inline-link" data-action="help-open-guide" data-id="${step.guideId}" data-version="${byId(step.guideId)?.version||'1.0'}">阅读相关指南${D.icon('chevron', 14)}</button></div><div class="help-tour-actions"><button class="btn btn-secondary btn-small" data-action="help-route" data-route="${step.route}">${h(step.label)}</button><div class="row">${index ? '<button class="btn btn-quiet btn-small" data-action="help-tour-back">上一步</button>' : ''}<button class="btn btn-primary btn-small" data-action="help-tour-next">${index === tourSteps.length - 1 ? '完成指引' : '下一步'}${D.icon('arrow', 14)}</button></div></div></div></section>`;
  }
  D.onboardingBanner = function () {
    const settings = pref();
    if (settings.dismissed || settings.completed || currentRoute() !== 'home') return '';
    return `<aside class="help-onboarding" aria-label="首次使用提示"><span class="help-onboarding-symbol">${D.icon('sparkle', 21)}</span><div><strong>${settings.started ? '继续了解你的工作空间' : '从一件事开始，把工作推进下去'}</strong><p>用几步了解 Case、任务交接与知识发布；也可以直接开始工作。</p></div><div class="help-onboarding-actions"><button class="btn btn-primary btn-small" data-action="help-start-onboarding">${settings.started ? '继续指引' : '开始了解'}${D.icon('arrow', 14)}</button><button class="btn btn-quiet btn-small" data-action="help-skip-onboarding">暂时跳过</button></div></aside>`;
  };
  D.contextHelpButton = function (route) {
    const context = D.helpContext(route);
    if (String(route || '').split('/')[0] === 'help') return '';
    return `<button class="btn btn-quiet btn-small help-context-button" data-action="help-current-page" data-route="${h(context.route)}" aria-label="查看${h(context.label)}页面帮助">${D.icon('help', 16)}<span>页面帮助</span></button>`;
  };
  D.views.help = function () {
    const guide = D.ui.helpSelectedId && !byId(D.ui.helpSelectedId) ? null : selectedGuide(), context = D.helpContext(D.ui.helpOriginRoute || 'home');
    return `<div class="help-center"><header class="page-heading"><div><p class="eyebrow">使用指南</p><h1 class="page-title">帮助中心</h1><p class="page-description">找到当前工作需要的操作方法，让每一步都有清楚的依据。</p></div><div class="page-actions"><button class="btn btn-secondary" data-action="help-start-onboarding" data-restart="true">${D.icon('refresh', 16)}重看入门指引</button><button class="btn btn-primary" data-action="help-ask-ai" data-id="${guide?.id || 'guide-concepts'}">${D.icon('sparkle', 16)}询问操作方法</button></div></header>${tourMarkup()}<div class="help-context-strip"><span>${D.icon('link', 15)}来自「${h(context.label)}」的帮助</span><div>${context.guideIds.slice(0, 2).map(id => byId(id)).filter(Boolean).map(item => `<button data-action="help-open-guide" data-id="${item.id}" data-version="${item.version}">${h(item.title)}${D.icon('chevron', 13)}</button>`).join('')}</div></div><div class="help-layout"><aside class="card help-directory" aria-label="指南目录"><div class="help-directory-header"><h2>查找指南</h2><label class="search-field help-search">${D.icon('search', 16)}<span class="sr-only">搜索操作指南</span><input id="help-guide-search" type="search" value="${h(D.ui.helpSearch || '')}" placeholder="搜索操作或概念…"></label><div class="help-categories">${categories.map(category => `<button class="${(D.ui.helpCategory || '全部指南') === category ? 'active' : ''}" data-action="help-category" data-category="${h(category)}">${h(category)}</button>`).join('')}</div></div><div class="help-guide-list" id="help-guide-list">${guideRows()}</div><div class="help-directory-footer"><span>${guides.length} 篇本地指南</span><button data-action="help-prototype-info">原型说明${D.icon('chevron', 12)}</button></div></aside>${guideArticle(guide)}</div></div>`;
  };
  function navigateGuide(id, version) {
    rememberHelpOrigin(originRoute());
    D.ui.helpSelectedId = id;
    D.ui.helpSelectedVersion = version || byId(id)?.version || null;
    D.ui.detail = null; D.ui.modal = null;
    D.go('help', { after: () => document.getElementById('help-guide-article')?.focus({ preventScroll: true }) });
  }
  D.actions['demo-help'] = () => { rememberHelpOrigin(originRoute()); D.ui.detail = null; D.ui.modal = null; D.ui.helpTour = false; D.go('help'); };
  D.actions['help-home'] = () => { D.ui.helpSelectedId = 'guide-concepts'; D.ui.helpSelectedVersion = byId(D.ui.helpSelectedId)?.version||'1.0'; D.ui.helpCategory = '全部指南'; D.ui.helpSearch = ''; D.go('help'); };
  D.actions['help-open-guide'] = element => navigateGuide(element.dataset.id || element.dataset.guide, element.dataset.version);
  D.actions['help-category'] = element => { D.ui.helpCategory = element.dataset.category; D.render(); };
  D.actions['help-clear-search'] = () => { D.ui.helpSearch = ''; D.ui.helpCategory = '全部指南'; D.render(); };
  D.actions['help-start-onboarding'] = element => {
    rememberHelpOrigin(originRoute());
    const settings = pref();
    if (element?.dataset?.restart === 'true' || settings.completed) settings.step = 0;
    settings.started = true; settings.completed = false; settings.dismissed = false;
    settings.step = Math.max(0, Math.min(tourSteps.length - 1, Number(settings.step || 0)));
    D.ui.helpTour = true; D.ui.helpSelectedId = tourSteps[settings.step].guideId; D.ui.helpSelectedVersion = byId(D.ui.helpSelectedId)?.version||'1.0'; D.save(); D.go('help');
  };
  D.actions['help-skip-onboarding'] = () => { pref().dismissed = true; D.ui.helpTour = false; D.commit('已跳过指引，随时可以从帮助中心重看。'); };
  D.actions['help-tour-next'] = () => {
    const settings = pref(), index = Number(settings.step || 0);
    if (index >= tourSteps.length - 1) { settings.completed = true; settings.dismissed = true; D.ui.helpTour = false; D.commit('入门指引已完成，可以按自己的节奏开始工作。'); return; }
    settings.step = index + 1; D.ui.helpSelectedId = tourSteps[settings.step].guideId; D.ui.helpSelectedVersion = byId(D.ui.helpSelectedId)?.version||'1.0'; D.commit();
  };
  D.actions['help-tour-back'] = () => { const settings = pref(); settings.step = Math.max(0, Number(settings.step || 0) - 1); D.ui.helpSelectedId = tourSteps[settings.step].guideId; D.ui.helpSelectedVersion = byId(D.ui.helpSelectedId)?.version||'1.0'; D.commit(); };
  D.actions['help-route'] = element => { D.ui.detail = null; D.ui.modal = null; D.go(element.dataset.route || 'home'); };
  D.actions['help-current-page'] = element => {
    const route = element.dataset.route || originRoute(), context = D.helpContext(route);
    rememberHelpOrigin(route);
    D.showDetail(`${context.label} · 页面帮助`, `<div class="help-context-detail"><div class="help-detail-intro"><span class="help-detail-symbol">${D.icon('help', 23)}</span><div><h3>当前页面可以怎样操作</h3><p>查看相关指南，或让助手依据这些指南说明步骤。</p></div></div><div class="help-context-guides">${context.guideIds.map(id => byId(id)).filter(Boolean).map(guide => `<button data-action="help-open-guide" data-id="${guide.id}" data-version="${guide.version}"><span>${D.icon(guide.icon, 18)}</span><span><strong>${h(guide.title)}</strong><small>${h(guide.summary)}</small><em>${h(guide.id)} · v${guide.version}</em></span>${D.icon('chevron', 15)}</button>`).join('')}</div><div class="help-context-detail-actions"><button class="btn btn-primary" data-action="help-ask-ai" data-route="${h(route)}" data-id="${context.guideIds[0]}">${D.icon('sparkle', 16)}请助手说明操作</button><button class="btn btn-secondary" data-action="demo-help">打开帮助中心</button></div></div>`);
  };
  D.actions['help-ask-ai'] = element => {
    const guide = byId(element.dataset.id), route = element.dataset.route || D.ui.helpOriginRoute || originRoute();
    D.openAssistant(guide ? `根据《${guide.title}》说明当前页面应该怎样操作。` : '请根据当前页面的指南说明操作方法。', null, { mode: 'help', contextRoute: route, guideId: guide?.id || null });
  };
  D.actions['help-prototype-info'] = () => D.showDetail('原型说明与示例数据', `<div class="help-prototype-copy"><div class="callout callout-purple">${D.icon('help', 18)}<p>这份原型使用虚构企业与示例资料。所有 Agent 回复、外部承接、交付和云端状态均为本浏览器中的模拟。</p></div><h3>可以体验什么</h3><p>页面导航、搜索、个人关注、提醒偏好、草稿恢复、任务交接和知识发布状态。操作会保存在当前浏览器；不完成真实账号认证，也不会发送工单或上传资料。</p><h3>帮助与示例重置分别管理</h3><p>正式指南用于理解操作与管理边界。需要重新体验初始业务场景时，可以恢复示例数据；设备主题偏好独立保留。</p><div class="row"><button class="btn btn-secondary" data-action="reset-demo">${D.icon('refresh', 15)}恢复示例数据</button><button class="btn btn-secondary" data-action="home-demo-scenarios">工作台边界场景</button><button class="btn btn-secondary" data-action="case-demo-scenarios">Case边界场景</button><button class="btn btn-secondary" data-action="p-demo-scenarios" style="margin-left:10px">项目边界场景</button><button class="btn btn-secondary" data-action="t-demo-scenarios" style="margin-left:10px">任务边界场景</button><button class="btn btn-quiet" data-action="demo-help">返回帮助中心</button></div></div>`);
  document.addEventListener('input', event => {
    if (event.target.id !== 'help-guide-search') return;
    D.ui.helpSearch = event.target.value;
    const target = document.getElementById('help-guide-list'); if (target) target.innerHTML = guideRows();
  });
  D.helpReply = function (prompt, contextRoute, explicitGuideId) {
    const question = String(prompt || '').trim(), normalized = question.toLowerCase(), context = D.helpContext(contextRoute || originRoute());
    const explicit = guides.find(guide => question.includes(guide.title));
    const preferred = byId(explicitGuideId);
    const intentRules = [
      [/接收交付|交付.*验收|验收.*交付|完成验收|验收通过|要求补充|退回/, 'guide-task-review'],
      [/说明书|验收标准|补齐|编辑任务|任务要求/, 'guide-task-brief'],
      [/故障|排障|读不到|不可读|没变化|不更新|失败|缺失|异常/, 'guide-troubleshooting'],
      [/已读|稍后|隐藏|提醒|通知|待处理/, 'guide-inbox'],
      [/搜索|查找|编号|历史版本|正文检索/, 'guide-search'],
      [/外发|派发|发单|承接|接单|交接渠道/, 'guide-task-dispatch'],
      [/验收|补充交付|退回|接收交付|交付成果/, 'guide-task-review'],
      [/发布|撤回|同步|云端版本|本地版本|MCP/i, 'guide-knowledge-publish'],
      [/新建.*case|创建.*case|建立.*case|开始.*case/i, 'guide-start-case'],
      [/项目.*(结束|恢复|终止|约定|组织)|里程碑|共用约定/i,'guide-project-management'],
      [/区别|什么是|概念|项目.*任务|case.*项目/i, 'guide-concepts'],
      [/协作者|外部执行|人工协作|GitHub/i, 'guide-external-collaboration'],
      [/模型|助手|Pi|AI/i, 'guide-ai-assistant'],
    ];
    const intent = intentRules.find(([pattern]) => pattern.test(question));
    const ranked = guides.map((guide, index) => {
      let score = context.guideIds.includes(guide.id) ? 1.5 - context.guideIds.indexOf(guide.id) * .25 : 0;
      guide.keywords.forEach(keyword => { if (normalized.includes(keyword.toLowerCase())) score += Math.max(1.2, Math.min(keyword.length, 5)) * (keyword.length > 2 ? 1.25 : 1); });
      if (normalized.includes(guide.title.toLowerCase())) score += 20;
      return { guide, score, index };
    }).sort((a, b) => b.score - a.score || a.index - b.index);
    const guide = explicit || (intent && byId(intent[1])) || preferred || ranked[0].guide;
    const steps = guide.steps.map((step, index) => `${index + 1}. ${step.title}：${step.text}`).join('\n');
    const boundary = guide.notes.join('\n');
    const text = `在「${context.label}」中，可以参考《${guide.title}》v${guide.version}：\n\n${steps}\n\n${boundary}\n\n这是依据本地指南组织的模拟操作说明，未调用模型，也未执行任何外部操作。`;
    return { text, citations: [{ id: guide.id, title: guide.title, version: guide.version }] };
  };
})(window.Demo);

(function () {
  'use strict';
  const icons = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
    cases: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4m8-4v4M3 10h18m-13 5h3m3 0h2"/>',
    tasks: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 9 1.5 1.5L12 8m2 1h2m-8 6 1.5 1.5L12 14m2 1h2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    book: '<path d="M12 5v16M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2Z"/>',
    settings: '<path d="m9 3 1-1h4l1 3 3 1 2 2-1 3 1 3-2 3-3 1-1 3h-4l-1-3-3-1-2-3 1-3-1-3 2-2 3-1Z"/><circle cx="12" cy="11" r="3"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    back: '<path d="M19 12H5m5-5-5 5 5 5"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cloud: '<path d="M6 18a4 4 0 0 1-1-7.8A7 7 0 0 1 18.5 8 5 5 0 0 1 19 18Z"/>',
    upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
    download: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
    sparkle: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4ZM20 2v4m-2-2h4"/>',
    file: '<path d="M14 2H5v20h14V7Zm0 0v6h5M8 12h8m-8 4h6"/>',
    folder: '<path d="M3 7V4h6l2 3h10v13H3Z"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10M10 22h4"/>',
    moon: '<path d="M20.7 13A9 9 0 0 1 11 3.3 9 9 0 1 0 20.7 13Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
    link: '<path d="m10 14 4-4m-6 6-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m4 2 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(2 -2)"/>',
    shield: '<path d="m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6Z"/><path d="m8 12 3 3 5-6"/>',
    edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14Z"/>',
    send: '<path d="m3 3 19 9-19 9 4-9Zm4 9h15"/>',
    refresh: '<path d="M20 7a9 9 0 0 0-15-2L2 8m0-6v6h6m-4 9a9 9 0 0 0 15 2l3-3m0 6v-6h-6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 8a3 3 0 1 1 4 3v3m-1 3h.01"/>',
    flag: '<path d="M5 22V3c5-4 9 4 14 0v11c-5 4-9-4-14 0"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    logout: '<path d="M9 3H3v18h6m4-14 5 5-5 5m-6-5h14"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
    inbox: '<path d="M3 4h18v16H3Zm0 9h5l2 3h4l2-3h5"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3m0-17a3 3 0 0 1 0 6m3 3a6 6 0 0 1 3 5v3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    draft: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8m-9 4h4"/>',
    paperclip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    reply: '<path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    inboxIn: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  };
  const initial = {
    schemaVersion: 1,
    cases: [
      { id: 'c01', code: 'CASE-024', title: '提升新客 30 日复购', description: '首购客户增长稳定，但第二次购买不足。持续查明原因、调整触达体验，并观察真实复购结果。', expected: '找到可验证的留存改进方向，并使新客 30 日复购率达到 22%。', owner: '林悦', status: 'active', priority: 'high', goalId: 'g01', updated: '今天 10:42', result: '触达方案仍在验证，业务效果待观察。', decisions: [{ title: '先验证服务体验，再扩大优惠投入', reason: '访谈显示首次购买后的使用疑问尚未被解决；先验证触达，再判断优惠是否必要。', date: '12月02日', owner: '林悦' }] },
      { id: 'c02', code: 'CASE-023', title: '推进华东门店体验升级', description: '围绕重点门店的服务体验形成改进方案，先小范围试点，再决定是否推广。', expected: '明确可复制的门店体验改进方案。', owner: '周宁', status: 'active', priority: 'normal', goalId: 'g02', updated: '今天 09:20', result: '试点范围待确认。', decisions: [] },
      { id: 'c03', code: 'CASE-021', title: '验证会员权益新方案', description: '对照客户反馈与实际成本，评估新会员权益是否值得持续投入。', expected: '形成有依据的权益调整决定。', owner: '林悦', status: 'observing', priority: 'normal', goalId: null, updated: '昨天 16:35', result: '等待首轮试点反馈。', decisions: [] },
      { id: 'c04', code: 'CASE-019', title: '梳理企业业务口径', description: '补齐外部协作者经常询问的业务背景与指标定义。', expected: '让协作者使用一致、可回查的业务口径。', owner: '陈可', status: 'active', priority: 'normal', goalId: null, updated: '12月01日', result: '已发布首批口径，继续补齐缺口。', decisions: [] },
    ],
    projects: [
      { id: 'p01', code: 'PRJ-008', caseId: 'c01', title: '首购后触达体验改版', description: '交付一套可试点的首购后触达方案与组件。', owner: '林悦', due: '2026-12-18', status: 'active', milestones: [{ title: '确认触达方案', date: '12月08日', done: false }, { title: '完成组件与内容', date: '12月14日', done: false }, { title: '启动小范围试点', date: '12月18日', done: false }] },
      { id: 'p02', code: 'PRJ-007', caseId: 'c02', title: '重点门店服务试点', description: '协调试点范围、服务规范与反馈收集。', owner: '周宁', due: '2026-12-22', status: 'active', milestones: [{ title: '确定试点门店', date: '12月10日', done: false }, { title: '收集首轮反馈', date: '12月22日', done: false }] },
    ],
    tasks: [
      { id: 't01', code: 'TASK-038', title: '分析新客流失的主要原因', caseId: 'c01', projectId: null, status: 'ready', owner: '林悦', executor: '', due: '2026-12-08', type: '分析', briefVersion: 1, contextRefs: [{ assetId: 'a01', version: 2 }, { assetId: 'a02', version: 2 }], brief: { background: '首购客户增长稳定，但新客 30 日复购率为 19.8%，距 22% 的预期仍有差距。需要查明哪些原因值得优先验证。', deliverables: '一份流失原因分析报告；列出支持证据、备选解释、未知与建议补证事项。', constraints: '聚焦近三个月首购客户。遵守已确认的客户与复购口径；不直接触达客户，不修改业务系统。', acceptance: '结论能回到数据或访谈证据；区分已知事实与假设；每项建议说明适用范围和验证方式。' }, deliveries: [], history: [{ text: '任务说明书 v1 已保存', date: '今天 10:42' }] },
      { id: 't02', code: 'TASK-037', title: '完成新客访谈并整理需求', caseId: 'c01', projectId: null, status: 'running', owner: '林悦', executor: '用户研究伙伴', due: '2026-12-06', type: '需求', briefVersion: 1, contextRefs: [{ assetId: 'a02', version: 2 }], brief: { background: '了解首购后客户尚未解决的疑问。', deliverables: '访谈纪要、问题分类及有来源的需求摘要。', constraints: '仅使用获准的访谈资料，个人信息不进入公开交付。', acceptance: '保留访谈编号和原句，明确样本范围与不能外推的结论。' }, deliveries: [], history: [{ text: '用户研究伙伴已承接，正在整理访谈', date: '今天 09:10' }] },
      { id: 't03', code: 'TASK-035', title: '设计首购后 7 日触达方案', caseId: 'c01', projectId: 'p01', status: 'review', owner: '林悦', executor: '外部运营 Agent', due: '2026-12-05', type: '计划', briefVersion: 2, contextRefs: [{ assetId: 'a01', version: 2 }, { assetId: 'a02', version: 2 }], brief: { background: '根据已确认的客户使用疑问，设计有节奏的首购后服务触达。', deliverables: '7 日触达方案、消息内容草案、试点观察指标与退出条件。', constraints: '本次仅提供方案，不发送消息；优惠内容需另行确认。', acceptance: '每个触点明确目的、对象、内容和时机；指标采用已确认口径；试点与退出条件可核对。' }, deliveries: [{ id: 'd01', version: 1, title: '首购后 7 日触达方案.md', summary: '提交 3 个服务触点、配套文案和试点观察计划。退款与取消客户排除规则已注明。', preserved: true, received: true, author: '外部运营 Agent', date: '今天 10:18', content: '第 1 日：确认产品使用与服务入口。\n第 3 日：解答高频使用问题，收集未解决需求。\n第 7 日：邀请反馈，按意愿提供后续内容。\n\n试点观察：服务问题解决率、退订率与 30 日复购率。\n退出条件：退订率明显上升或出现不符合授权的触达。\n\n尚未执行任何客户触达；真实业务效果待试点观察。' }], history: [{ text: '交付 v1 已接收并保全，等待验收', date: '今天 10:18' }, { text: '说明书更新为 v2', date: '12月02日' }] },
      { id: 't04', code: 'TASK-034', title: '实现首购后提醒与触达组件', caseId: 'c01', projectId: 'p01', status: 'queued', owner: '林悦', executor: 'Codex', due: '2026-12-14', type: '执行', briefVersion: 1, contextRefs: [{ assetId: 'a02', version: 2 }], brief: { background: '为已确认的试点方案准备产品组件。', deliverables: '组件代码、运行说明与验证记录。', constraints: '等待触达方案确认；不发布到生产环境。', acceptance: '功能与确认方案一致，交付可复现的验证步骤。' }, deliveries: [], history: [{ text: '已外发，等待执行者承接', date: '昨天 15:20' }] },
      { id: 't05', code: 'TASK-032', title: '整理重点门店服务改进建议', caseId: 'c02', projectId: 'p02', status: 'ready', owner: '周宁', executor: '', due: '2026-12-10', type: '分析', briefVersion: 1, contextRefs: [{ assetId: 'a02', version: 2 }], brief: { background: '确定试点应优先解决的服务体验问题。', deliverables: '改进建议与证据清单。', constraints: '基于获准的门店资料。', acceptance: '建议与问题、证据、验证方式对应。' }, deliveries: [], history: [] },
      { id: 't06', code: 'TASK-030', title: '核对会员权益试点反馈', caseId: 'c03', projectId: null, status: 'review', owner: '林悦', executor: '人工协作者', due: '2026-12-04', type: '反馈', briefVersion: 1, contextRefs: [{ assetId: 'a03', version: 1 }], brief: { background: '判断首轮会员权益试点暴露的问题。', deliverables: '反馈汇总和待确认事项。', constraints: '区分客户意见与已经验证的效果。', acceptance: '反馈有来源，未知和矛盾保持明确。' }, deliveries: [{ id: 'd02', version: 1, title: '会员权益试点反馈.md', summary: '整理 12 条反馈、3 项待确认问题，业务效果仍待观察。', preserved: true, received: true, author: '人工协作者', date: '昨天 16:35', content: '反馈摘要：使用门槛理解不足、服务入口不明确、权益适用范围需要进一步说明。\n12 条反馈并不代表全部会员。实际复购效果尚未成熟，建议继续观察。' }], history: [{ text: '交付已接收，等待验收', date: '昨天 16:35' }] },
      { id: 't07', code: 'TASK-028', title: '统一新客与复购指标说明', caseId: 'c04', projectId: null, status: 'done', owner: '陈可', executor: '业务分析伙伴', due: '2026-12-01', type: '需求', briefVersion: 1, contextRefs: [{ assetId: 'a01', version: 2 }], brief: { background: '让协作者采用一致口径。', deliverables: '确认后的指标说明。', constraints: '注明版本及适用范围。', acceptance: '业务负责人确认定义和例外。' }, deliveries: [], history: [{ text: '验收通过，知识发布另行记录', date: '12月01日' }] },
    ],
    assets: [
      { id: 'a01', title: '客户分层与复购口径', category: '指标口径', version: 3, cloudVersion: 2, cloudStatus: 'published', status: 'confirmed', owner: '陈可', source: '客户运营指标口径.md', updated: '今天 09:30', summary: '统一新客、复购客户与统计期间的定义。', content: '新客：统计期内在本品牌完成首次有效购买的客户。\n30 日复购率：首购后 30 日内再次有效购买的客户数 / 已成熟首购观察窗的客户数。\n有效购买：排除全额退款与取消订单。\nv3 补充：未满 30 日观察窗的客户单独列示，不与成熟样本混算。', previousContent: '新客：在本品牌完成首次有效购买的客户。\n30 日复购率：首购后 30 日内再次有效购买的客户数 / 首购客户数。\n排除全额退款与取消订单；观察窗成熟情况须另行说明。', audience: '获准协作者', history: ['v3 · 补充观察窗成熟口径 · 本地已确认', 'v2 · 云端当前提供版本'] },
      { id: 'a02', title: '品牌与客户运营背景', category: '业务背景', version: 2, cloudVersion: 2, cloudStatus: 'published', status: 'confirmed', owner: '林悦', source: '品牌与客户运营背景.md', updated: '12月01日', summary: '品牌定位、客户范围、当前运营重点与业务约束。', content: '澄川零售为本原型虚构企业。\n当前重点：以服务体验促进客户长期留存。\n客户触达须遵守既有授权与偏好，避免无差别促销。\n外部协作先形成建议，具体经营动作由业务负责人另行决定。', audience: '获准协作者', history: ['v2 · 已确认并发布到云端', 'v1 · 初始品牌背景'] },
      { id: 'a03', title: '会员权益适用规则', category: '业务规则', version: 1, cloudVersion: null, cloudStatus: 'local', status: 'confirmed', owner: '周宁', source: '会员权益适用规则.md', updated: '11月30日', summary: '会员层级、权益期间、例外与确认责任。', content: '本规则描述会员权益的适用对象、期间和例外。\n试点权益仅用于已确认范围；外部协作者不得自行扩大承诺。\n争议与缺失定义交由业务负责人确认。', audience: '仅本地', history: ['v1 · 本地已确认，尚未对外发布'] },
      { id: 'a04', title: '2027 年增长与客户经营战略', category: '战略方案', version: 2, cloudVersion: 2, cloudStatus: 'published', status: 'confirmed', owner: '林悦', source: '2027 年战略方案.md', updated: '11月28日', summary: '已确认的战略方向、关键选择与适用范围。', content: '战略方向：以客户服务体验与长期留存形成稳定增长。\n优先选择：先验证关键客户体验，再扩大促销投入。\n范围：2027 年经营规划；具体目标与行动按各自确认版本管理。', audience: '获准协作者', history: ['v2 · 正式采用版本', 'v1 · 历史版本'] },
      { id: 'a05', title: '新客触达实验复盘', category: '历史经验', version: 1, cloudVersion: null, cloudStatus: 'local', status: 'confirmed', owner: '陈可', source: '新客触达实验复盘.md', updated: '11月26日', summary: '保留原场景、观察结果、反例与适用限制。', content: '在小范围实验中，服务型提醒比密集优惠更容易被接受。\n适用限制：样本有限，尚未证明普遍因果效果。\n后续任务应检查对象、期间与渠道条件，避免直接复制结论。', audience: '仅本地', history: ['v1 · 外部复盘成果经确认后留存'] },
    ],
    strategies: [{ id: 's01', title: '2027 年增长与客户经营战略', version: 2, period: '2027 年', owner: '林悦', status: 'adopted', assetId: 'a04', summary: '以客户服务体验与长期留存形成稳定增长。', history: [{ version: 2, date: '2026-11-28', reason: '明确客户体验优先，补充适用范围。' }, { version: 1, date: '2026-11-10', reason: '外部制定方案，经负责人确认后接收。' }] }],
    goals: [{ id: 'g01', title: '新客 30 日复购率', target: 22, current: 19.8, baseline: 18.6, unit: '%', owner: '林悦', period: '2026 Q4', strategyId: 's01', version: 2, source: '客户运营周报 · 截至11月30日', note: '成熟观察窗客户；结果尚未达到目标。' }, { id: 'g02', title: '重点门店服务满意度', target: 90, current: 86, baseline: 82, unit: '分', owner: '周宁', period: '2026 Q4', strategyId: 's01', version: 1, source: '门店服务月报 · 11月', note: '采用当期已确认的样本范围。' }],
    activities: [{ text: '外部运营 Agent 提交了「首购后 7 日触达方案」', date: '10:18', type: 'delivery' }, { text: '陈可确认了「客户分层与复购口径」v3', date: '09:30', type: 'asset' }, { text: '用户研究伙伴更新了新客访谈进展', date: '09:10', type: 'task' }],
    settings: { offline: false, modelName: '管理助手', provider: '演示模型配置', theme: 'light' },
    lastSaved: '',
  };
  initial.tasks.forEach(task => {
    if (!task.executor || !['queued','running','review','done'].includes(task.status)) return;
    task.dispatches = [{id:'dispatch-seed-'+task.id,revision:1,briefVersion:task.briefVersion,executor:task.executor,channel:task.executor==='人工协作者'?'人工交接':'GitHub 任务市场',contextRefs:structuredClone(task.contextRefs),brief:structuredClone(task.brief),date:'2026-12-02',status:task.status==='done'?'accepted':task.status}];
    task.cloudStatus = task.status==='review'||task.status==='done'?'delivered':task.status;
    task.deliveries.forEach(delivery => { delivery.briefVersion = task.briefVersion; });
  });
  initial.cases.forEach(item=>{if(item.goalId)item.goalVersion=initial.goals.find(goal=>goal.id===item.goalId)?.version||null;});
  initial.goals.forEach(goal=>{goal.observations=[{value:goal.current,source:goal.source,note:goal.note,date:'2026-11-30',goalVersion:goal.version,target:goal.target,unit:goal.unit,period:goal.period,synthetic:true}];});
  const storageKey = 'optracall-management-hub-demo-v13-redesign-2';
  let state;
  try { const saved = JSON.parse(localStorage.getItem(storageKey) || 'null'); state = saved && saved.schemaVersion === 1 ? saved : structuredClone(initial); } catch (_) { state = structuredClone(initial); }
  const D = window.Demo = {
    initial, state, storageKey, views: {}, actions: {}, forms: {},
    ui: { route: 'home', modal: null, detail: null, sidebar: false, assistant: false, assistantMessages: [], assistantProposal: null, assistantTask: null, taskFilter: 'all', taskView: 'list', taskTab: 'brief', caseTab: 'overview', caseFilter: 'unfinished', caseView:'list', caseScope:'all', caseSort:'recent', managementTab: 'strategy', knowledgeFilter: 'all', settingsTab: 'general', mailFolder: 'inbox', mailSelectedTask: null, mailCaseFilter: '', mailQuickFilter: 'all', mailQuery: '', mailBriefExpanded: {}, mailMobileReader: false },
    h: value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character])),
    icon: (name, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.file}</svg>`,
    avatar: name => `<span class="avatar" aria-hidden="true">${String(name || '待定').slice(0, 1)}</span>`,
    findCase: id => D.state.cases.find(item => item.id === id),
    findTask: id => D.state.tasks.find(item => item.id === id),
    findAsset: id => D.state.assets.find(item => item.id === id),
    save: () => { D.state.lastSaved = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai' }); try { localStorage.setItem(storageKey, JSON.stringify(D.state)); return true; } catch (_) { D.toast('浏览器未允许保存；本次交互仍保留在当前页面。'); return false; } },
    activity: text => { D.state.activities.unshift({ text, date: '刚刚', type: 'update' }); D.state.activities = D.state.activities.slice(0, 14); },
  };
  const labels = { ready: ['待外发', 'gray'], draft: ['待完善', 'gray'], queued: ['待承接', 'blue'], running: ['外部执行中', 'purple'], 'cloud-delivered': ['有新交付', 'blue'], review: ['待验收', 'amber'], changes: ['需补充', 'amber'], done: ['已完成', 'green'], terminated: ['已终止', 'gray'], active: ['推进中', 'purple'], observing: ['待观察', 'amber'], closed: ['已结束', 'gray'], confirmed: ['已确认', 'green'], adopted: ['当前采用', 'green'], published: ['云端已发布', 'green'], local: ['仅本地', 'gray'], pending: ['待同步', 'amber'], withdrawn: ['已撤回', 'gray'] };
  D.badge = status => { const [label, color] = labels[status] || [status, 'gray']; return `<span class="badge badge-${color}"><i></i>${D.h(label)}</span>`; };
  D.taskRow = task => `<tr><td><div class="task-cell"><span class="task-check ${task.status === 'done' ? 'is-done' : ''}">${task.status === 'done' ? D.icon('check', 12) : ''}</span><div><button class="task-title" data-go="task/${D.h(task.id)}">${D.h(task.title)}</button><div class="small muted">${D.h(task.code)}${task.projectId ? ' · 项目任务' : ' · Case 直属'}</div></div></div></td><td>${D.badge(task.status)}</td><td class="hide-mobile"><span class="person">${D.avatar(task.owner)}${D.h(task.executor || '尚未指定')}</span></td><td class="hide-mobile small muted">${D.h((task.due || '待定').slice(5).replace('-', '月'))}${task.due ? '日' : ''}</td><td><button class="icon-btn" data-go="task/${D.h(task.id)}" aria-label="打开${D.h(task.title)}">${D.icon('chevron', 16)}</button></td></tr>`;
})();

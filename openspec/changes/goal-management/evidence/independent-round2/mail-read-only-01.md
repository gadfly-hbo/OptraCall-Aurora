# 另行请求：旧MAIL ML04读取保护取消调查

只读范围：tests/browser/mail.test.mjs的“original save recovery waits for the current Task read after reopening”、src/client/mail.tsx MailTaskReader、brief-state.ts与BriefBody的pending恢复生命周期，以及eec原CI输出/c767既有原输出。未启动本地浏览器、未改生产或测试。

结论：暂无可证明的生产根因，保持UNKNOWN。eec run48915645573 job150441816528的此项总15000ms取消，原日志没有ML04-read-gate。无该行仅把取消限定在该行之前，不能证明是在currentRead/recover按钮、Task守门错误或普通负载。

可能尚未越过的实际顺序：fixture建立→mail首建Task→首次Brief编辑→上传草稿/保存新版本丢ACK→pending出现→注册Task请求hold→page.reload完成→currentRead Promise→新timeOrigin断言→recover.waitFor→ML04-read-gate。currentRead Promise没有独立deadline，若没有匹配请求会直到总15秒取消；这是可观测诊断位置，不是已证原因。

静态事实：MailTaskReader初始verified=null，readKey由workspace/id/initial revision/epoch组成；Task detail请求未核完时verified!==readKey→readonly=true。useBrief(detail,readonly,saved)将该值作为stale，canRecover要求!stale；BriefBody原结果按钮disabled=!canRecover。因此在新文档Task读取未核完时，链路设计应禁用恢复。useBrief本身独立加载Brief及本地pending，Task还未核完也可能显示禁用的原结果按钮，这符合该测试预期。

对照可验证事实：c767原Node26日志已有ML04-read-gate：heldHits=1，timeOrigin=1797039959384.9不同于oldDocument1797039957969.4，recover disabled=true且位于mail阅读区，编辑说明书disabled=true。它证明当次该门禁实际正确；不能把当次PASS沿用eec取消，也不能由eec取消追改当次观察。

建议只加阶段日志与失败原DOM：fixture完成、Task id获得、编辑完成、save点击、pending出现、hold route回调、reload前/后、currentRead之后、recover出现。route日志给请求URL/frame/timeOrigin，页面日志给当前URL/就绪按钮disabled/Brief pending槽与Task/Brief网络响应状态。保持所有原数量/唯一操作/正文/新文档及保护断言、5000ms locator与15000ms总deadline；先查实际停点，再决定是否有生产修复。不要从缺诊断输出猜根因或以改时限制造GREEN。

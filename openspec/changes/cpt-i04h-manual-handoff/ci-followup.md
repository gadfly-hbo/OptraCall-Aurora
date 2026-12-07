# I04H main CI 终态回归同步修复

Refs #24/#25。用户已在当前chat查看h04/h02/h03实际产品截图并回复「确认」，正式回执 [7498853006](https://github.com/gadfly-hbo/OptraCall-Aurora/issues/24#issuecomment-7498853006)。PR25真实CI47940025435双Node核心各169、Node26浏览器72/audit0通过，已squash到main `f6681bb37c9c97bf9308a7f812850f026216d019`，完整树与78a受验候选相同。

main CI47940803770首轮Node25/26核心/构建/审计通过，Node26浏览器71/72：R5等dialog hidden便立即负向断言，读到旧sent卡片。原失败job147053501532完整日志保留，不能改称main通过。工单仍Open，PM /root从该main在codex/cpt-i04h-ci-terminal-wait负责范围内修复；后续仍须固定非作者、真实head/PR/main CI及结案。

## 因果与最小范围

`useCollaboration.command`收到真实commit receipt时更新Task、记awaiting revision并发起独立GET；RequestUpdateDialog随receipt关闭，requests数组需该GET才刷新。作者及非作者分别用真实私有Chromium/HTTP/SQLite，只hold浏览器GET：后端确为answered，但dialog关闭后DOM暂留旧sent，处理按钮禁用。旧断言稳定RED；释放真实GET后终态/准确答复/历史等待方正确。取消分支原负向断言还可能在旧prepared视图上假通过。这是测试同步问题，不是产品状态机或终态措辞回归。

只改原R5测试：先等该准确请求的终态badge及实际答复，再保留无当前等待的负向断言并核无处理入口。持续保留受控延迟，核真实后端cancelled/answered、刷新期间禁写、释放后终态、仅一次POST及reload不重放；请求与DOM等待沿原Playwright有限超时，不加固定sleep/自动重试、不跳过断言。取消同样等准确终态，消除旧假通过缺口。

src、所有产品CSS/HTML、依赖/SDK、构建/CI、配置、H01–12验收与95来源、冻结输入均不改。f668产品与已确认78a/cfa相同，测试不改变实际UI；适用非作者核定后沿用原完整复核和用户截图确认，无须重复产品决定。新h19仅是原f668产品的补验原图，metadata保原build身份，不冒作新测试提交的产品重建。

## 当前验证与交付状态

- 原main FAIL、作者受控GET因果RED及其patch均保存；RED证明旧断言错误时机，不冒作产品数据损坏。
- 作者修复后R5 1/1及I04H 10/10通过；将无界“观察到GET”Promise收为Playwright原有限等待后，R5再次1/1通过。
- 原PR25/core169/全72只按原身份报告；本修复完整候选非作者、实际新head/PR/main CI按后续真实回执，不以本段预写通过。
- 任务最新交付状态与完整结案SHA/CI以Issue24最终回执为准。本文件是候选阶段记录；所有原FAIL、未决和设备边界保留。两台Mac未操作，MARKET/I04D/I04A/知识/Pi等后续责任不变。

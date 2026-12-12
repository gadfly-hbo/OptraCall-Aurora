# REFS候选04纯静态复核 — APPROVE

本次只批准固定静态归档/台账差异，不新增产品实现批准，也不称Git/PR/main交付已发生。849产品完整冷复核、三项P2修正及原APPROVE历史继续保留。复核者未修改产品、规范、测试、Git索引或受保护attachments；本报告只写获准reviewer目录。

## 固定身份与边界

- base b1306fb60ab870f6886442f90fa7ceabdd40955f；HEAD/已实测产品84930ea5695cbdd68616ce24addaca9bc5823c62。
- staged indexTree 3ad9b9bdf62a7ff9aef36d8b8220b858a4f77e55。
- manifest04 SHA256 d9fdc4c5a92e04fc24a41d0b58cac638653538f86fc78e1c1598679b2ccb0bef；10,661路径全部重算bytes/SHA一致；索引全部mode/blob与固定tree一致。
- 849→index共57文件。src/tests/scripts/contracts/reference/package.json/package-lock.json/.github差异为空；无unstaged tracked差异。status仅列此次staged静态文件与原受保护未跟踪attachments，未读取/触碰后者。

## 逐项静态矩阵

|对象|预期|独立实际核验|结果|
|---|---|---|---|
|完整候选|所有tracked文件固定，非仅增量摘要|10,661文件逐bytes/hash；indexTree全部mode/blob比对；static.patch及完整范围核对|PASS|
|产品/测试/构建/合同/冻结输入|沿用849真实操作、矩阵及原图的前提不变|上述路径从849到index无任何差异；本次不重复运行无变更产品浏览器|PASS，可沿用849正向实物/矩阵|
|原报告与逐项矩阵|归档本人原字节，保FAIL/UNKNOWN/前轮结论|source-index全部10条核bytes/SHA；最终报告c22954…、248矩阵/closure、probe及证据索引与本人原件完全一致|PASS|
|原CLI|不能以摘要替代原日志|两gzip解压后与本人亲取Node25/26原日志逐bytes相同；138541/32715005bytes，SHA7860574…/4d97130…|PASS|
|原PNG与DOM|不改图、不扩大本人亲看范围|37PNG=13独立+24共享，全部逐bytes/SHA与本人原件相同；independent-dom与本人13项DOM/CSS相符；原报告保留“其余11共享图未逐张亲看”限制|PASS|
|派生帧索引|必须能对应真实CLI，而非声称全部是本人脚本帧|独立索引34项、产品索引98项是原日志前缀的较大集合；34/34及98/98元数据对象均与原Node26日志相等，包含本人13/共享24项。其余原G等回归记录不新增本人实读声明|PASS|
|原覆盖来源/包/计数|不重写原747/12组/542/43包/106+202|coverage原current以外字段、packages与source数组未改；只改R02/BE04/BE07 current及对应生成索引|PASS|
|R02|旧独立战略采用被CA覆盖，不能称旧采用结构新实现|current overridden→CA01/04、partial与准确退休/当前执行出口说明；original不改|PASS|
|BE04|本地manual已验，真实MARKET未验|保持partial，明确边界，加入MARKET current owner；不冒称市场交付|PASS|
|BE07|Case-S本地已验，统一Pi仍后续|CA01/04/23、partial，加入PI0/PIA current owner；original不改|PASS|
|逐ID结案范围|不能因owner空即全结|83条+R02仅当前有效适配可于真实main后闭current；BE04/07仍partial；162条保原状态/后续；REFS包及83条此候选均尚未改delivered|PASS|
|AGENTS/result/tasks/ui-reading|产品候选/工程交付/用户验收分开；历史保留|明确849完整冷审与实际465×2/245；原91/399失败保留；RF11–12最终Git出口未勾；head/PR/main/squash待；root聊天展示记录不冒充逐包用户验收|PASS|
|检查|静态无格式/生成漂移|git diff --cached --check通过；只读check-v010-coverage.py通过原747、24CA、43包、106/202冻结输入|PASS|

## 新发现的独立后续问题（不覆盖历史）

在本次静态归档核验期间，root另报只读失败文案路径；本人独立读代码确认：src/client/material-work.tsx:20的PrepareKnowledge无preview时，materials.read在saveKnowledgeDraft之前运行；material-api.ts的read带payload复用management request，503/网络拒绝会映射OUTCOME_UNKNOWN，catch经ui.tsx:102显示“上次保存结果待核对”。实际尚未保存接收稿/正式K，是读失败被说成保存未知。定P3；数据/原稿未丢失，但应局部区分准确来源读取失败，不改变公共request/operation语义，并补受控503真实回归。

该新问题属于后续源码修正，当前04仍是纯静态固定差异APPROVE；849原APPROVE报告按原字节保留。后续不能把04静态批准当作新源码批准，须另给固定候选、准确源码/测试差异及实际失败回归。正向849图能否继续沿用由新差异核定；新错误态须真实验证。

## 结论

APPROVE候选04静态差异。当前证据归档、台账修正和阶段措辞与所核事实相符，可沿用849既有真实产品实物与完整矩阵。尚未发生的最终head/PR/mainCI/squash/工单关闭不在本批准内；WH/OLOCAL、KLOCAL partial、SEM/KC5/PI0/PIA及阶段3/4后续责任不冒结。新P3后续修复仍待独立复核。

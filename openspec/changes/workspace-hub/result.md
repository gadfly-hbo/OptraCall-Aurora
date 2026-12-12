# WH 实施结果

2026-12-12（Asia/Shanghai）：正式领取工单72/分支codex/wh-local-work，基线main19845ff。当前在研；规格/89来源与权限固定。尚未完成新产品实现/迁移/浏览器实读/验证/独立复核/实图/PR，不称WH或阶段完成。

REFS已由PR71/main19845ff交付，实际head48956998917、PR48958241559、main48959172251各双Node465核心、Node26正常246浏览器全通过，最终7649447688精确回读、工单70 closed/completed。最终05及PR/main原证据待本包静态归档；原FAIL/UNKNOWN/REQUEST_CHANGES保留。

恢复环境Node为26.14.0，依赖已具备，无setup/重装。仍观察到本地rg默认线程EAGAIN，改用rg --threads 1；本地进程资源限制与产品结果分开，不能伪称云恢复即所有原限制消失。真实浏览器优先沿正常CI Chrome路径，不修改CI/断言以规避限制。两Mac未操作。

REFS静态尾件覆盖维护首跑拒绝：unfinished row has no open owner: CA07（同查CA10）；因REFS变为已交付，原CA07/10未同步，非产品RED。依据849完整非作者CA逐项PASS与05增量沿用、实际main结案同步这两项有效合同为delivered；83+R02原需求closure与162逐行后续保持，不借结构校验造产品证明。最终WH冷复核须核此静态映射。

真实未改main19845ff运行时已在任何WH运行时改动前生成并重开schema24合成基线：84表/来源refs与原回执，保继承23/22及原件；见tests/fixtures/aurora-v24/provenance.json，SQL逐表重载/DDL/FK/integrity相等。原两次生成器失败（feedback不允许person、create_node使用note且不接expectedVersion/content）保留日志与失败目录；均为作者准备脚本前提错误，不是产品RED。第三次按原合同成功，不更改源以迁就输入。

作者已在UI编码前亲看ee92/run48960198780实际Chrome158的12原PNG/DOMCSS，范围与未操作项见ui-reading.md。当前WH01/03/04后端已具备空间CAS改名/原回执及同源搜索；两次真实HTTP404和24→25要求保RED，后分别3迁移/改名测试、1搜索测试GREEN，typecheck GREEN（首轮health24字面量过期已修）。存储/health断言仅将当前版本改25，旧fixture及故障回滚旧版本不改。准备新增产品浏览器测试，当前UI尚未接线，预期将检出disabled搜索入口；未运行前不称RED。REFS最终静态尾件/closure及CA07/10当前映射待完整非作者复核。

扩大到30项原Host/storage/API定向首轮25PASS/5FAIL：1个health旧版本断言、1个新表枚举和1个故意破坏旧fixture的FK前提，以及2个真实回归（动态workspace getter在隔离关闭/UNKNOWN后读取已关数据库，影响health503及关闭后身份）。现保最后有效空间metadata并在正常关闭前更新缓存，业务仍由DB名称权威，隔离后health沿available返回503；未放宽正常读/写权限。原元数据损坏反例仅在其隔离copy关FK造损坏，不改运行库保护。旧FAIL保留，待二轮/完整回归。

定向二/三轮保留过期断言FAIL（health旧24、元数据故意破坏的新FK先被integrity检出）；四轮30项中29PASS，原2实际回归均通过，剩余原storage跨进程启动测试在本环境spawnSync超时，原20秒断言不放宽，保此限制并单跑复核/正常CI。type/boundaries/coverage通过。

原storage跨进程单跑10/10通过（1.93秒），未改20秒超时；当前Host未知隔离503、关闭后身份及新空间改名/搜索回归保持。原新表/损坏前提断言相称更新，不弱化“拒绝并逐字保全”检查。原CLI断言空白/CRLF合成原件用仅证据/fixture局部属性保字节，不trim或绕过源码检查。

实际7e7/head run48961767649双Node核心469中468PASS/1FAIL：SF06最终schema枚举断言仍写24；旧13源/原行/DDL/refs/回执断言未改变。修正仅为升级后预期25，原fixture13不动。该轮浏览器步骤未执行，不称新增UI测试已有Browser RED。原日志保留后继续真实回归。

实际99a/head run48962245286双Node469核心全PASS，正常Node26浏览器248中247PASS/1真实RED（global search disabled），不是locator/fixture失败。旧247回归通过。当前作者已接首个真实搜索/空间改名UI及只读待处理后端（未接待处理UI）；搜索当前/历史精确reader/返回query、空间原operation/坏槽/待核保全进入新回归。两条真实Hub HTTP404保RED后GREEN；rename-storage新增反例检出同pending ID仍可改名稿，已冻结未知期间整个原稿，3/3通过。两次client guard TS窄化错误保留后修正，type GREEN；本地build首轮Git默认线程EAGAIN（非产品FAIL），仅当前命令GIT_CONFIG_COUNT关闭preload/index线程后构建通过，CI与脚本定义不改。其余WH责任仍在研，尚未最终实物/独立复核/PR。

额外准确归属检查以另一稳定actor修订所引知识，检出提醒误用consumer创建人为来源修订人；真实反例保RED，改为各来源实际版本/更正/停用记录的actor/时间，停用token锁原retire事件，不因普通管理说明复活新提醒。3项attention实际回归GREEN，原件/operation读前后字节相同；受控元数据暂败返回attentionComplete=false及needsMine=null，可读动态保留，重试恢复不造零。当前前端首段type/构建及9项原相关测试通过，最终正常Browser仍待新候选真实运行。

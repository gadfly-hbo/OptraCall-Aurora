# 本机前端打开接线结果

工单15，基线main bb8d42ad64dffe2f1bafffed67707823eb1dde00。实现候选，固定7b clean build/smoke与生产浏览器21/21已完成；澄清后73a完整候选独立复核PASS；最终纯记录映射/PR/head/main CI待实际执行；两台Mac未访问/更新/重启，不宣称Finder原生采用通过。

新实例在真实构建Host开始监听后核精确health版本与/cases HTML，再异步请求系统 `/usr/bin/open`。它属于新版worker，旧launcher首次更新仍会加载，因此第一次更新即可进入该路径；新launcher不在新实例路径重复打开。既有实例显式再次启动先核原身份/健康，再请求浏览器，使用回执实际端口并给URL。停止/失败预检不走打开路径；浏览器请求错误/超时仅给手动地址，不停止健康Host或改业务。原进程身份、ps locale/TZ、锁、更新CI/快进/失败保全机制保持。

产品src、HTML/CSS/JS、构建/依赖/CI及批准输入未改；用户已确认的I02-B产品和原图可沿用性由非作者核定。此任务实现原有本机使用入口，不新增另一套Demo/Store/Runtime。业务操作仍由Host统一入口，打开UI不创建Case或执行外部动作。

## 已执行与原失败

作者WIP完整check：86核心/类型/边界/build/smoke PASS。原日志与脚本见evidence/manifest.json。固定7b clean build/smoke及实际生产bundle21/21 PASS；原图资产与批准bc6逐字节相同。当前分支真实CI独立核验，不以本地夹具推导，不把下列本地合成CI当托管CI。

- helper不存在的RED、真实command回执缺URL的RED已保留；最小接线后helper5项及原真实入口通过。
- 真实旧launcher/instance fixture固定bytes/hash（6b726e26/e35948a3），旧进程实际执行受核更新、快进新目标、启动新worker；回执commit/health/同workspace及唯一product_page事件通过。native open在unit显式darwin依赖注入/真实Macfixture预加载受控拦截，云端不调用系统浏览器。
- 初版首次更新fixture在setup组内直接运行构建，esbuild子资源尚未退出触发原组保全拒绝，属于夹具生命周期失败，未修改生产runSetup保护。改为事先构建精确目标、受控setup只复制其产物，保留原更新协调路径；真实安装/check不由此推导。
- 随后克隆已带node_modules symlink，再建链接触发EEXIST，修正夹具复用既有链接。green/red文件名保留原标签，不按文件名判结果。
- 最终受控old-worker probe只把目标worker换回精确旧原件，其余真实升级路径不变；升级完成但没有product_page，确定性RED 0≠1，证明不能仅改旧进程不会执行的新start函数。当前目标新worker首次更新定向PASS。probe/所有早期输出均归档。

## 同源交付记录维护

I02-B已真实合并PR14，main bb8与完整head912同树，实际PR/head push/main CI均成功，工单11已关闭；本分支同步其tasks/result/总账，不变更原验收或伪造未来结果。原21f归档FAIL、11c push FAIL、截图等待RED等不改写。C11-1/Task准备/外部refs、R13成果/知识消费者及完整P08等仍partial/pending；I02C后续Case摘要投影明确依赖I02B。不是完整I02、CPT38或0.1.0完成声明。

真正的Mac系统浏览器/Finder效果由用户手动采用本次最终main后反馈。用户只需原日常main仓库及三个command；本任务不建立第二套Mac副本、不安装/升级SDK/第三方组件，不修改用户全局浏览器偏好、环境或数据。

## 7b独立规格差异及澄清

独立复核实跑确认：旧launcher首次更新的终端running仍仅有port等旧字段，没有新url/browser；新worker的唯一product_page事件中URL可读且自动打开路径已走。原7b不满足初稿MUI01对全部终端输出的宽泛字面，保留该FAIL与原stdout（evidence/independent-7b-old-update-stdout.txt），不追写原7b全称通过。

用户实际要求是command自动打开本机前端，普通技术选择自行处理；并未要求替换旧终端JSON格式。MUI01/02及Issue15现在明确区分：新版launcher终端带URL；旧首轮保原终端格式，由新worker自动打开且日志给实际URL/结果。该工程输出边界与原MUI04“回执或host.log”一致，主目标及安全/数据/失败保全合同不变，不声称用户另批了输出格式。避免为改旧内存格式引入TTY探测或第二控制路径；新增旧stdout字段、实际日志URL断言，受控7项全部PASS。新完整候选请非作者按准确合同重核，原FAIL保持。

## 完整独立复核及视觉沿用

独立非作者 /root/macos_product_entry_independent_review 的原7b报告FAIL保持原字节，澄清后的完整候选 `73a290bb59597b182211d9f2241de27a2740a46b` 复验PASS，无遗留可操作发现；逐项矩阵、原报告、命令/原始结果/probe/11组真实产品图按公开manifest原样归档 evidence/independent。独立86核心/类型/边界、真实命令7项及额外模拟darwin native单参数/单次/失败PID保全通过；实际生产浏览器定向1项与11组图身份7b dirty=false已查看。全部native均受控，不是Mac/Finder原生采用。

作者固定7b clean build/smoke及真实production-browser21/21通过。批准bc6→7b三份客户端资产hash全部相同，src/HTML/CSS/构建/依赖/冻结输入未变；原I02-B视觉确认/原图可沿用，无需新的视觉候选确认。自动打开新行为单独验证，不按脚本目录自动免门禁。后续纯记录候选须核完整差异映射，截图元数据始终保持7b原身份。

实际73a分支push CI47539670681已核完整headSha、event=push、success与两Node作业，回执在evidence/73a-push-ci.json；最终PR/head/main CI后续另核。BE03 source_access等原清单观察字段保留历史输入身份，实际核源与采用以I02-B reuse和已交付证据为准。未把本包、Mac采用或整个0.1.0提前完成。

# 本机前端打开接线结果

工单15，基线main bb8d42ad64dffe2f1bafffed67707823eb1dde00。实现候选，完整固定验证、独立复核、PR/head/main CI待实际执行；两台Mac未访问/更新/重启，不宣称Finder原生采用通过。

新实例在真实构建Host开始监听后核精确health版本与/cases HTML，再异步请求系统 `/usr/bin/open`。它属于新版worker，旧launcher首次更新仍会加载，因此第一次更新即可进入该路径；新launcher不在新实例路径重复打开。既有实例显式再次启动先核原身份/健康，再请求浏览器，使用回执实际端口并给URL。停止/失败预检不走打开路径；浏览器请求错误/超时仅给手动地址，不停止健康Host或改业务。原进程身份、ps locale/TZ、锁、更新CI/快进/失败保全机制保持。

产品src、HTML/CSS/JS、构建/依赖/CI及批准输入未改；用户已确认的I02-B产品和原图可沿用性由非作者核定。此任务实现原有本机使用入口，不新增另一套Demo/Store/Runtime。业务操作仍由Host统一入口，打开UI不创建Case或执行外部动作。

## 已执行与原失败

作者WIP完整check：86核心/类型/边界/build/smoke PASS。原日志与脚本见evidence/manifest.json。固定候选后另核生产bundle；真实CI尚未执行，不把下列本地合成CI当托管CI。

- helper不存在的RED、真实command回执缺URL的RED已保留；最小接线后helper5项及原真实入口通过。
- 真实旧launcher/instance fixture固定bytes/hash（6b726e26/e35948a3），旧进程实际执行受核更新、快进新目标、启动新worker；回执commit/health/同workspace及唯一product_page事件通过。native open在unit显式darwin依赖注入/真实Macfixture预加载受控拦截，云端不调用系统浏览器。
- 初版首次更新fixture在setup组内直接运行构建，esbuild子资源尚未退出触发原组保全拒绝，属于夹具生命周期失败，未修改生产runSetup保护。改为事先构建精确目标、受控setup只复制其产物，保留原更新协调路径；真实安装/check不由此推导。
- 随后克隆已带node_modules symlink，再建链接触发EEXIST，修正夹具复用既有链接。green/red文件名保留原标签，不按文件名判结果。
- 最终受控old-worker probe只把目标worker换回精确旧原件，其余真实升级路径不变；升级完成但没有product_page，确定性RED 0≠1，证明不能仅改旧进程不会执行的新start函数。当前目标新worker首次更新定向PASS。probe/所有早期输出均归档。

## 同源交付记录维护

I02-B已真实合并PR14，main bb8与完整head912同树，实际PR/head push/main CI均成功，工单11已关闭；本分支同步其tasks/result/总账，不变更原验收或伪造未来结果。原21f归档FAIL、11c push FAIL、截图等待RED等不改写。C11-1/Task准备/外部refs、R13成果/知识消费者及完整P08等仍partial/pending；I02C后续Case摘要投影明确依赖I02B。不是完整I02、CPT38或0.1.0完成声明。

真正的Mac系统浏览器/Finder效果由用户手动采用本次最终main后反馈。用户只需原日常main仓库及三个command；本任务不建立第二套Mac副本、不安装/升级SDK/第三方组件，不修改用户全局浏览器偏好、环境或数据。

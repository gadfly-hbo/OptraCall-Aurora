# PR59 MAIL取消项独立失败复核

结论：**首轮取消原因仍UNKNOWN；未证实具体产品缺陷、测试竞态或runner负载原因。支持限一次对同一PR候选Node26失败job进行原样重验。** 不改生产、测试、15000ms时限或原资格断言，不以既有head/本地PASS抹除PR首轮cancel。再次出现取消或失败应继续定位，不连续刷重试。

复核者 `/root/klocal_m_cold_review`，只读源码/原日志，未参与修复、未改任何工程文件、未写GitHub。实际本地HEAD完整 `a8c145231d3d42a1890a272d8494271afd8e813d`，tree `35ab6898bbd54c134510a396ff5de6c362616440`，与PM固定的PR tree一致；工作树仅原attachments。dist实际build a8/schema19，client hash `8033ab226e198369311d102c4fe5f4c99258d0a857ede8d56470c967bc81741d`。

## 首轮事实及只读归因

PR run48745349830 Node26 job149847491597原log为核心297通过，浏览器173中172pass/0fail/1cancel。tests/browser/mail.test.mjs:112 “original save recovery waits for the current Task read after reopening” 在15131.998657ms报告test timed out after15000ms，没有ML04-read-gate输出。原log SHA256 `eedfe87113906bb80efb97e2cdcf432c7ad639b827185878b613f378e43e547b`，未改写。

无gate输出只能将故障定位到该console之前，不能据此判断卡在fixture启动、导航/编辑/失ACK准备、reload、实际Task hold的currentRead裸Promise、recover等待或其他前置阶段。原CI没有相应分步trace或runner资源采样，不能推断环境负载，也不能由相同tree的head通过推导产品不存在间歇故障。

独立检查MailTaskReader的readKey/verified绑定及readonly，useBrief.canRecover/save受stale/readFailure/storageFailure/busy守卫。测试先实际丢失一次已提交save ACK，再安装精确Task URL路由hold，要求新timeOrigin、真实callback heldHits、recover与编辑按钮disabled，释放后同原键恢复并核saves1及准确版本history。未发现现有资格断言被绕过或可确定的内在死锁；currentRead是无独立阶段时限的Promise，导致本次总时限取消不足以定位具体等待，但这只是诊断信息不足，不是已证明的根因。

## 本人独立执行

在PM停止其Chromium后，保持相同a8 built、原MAIL测试及15000ms不变，Node26.14.0、GOMAXPROCS=2、UV_THREADPOOL_SIZE=1、NODE_OPTIONS=--v8-pool-size=1、subreaper、test-concurrency=1、AURORA_BROWSER_BUNDLED=1、DEBUG=pw:api，实际运行完整tests/browser/mail.test.mjs：**13/13，0fail/cancel/skip，exit0**，总27642ms。该取消项本人实际2057.949457ms通过。

本人原分步日志中ML04新文档timeOrigin与旧文档不同，heldHits1，recover.disabled=true、toolbar.disabled=true；release后真实原操作恢复，saves1与准确history断言全部通过。该结果是本人执行，不是引用作者2.9秒单项探针。日志 `/workspace/artifacts/klocal-m-cold-review/mail-pr59-independent13.log`，SHA256 `0695ea33828b04d43453d4daed3802de7eb0fa04d57b9e283ed38b3989c6bf06`。全部自有Browser/Host已正常关闭，没有清理他人进程。

本轮只串行该MAIL文件，没有重现远端CI多文件调度或采集原runner负载，因此本地13通过不能证明首取消属于环境或“已修复”。没有因此降低原完整PR检查要求。

## 建议适用范围与交付判断

目前源码链核对、作者单项分步探针及本人完整MAIL13独立实跑均无复现；没有证据支持修改KLOCAL-M、MAIL产品逻辑或放宽测试。现可在保留首轮cancel及UNKNOWN原因前提下，对**同一a8/PR候选（PM所记ccdb、相同tree）仅Node26失败job限一次原样重验**，让实际CI重新执行完整检查和173浏览器。这是经过针对性复核后的一次同输入重验，不是盲目改时限或绕过资格断言。

重验实际成功前PR交付门禁仍不满足。若原样重验成功，分别报告“首轮cancel原因UNKNOWN、针对性独立复核通过、同输入实际重验成功”，不能声称修复了不存在的已知根因；若再次取消/失败，停重复重验，保留分步日志/当时DOM与请求阶段及必要runner资源证据再定位，重要修复须重核完整候选相应范围。

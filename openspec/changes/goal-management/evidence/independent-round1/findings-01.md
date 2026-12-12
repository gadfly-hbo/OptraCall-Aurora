# eec完整候选03冷复核：REQUEST_CHANGES

候选eec50eb3f3ad153fc45ed6f70eb69ddd24a25b5e，base b38d08db5b325606fea3ed7d94f35225789ecc2e，完整manifest03 248路径SHA256 473170f73fbbb12b8d13de43e27bc424f72a4ea5f30ccf82c0e99e70df74a8e4，逐文件摘要匹配，无删除。源码/规格/测试/既有证据只读；本报告及独立脚本仅写reviewer目录。

## F1 [P2] 摘要指定稿须绑定原观察身份

src/client/goal-management-form.tsx:8、13、23（核心key与payload）。同一版所有summary/select动作共用`.summary.select.new`草稿。用户在观察A指定稿填理由并关闭，再点击观察B的指定动作，旧稿fields.observationId=A恢复，但说明显示当前request.observationId=B；保存payload取f.observationId=A。因此明确选择B却写成A，违反GG06/G04-7及GG10原输入绑定。请按所选原观察隔离稿身份，并同样更新原operation恢复清稿定位；不可静默覆盖A原稿/旧UNKNOWN请求。

独立实证：本人脚本summary-selection-repro.mjs SHA256 1ba07b36ac9a0dda91059da030f56f70fbd8faedfc79e3db2b7ba9c82e413fa4原样运输，经正常CI Chrome在eec run48915645573 job150441816528执行；本人通过GitHub插件亲取原日志、重组校SHA并亲看两张原PNG。界面B=076bf8cd-8c74-45e7-9a12-a529ef586221；POST及保存后摘要A=21a158f0-e5c5-4a64-b1bf-a6724a805d09。页面无pageerror。before PNG SHA256 f66e8117c415dfc32733af2bd88bc387c640b28572ba501ec2dee28a7d749798；after bd5d741befcd83756ecc7de66ac10edd2dc7a473628d4e037c8249b5d9f49c52。原断言实际FAIL保留。

## F2 [P2] 无记录摘要回执不能证明原选择已保存

src/client/goal-management-api.ts:40。`changed=false`分支允许summary且record=null/revision未增，该回执没有原observationId、动作或理由身份。服务端summary动作从不no-op，会追加准确record。因此这种畸形200回执仍被当成功，GoalManagementForm/Gcore恢复将释放原operation并清稿，违反GG10畸形回执保UNKNOWN。应拒绝summary无record回执，合法tracking/archive no-op继续核状态。

独立受限Node26反例summary-noop-receipt-repro.test.ts已运行实际RED，日志summary-noop-receipt-red.log。validator对原summary/select输入接受recordless/no-change回执返回true，预期false；1失败/0取消，未改产品或正式测试。

## 其他验证与未完成项

领域/HTTP/真实21迁移专项17/17、客户端初次6/6、02共享恢复8/8在受限本地Node26通过，详情见独立矩阵；不冒正常全量CI。b38旧Goal writer与git blob逐字相同，21fixture确73表/211行/25文件全部摘要相符；迁移两项实跑包括故障回滚/原回执FP和升级后新增事实保全。KC4 final-delivery10文件/六raw/回执摘要全符。无新SDK/Runtime/模型/云接入，REFS/WH/PIA明确后续。

本人亲取eec真实Node26原日志：核心413PASS；正常浏览器207/205PASS/1FAIL(F1)/1取消(旧MAIL current Task gate15000ms总超时，根因UNKNOWN)。本轮不是全绿，旧失败/取消不抹。完整独立实物脚本independent-ui-review.mjs最新版SHA256 7a837e51d0a56b540d3859a3c217cd095f34d25e950f8dc8c81a468f863eb0da与independent-lifecycle-review.mjs SHA256 d4b5fe78c84ef434daedef726005ebab2850a52af47b1b3be3cfdcb9e117879e待正常远端执行/本人亲看原图；不能把作者截图代替。

结论REQUEST_CHANGES。F1/F2须修复并在新固定完整候选重验，完整正常CI/独立UI尚未成立；不准据本报告称本包、两阶段或0.1完成。逐项G48/CA矩阵见independent-matrix.md，各项保代码支持/专项支持/实际UI待/有据后续状态。

# O44 v13 作者协作合同

用户已批准O01–O06原44行；本合同只固定离线原型的作者接口，不增加业务范围。2026-12-04。旧v1–v12、旧spec/evidence和预存WIP只读。原44及SHA见evidence/approval-source.json。

## 所有权与安装

- o_config：仅v13/o-model.js与evidence/config；o_data：仅o-data.js与evidence/data；o_views：仅o-views.js/o.css与evidence/views；o_seams：仅o-seams.js与evidence/seams；o_scope_check：spec/tasks、两canonical及O稿确认前缀、evidence/spec。
- root：base.js独立v13存储、app.js版本及安装钩子、build.py、README、CONTRACT-O、交付与验证；必要既有领域文件改动须先协调，不能并发编辑。
- 加载顺序为原K后：o-model.js、o-data.js、o-views.js、o-seams.js；app启动先沿原所有install，installKnowledge之后、首次render之前调用D.installSettings()。新模块导出函数，避免模块求值时就启动UI/业务操作。
- 每位实现作者先用headless真实浏览器实际读v12设置相关基线并查看原图，记录DOM/CSS与实际差异。正式实现仅Demo；不用真实模型、密钥、云/渠道/网络服务，不改SDK/依赖/Git/PR/部署。

## 配置：o-model

单一D.state.oSettings：version=13、revision、workspaceId、operatorKey、model、collaboration、cloud、storage、simulation。所有结果DTO明确simulated/mock；凭据仅none/demo合成preset，不提供真实密钥输入或写日志。正式Host安全凭据/native SDK合同写spec，不能以浏览器模拟证明已接通。

建议稳定导出：

- oEnsure()、oGetSettings()：唯一配置和安全DTO；oSaveModel(input)、oTestModel(input?)、oModelSnapshot()。
- oSaveCollaboration(input)、oCollaborationDefaults()；保存不发送/授权，偏好按当前人/当前空间，E只预填新未编辑稿，显示名提示不等真实身份。
- oSaveCloud(input)、oTestCloud(input?)、oDisconnectCloud()、oReconnectCloud()、oCloudGuard(operation?,action?)、oConnectionImpact(candidate?)。
- mutator统一返回{ok,status,message,...}；失败不改正式配置/保UI输入，expectedRevision冲突不静默覆盖。测试只有限本地场景，不发业务请求；saved/unverified和真正可核校验结果分开。已有合法配置不要求用户多做一次“测试”才能尝试普通辅助，缺项/明确失效才限制对应能力。
- A快照包含独立assistantName/provider/model/location/modelState、configurationRevision/mock/at；现有A run继续捕获快照，不重建会话或改写在途请求。默认配置是明确合成、有限演示ready，维持既有默认体验；用户可切未配置/失效场景。
- cloud身份固定endpoint/account/cloudWorkspace组成的稳定realm；默认映射兼容demo-cloud-account，回到同连接可找回同realm。profile.cloudAccount对接原K account；绝不改本地workspace身份、建立第二授权表或从名字推权限。
- 本机新提供/核操作经连接资格；原冻结operation始终原realm，不换目标重发。断开/本机离线不撤远端已经有效的范围，独立外部MCP模拟读保持原K服务判断。

字段、枚举和表单名在编码前由配置与views/seams协同，增补只在本合同或各自证据记录，不扩权限。

## 数据：o-data

已协商导出oDataStatus()、oCreateBackup() async、oValidateBackup(text) async、oRestoreBackup(token,{confirm:true}) async、oResetDemo()/oResetPreview()；校验给私有token与preview，确认恢复才改正式状态。备份实际下载由seams用返回bytes/text+filename完成，不能仅toast称导出。

备份是浏览器实际保存范围的明确schema和版本化封套，含业务及必要关联、实际原件bytes/校验、可核个人/助手结构覆盖；不导出凭据、凭据引用或设备主题，不称生产native历史/SQLite备份。导入先安全检查结构/格式/版本/空间/必要refs/实际hash及资源边界，预览后明确确认原子恢复；失败保现有正式状态、原文件和输入，不半恢复。

恢复不得把旧备份grant/receipt/compatibility cloudReleases作为当前远端权威，不能触发legacy migration复活；优先保当前独立模拟knowledgeCloud服务事实。恢复原冻结未明操作仅以同K队列/原ID/原realm待核资格处理，不新建第二队列、不自动sync/publish，不覆盖当前服务已知的新结果。E旧发送/接收/停止事实保历史身份，不自动重发/改派/停止；UI说明本地快照与当前远端状态分开。

演示reset仅当前v13 namespace的合成业务/个人示例/会话/稿件/mock队列，先dispose A运行避免迟到回写，保W06设备外观和环境配置；不删除任何真实凭据或宣称外部已停。取消不改数据，成功回home。生产正式空间无一键清空。

## 界面与接缝

o-views纯渲染D.oSettingsMarkup等安全DTO与modal配置；o-seams安装四区设置view、动作/forms/file事件、A/E/K接缝。统一沿原D.openModal/原业务保存服务，输入失败/切页/返回按原W草稿与focus约定；技术身份按需展开，完整44项不等于增加44个控件。

设置四区：AI辅助／外部协作／知识云连接／本地数据；原K操作清单仍D.kOperationsMarkup，同一queue/events；Demo模拟与场景/reset折叠。保W主题、Tab/Escape/焦点及1440/1024/390亮暗可读，无AI浮钮遮住鼠标控件。

O02普通打开同一助手采用明确space管理owner，不带最近Task/Case、不自动发送固定prompt；明确点选建议/发送才发本轮。A原材料提供/排除/候选/正式权/停止unknown边界不扩大。

## 集成与验收

root统一构建及HTTP3013（如空闲），作者不得各自重建受验HTML/ZIP。先切片真实交互/必要反例与图，再固定完整候选manifest+HTML+ZIP同字节终验；最终读集全部关闭前不改受验源码/文档。测试规模按44项及实际A/E/K/保存恢复影响，不重复无关全产品压力/生产检查。独立终验44逐项正常/失败/恢复和六组合实际图，实际bytes下载与模拟远端事实分别证明；原失败/工具错误保原，不拼旧PASS。

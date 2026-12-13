# WH 复用核定

优先复用已交付Aurora的mail/queryMail、原Task/Brief/Collaboration/Delivery/Acceptance、Goal/Case-S/知识准确源、材料reader/usage、knowledge-query、本地草稿/CAS/原root_operations、Dialog/键盘/设备主题；单库读投影，不新增业务Store/Runtime/队列。

旧源已通过固定GitHub提交418a8f8a2d6c627cd1984a4e87924b1349228bb2实际可读，并独立比对Git树blob；未访问Mac：

|候选|精确身份/内容|处置|
|---|---|---|
|BE09 workspace-daily-routes.ts|blob f859a0a67a5d3172434d174aead1c4278448d74a，10862bytes/SHA25621015f8a6b5c595d22e8e5c4c0f2bb6fbd502c3316b628fa837cc6fb283ffad6|只参考“源失败不冒0、并行已读源保留、源事实/投影分离”经验；闭包依赖旧CaseStore/board/Project/三分支创建，不迁旧业务实现。|
|BE09 workspace-draft-store.ts|blob8188dae9291bd8c1d8e09739a2f9489982106c8d，10001bytes/SHA2568ca7d41bfac32b5b0f54b6629fbecbc7f99beb0da72f0a6ee4ca4e6bc7662ef6|旧JSON/进程内mutex/prepare与carryover payload不迁。Aurora已用可靠operation/SQLite及各原草稿CAS，复用现机制避免平行账本。|
|FE02 BrandMark.tsx|blob8de339685537c4c10b1b3bc3853e35bb0a8aafa3，175bytes/SHA256193e18f63d9bbc04bb97a93afe85d9aa86f451e5e4b28343e5644dcf524fe7fa|现Aurora已有同两圆DOM/正式蓝色主题，不重复引入组件或旧styles；现有品牌件继续。|

FE01/05旧App/全局CSS为C/L经验，不整搬；FE03/12沿现Markdown/Dialog，FE标签不等新功能完成。旧源临时副本只作核验，后续保公开精确源/摘要；参考106/202/原12组和历史FAIL字节不改。官方SDK/模型/三仓/云服务尚未属于本包采用。

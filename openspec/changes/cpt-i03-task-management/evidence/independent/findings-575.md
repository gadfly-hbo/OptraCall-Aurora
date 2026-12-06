# 固定575初轮发现与身份记录

复核者 `/root/i03t_full_independent_review` 未参与实现。固定原候选 `575e9fbf07464c1e5b70b5cf2e870cdd52426c67`；main 基线 `b1dba1a5cb8780efc08ca37962c9eacb5aa8481f`。源码只读，独立报告/脚本/资料在本scratch。

## F02 [P2] 未知交接被显示为尚无外发

路径 `src/client/tasks.tsx:84`。TaskDetailPage brief页签无条件写“尚无外发”，但来自Aurora v5的Task没有可信 `task_origins`，服务明确返回 `externalHistory:'unknown'`。同页顶部正确写“外部交接待核对”，该callout却将未知外部交接解释为没有外发，违反T01-3/TC03保留未知。复现输入为schema5合法Task，正常Host加法升级后读该Task说明书页签。期待该分区也保待核对；只在可信never时显示无交接。发现由独立源码审查导出，交实施者后由其真实v5→6永久UI反例64证实并修复，待完整新候选独立复验。本报告未伪造本人在原575运行的产品RED。

## F01（作者发现）冻结topbar滚动行为不符

原575共享 `app.css .topbar` 没有冻结v13 `position:sticky;top:0;z-index:25`。长Task列表滚动后顶栏移出视口，移动端打开导航入口难以继续。作者亲自查看实物图时发现并建立RED60，修复为fdbfb14。独立复核在新完整候选亲自验证，不冒称为独立发现。

## 原575检查与中断

独立 `typecheck`、`check:boundaries`、`npm test` 105/105退出0；原日志保存。独立39生产浏览器退出0，但作者未先暂停便重建共享dist，运行可能跨构建，因此该39/39结果固定575身份无效，不能用于本轮通过。身份中断保存在 `identity-interruption.json`。原575三个产品截图同样只保线索，后续全重验。

独立产品脚本首轮400来自合成Case记录缺person/factAt；第二轮在准确reader返回后details已折叠，脚本试填隐藏owner超时。均为脚本/夹具错误，保原始日志，不作为产品RED。冻结脚本的首次错误URL404、外观dialog未关闭、设置默认页签未切换也保留并明确相同身份。

235份完整候选实际Git对象与开始工作树字节全部一致；`hash-before.json`、`fixed575-object-check.json` 和 `full.diff` 保清单/哈希。作者阶段56条日志、冻结公开/排除映射及92输入共272条SHA/字节验证全部相符。BE06旧固定commit两源由本人重新用GitHub只读连接器读回并重算Gitblob/SHA256/字节，均与固定评估一致；只参考机制，未迁入旧Store/JSON/运行时。

T44独立原始预期在 `expected-t44.json`，TC/CPT/品牌预期在 `expected.md`。最终逐项矩阵尚待新固定候选的真实产品验证；本报告不是工程完成/PASS，也不替代用户截图确认、PR/head/main CI或Mac采用。

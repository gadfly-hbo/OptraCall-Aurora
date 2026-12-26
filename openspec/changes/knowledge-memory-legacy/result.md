# B2-01 原记录只读接入 · #228

本次只交接[清单](tasks.md)中的存量读取部分。保持原空间、原写入格式和全部旧数据。没有新增 HTTP 路由、面板、模型工具、SDK、用户动作、自动发布或跨端导入。回退为恢复原读取代码，无新增表、写入代次或数据迁移。旧路径仍有乱序取错版本的风险，不应用于已知异常档。

| 验收 | 实际路径和判定 | 限制 |
| --- | --- | --- |
| A01、C03、D04 | 独立端 assistantPolicy.storedExperience 从绑定身份的原偏好取准确键，outcomeFact 复核自办或已验收交付。保持正文原样、空文本和 ignored，重开后验证不改动数据库。换人、换任务、错版本或撤回自办成果不能借旧键读取 | 新增的是给原空间本人核对的内部读法，未接入模型取材和新案推荐。保留现有偏好存储，不从旧键推定历史内容版本 |
| A06、C02、D04 | 插件 library 按 ID 组织、按明确版次核连续性。以真实个人空间生成两个同名经验，甲依次提炼、纠正、归档、停用。倒序重开仍指 V4，旧 V1、V2 原条件可回看，当前发现只命中乙 | 版本号只描述原 Lesson。现有报告核准、失效、用途和受众检查仍执行。个人历史回看不等于重新启用 |
| D02、D04 | 缺 V2 或重复 V2 时不猜有效版本，旧经验和原报告不通过新发现重入，完整的乙仍可查。直接核对保持原回执文件不变。另走主动 discover 只追加乙的首次 seen | 无原件存量修复，无重建或替用户作正式决定。缺少全部旧记录不能从空白推断历史 |

## 验证记录

1. 初次四项失败。插件将倒序的 V1 视作当前而非 V4，两个破损样本未隔离。独立端原来没有准确读取方法，该项为能力缺口。新入口与版本保护后四项通过。
2. 新增已验收交付、未验收拒绝与跨类型对照。扩展插件断言时曾把主动发现乙产生的合法首次查看记录误判为读回改写。修正测试边界，独立验证直接读取字节不变，发现只允许乙的一个 seen，其余回执逐一不变。最终两文件五项通过。
3. Node 26.14.0 独立工作区执行 task-worktree.mjs run check。类型、导入边界、构建及 smoke 通过，测试 1104 项中 1098 通过、0 失败、6 项依赖原生环境跳过。期间仅补充测试，产品代码未变。最终另跑 npm run typecheck 和以下两组定向检查通过。浏览器沿用原界面，宿主与提供方均隔离模拟，未检验真实模型效果。

```sh
node --test tests/server/legacy-experience.test.ts tests/engineering/workbuddy-legacy-experience.test.mjs
node --test --test-concurrency=1 tests/browser/assistant-w5.test.mjs tests/browser/workbuddy2-e.test.mjs
```

PM 留存同级私有 evidence，首判 legacy-red，首次修正 legacy-green，扩展断言失败 legacy-final，最终 legacy-check、legacy-typecheck、legacy-browser、check。B2 的新对象与版本、依赖图、限制、记忆专用回执、备份保护尚未完成。第一批记录的自然取材缺口、插件同轮办理和更正重试问题仍在后续范围，不能使用本次通过代替。工程交付与设备、产品验收另记。

### 原生环境补验

仅在工作树外本任务独占的新目录执行 scripts/semantica/setup.sh。macos-arm64.lock 与依赖核验通过，CPython 3.12.14，Semantica 0.7.0，70 项分发、10816 个文件。设置 AURORA_SEMANTICA_PYTHON 指向该隔离环境，对首次跳过的 B06、KC5 和四项 SEM 单独复验，6 通过、0 跳过。保留首次 SKIP，不宣称主机已采用该组件。日志 sem-setup、sem-six。

```sh
node --test --test-name-pattern='^B06 invalidate|^KC5 exact declared|^SEM (actual native|filters by|public SHACL|revocation)' tests/server/{core-semantic,knowledge-reception,semantic-index}.test.ts
```

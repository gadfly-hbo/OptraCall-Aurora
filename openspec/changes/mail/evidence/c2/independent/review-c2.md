# MAIL C2 恢复资格独立重核

**结论：C2受影响实现与独立重核PASS，未发现剩余可操作源码问题。** 独立确定性复现了原C1“恢复按钮可点却不查询”的产品缺陷，C2在相同路径阻止过早操作，并在资格恢复后核对原operation，不增加保存POST或版本。原C0/C1报告、索引、通过观察及后续实际FAIL均保留；本报告不替用户对新候选截图确认、PR/main CI、合并/关单或设备采用记完成。

## 固定身份、预期与范围

- C2 `7ebccc0731ffe559f4ab428384bb97dd22323229`，parent元数据提交 `7475ed425f934a291ec4bbbfaf938295a4f1ca77`，原产品C1 `483824263b4cf1c4502b0e478e2d5be2cb681c30`。
- base→C2完整83路径清单`/workspace/artifacts/mail/candidate-files-c2.json`，SHA256 `50a16ff5a935d8b6b4e8df004a684a629de6b38e53cea08f92a5b37e490dd1f3`；开始/结束均在独立clone逐文件hash全同。C2相对parent精确3文件、18新增/2删除：`src/client/brief-state.ts`、`src/client/brief.tsx`、`tests/browser/mail.test.mjs`，已读完整差异、hook/consumer与原resolve链。
- 先从ML04、BV04/BV05及工程IN07/UNKNOWN边界导出预期：原保存结果未明时保原稿/准确refs/原operation；当前Task、Brief视图或设备存储未就绪时不能提供实际会被原save守门拒绝的可执行按钮；资格恢复后先查原回执，已提交结果不得盲重放、新键或再造版本；读失败/切页/存储失败保持原件与请求。
- 沿复核者既有临时clone自身`.git`仅fetch本机C2并detach；所有子进程清除全部继承`GIT_*`，使用项目私有Node26 PATH、TMPDIR在independent/tmp，不调用root wrapper，不写共享源码/测试/原dist/.git/附件。保留的C1生产bundle仅复制到独立临时runtime复现前像，未改bundle或注入样式；未访问Mac/正式业务库/真实模型/云/市场或安装依赖。
- 实际环境仍为Linux x64，Node26.14.0、npm11.21.3、Playwright1.57.0、Chromium156.0.8078.79；真实SQLite/同源HTTP/生产bundle，全部数据为合成。

## 根因与前后确定性实跑

旧`BriefBody`仅`disabled={b.busy}`；`save(true)`还会因stale、storageFailure、view未读、readFailure等直接返回。MAIL重开时`/brief`与Task详情独立GET，原pending可先从Brief/localStorage恢复，此时Task GET仍未完成、reader readonly=true；按钮却已enabled，点击不会调用原operation查询。

`c2-recovery-probes.mjs`用未改字节的C1实际生产bundle与C2实际生产bundle分别启动合成Host：先真实保存v2并仅丢弃ACK，再hold Task GET、重开读取pending。C1实测按钮enabled、点击后operation GET为0，真实复现原故障；释放Task读取、待reader就绪后才能再点恢复。C2实测该时段按钮disabled，原稿/pending仍可见。C1前像build/runtime保持C1身份，不冒充parent或C2；parent只加元数据，相关C1产品字节相同。

C2新增`canRecover`恰沿原save可执行资格，`BriefBody`据此禁用原结果按钮；没有改`save/perform/resolve`、新写守门、operation输入或生命周期。既有`started` ref仍防同轮双击，busy禁用保留。永久新增测试通过真实丢ACK+延迟Task GET验证disabled→就绪→原键恢复，原有lostACK测试未削弱。

| 独立真实场景 | C2结果与证据 |
| --- | --- |
| pending已恢复、Task GET未就绪 | 按钮disabled、0 operation GET、保存POST仍1；1440待读取图 |
| Task GET明确失败 | 原定位/正文保留、读失败提示、按钮disabled；重试读取后可恢复 |
| Brief view GET失败 | 无可执行原结果按钮；原localStorage pending保留，重试Brief读取后恢复入口 |
| 设备稿备份读取受阻 | 明确存储失败、原请求/稿保全、恢复按钮disabled |
| 就绪后pending存储写入被拒绝 | 实际点击前无法预知故障；原remember守门检出失败后提示并禁用，operation GET=0、POST仍1，未丢原请求；恢复存储并重开后可继续 |
| 原operation GET在途 | 按钮busy/disabled，不重复查询或重发；释放GET后准确正文呈现 |
| 原已提交回执恢复 | 两次独立C2探针均只有1次保存POST、恰1次GET且ID为原operation；最终版本严格[2,1]，无额外版本 |

上述最终运行0 pageerror；`c2-recovery-probes.json`保前像及5项C2检查，`c2-write-denial-probe.json`保6项含真实存储写拒绝检查。全程实际点击/重开/失败注入，不用静态DOM替代产品。已亲看C1/C2待Task读取同视口对照、C2 Task读取失败、390存储写拒绝、原GET忙碌及390恢复正文原图。`c2-evidence-final/C2-storage-failed.png`是刚切390时的侧栏过渡帧，原样保留，不用于稳定窄屏视觉结论；稳定390证据使用`c2-write-denial-evidence/C2-storage-write-blocked.png`与恢复成功图。

## 独立检查与共享Brief消费者

全部命令在独立clone私有Node26执行，未修改原测试或跳过断言换绿：

- `npm run typecheck`、`npm run check:boundaries`、`npm run build`：全部exit0，日志`c2-build-type.log`。
- `node --test tests/client/brief-api.test.ts tests/server/brief-versions.test.ts`：14/14 PASS、0fail/skip/cancel，3283.708362ms；日志`c2-brief-core.log`。原准确版本/CAS/no-op/原operation服务与client resolve守门未减损。
- 生产bundle `node --test tests/browser/mail.test.mjs`：12/12 PASS、0fail/skip/cancel，34389.908014ms；含原丢ACK与新延迟Task读取用例，正常MAIL保存/重开/读失败/保稿/metadata/主题/未知等全部重跑。
- 生产bundle `node --test --test-name-pattern='BV04/05|BV05 browser|BF05|BF07|BF08|BV06/08|BF06' tests/browser/case-project.test.mjs`：12/12（含4个BF06子项）PASS、0fail/skip/cancel，53591.340041ms；覆盖旧Task Brief丢ACK、两窗口CAS、跨页pending原键恢复、准确ref读失败、旧draft ACK不回滚、离页撤销候选/迟到回执/基准复核。
- `node c2-recovery-probes.mjs`、`node c2-write-denial-probe.mjs`：最终均exit0，前后缺陷/修复及存储读写边界如上；所有自有Host正常结束，末尾`c2-final-identity.json`确认无遗留Host。
- `git diff --check parent C2`：0；最终83文件hash仍相同。

本次不冒称本地独立重跑全193/100；定向依据为C2仅新增UI资格投影和禁用条件、无数据/服务/CSS改动。共享Brief生命周期和原消费者已按实际影响重测，而非仅验2行。

独立C2 build/runtime完整SHA为7ebccc0…；host SHA256 `197b32648c9bc4c9b6e859199df7b80c5671c8334d3eaf0cd18689ac0920061c`；app.js `ba3a28d7b6c994ddeabc158283dc52a9dd2d3677fa45340d7ec3f91fb8f26418`；app.css `21efbab4cf72e264912a95f9eef45d2e4f64ac4be6be3773a11038ed4dca81a4`、index.html `61239698d865a5b49c0d7e5db450057b0ac9d48492e7078a388ec217c18fdb01`与C1相同。build.dirty=true为临时node_modules symlink，受验83文件未改；每次探针均记录实际health/build与PNG hash/URL/视口/时间。

## 真实CI与原FAIL独立读回

经GitHub连接器重新读取精确commit/event=push的run/jobs及完整日志，而非仅引用作者摘要：

- parent `7475ed4…` 的run `48314341952` 为failure：Node25 check/audit成功；Node26 job148339596275 core193/193，browser98/99、唯一MAIL原丢save ACK重开后正文超时，0skip/cancel。原FAIL与作者确定性RED→GREEN日志保留在`c2-author-followup-original/`；独立下载日志`c2-parent-ci-failure.log`。后来的green没有覆盖该结果。
- [C2分支push run48316163532](https://github.com/gadfly-hbo/OptraCall-Aurora/actions/runs/48316163532) completed/success；Node26 job148346010610真实checkout完整C2，check/audit/Chrome/browser均success，193核心+100浏览器、0fail/skip/cancel；Node25 job148346011141真实checkout同C2，check/audit成功、193核心0fail/skip/cancel，浏览器按未变workflow不运行。
- 独立原始日志`c2-ci-job-148346010610.log`、`c2-ci-job-148346011141.log`与读回索引`c2-ci-readback.json`保留。这是分支push CI，不是PR/main CI；后续元数据形成新head仍须核新head实际CI。

## C1矩阵/截图适用性更新

| 原范围 | C2处理 |
| --- | --- |
| ML04未知保存/重开及恢复按钮资格 | 旧C1当次通过观察保留，但后续parent FAIL证明此边界未充分覆盖；当前结论必须由本C2前后实跑、永久新测试、共享消费者及真实C2 CI替代 |
| ML01/07只读信箱/分类/未知、ML03准确版本/人工事实、ML05品牌主题/布局/偏好、ML06入口/command/守门 | 相关实现、CSS、backend、query、存储及路由字节未改，可按C0/C1精确不变映射承接；C2全MAIL12与实际CI100另有回归，不从代码2行猜全产品完成 |
| C1正常阅读/Case总览/窄屏及主题截图 | 保留为C1历史和不变布局的对照证据，不把旧图health/runtime重标C2；root已新拍C2原13态，可用于准确新候选展示 |
| 待Task读取/读取或存储失败/原结果恢复状态 | 使用本次C2实际操作与新图替代；root另拍等待/恢复2态。原C1恢复按钮图不作为当前状态验收证据 |
| 旧C1用户确认卡 | 尚未获确认，修复后必须展示准确C2候选及其新身份/差异再取得确认；不能沿用未答复卡当同意 |
| 原证据/工程完成 | C0/C1报告/索引/原FAIL不变；C2用新增目录归档；PR、实际后续head/main CI、合并/结案和Mac继续分阶段 |

## 诊断记录、职责与最终限制

独立探针首版把上传稿pending暂态误当正式save丢ACK，0!==1为夹具同步错误；二版在held route完成前unroute导致Route already handled的脚本错误，所有原脚本/日志/截图分别保留`c2-diagnostic-first/second/`，不当产品RED。二版遗留的唯一自有前像Host按精确数据目录/进程身份SIGTERM停止，未杀root服务；最终修正等待正式ACK丢弃/Task读取完成并妥善处理关闭，使用新合成库取得上述真实前后结果。未修改测试断言、产品文件或原证据来消除这些脚本错误。

C2为Host现有持久化/安全资格的最小UI投影，未新增Runtime、SDK/依赖、表/写权、重试调度、模型或渠道调用；没有扩大授权或增加人工审批。用户仍只在原结果可核时点原入口；不把外部副作用未知当成功。职责与复用专项PASS。

本次受影响独立结论PASS，源码无待返工发现；完整83路径核定与新增静态证据见`evidence-index-c2.json`。报告/索引不覆盖C0/C1，归档排除clone、临时runtime、SQLite、profile和原附件。UI展示及用户明确C2确认、后续新head/PR/main CI和工程结案仍由PM逐项完成；没有设备或完整0.1验收结论。

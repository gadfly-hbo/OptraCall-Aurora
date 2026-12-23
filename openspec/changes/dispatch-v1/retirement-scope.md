# S09 旧外发源码退出清单（已获用户确认，已执行）

仅限 #198 工作树。2026-12-23 用户同意按下方原清单逐项可恢复迁移，回读 54 项保全原件，44 项进入测试夹具，10 项仅归档。执行结果见 [第十五批](result.md)。基线 `a14e52c9297600c1b7721edc69cd6441141b6446`，53 项与 Git 一致，另 1 项 `src/client/mail-native.tsx` 是本任务已停用自动发现的在研改动，按第十二批摘要核实并保全当前版。下方 54 项按路径排序，摘要为 `9c518e5790842bf238f228079b20f8e80719a998abacff0b95a0fef62bab2531`。执行前复核每项路径、摘要和使用方，有变化的文件单独保留。

## 核准范围

- 6 个旧界面文件、3 个接单助手界面／声明／技能文件退出产品目录。原样归档到本工作树忽略的 `.local/dispatch-v1/retired-source/`，保留相对路径。在研文件保留当前版及 Git 基线两份依据。接单助手与 CLI 拒绝入口、旧协议契约及历史证据留在原处。
- 45 个服务端文件的旧实现移出生产源码。历史回归仍依赖的部分移入 `tests/server/legacy-dispatch/`，其余同样原样归档。原始副本单独保留。仅调整必要导入和现行指引，保持旧版夹具在隔离测试中可复现。保留历史读取、未决保护、正常管理、云与设备维护依赖，不将测试实现引回产品。
- 两个生产类型引用分别来自 `agent-mail-message.ts` 与 `market-store.ts`。保留纯类型，运行时不得引用测试目录。禁止重启执行器、重新接单、拉起邮件或市场服务。独立安装、用户凭据、日常空间与其他工作树不在清单内。
- 转移后检查原件字节、导入边界、旧操作拒绝、恢复与兼容、类型、构建和浏览器。若影响未预期消费者，以归档副本逐项恢复本次变更，保留失败结果。

## 依据

以独立端 Host、云入口、客户端模块、React 应用四个 esbuild 入口取本地模块图，以下文件均不在运行图内。再检查 src、scripts、receiver 和 tests 中静态路径及类型引用。共 26 个测试或夹具直接引用旧代码。运行图不能证明外装副本已停。此前获准的日常空间脱敏记录中，交接、旧邮件线程、市场意图与回执计数均为 0，另一次已授权检查中已知执行标识没有匹配。没有再次读取现场。

## 路径及 SHA-256

```text
6820abd3f00ebe98f1c637424be85181c7d2e6e83651af00d2dff783c98eb657  receiver/index.html
9965683c07e32f2a0d9ebadd5c03f741570b5e6e1030833d6d1858f0f1d53f3b  receiver/plugin.json
744a632e93fefbd1d798006f9777a50bb2543816b00b2aa989ebd8246da484ab  receiver/skills/aurora-task-receiver/SKILL.md
9d6728002f3829c8d18ae15503c7a0030dda013343ea9f71658116490ae1a655  src/client/agent-mail-access.tsx
c8cd8e3a03f979300f234ddf13531c261c3b0ac1910225873be96e87b2ab26d4  src/client/agent-mail-development.tsx
376428f77489d81a1c6d25a12bd87a1f5ceb59817c45dc5ec5151230c0acd3d8  src/client/agent-mail-device.tsx
4aa76c48f9f20db0d1767fc327b419a84c6ae2df96cc289a149dea71e9baea49  src/client/agent-mail-queue.tsx
2dc1e4ea53484a659778842eaf7d9c45e26e573b323fff2a1e4004edc38a529b  src/client/mail-native.tsx
4c7a7022eea31f2bed64f8043ae5bcf82f9e9f988446e08115d9ecf96b11efba  src/client/my-devices.css
5ab07267ed55e239bed412f2ccc2cc80b9036b8ec337f35e90adad0985f00a86  src/server/agent-mail-access.ts
1f4d0e7b5dab47300c79e20e3e927321959dd76f476d803cc32d3eba24270569  src/server/agent-mail-artifact.ts
41b8c773a4d67cedaa282dd351dd2227dcfd5732b58b6f02f578f0c44742bf47  src/server/agent-mail-development.ts
f96001c1cd936df9912ebb33e825f85beb9d92dbe80406a503b09fd26230c0ee  src/server/agent-mail-device.ts
4f9da95c569cca428c6f1c9c0a30369200883a43be104273738b13f9b64610d8  src/server/agent-mail-engineering-check.ts
913f988b5bcaebf37bbc45bd2709531510137e25ca13ddaf3265724ed329addf  src/server/agent-mail-engineering-git.ts
e47c5b1cb0b6585f81ec3af1acaa564099b5cb85385ee0d5797dc94f10e57cec  src/server/agent-mail-engineering.ts
a392641c326f856e6bf32112949110f59b292780a5a2305af5051da4b2526450  src/server/agent-mail-execute.ts
041755e5a5319a33571c7ac8b4bd8a7bab351ac47a31313b506719b75e87cd54  src/server/agent-mail-guest.ts
d8553650dd225f3c199be866698127059a9e526e7a1f231558998e026096fc0f  src/server/agent-mail-http.ts
5e00b59694b6eb701bd2f1aff23ca802281b78479d1ab41f056c534aa79a1d7a  src/server/agent-mail-inbox.ts
8c280f28681ec2220aaccca8c724869d60db6bcd8270d135c88f0e2985d5681b  src/server/agent-mail-launch.ts
1c27890b6b7b05c251c3cf19be42a112fdf7597a95f78f50bb720ce3c26abe73  src/server/agent-mail-link.ts
795b686ae75698f1f3898dfeb29b393b42bd4a29cf08f45c1a5a867b36759063  src/server/agent-mail-manual.ts
e4998629e0283624bd351b481b725232ea2dc95e1011b9fba1359d523f9861ae  src/server/agent-mail-queue.ts
e84ec02af68fe2e4c3f4e324820cca893a1fe649ab853a80019363daedfb24b4  src/server/agent-mail-recovery.ts
8d145dcfd520e978fd44d22481005b114d4b77f916e0b692f12bcb65021d13b3  src/server/agent-mail-release.ts
5833264f0d16cc5bd51f23bbe7caa04d1c272f71d2969eb752667aa0bd0b193b  src/server/agent-mail-research.ts
b9a98ec8acee89dd06cf8c5b4fa3396e5801f1050e0e54e34d2554d9f7346a14  src/server/agent-mail-resources.ts
90630ac1528fcc8857d9a72a678a3f3a6203f4a05e22801f10712cde7ee9b40c  src/server/agent-mail-runner-mac.ts
fbea09dd9c2970bb070412a418f33847974d3bdfda4d118dc30330bd0d8d6b1c  src/server/agent-mail-runner.ts
f89c0f4ca68c497db341acbea6e5ca69e71c683b779e45ac0c0d3694e9cbc0ec  src/server/agent-mail-sandbox.ts
c9d54e1758c207810ffa3ff853b25ab0f9f06a5660a792b817c98d28be8846c5  src/server/agent-mail-signature.ts
edc4539ad1b6e774849584dff572e80242b24f69caf4399c5a3a6aa42b1e4b41  src/server/agent-mail-task-tools.ts
b94c4802a609388438d113382bb23073275f58778da6711d766401089ef03103  src/server/agent-mail-tools.ts
338851553d52620f68b91daa310da99a595b7be62df45f4be50cae9725ccfc15  src/server/agent-mail-transport.ts
eeb494501eea8e2a9c5a41e5c9ccbf5ddce3efe869dd12490cf92f5a8baba18d  src/server/channel-checks.ts
22e6b498fd8ebc7080a65dde1a0305ab1c04840d2b70a0339688a88dc198409b  src/server/device-access.ts
01436c8ed5a356d15d27179ceff782a785a1eda73b4019aea1457d311f1c02e5  src/server/device-delegation.ts
fc4f53f1eb3b0ad0a2405368ff896cb7a2780c7ca8642a76ec5646326b45f787  src/server/device-directory.ts
d61f00fc4d4fd20a4f30d8f59af5534f62cc5f194e5e3e0a0931b95a66892622  src/server/device-execute.ts
6e7252fd54255074d2301de86c1078f607acfda950d9cdadddcad5583f676e9d  src/server/device-link.ts
e9f3365752a98cb7b60af17a997c2e62fe8542d90920c6bff7f703f5d6a6b53a  src/server/device-task.ts
a948e6641aadc0ab6288adda1878feadd6e5b014c03ca7a9884885972be634b3  src/server/device-transfer.ts
5689ae008ba6350c34e9fe75de1207d744e75d61627f644608095347835ed982  src/server/mail-budget.ts
3871dcc50c4e166af21d9d226b620b0860908cfe1c0319f3013eb761dcac9b1b  src/server/mail-native-tools.ts
6c2e3328d083acce2fe431adafc20deb61e78589a436655e0bd6892104cf80ad  src/server/mail-native-wire.ts
bf4f7c6af087321345676da0efd01a886baea55fe1f53f76ca1f7677231f04df  src/server/mail-native.ts
92b79eaf76c7fe820817d42922f6cdb006a4b5c8113c2dcb5b96d272124ee671  src/server/mail-pump.ts
8a4ed3932a84661bbed2816729842bedb214ccb97f4ed7de19a52b7a8748d358  src/server/mailbox-owner.ts
ef07f25141ea885195e933a8895eeaa1ca135b21dda2246f147d9d3ce634a383  src/server/market-agent.ts
e49204afd004bcac1c342e3c9c6c5b44aece612f8c8255e3c0e3af2ee72b9bea  src/server/market-github.ts
eb82f07223237c37693b78aee0d6cf2fd0aabd74146c36ea9a5d640a03315154  src/server/market-http.ts
1f12d5d6dc233ca586057c20c8e9e2a90fdccb38e9eba74e89409810b5553df0  src/server/market-issue.ts
98a8bee0aef4f400c10b3a536646ed5e1036fe665c20341bfe74f06c2fb2114d  src/server/open-task.ts
```

## 直接引用旧源码的测试及夹具

- `tests/engineering/open-task.test.mjs`
- `tests/server/agent-mail-capabilities.test.ts`
- `tests/server/agent-mail-development.test.ts`
- `tests/server/agent-mail-device.test.ts`
- `tests/server/agent-mail-execute.test.ts`
- `tests/server/agent-mail-launch.test.ts`
- `tests/server/agent-mail-manual.test.ts`
- `tests/server/agent-mail-recovery.test.ts`
- `tests/server/agent-mail-runner-mac.test.ts`
- `tests/server/agent-mail-runner.test.ts`
- `tests/server/agent-mail-sandbox.test.ts`
- `tests/server/agent-mail-signature.test.ts`
- `tests/server/agent-mail-transport.test.ts`
- `tests/server/agent-mail.test.ts`
- `tests/server/channel-checks.test.ts`
- `tests/server/device-access.test.ts`
- `tests/server/device-private.test.ts`
- `tests/server/legacy-mail-fixture.ts`
- `tests/server/mail-budget.test.ts`
- `tests/server/mail-native.test.ts`
- `tests/server/market-agent.test.ts`
- `tests/server/market-issue.test.ts`
- `tests/server/my-devices.test.ts`
- `tests/server/open-dispatch.test.ts`
- `tests/server/task-market.test.ts`
- `tests/server/workspace-backup.test.ts`

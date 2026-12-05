# 复核脚本初轮失败的原工具回执转录

product.mjs首轮脚本的stderr当时通过工具直接返回，没有重定向为日志文件；未保有原生log文件。这是已收到的实际工具输出转录，非重跑结果，不冒充当时原生日志。最终报告须纠正原报告“全部原日志保全”的笼统说法。

来源：functions.exec内tools.write_stdin，session_id9183；返回chunk_id d7e49a，exit_code1，原输出如下：

```text
node:internal/modules/run_main:111
    triggerUncaughtException(
    ^

AssertionError [ERR_ASSERTION]: unknown resolves one actual mutation
    at check (file:///workspace/scratch/aurora-i02-independent/product.mjs:7:35)
    at file:///workspace/scratch/aurora-i02-independent/product.mjs:21:618 {
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: false,
  expected: true,
  operator: '=='
}

Node.js v26.14.0
```

原工具直接回执还在本chat的对应调用。保留原脚本、当时后读业务revision3与后续continue重启核实结果；没有重新制造一次FAIL。另两次edge脚本错误确有原生edge-initial-script-fail.log、edge-second-script-fail.log。

# 来源与复用

原KC48已批准格式/最小10bytes示例和KC47合成三类/反例经KC1机器形式化，沿实际main b7固定Schema/兼容/字典与validator；JSON/JCS/sha256沿当前成熟小原语，不重造通用Schema引擎、不迁旧DomainReferenceStore/App/业务JSON账本、不假定Mac旧源可达。

生成器只构造本包已知合成测试材料，Node原生crypto/zlib负责hash/CRC/压缩，生成ZIP头/清单是fixture容器构造而不是生产解包器；不接受用户包作执行输入，不挂产品入口。独立复核以标准ZIP工具跨实现校验，真实生产reader仍KC3，禁止把这个测试容器构造拿来宣称安全读包能力或恢复旧运行系统。

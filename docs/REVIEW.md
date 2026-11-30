# 0.2.0 功能与验证索引

MoonJSONC 的本期方向是 **标准 JSON 严格解析 + JSONC 保留原文的结构化编辑**。
核心扫描、解析、树查询、位置、格式化、补丁与事务算法均为 MoonBit；Node.js 和浏览器
只提供文件／界面适配。项目 MIT 许可，支持 JavaScript、Wasm GC。

## 从公开仓库复现

使用 [DEVELOPMENT](DEVELOPMENT.md) 指定的官方工具链、Node.js 22+ 与 Python 3：

```sh
git clone https://github.com/YeeHh2004/moonjsonc.git
cd moonjsonc
npm ci --ignore-scripts
node scripts/verify.mjs
```

浏览器检查另装 Chromium 后执行 `node scripts/verify.mjs --browser`。
独立消费方式：`moon add YeeHh2004/moonjsonc@0.2.0`；包提供公开 API 和四个可运行示例。
GitHub Release 的发行 ZIP 还提供已编译引擎，解压后可直接以 Node 运行 CLI／本地工作台。

## 申报功能到实现与验证

| 要求／场景 | 可核对的实现或命令 | 验证证据 |
| --- | --- | --- |
| 普通 JSON 完整语法目标 | `parse_json`；[标准条款、策略和资源限制](STANDARDS.md) | `standards_test.mbt`；完整 JSONTestSuite：95 合法接受、188 非法拒绝；35 个实现策略逐项记录 |
| 输入输出和源位置 | `moon run examples/standards --target js`（也支持 wasm-gc） | 标量根值、六类型、字符串转义、重复键、精确数字词法与错误位置回归 |
| 配置迁移、无关原文保留 | `examples/basic`；`modify`、`insert`、`apply_edits` | MoonBit 单元测试、360 组参考实现对照、1,080 次结构化修改及对抗输入回归 |
| 编辑器检查／格式化 | `examples/editor`；`get_location`、`find_node`、`visit`、`format` | UTF-16 范围、错误恢复、格式化幂等、文本边界和浏览器交互 |
| 批量部署修改 | `examples/transaction`；`transact` | 快照、值断言、顺序执行、补丁回放，失败无部分结果 |
| CLI 可用性 | `node cli/moonjsonc.mjs --help`、`check-json`、`set`、`transaction` | 真正文件／stdin／写回测试、非法 UTF-8 全 corpus、8 MiB 读取和管道关闭回归 |
| 工作台 | `node scripts/serve.mjs` | 四场景、严格／扩展语法切换、语法树、预览与采纳、下载、移动宽度及无页面异常 |
| 持续集成 | [主 CI](../.github/workflows/ci.yml)、[每周 latest](../.github/workflows/compatibility.yml) | Linux／Windows 固定版本的检查、构建、测试、四示例；独立 latest 验证；产物含标准测试逐项结果 |
| MoonBit 生态接入 | `examples/consumer`、`node scripts/check-consumer.mjs --registry` | 独立模块导入已发布包，核对版本／源码，双后端检查、构建、测试和运行；[注册表 CI](../.github/workflows/registry.yml) |
| 发行与开源合规 | `python scripts/check-mooncake.py`；[NOTICE](../NOTICE.md) | Mooncakes 实际归档排除 JS 测试／标准语料／宿主／依赖／凭据，保留 MoonBit 源码及其测试；项目 MIT、core 许可及 test-only corpus 原许可保留；发行 ZIP 每文件哈希 |

测试数量和测量口径见 [VALIDATION](VALIDATION.md)，最终外部运行结果见
[GitHub Actions](https://github.com/YeeHh2004/moonjsonc/actions) 与
[Release](https://github.com/YeeHh2004/moonjsonc/releases)。

## 明确边界

- 标准依据为 RFC 8259、ECMA-404 第二版（均为 2017 年 12 月）；JSONC 注释／尾逗号单列扩展。
- 保留数字原文与源位置，不提供任意精度算术；重复键语法允许，歧义编辑拒绝。
- 核心解析器和宿主协议各有公开资源限制；扫描／树／事件响应也受预算约束。
- 根删除会得到空文档；保留根值的合法、键唯一 JSON 格式化／编辑后须能严格重解析。
- 事务是内存内结果原子性，CLI 写入是单文件替换，不能当作多文件或数据库事务。

这些边界与原申报方向一致。申报参考稿保留在 [PROPOSAL](PROPOSAL.zh-CN.md)，
最终实现与可复现使用方式以 README、公开 API 和上述测试为准。

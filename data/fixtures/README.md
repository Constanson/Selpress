# data/fixtures 说明

本项目开发环境为离线环境，无法获取 PAML 官方示例数据或已发表结果作为外部基准，因此这里的数据分两类：

1. **`demo.expected.json`** — 回归快照。
   由 `scripts/make-fixtures.mts` 对 `data/examples/demo.fa` 运行全部三种方法（NG86 / LWL85 / YN00）生成；
   `core/test/fixtures.test.ts` 每次测试都会重新计算并与其比对（容差 1e-9）。
   它用于防止无意改变数值行为；**不是独立的外部基准**。若有意修改算法，请重新运行
   `cd core; npm run fixtures` 更新该文件并在提交信息中说明。

2. **模拟回收（statistical recovery）** — 真正检验“估计是否无偏”的部分不在静态文件里，
   而由 `core/testlib/simulate.ts` + `core/test/yn00.test.ts` 在测试时按固定种子实时生成：
   - 按已知 (κ, ω, τ) 用与 YN00 相同的密码子模型模拟成对序列；
   - 运行 YN00 并检查 dS、dN、ω、κ 是否落在真值附近（阈值见测试代码）。
   这些场景的真值定义在 `core/testlib/simulate.ts` 的 `simulatePair()` 中，
   `data/fixtures/simulation_validation.json` 记录了对应参数与真值（生成后用脚本写入，便于查阅）。

## demo.fa 的生成方式

`scripts/make-fixtures.mts` 用均匀密码子频率的 61 密码子模型（HKY 型 κ、ω）生成 4 条“物种”序列
（160 密码子，祖先固定、各物种独立演化：κ 均为 2.5，ω 分别为 0.35/0.12/0.35/1.40，τ 分别为 0.10/0.45/0.70/0.95，
随机种子 20261222），并在 TaxonD 第 76、77 个密码子处放入 `---`（gap），用于演示成对剔除。

## 如何重新生成

```powershell
cd D:\Constanson\Desktop\xining\core
npm run fixtures
```

会同时重写 `data/examples/demo.fa`、`web/demo.ts`、`data/fixtures/demo.expected.json`。

## 若将来获得 PAML 基准

建议将 PAML `yn00` 在同一输入上的输出（dN、dS、κ、ω、lnL）整理为 `data/fixtures/paml_reference.json`，
并新增对照测试；届时需重点核对本 README 中列出的细节约定（同义位点计数、路径加权、gap 处理、
YN00 的迭代方案与参数范围）。

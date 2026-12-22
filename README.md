# Selpress — 成对选择压力分析 (dN/dS)

Selpress 是一个类似 PAML `yn00` 的**成对选择压力分析**软件：读取密码子对齐的序列比对，
对所有序列对计算同义/非同义替换率（dS、dN）及其比值 ω = dN/dS。提供三种方法：

- **NG86** — Nei & Gojobori (1986) 计数法 + Jukes-Cantor 校正
- **LWL85** — Li, Wu & Luo (1985) 计数法（Kimura 双参数校正，分别用于同义/非同义）
- **YN00** — Yang & Nielsen (2000) 密码子最大似然法（HKY 型 κ + ω 的 61 密码子模型）

界面与命令行完全使用 **TypeScript / Node.js**，**不依赖 Python**。

## 目录结构

```
xining/
├─ core/                 TypeScript 核心库 + CLI + 本地 HTTP 服务（npm 工程）
│  ├─ src/               geneticCode.ts, codons.ts, parse.ts, model.ts, analyze.ts,
│  │                     cli.ts, server.ts, main.ts, methods/{ng86,lwl85,yn00,linalg,optimize}.ts
│  ├─ test/              单元测试与集成测试（node:test）
│  ├─ testlib/           模拟与测试辅助（simulate.ts）
│  └─ package.json       devDependencies: typescript, esbuild, postject, @types/node
├─ web/                  前端页面源码（index.html, styles.css, app.ts, charts.ts, demo.ts）
├─ scripts/              构建脚本：build-web.mts, build-sea.mts, make-fixtures.mts
├─ data/
│  ├─ examples/demo.fa   示例比对（4 条模拟序列 × 160 密码子，含 2 个 gap 密码子）
│  └─ fixtures/          回归快照与模拟验证说明
├─ dist/                 构建产物（git 忽略）：selpress.exe、index.html
└─ README.md
```

## 快速开始（开发环境）

要求：Node.js ≥ 24（当前使用 v24.18.0）。本机 `python` 不可用也不影响本项目。

```powershell
cd D:\Constanson\Desktop\xining\core
npm install            # 直连 npmjs 安装 devDependencies（不需要代理）
npm test               # pretest 自动构建前端，然后运行全部 52 个测试
npm run typecheck      # tsc --noEmit 类型检查
npm run serve          # 启动本地 Web 界面（默认自动打开浏览器；Ctrl+C 退出）
npm run cli -- --input ..\data\examples\demo.fa --methods ng86,lwl85,yn00 --table
npm run fixtures       # 重新生成 data/examples/demo.fa、web/demo.ts、回归快照
npm run build:web      # 生成 web/dist/app.js 与自包含单页 dist/index.html
npm run build:sea      # 生成 dist/selpress.exe（SEA，约 88.5 MB；构建约 30–60 秒）
```

> 直接用 node 运行源码亦可：`node core/src/main.ts serve`、`node core/src/main.ts run ...`。

## 命令行用法

```
selpress run --input <文件> [--methods ng86,lwl85,yn00] [--out result.json] [--table]
             [--format auto|fasta|phylip] [--version] [--help]

selpress serve [--port <端口>] [--no-open]
selpress              （等价于 serve，自动打开浏览器）
```

- `--methods` 默认三种方法全算；可逗号分隔任意子集。
- 未给 `--out` 且未给 `--table` 时，JSON 输出到 stdout。
- 给 `--out` 时写 JSON 文件（stderr 提示“已写入结果 JSON”）；`--table` 额外在终端打印表格。
- 输入自动识别：首个非空字符为 `>` → FASTA；否则按 PHYLIP **sequential** 解析
  （第一行 `<序列数> <位点数>`，随后每条序列：名称 + 可能跨行的序列字符）。
- 退出码：成功 0；参数/输入错误 1（stderr 输出中文错误原因）。

结果 JSON 形状（与页面导出一致）：

```json
{
  "tool": "selpress",
  "version": "0.1.0",
  "input": { "file": "demo.fa", "format": "fasta", "sequences": 4, "codons": 160 },
  "results": [
    { "seq1": "TaxonA", "seq2": "TaxonB", "method": "ng86",
      "dN": 0.00826, "dS": 0.03567, "omega": 0.2316, "sites": 160 },
    { "seq1": "TaxonA", "seq2": "TaxonB", "method": "yn00",
      "dN": 0.00933, "dS": 0.02690, "omega": 0.3441, "sites": 160,
      "kappa": 2.684, "lnL": -486.42, "iterations": 21 }
  ]
}
```

- `sites`：该序列对实际参与比较的密码子位点数（已剔除 gap / 简并碱基 / 终止密码子位点）。
- `kappa`、`lnL`、`iterations` 仅 YN00 有：κ 估计值、自然对数似然、外层优化迭代次数。
- `dN`/`dS`/`omega`/`kappa`/`lnL` 在数学上无定义时输出 JSON `null`
  （如 pS ≥ 0.75、dS ≈ 0、序列完全相同时 ω 不可识别、无可用位点等）；表格/界面显示为 `-` / `—`。
- 多序列会输出所有序列对（按输入顺序 i<j），每对按 `--methods` 顺序输出。
- CSV 导出列：`seq1,seq2,method,dN,dS,dN_dS,kappa,lnL,sites,iterations`（英文表头便于 Excel/脚本）。

## Web 界面用法

`selpress`（或 `npm run serve`）启动后监听 `127.0.0.1` 的随机空闲端口并自动打开默认浏览器
（`--port <n>` 可指定端口；`--no-open` 禁止自动打开；`SELPRESS_NO_OPEN=1` 等效）。

页面功能：

1. 粘贴序列或“上传文件”（FASTA / PHYLIP sequential）；“填入示例数据”加载内嵌 demo；
   格式可选“自动识别 / FASTA / PHYLIP”。
2. 勾选方法（NG86 / LWL85 / YN00，默认全选），点击“计算 dN / dS”（或在文本框 Ctrl+Enter）。
3. 结果区：摘要 + 明细表（序列对、方法、dN、dS、dN/dS、κ、lnL、位点数），可导出 CSV / JSON。
4. 图表区（纯手写 HTML5 canvas，无第三方绘图库）：
   - dN/dS（ω）柱状图：按序列对分组、按方法着色并列；
   - dN–dS 散点图：按方法着色，便于找离群序列对。
5. 输入错误在页面内以中文提示（不再算旧结果）。

页面计算在浏览器内完成（与 Node CLI 使用同一份 TS 核心代码），因此：

- **单文件静态页** `dist/index.html`（约 54 KB）可以脱离服务器直接双击使用、可跨平台分发；
- 本地服务模式只是托管同一页面并附带 JSON API。

## 两种发布产物

| 产物 | 大小 | 使用方式 | 适用 |
|---|---|---|---|
| `dist/selpress.exe` | ≈ 88.5 MB | 双击启动本地界面（自动开浏览器）；或 `selpress.exe run --input ...` 当命令行用 | 给没有 Node 的 Windows 电脑，零安装 |
| `dist/index.html` | ≈ 54 KB | 双击用任意现代浏览器打开（完全自包含：CSS/JS/demo 均内联） | 最小体积、跨平台（Win/macOS/Linux） |

构建：`cd core; npm run build:web`（生成单页，约 0.1 秒）；
`npm run build:sea`（在 `scripts/build-sea.mts` 中：esbuild 打包前端与 CJS 服务端 →
`node --experimental-sea-config` 生成 blob → 复制 `node.exe` → `postject` 注入内嵌资源与代码，
生成约 88.5 MB 的单文件 exe，耗时约 30–60 秒，主要是 postject 写入时间）。
SEA 产物按平台构建（Windows 得到 exe；如需 macOS/Linux 需在对应平台运行构建脚本，
或直接分发 `dist/index.html`）。

## 算法与实现约定（请务必阅读）

> 说明：本项目的开发环境**离线**（无法访问 GitHub 等获取 PAML 源码或公开基准结果）。
> 因此 NG86 / LWL85 / YN00 均按公开文献的公式实现，**尚未与 PAML 的输出做逐位对照**；
> 所有细节选择在此明确列出，并在 `data/fixtures` 与测试中固化。若以后能拿到 PAML 参考结果，
> 建议先对 `demo.fa` 与模拟数据做对照校准。

### 输入预处理（所有方法共用）

- 等长密码子对齐序列，长度必须为 3 的倍数（否则报用户输入错误）；自动去除空白并转大写；
  `U` 视为 `T`；仅允许 `A/C/G/T`、IUPAC 简并碱基、`-`（其它字符报错）。
- 一个密码子位点对某一序列对“可用”当且仅当两条序列该位点都是 **A/C/G/T 构成的普通（非终止）密码子**；
  否则（gap、歧义碱基、终止密码子 TAA/TAG/TGA）在该序列对的比较中**成对剔除**。
- 全部方法共享同一 `sites` 计数（每条序列对单独统计）；某对 `sites = 0` 时三种方法均返回全 null。

### NG86（Nei & Gojobori 1986）

- 同义位点 S(c)：密码子三个位置上，分别统计 3 种单碱基替换中产生**同义且非终止**密码子的比例（分母恒为 3；
  产生终止密码子的替换算作非同义），三者求和；非同义位点 N(c)=3−S(c)。每对密码子取两条序列该密码子的平均值。
- 密码子对差异：枚举所有最短替换路径（1/2/3 个差异分别有 1/2/6 条），剔除经过终止密码子的路径，
  在有效路径上等权平均同义步数 Sd 与非同义步数 Nd 的分步计数。
  *边界处理*（极罕见）：若所有最短路径都经过终止密码子，则退回按直接替换计为非同义步（文档化的 fallback）。
- pS = ΣSd/ΣS，pN = ΣNd/ΣN；Jukes-Cantor 校正：d = −(3/4)·ln(1 − (4/3)p)。
  当 (4/3)p ≥ 1（p ≥ 0.75）时该距离记为 null。
- ω = dN/dS；dS ≈ 0（阈值 1e-12）或距离为 null 时 ω 记为 null。

### LWL85（Li, Wu & Luo 1985）

- 同义/非同义位点计数与 NG86 采用同一“分数规则”（见上）。
- 密码子对差异：同样在跳过终止密码子的最短路径上等权平均，但分别累计
  同义转换/同义颠换/非同义转换/非同义颠换的步数（转换为 A↔G、C↔T）。
- 令 pSt、pSv 为同义转换/颠换每同义位点比例，pNt、pNv 为非同义转换/颠换每非同义位点比例；
  用 Kimura 双参数公式：d = −(1/2)·ln(1 − 2P − Q) − (1/4)·ln(1 − 2Q)，
  分别代入 (pSt,pSv) 得 dS、代入 (pNt,pNv) 得 dN。定义域不满足（1−2P−Q ≤ 0 或 1−2Q ≤ 0）时记为 null。
- ω 规则同 NG86。

### YN00（Yang & Nielsen 2000）

- **状态空间与频率**：仅取该序列对可用位点上**实际出现过的**密码子（61 个有义密码子中计数 > 0 者）；
  π_j = 两条序列合并计数 / (2·sites)。未出现的密码子在 Q0 中频率为 0、与观测状态无概率连通，
  等价于从状态空间删除（实现中直接压缩掉，减少计算量）。
- **替换模型**：对只差 1 个核苷酸的密码子 i→j：
  `Q0_ij = π_j · (κ, 若是转换; 1, 若是颠换) · (ω, 若氨基酸不同; 1, 若同义)`；对角线取负行和。
  时间 τ 以未缩放的 Q0 为单位（总替换速率 aS + ω·aNBase 在推导 dN/dS 时显式换算）。
- **成对似然**：`lnL = Σ_i ln[ π_{a_i} · P_{a_i,b_i}(τ) ]`，其中 `P = exp(Q0·τ)`。
  （模型可逆：π_i Q_ij = π_j Q_ji，因此方向约定不影响似然；测试还验证了 P 的行和/平稳性/可逆性。）
- **数值方法**：
  - `P = exp(Q0 τ)` 通过对称化 `A = D^(1/2) Q0 D^(-1/2)` 的特征分解计算
    （`symmetricEigen`：Householder tred2 + 隐式 QL tql2；测试中与 Jacobi 结果及重构误差 < 1e-9 对齐）；
    对每个观测密码子对只需 `O(K)` 次乘加，避免每次 τ 都做全矩阵指数。
  - 参数优化：内层对 `ln τ` 用“5 点粗网格 + 黄金分割”一维求极大（τ ∈ [1e-6, 50]）；
    外层对 `(ln κ, ln ω)` 用 Nelder-Mead（κ ∈ [0.02, 100]，ω ∈ [1e-4, 100]；越界返回惩罚值）。
    初值：κ = 2，ω 取 NG86 的 ω 估计（截断到 [0.05, 10]）或 0.4。
    收敛：`|Δf| ≤ 1e-5·(1+|f|)` 且单纯形尺度 ≤ 1e-3，最多 120 次外层迭代；
    `iterations` 字段 = 外层 Nelder-Mead 迭代次数。
- **dN、dS 的推导**：设
  `aS = Σ_{i<j, 同义边} 2 π_i π_j · (κ 若转换否则 1)`、
  `aNBase = Σ_{i<j, 非同义边} 2 π_i π_j · (κ 若转换否则 1)`；
  定义位点 `S = 3·aS/(aS+aNBase)`，`N = 3·aNBase/(aS+aNBase)`（S+N=3）；
  总替换数 `t = τ·(aS + ω·aNBase)`，`dS = τ·aS/S`，`dN = τ·ω·aNBase/N`。
  该定义下 `dN/dS ≡ ω` 严格成立（测试断言到 1e-9），`S/N` 依赖 κ 与密码子频率。
- **特殊情形**：
  - 两条序列完全相同：`dN=dS=0, omega=null, kappa=null, iterations=0`，
    `lnL = Σ_u mult_u·ln π_{a_u}`（τ=0 时的似然；κ、ω 不可识别，不进行优化）。
  - 有差异但 dS≈0：返回 null ω（模型下 dN/dS 不可识别）。

## 验证

没有外部 PAML 基准结果（见上），当前验证由以下几层组成，共 52 个测试（`cd core; npm test`）：

1. **手算/确定性单元测试**：
   - 密码子表与转换/颠换判定；同义位点表（TTT=1/3、GGG=1、ATT=2/3、TGG=0、GCT=1 等）；
   - 路径计数手算样例：TTT↔TTC（1 步同义转换）、TGG↔TCA（2 条路径中 1 条经 TGA 终止被剔除，
     平均 syn=1/nonsyn=1，synTrans=1/nonTransv=1）、TTT↔GGG（6 条路径平均 syn=0.5/nonsyn=2.5 全为颠换）；
   - NG86/LWL85 在“30 个 GCT，其中 6 个变为 GCC（同义转换）”与“6 个变为 GAT（非同义颠换）”
     的构造数据上对比手算公式（S/N、Sd/Nd、JC/K2P 值到 1e-12）；gap/歧义/终止位点剔除；sites=0；
     序列完全相同与无可用位点；
   - 输入解析：FASTA（多行/大小写/U→T）、PHYLIP sequential（跨行）、非法输入报错、重复名/不等长/非 3 倍数/非法字符；
   - CLI（帮助/版本/参数错误/表格/JSON/--out/--methods 校验）与 HTTP 服务（健康检查/静态资源/分析 API/400/404）。
2. **线性代数与模型性质**：`symmetricEigen` 与 `jacobiEigen` 在随机对称矩阵（n=2,7,25）与真实 61×61 模型矩阵上
   特征值一致、重构误差 < 1e-10；转移矩阵 P(t) 行和为 1、平稳分布 π、细致平衡、P(0)=I；
   `deriveRates` 满足 S+N=3 且 dN/dS=ω。
3. **模拟回收测试（statistical recovery）**：`testlib/simulate.ts` 用同一密码子模型精确模拟成对序列（固定种子、可复现）：
   - 800 密码子，κ=3、ω=0.3、τ=1.5：YN00 估回 ω≈0.30、dS/dN 与真值相对误差 <10%/20%、κ∈(2,4)；
   - 600 密码子，κ=1、ω=1.5、τ=1.0（正选择）：ω≈1.38（阈值 (1.0, 2.0)）、dS 误差 <15%；
   - 800 密码子，κ=5、ω=0.1、τ=1.5（强纯化）：ω≈0.09、κ≈5.4、dS 误差 <20%；
   - 同输入两次结果完全一致（确定性）。
4. **回归快照**：`data/fixtures/demo.expected.json` 是 `data/examples/demo.fa` 全部 18 行结果的快照，
   `test/fixtures.test.ts` 以 1e-9 相对/绝对容差比对（防止无意改变数值行为；有意改算法时需 `npm run fixtures` 重新生成）。
5. **端到端检查（开发时手工执行）**：
   - SEA exe 的 CLI 输出与 Node 源码运行输出（JSON）SHA-256 完全一致；
   - 启动 `selpress.exe serve --port 18767 --no-open`，`/api/health`、`/`、`/styles.css`、`/dist/app.js`
     与 `POST /api/analyze` 均正常返回（内嵌资源模式）；
   - 用无头 Chrome 打开 `dist/index.html`：点击“填入示例数据”→ 点击“计算”→ 出现 18 行结果与摘要，
     两张 canvas 有绘制像素；非法输入时页面显示中文报错。

## 性能

- NG86 / LWL85：线性时间，数万密码子级别毫秒完成。
- YN00：单个序列对约 **150–350 ms**（Node 24，取决于序列长度与唯一密码子对数量；示例 6 对约 1.5 s）。
  n 条序列两两计算为 O(n²) 个序列对；页面/CLI 同步计算，序列条数很多时耗时线性增长。
  已知优化点：结果缓存 / worker_threads 并行尚未实现。

## JSON API（本地服务模式）

- `GET /api/health` → `{"status":"ok","tool":"selpress","version":"0.1.0"}`
- `POST /api/analyze`，请求体 `{"text":"<FASTA/PHYLIP 文本>","methods":["ng86","lwl85","yn00"],"format":"auto"}`
  （`text` 也可写成 `fasta`；`methods` 可为数组或逗号分隔字符串；`format` 可省略）
  → 200 返回与 CLI 相同的结果对象；输入错误返回 400 `{"error":"中文原因"}`；请求体上限 5 MB。
- 静态资源：`/`、`/index.html`、`/styles.css`、`/dist/app.js`（SEA exe 中内嵌，源码运行时读取 `web/`）。
- 其它路径 404 `{"error":"未找到资源：..."}`。

## 已知限制与后续工作

- 仅实现**成对**方法（NG86 / LWL85 / YN00）；尚无 PAML codeml 风格的位点模型（M0/M1a/M2a/M7/M8）、
  分支模型、branch-site 模型、BEB 后验等。
- LWL85 仅实现标准型，未包含 LWL85m / LPB93 变体；YN00 采用完整 3 参数 MLE（profiled τ + Nelder-Mead），
  与 PAML `yn00` 的具体迭代/近似细节可能不同（见上节约定）。
- 尚未与 PAML 输出做数值对照（离线环境限制）；`demo.fa` 为**模拟数据**，仅用于演示，不代表真实基因。
- 性能：YN00 未并行化；超大序列集合（几十条以上）建议先用子集或分批。
- 发布产物：SEA exe 为 Windows x64 构建；跨平台可用 `dist/index.html` 单页。

## 数据与许可

- `data/examples/demo.fa`、`data/fixtures/*` 均为本项目用固定种子模拟/生成的确定性数据（`scripts/make-fixtures.mts`）。
- 源码未附带任何第三方算法实现拷贝；npm 依赖仅用于开发/构建（typescript、esbuild、postject、@types/node）。



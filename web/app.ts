import { analyzeText, VERSION } from '../core/src/analyze.ts';
import type { AnalyzeResult, MethodName, PairResult } from '../core/src/types.ts';
import { drawOmegaChart, drawScatter, METHOD_LABELS } from './charts.ts';
import { DEMO_FASTA } from './demo.ts';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (node === null) throw new Error(`缺少页面元素 #${id}`);
  return node as T;
}

const input = el<HTMLTextAreaElement>('seq-input');
const formatSelect = el<HTMLSelectElement>('format-select');
const runBtn = el<HTMLButtonElement>('run-btn');
const errorBox = el<HTMLDivElement>('error-box');
const resultSection = el<HTMLElement>('result-section');
const chartsSection = el<HTMLElement>('charts-section');
const summary = el<HTMLDivElement>('summary');
const tbody = el<HTMLTableSectionElement>('result-body');
const omegaCanvas = el<HTMLCanvasElement>('omega-chart');
const scatterCanvas = el<HTMLCanvasElement>('scatter-chart');
const csvBtn = el<HTMLButtonElement>('csv-btn');
const jsonBtn = el<HTMLButtonElement>('json-btn');

let currentResult: AnalyzeResult | null = null;

function fmt(n: number | null | undefined, digits = 4): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

function setError(message: string | null): void {
  if (message === null) {
    errorBox.hidden = true;
    errorBox.textContent = '';
  } else {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }
}

function selectedMethods(): MethodName[] {
  const out: MethodName[] = [];
  if (el<HTMLInputElement>('method-ng86').checked) out.push('ng86');
  if (el<HTMLInputElement>('method-lwl85').checked) out.push('lwl85');
  if (el<HTMLInputElement>('method-yn00').checked) out.push('yn00');
  return out;
}

function methodBadge(method: MethodName): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = `badge ${method}`;
  span.textContent = METHOD_LABELS[method];
  return span;
}

function renderResult(result: AnalyzeResult): void {
  const pairCount = new Set(result.results.map((r) => `${r.seq1}\u0000${r.seq2}`)).size;
  summary.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = `${result.input.sequences} 条序列 × ${result.input.codons} 密码子`;
  summary.appendChild(document.createTextNode('输入：'));
  summary.appendChild(strong);
  summary.appendChild(document.createTextNode(
    ` · ${pairCount} 个序列对 · ${result.results.length} 条结果 · 格式 ${result.input.format.toUpperCase()}`,
  ));

  tbody.replaceChildren();
  for (const r of result.results) {
    const tr = document.createElement('tr');
    const cells: (string | Node)[] = [
      `${r.seq1} – ${r.seq2}`,
      methodBadge(r.method),
      fmt(r.dN),
      fmt(r.dS),
      fmt(r.omega),
      fmt(r.kappa, 3),
      fmt(r.lnL, 2),
      String(r.sites),
    ];
    for (const c of cells) {
      const td = document.createElement('td');
      if (typeof c === 'string') td.textContent = c;
      else td.appendChild(c);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  resultSection.hidden = false;
  chartsSection.hidden = false;
  drawOmegaChart(omegaCanvas, result.results);
  drawScatter(scatterCanvas, result.results);
}

async function runAnalysis(): Promise<void> {
  setError(null);
  const methods = selectedMethods();
  if (methods.length === 0) {
    setError('请至少选择一个方法（NG86 / LWL85 / YN00）');
    return;
  }
  if (input.value.trim().length === 0) {
    setError('请输入或上传 FASTA / PHYLIP 格式的序列比对');
    return;
  }
  runBtn.disabled = true;
  const oldLabel = runBtn.textContent;
  runBtn.textContent = '计算中…';
  await new Promise((resolve) => setTimeout(resolve, 30));
  try {
    const result = analyzeText(input.value, methods, {
      format: formatSelect.value as 'auto' | 'fasta' | 'phylip',
    });
    currentResult = result;
    renderResult(result);
  } catch (err) {
    currentResult = null;
    resultSection.hidden = true;
    chartsSection.hidden = true;
    setError(err instanceof Error ? err.message : String(err));
  } finally {
    runBtn.disabled = false;
    runBtn.textContent = oldLabel ?? '计算 dN / dS';
  }
}

function toCsv(results: PairResult[]): string {
  const header = 'seq1,seq2,method,dN,dS,dN_dS,kappa,lnL,sites,iterations';
  const esc = (s: string): string => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const num = (n: number | null | undefined): string => (
    n === null || n === undefined || !Number.isFinite(n) ? '' : String(n)
  );
  const lines = [header];
  for (const r of results) {
    lines.push([
      esc(r.seq1), esc(r.seq2), r.method,
      num(r.dN), num(r.dS), num(r.omega),
      num(r.kappa), num(r.lnL), String(r.sites),
      r.iterations === undefined ? '' : String(r.iterations),
    ].join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

el<HTMLInputElement>('file-input').addEventListener('change', (ev) => {
  const target = ev.target as HTMLInputElement;
  const file = target.files && target.files[0];
  if (!file) return;
  void file.text().then((text) => {
    input.value = text;
    setError(null);
    target.value = '';
  });
});

el<HTMLButtonElement>('demo-btn').addEventListener('click', () => {
  input.value = DEMO_FASTA;
  setError(null);
});

runBtn.addEventListener('click', () => { void runAnalysis(); });

input.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
    ev.preventDefault();
    void runAnalysis();
  }
});

csvBtn.addEventListener('click', () => {
  if (currentResult === null) return;
  download('selpress-results.csv', '\uFEFF' + toCsv(currentResult.results), 'text/csv;charset=utf-8');
});

jsonBtn.addEventListener('click', () => {
  if (currentResult === null) return;
  download('selpress-results.json', JSON.stringify(currentResult, null, 2), 'application/json;charset=utf-8');
});

let resizeTimer: number | undefined;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    if (currentResult !== null) {
      drawOmegaChart(omegaCanvas, currentResult.results);
      drawScatter(scatterCanvas, currentResult.results);
    }
  }, 150);
});

el<HTMLSpanElement>('version').textContent = `v${VERSION}`;


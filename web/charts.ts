import type { MethodName, PairResult } from '../core/src/types.ts';

export const METHOD_LABELS: Record<MethodName, string> = {
  ng86: 'NG86',
  lwl85: 'LWL85',
  yn00: 'YN00',
};

export const METHOD_COLORS: Record<MethodName, string> = {
  ng86: '#4c78a8',
  lwl85: '#f58518',
  yn00: '#54a24b',
};

const METHOD_ORDER: MethodName[] = ['ng86', 'lwl85', 'yn00'];

function setupCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(300, Math.round(rect.width || 520));
  const h = Math.max(200, Math.round(rect.height || 300));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawMessage(ctx: CanvasRenderingContext2D, w: number, h: number, text: string): void {
  ctx.fillStyle = '#6b7280';
  ctx.font = '13px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
}

function niceMax(value: number): number {
  if (!(value > 0)) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const frac = value / base;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10;
  return nice * base;
}

function formatTick(v: number): string {
  if (v === 0) return '0';
  if (v >= 1) return v.toFixed(Number.isInteger(v) ? 0 : 1);
  return v.toFixed(2);
}

interface Margin { top: number; right: number; bottom: number; left: number }

function drawAxes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  margin: Margin,
  yMax: number,
  yLabel: string,
): { plotW: number; plotH: number; y: (v: number) => number } {
  const plotW = w - margin.left - margin.right;
  const plotH = h - margin.top - margin.bottom;
  const y = (v: number): number => margin.top + plotH * (1 - v / yMax);
  ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.lineWidth = 1;
  const ticks = 5;
  for (let i = 0; i <= ticks; i++) {
    const val = (yMax * i) / ticks;
    const yy = y(val);
    ctx.strokeStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.moveTo(margin.left, yy);
    ctx.lineTo(w - margin.right, yy);
    ctx.stroke();
    ctx.fillStyle = '#6b7280';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatTick(val), margin.left - 6, yy);
  }
  ctx.strokeStyle = '#9ca3af';
  ctx.beginPath();
  ctx.moveTo(margin.left, margin.top);
  ctx.lineTo(margin.left, h - margin.bottom);
  ctx.lineTo(w - margin.right, h - margin.bottom);
  ctx.stroke();
  ctx.fillStyle = '#374151';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(yLabel, margin.left, margin.top - 10);
  return { plotW, plotH, y };
}

function drawLegend(ctx: CanvasRenderingContext2D, w: number, methods: MethodName[]): void {
  ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let total = 0;
  const widths = methods.map((m) => {
    const tw = ctx.measureText(METHOD_LABELS[m]).width + 16;
    total += tw + 8;
    return tw;
  });
  let x = Math.max(60, w - total - 8);
  methods.forEach((m, i) => {
    ctx.fillStyle = METHOD_COLORS[m];
    ctx.fillRect(x, 15, 10, 10);
    ctx.fillStyle = '#374151';
    ctx.fillText(METHOD_LABELS[m], x + 14, 20);
    x += widths[i] + 8;
  });
}

/** Bar chart of omega per sequence pair, grouped by method. */
export function drawOmegaChart(canvas: HTMLCanvasElement, results: PairResult[]): void {
  const c = setupCanvas(canvas);
  if (c === null) return;
  const { ctx, w, h } = c;

  const pairs: string[] = [];
  const cells = new Map<string, Map<MethodName, number | null>>();
  for (const r of results) {
    const key = `${r.seq1}–${r.seq2}`;
    if (!cells.has(key)) {
      cells.set(key, new Map());
      pairs.push(key);
    }
    cells.get(key)!.set(r.method, r.omega);
  }
  const methodsPresent = METHOD_ORDER.filter((m) => results.some((r) => r.method === m));
  const values: number[] = [];
  for (const m of cells.values()) {
    for (const v of m.values()) if (v !== null && Number.isFinite(v)) values.push(v);
  }
  if (values.length === 0) {
    drawMessage(ctx, w, h, '没有可绘制的 dN/dS 数值（dS≈0 或结果未定义）');
    return;
  }

  const maxVal = niceMax(Math.max(...values) * 1.15);
  const margin: Margin = { top: 34, right: 14, bottom: 46, left: 52 };
  const { plotW, y } = drawAxes(ctx, w, h, margin, maxVal, 'ω (dN/dS)');
  drawLegend(ctx, w, methodsPresent);

  const groupW = plotW / pairs.length;
  const barW = Math.max(6, Math.min(28, (groupW - 12) / Math.max(1, methodsPresent.length) - 4));
  for (let gi = 0; gi < pairs.length; gi++) {
    const key = pairs[gi];
    const map = cells.get(key)!;
    const totalW = barW * methodsPresent.length + 4 * (methodsPresent.length - 1);
    const x0 = margin.left + groupW * gi + (groupW - totalW) / 2;
    methodsPresent.forEach((method, mi) => {
      const v = map.get(method);
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        const top = y(v);
        ctx.fillStyle = METHOD_COLORS[method];
        ctx.fillRect(x0 + mi * (barW + 4), top, barW, Math.max(1, h - margin.bottom - top));
      }
    });
    ctx.fillStyle = '#374151';
    ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const short = key.length > 14 ? `${key.slice(0, 13)}…` : key;
    ctx.fillText(short, margin.left + groupW * gi + groupW / 2, h - margin.bottom + 8);
  }
}

/** Scatter plot of dN (y) against dS (x), points coloured by method. */
export function drawScatter(canvas: HTMLCanvasElement, results: PairResult[]): void {
  const c = setupCanvas(canvas);
  if (c === null) return;
  const { ctx, w, h } = c;

  const points = results.filter(
    (r) => r.dN !== null && r.dS !== null && Number.isFinite(r.dN) && Number.isFinite(r.dS),
  );
  if (points.length === 0) {
    drawMessage(ctx, w, h, '没有可绘制的 dN / dS 数据点');
    return;
  }
  const maxD = niceMax(Math.max(...points.map((r) => Math.max(r.dN as number, r.dS as number))) * 1.15);
  const margin: Margin = { top: 34, right: 16, bottom: 46, left: 52 };
  const { plotW, y } = drawAxes(ctx, w, h, margin, maxD, 'dN');
  const methodsPresent = METHOD_ORDER.filter((m) => points.some((r) => r.method === m));
  drawLegend(ctx, w, methodsPresent);

  const x = (v: number): number => margin.left + plotW * (v / maxD);
  for (const method of methodsPresent) {
    ctx.fillStyle = METHOD_COLORS[method];
    for (const r of points) {
      if (r.method !== method) continue;
      ctx.beginPath();
      ctx.arc(x(r.dS as number), y(r.dN as number), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#6b7280';
  ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
  for (let i = 0; i <= 5; i++) {
    const val = (maxD * i) / 5;
    const xx = x(val);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(formatTick(val), xx, h - margin.bottom + 8);
  }
  ctx.fillStyle = '#374151';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('dS', w - margin.right, h - margin.bottom + 8);
}


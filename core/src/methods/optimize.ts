/**
 * Small derivative-free optimisers used by the YN00 maximum-likelihood fit.
 */

export interface NelderMeadOptions {
  maxIter?: number;
  tolFx?: number;
  tolX?: number;
  step?: number;
}

export interface NelderMeadResult {
  x: number[];
  fx: number;
  iterations: number;
}

/**
 * Nelder-Mead simplex maximiser for a scalar function f(x) (f is maximised).
 * The caller is responsible for handling out-of-bounds regions inside f
 * (e.g. by returning a large negative value).
 */
export function nelderMeadMax(
  f: (x: number[]) => number,
  x0: number[],
  options: NelderMeadOptions = {},
): NelderMeadResult {
  const n = x0.length;
  const maxIter = options.maxIter ?? 150;
  const tolFx = options.tolFx ?? 1e-7;
  const tolX = options.tolX ?? 1e-5;
  const step = options.step ?? 0.5;

  const simplex: number[][] = [x0.slice()];
  for (let i = 0; i < n; i++) {
    const x = x0.slice();
    x[i] += step;
    simplex.push(x);
  }
  const values = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) values[i] = f(simplex[i]);

  const idx = Array.from({ length: n + 1 }, (_, i) => i);
  let iterations = 0;

  for (; iterations < maxIter; iterations++) {
    idx.sort((a, b) => values[b] - values[a]); // best first
    const best = values[idx[0]];
    const worst = values[idx[n]];
    if (Math.abs(worst - best) <= tolFx * (1 + Math.abs(best))) {
      // Also require a small simplex.
      let size = 0;
      for (let i = 1; i <= n; i++) size = Math.max(size, ...xDist(simplex[idx[0]], simplex[idx[i]]));
      if (size <= tolX) break;
    }
    const centroid = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      const xi = simplex[idx[i]];
      for (let d = 0; d < n; d++) centroid[d] += xi[d] / n;
    }
    const worstX = simplex[idx[n]];
    const reflected = centroid.map((c, d) => c + (c - worstX[d]));
    const fr = f(reflected);
    if (fr > values[idx[0]]) {
      const expanded = centroid.map((c, d) => c + 2 * (reflected[d] - c));
      const fe = f(expanded);
      if (fe > fr) { simplex[idx[n]] = expanded; values[idx[n]] = fe; }
      else { simplex[idx[n]] = reflected; values[idx[n]] = fr; }
    } else if (fr > values[idx[n - 1]]) {
      simplex[idx[n]] = reflected;
      values[idx[n]] = fr;
    } else {
      const contracted = centroid.map((c, d) => c + 0.5 * (worstX[d] - c));
      const fc = f(contracted);
      if (fc > values[idx[n]]) {
        simplex[idx[n]] = contracted;
        values[idx[n]] = fc;
      } else {
        // Shrink toward the best vertex.
        const bestX = simplex[idx[0]];
        for (let i = 1; i <= n; i++) {
          const xi = simplex[idx[i]];
          const shrunk = xi.map((v, d) => bestX[d] + 0.5 * (v - bestX[d]));
          simplex[idx[i]] = shrunk;
          values[idx[i]] = f(shrunk);
        }
      }
    }
  }

  idx.sort((a, b) => values[b] - values[a]);
  return { x: simplex[idx[0]], fx: values[idx[0]], iterations };
}

function xDist(a: number[], b: number[]): number[] {
  return a.map((v, i) => Math.abs(v - b[i]));
}

export interface OneDimResult {
  x: number;
  fx: number;
  evals: number;
}

/**
 * Maximise a 1-D function on [a, b] with a coarse grid followed by golden
 * section search inside the best grid bracket (robust against mild
 * multi-modality).
 */
export function gridGoldenMax(
  f: (x: number) => number,
  a: number,
  b: number,
  gridPoints = 9,
  tol = 1e-4,
): OneDimResult {
  const gx = new Array<number>(gridPoints);
  const gy = new Array<number>(gridPoints);
  for (let i = 0; i < gridPoints; i++) {
    gx[i] = a + ((b - a) * i) / (gridPoints - 1);
    gy[i] = f(gx[i]);
  }
  let bestI = 0;
  for (let i = 1; i < gridPoints; i++) if (gy[i] > gy[bestI]) bestI = i;
  let lo = bestI > 0 ? gx[bestI - 1] : a;
  let hi = bestI < gridPoints - 1 ? gx[bestI + 1] : b;
  let evals = gridPoints;

  const phi = (Math.sqrt(5) - 1) / 2;
  let c = hi - phi * (hi - lo);
  let d = lo + phi * (hi - lo);
  let fc = f(c);
  let fd = f(d);
  evals += 2;
  while (hi - lo > tol) {
    if (fc > fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - phi * (hi - lo);
      fc = f(c);
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + phi * (hi - lo);
      fd = f(d);
    }
    evals++;
    if (evals > 120) break;
  }
  return fc >= fd ? { x: c, fx: fc, evals } : { x: d, fx: fd, evals };
}

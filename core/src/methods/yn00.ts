/**
 * YN00 (Yang & Nielsen 2000) codon maximum-likelihood method.
 *
 * Model: 61 sense codons; Q_ij = pi_j * (kappa if transition) * (omega if
 * non-synonymous) for codons differing at one nucleotide, scaled via tau.
 * Stationary codon frequencies pi are estimated from the pooled codon counts
 * of the two sequences over the usable (non-gap, non-ambiguous, non-stop)
 * aligned codon sites.
 *
 * Pairwise likelihood for aligned codon pairs (a_i, b_i):
 *   lnL = sum_i ln( pi_{a_i} * P_{a_i b_i}(tau) ),  P = exp(Q0 * tau).
 * Maximised over (tau, kappa, omega) with:
 *   - inner profiling of tau by grid + golden-section search
 *   - outer Nelder-Mead over (ln kappa, ln omega)
 * dN and dS are derived from the fitted model (see deriveRates in model.ts).
 */

import { CODONS } from '../geneticCode.ts';
import type { PreparedSequence } from '../types.ts';
import { InputError } from '../parse.ts';
import {
  buildSymmetricModel, deriveRates, makeStateSpace, type StateSpace,
} from '../model.ts';
import { symmetricEigen } from './linalg.ts';
import { gridGoldenMax, nelderMeadMax } from './optimize.ts';
import { calcOmega } from './common.ts';
import { ng86 } from './ng86.ts';

export interface YN00Result {
  dN: number | null;
  dS: number | null;
  omega: number | null;
  sites: number;
  kappa: number | null;
  lnL: number | null;
  iterations: number;
  /** Model quantities (for tests / diagnostics). */
  S: number;
  N: number;
  t: number;
  tau: number;
}

const TAU_MIN = 1e-6;
const TAU_MAX = 50;
const LN_TAU_MIN = Math.log(TAU_MIN);
const LN_TAU_MAX = Math.log(TAU_MAX);
const KAPPA_MIN = 0.02;
const KAPPA_MAX = 100;
const OMEGA_MIN = 1e-4;
const OMEGA_MAX = 100;
const PENALTY = -1e15;

interface Prepared {
  values: Float64Array;
  coef: Float64Array;
  constTerm: number;
}

export function yn00(seq1: PreparedSequence, seq2: PreparedSequence): YN00Result {
  const n = seq1.codons.length;
  if (n !== seq2.codons.length) {
    throw new InputError(`序列 "${seq1.name}" 与 "${seq2.name}" 的密码子数不一致`);
  }

  const usableA: number[] = [];
  const usableB: number[] = [];
  const counts = new Float64Array(64);
  let differ = false;
  for (let i = 0; i < n; i++) {
    const a = seq1.codons[i];
    const b = seq2.codons[i];
    if (a < 0 || b < 0) continue;
    usableA.push(a);
    usableB.push(b);
    counts[a]++;
    counts[b]++;
    if (a !== b) differ = true;
  }
  const sites = usableA.length;
  if (sites === 0) {
    return {
      dN: null, dS: null, omega: null, sites: 0,
      kappa: null, lnL: null, iterations: 0,
      S: 0, N: 0, t: 0, tau: 0,
    };
  }

  // Condense to observed codons only: unobserved codons have pi = 0 and are
  // disconnected in Q0, so they contribute nothing to the transition matrix
  // between observed states.
  const state64: number[] = [];
  for (let c = 0; c < 64; c++) if (counts[c] > 0) state64.push(c);
  const K = state64.length;
  const posOf = new Int16Array(64);
  posOf.fill(-1);
  for (let i = 0; i < K; i++) posOf[state64[i]] = i;
  const total = 2 * sites;
  const pi = new Float64Array(K);
  for (let i = 0; i < K; i++) pi[i] = counts[state64[i]] / total;
  const codonStrings = state64.map((c) => CODONS[c]);
  const ss: StateSpace = makeStateSpace(codonStrings, pi);

  // Unique observed codon pairs with multiplicities.
  const pairIndex = new Map<number, number>();
  const uniqA: number[] = [];
  const uniqB: number[] = [];
  const uniqMult: number[] = [];
  for (let i = 0; i < sites; i++) {
    const a = posOf[usableA[i]];
    const b = posOf[usableB[i]];
    const key = a * K + b;
    const u = pairIndex.get(key);
    if (u === undefined) {
      pairIndex.set(key, uniqA.length);
      uniqA.push(a);
      uniqB.push(b);
      uniqMult.push(1);
    } else {
      uniqMult[u]++;
    }
  }
  const U = uniqA.length;
  let constTerm = 0;
  for (let u = 0; u < U; u++) {
    constTerm += uniqMult[u] * Math.log(pi[uniqA[u]]);
  }

  // Identical sequences: no information about kappa or omega.
  if (!differ) {
    return {
      dN: 0, dS: 0, omega: null, sites,
      kappa: null, lnL: constTerm, iterations: 0,
      S: 0, N: 0, t: 0, tau: 0,
    };
  }

  const prepare = (kappa: number, omega: number): Prepared => {
    const { A } = buildSymmetricModel(ss, kappa, omega);
    const { values, vectors } = symmetricEigen(A, K);
    const coef = new Float64Array(U * K);
    for (let u = 0; u < U; u++) {
      const a = uniqA[u];
      const b = uniqB[u];
      const fac = Math.sqrt(pi[b] / pi[a]);
      const base = u * K;
      const rowA = a * K;
      const rowB = b * K;
      for (let k = 0; k < K; k++) {
        coef[base + k] = fac * vectors[rowA + k] * vectors[rowB + k];
      }
    }
    return { values, coef, constTerm };
  };

  const eBuf = new Float64Array(K);

  const lnlAt = (prep: Prepared, lnTau: number): number => {
    const tau = Math.exp(lnTau);
    for (let k = 0; k < K; k++) eBuf[k] = Math.exp(prep.values[k] * tau);
    let L = prep.constTerm;
    for (let u = 0; u < U; u++) {
      const base = u * K;
      let p = 0;
      for (let k = 0; k < K; k++) p += prep.coef[base + k] * eBuf[k];
      if (!(p > 0)) return -Infinity;
      L += uniqMult[u] * Math.log(p);
    }
    return L;
  };

  const objective = (x: number[]): number => {
    const kappa = Math.exp(x[0]);
    const omega = Math.exp(x[1]);
    if (!(kappa >= KAPPA_MIN && kappa <= KAPPA_MAX)) return PENALTY;
    if (!(omega >= OMEGA_MIN && omega <= OMEGA_MAX)) return PENALTY;
    const prep = prepare(kappa, omega);
    const inner = gridGoldenMax(
      (lt) => lnlAt(prep, lt),
      LN_TAU_MIN, LN_TAU_MAX, 5, 1e-3,
    );
    if (!Number.isFinite(inner.fx) || inner.fx <= -1e14) return PENALTY;
    return inner.fx;
  };

  // Initial values: kappa = 2, omega from the NG86 estimate when available.
  let omega0 = 0.4;
  const ng = ng86(seq1, seq2);
  if (ng.omega !== null && Number.isFinite(ng.omega) && ng.omega > 0) {
    omega0 = Math.min(Math.max(ng.omega, 0.05), 10);
  }
  const x0 = [Math.log(2), Math.log(omega0)];

  const nm = nelderMeadMax(objective, x0, {
    maxIter: 120, tolFx: 1e-5, tolX: 1e-3, step: 0.5,
  });

  const kappa = Math.min(Math.max(Math.exp(nm.x[0]), KAPPA_MIN), KAPPA_MAX);
  const omega = Math.min(Math.max(Math.exp(nm.x[1]), OMEGA_MIN), OMEGA_MAX);
  const finalPrep = prepare(kappa, omega);
  const finalInner = gridGoldenMax(
    (lt) => lnlAt(finalPrep, lt),
    LN_TAU_MIN, LN_TAU_MAX, 9, 1e-6,
  );
  const tau = Math.exp(finalInner.x);
  const lnL = finalInner.fx;
  const rates = deriveRates(ss, kappa, omega, tau);

  return {
    dN: rates.dN,
    dS: rates.dS,
    omega: calcOmega(rates.dN, rates.dS),
    sites,
    kappa,
    lnL,
    iterations: nm.iterations,
    S: rates.S,
    N: rates.N,
    t: rates.t,
    tau,
  };
}

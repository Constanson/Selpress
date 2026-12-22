/**
 * Deterministic simulation helpers for tests and fixture generation.
 * Sequences are simulated exactly under the codon model used by yn00.
 */

import { CODONS, AA_OF_INDEX, codonToIndex } from '../src/geneticCode.ts';
import {
  uniformStateSpace, transitionMatrix, deriveRates,
} from '../src/model.ts';
import type { PreparedSequence } from '../src/types.ts';

/** Small deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimulationOptions {
  codons: number;
  kappa: number;
  omega: number;
  /** Model time in units of unscaled Q0 (see model.ts). */
  tau: number;
  seed: number;
}

export interface SimulatedPair {
  seq1: string;
  seq2: string;
  truth: {
    kappa: number;
    omega: number;
    tau: number;
    dN: number;
    dS: number;
    t: number;
  };
}

export function simulatePair(opts: SimulationOptions): SimulatedPair {
  const ss = uniformStateSpace();
  const K = ss.K;
  const P = transitionMatrix(ss, opts.kappa, opts.omega, opts.tau);
  const rng = mulberry32(opts.seed);

  // Cumulative stationary distribution.
  const cumPi = new Float64Array(K);
  let acc = 0;
  for (let i = 0; i < K; i++) { acc += ss.pi[i]; cumPi[i] = acc; }

  const out1: string[] = [];
  const out2: string[] = [];
  for (let s = 0; s < opts.codons; s++) {
    const r1 = rng();
    let a = 0;
    while (a < K - 1 && cumPi[a] < r1) a++;
    const r2 = rng();
    const row = a * K;
    let b = 0;
    let c = P[row];
    while (b < K - 1 && c < r2) { b++; c += P[row + b]; }
    out1.push(ss.codons[a]);
    out2.push(ss.codons[b]);
  }

  const rates = deriveRates(ss, opts.kappa, opts.omega, opts.tau);
  return {
    seq1: out1.join(''),
    seq2: out2.join(''),
    truth: {
      kappa: opts.kappa,
      omega: opts.omega,
      tau: opts.tau,
      dN: rates.dN,
      dS: rates.dS,
      t: rates.t,
    },
  };
}

/** Convert a nucleotide string into a PreparedSequence (unusable codons -> -1). */
export function preparedFromSeq(name: string, seq: string): PreparedSequence {
  const n = Math.floor(seq.length / 3);
  const codons = new Int16Array(n);
  for (let j = 0; j < n; j++) {
    const idx = codonToIndex(seq.slice(j * 3, j * 3 + 3));
    codons[j] = idx >= 0 && AA_OF_INDEX[idx] !== '*' ? idx : -1;
  }
  return { name, codons };
}

/** Format sequences as FASTA text. */
export function toFasta(records: { name: string; seq: string }[], width = 60): string {
  const lines: string[] = [];
  for (const r of records) {
    lines.push(`>${r.name}`);
    for (let i = 0; i < r.seq.length; i += width) lines.push(r.seq.slice(i, i + width));
  }
  return lines.join('\n') + '\n';
}

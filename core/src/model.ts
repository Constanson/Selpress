/**
 * Codon substitution model shared by the YN00 estimator and the simulator:
 * 61 sense codons, HKY-style transition/transversion ratio kappa and
 * non-synonymous/synonymous rate ratio omega, stationary codon frequencies pi.
 *
 * Q0_ij = pi_j * (kappa if transition else 1) * (omega if nonsynonymous else 1)
 * for codons i,j differing at exactly one nucleotide; Q0_ii = -sum_{j!=i} Q0_ij.
 * Time is measured in units of this unscaled Q0.
 */

import {
  CODONS, isTransition, isStopCodon, translate,
} from './geneticCode.ts';
import { symmetricEigen } from './methods/linalg.ts';

/** The 61 sense codons (stops excluded), in standard index order. */
export const SENSE_CODONS: string[] = CODONS.filter((c) => !isStopCodon(c));

export interface StateSpace {
  /** Codon strings of the model states (length K). */
  codons: string[];
  /** Stationary frequencies (length K, positive, sum to 1). */
  pi: Float64Array;
  /**
   * Edge type for ordered state pairs (row-major K*K):
   * 0 = differ at >1 nucleotide, 1 = synonymous transversion,
   * 2 = synonymous transition, 3 = non-synonymous transversion,
   * 4 = non-synonymous transition.
   */
  edgeType: Uint8Array;
  /** sqrt(pi_i * pi_j) for every state pair (row-major K*K). */
  sqrtPiProd: Float64Array;
  K: number;
}

/** Edge type code for codons i and j (see StateSpace.edgeType). */
export function classifyEdge(c1: string, c2: string): number {
  let diffs = 0;
  let pos = -1;
  for (let p = 0; p < 3; p++) {
    if (c1[p] !== c2[p]) { diffs++; pos = p; }
  }
  if (diffs !== 1) return 0;
  const syn = translate(c1) === translate(c2);
  const trans = isTransition(c1[pos], c2[pos]);
  if (syn) return trans ? 2 : 1;
  return trans ? 4 : 3;
}

/** Create a state space from codon strings and matching frequencies. */
export function makeStateSpace(codons: string[], pi: Float64Array): StateSpace {
  const K = codons.length;
  const edgeType = new Uint8Array(K * K);
  const sqrtPiProd = new Float64Array(K * K);
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      sqrtPiProd[i * K + j] = Math.sqrt(pi[i] * pi[j]);
      if (i === j) continue;
      edgeType[i * K + j] = classifyEdge(codons[i], codons[j]);
    }
  }
  return { codons, pi, edgeType, sqrtPiProd, K };
}

/** Rate multiplier for an edge given kappa and omega. */
export function edgeFactor(edgeType: number, kappa: number, omega: number): number {
  // 1: syn transv, 2: syn trans, 3: nonsyn transv, 4: nonsyn trans
  switch (edgeType) {
    case 1: return 1;
    case 2: return kappa;
    case 3: return omega;
    case 4: return kappa * omega;
    default: return 0;
  }
}

export interface SymmetricModel {
  /** Symmetric matrix A = D^(1/2) Q0 D^(-1/2), row-major K*K. */
  A: Float64Array;
  /** Expected synonymous substitution rate per codon (unscaled time). */
  aS: number;
  /** Expected non-synonymous mutation rate per codon with omega = 1. */
  aNBase: number;
}

/**
 * Build the symmetric counterpart of Q0 (reversibility: D Q0 = Q0^T D).
 * Also returns aS (synonymous rate) and aNBase (non-synonymous rate with
 * omega = 1); the actual non-synonymous rate at omega is omega * aNBase.
 */
export function buildSymmetricModel(ss: StateSpace, kappa: number, omega: number): SymmetricModel {
  const { K, pi, edgeType, sqrtPiProd } = ss;
  const A = new Float64Array(K * K);
  const rowRate = new Float64Array(K);
  let aSbase = 0;
  let aNbase = 0;
  for (let i = 0; i < K; i++) {
    for (let j = i + 1; j < K; j++) {
      const et = edgeType[i * K + j];
      if (et === 0) continue;
      const factor = edgeFactor(et, kappa, omega);
      const aij = sqrtPiProd[i * K + j] * factor;
      A[i * K + j] = aij;
      A[j * K + i] = aij;
      // Expected rate out of state i toward j: pi_j * factor.
      rowRate[i] += pi[j] * factor;
      rowRate[j] += pi[i] * factor;
      if (et === 1 || et === 2) {
        const baseFactor = et === 2 ? kappa : 1;
        aSbase += 2 * pi[i] * pi[j] * baseFactor;
      } else {
        const baseFactor = et === 4 ? kappa : 1;
        aNbase += 2 * pi[i] * pi[j] * baseFactor;
      }
    }
  }
  for (let i = 0; i < K; i++) A[i * K + i] = -rowRate[i];
  return { A, aS: aSbase, aNBase: aNbase };
}

export interface DerivedRates {
  /** Expected synonymous sites per codon (S + N = 3). */
  S: number;
  /** Expected non-synonymous sites per codon. */
  N: number;
  /** Expected total nucleotide substitutions per codon at this tau. */
  t: number;
  dS: number;
  dN: number;
}

/**
 * Convert model time tau (units of unscaled Q0) to dS, dN and total t.
 *
 * Site numbers are defined from mutation opportunities under the same
 * kappa-weighted single-step mutation model:
 *   S = 3 * aS / (aS + aNBase),  N = 3 * aNBase / (aS + aNBase),
 * so that the fitted omega equals dN/dS exactly.
 */
export function deriveRates(ss: StateSpace, kappa: number, omega: number, tau: number): DerivedRates {
  const { aS, aNBase } = buildSymmetricModel(ss, kappa, omega);
  const denom = aS + aNBase;
  if (!(denom > 0)) {
    return { S: 0, N: 0, t: 0, dS: 0, dN: 0 };
  }
  const S = 3 * aS / denom;
  const N = 3 * aNBase / denom;
  const t = tau * (aS + omega * aNBase);
  const dS = S > 0 ? (tau * aS) / S : 0;
  const dN = N > 0 ? (tau * omega * aNBase) / N : 0;
  return { S, N, t, dS, dN };
}

/** Transition matrix P(t) = exp(Q0 * t) for a state space. */
export function transitionMatrix(
  ss: StateSpace,
  kappa: number,
  omega: number,
  t: number,
): Float64Array {
  const { K, pi } = ss;
  const { A } = buildSymmetricModel(ss, kappa, omega);
  const { values, vectors } = symmetricEigen(A, K);
  const e = new Float64Array(K);
  for (let k = 0; k < K; k++) e[k] = Math.exp(values[k] * t);
  const P = new Float64Array(K * K);
  const sqrtPi = new Float64Array(K);
  for (let i = 0; i < K; i++) sqrtPi[i] = Math.sqrt(pi[i]);
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      let sum = 0;
      for (let k = 0; k < K; k++) {
        sum += vectors[i * K + k] * vectors[j * K + k] * e[k];
      }
      P[i * K + j] = sum * (sqrtPi[j] / sqrtPi[i]);
    }
  }
  return P;
}

/** Uniform state space over the 61 sense codons. */
export function uniformStateSpace(): StateSpace {
  const pi = new Float64Array(61).fill(1 / 61);
  return makeStateSpace(SENSE_CODONS, pi);
}

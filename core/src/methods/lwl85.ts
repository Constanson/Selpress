/**
 * LWL85 (Li, Wu & Luo 1985) counting method with Kimura two-parameter
 * correction, applied separately to synonymous and non-synonymous changes.
 *
 * Documentation of choices (see README):
 * - Synonymous/non-synonymous site counting follows the same fraction rule as
 *   NG86 (S(c) + N(c) = 3, averaged over the two codons).
 * - Differences between codons are averaged over all shortest stop-free
 *   pathways (equal weights), counting transitions and transversions
 *   separately for the synonymous and non-synonymous categories.
 * - With P = transitional differences per site and Q = transversional
 *   differences per site:
 *     d = -1/2 ln(1 - 2P - Q) - 1/4 ln(1 - 2Q)
 *   applied to (pSt, pSv) for dS and to (pNt, pNv) for dN.
 */

import { CODONS } from '../geneticCode.ts';
import { SYN_SITES, countPathDifferences } from '../codons.ts';
import type { PreparedSequence } from '../types.ts';
import { InputError } from '../parse.ts';
import { calcOmega } from './common.ts';

export interface LWL85Result {
  dN: number | null;
  dS: number | null;
  omega: number | null;
  sites: number;
  S: number;
  N: number;
  synTrans: number;
  synTransv: number;
  nonTrans: number;
  nonTransv: number;
  pSt: number | null;
  pSv: number | null;
  pNt: number | null;
  pNv: number | null;
}

/**
 * Kimura two-parameter distance from proportions of transitional (P) and
 * transversional (Q) differences. Undefined if the arguments leave the
 * domain 1 - 2P - Q > 0 and 1 - 2Q > 0.
 */
export function k2pDistance(P: number, Q: number): number | null {
  if (!(P >= 0) || !(Q >= 0)) return null;
  const a = 1 - 2 * P - Q;
  const b = 1 - 2 * Q;
  if (a <= 0 || b <= 0) return null;
  const d = -0.5 * Math.log(a) - 0.25 * Math.log(b);
  return d <= 0 ? 0 : d;
}

export function lwl85(seq1: PreparedSequence, seq2: PreparedSequence): LWL85Result {
  const n = seq1.codons.length;
  if (n !== seq2.codons.length) {
    throw new InputError(`序列 "${seq1.name}" 与 "${seq2.name}" 的密码子数不一致`);
  }
  let S = 0;
  let N = 0;
  let synTrans = 0;
  let synTransv = 0;
  let nonTrans = 0;
  let nonTransv = 0;
  let sites = 0;
  for (let i = 0; i < n; i++) {
    const a = seq1.codons[i];
    const b = seq2.codons[i];
    if (a < 0 || b < 0) continue;
    sites++;
    const synSites = (SYN_SITES[a] + SYN_SITES[b]) / 2;
    S += synSites;
    N += 3 - synSites;
    if (a === b) continue;
    const pc = countPathDifferences(CODONS[a], CODONS[b]);
    if (pc !== null) {
      synTrans += pc.synTrans;
      synTransv += pc.synTransv;
      nonTrans += pc.nonTrans;
      nonTransv += pc.nonTransv;
    }
  }
  const pSt = S > 0 ? synTrans / S : null;
  const pSv = S > 0 ? synTransv / S : null;
  const pNt = N > 0 ? nonTrans / N : null;
  const pNv = N > 0 ? nonTransv / N : null;
  const dS = pSt !== null && pSv !== null ? k2pDistance(pSt, pSv) : null;
  const dN = pNt !== null && pNv !== null ? k2pDistance(pNt, pNv) : null;
  return {
    dN,
    dS,
    omega: calcOmega(dN, dS),
    sites,
    S,
    N,
    synTrans,
    synTransv,
    nonTrans,
    nonTransv,
    pSt,
    pSv,
    pNt,
    pNv,
  };
}

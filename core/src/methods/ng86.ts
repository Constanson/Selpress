/**
 * NG86 (Nei & Gojobori 1986) counting method with Jukes-Cantor correction.
 *
 * Documentation of choices (see README):
 * - Synonymous/non-synonymous sites per codon follow the fraction rule:
 *   at each of the three positions the fraction of the 3 possible single-base
 *   substitutions that are synonymous (changes creating stop codons count as
 *   non-synonymous). S(c) + N(c) = 3; the average of both codons is used.
 * - Differences between codons are averaged over all shortest stop-free
 *   pathways (equal weights).
 * - pS = Sd / S, pN = Nd / N; dS = -3/4 ln(1 - 4/3 pS) (and likewise dN).
 *   If 4/3 p >= 1 the distance is undefined (null).
 */

import { CODONS } from '../geneticCode.ts';
import { SYN_SITES, countPathDifferences } from '../codons.ts';
import type { PreparedSequence } from '../types.ts';
import { InputError } from '../parse.ts';
import { calcOmega } from './common.ts';

export interface NG86Result {
  dN: number | null;
  dS: number | null;
  omega: number | null;
  sites: number;
  S: number;
  N: number;
  Sd: number;
  Nd: number;
  pS: number | null;
  pN: number | null;
}

/** Jukes-Cantor correction: d = -3/4 ln(1 - 4/3 p). Undefined for p >= 0.75. */
export function jukesCantor(p: number): number | null {
  if (!(p >= 0)) return null;
  if (p >= 0.75) return null;
  const d = -0.75 * Math.log(1 - (4 / 3) * p);
  return d <= 0 ? 0 : d;
}

export function ng86(seq1: PreparedSequence, seq2: PreparedSequence): NG86Result {
  const n = seq1.codons.length;
  if (n !== seq2.codons.length) {
    throw new InputError(`序列 "${seq1.name}" 与 "${seq2.name}" 的密码子数不一致`);
  }
  let S = 0;
  let N = 0;
  let Sd = 0;
  let Nd = 0;
  let sites = 0;
  for (let i = 0; i < n; i++) {
    const a = seq1.codons[i];
    const b = seq2.codons[i];
    if (a < 0 || b < 0) continue;
    sites++;
    const sa = SYN_SITES[a];
    const sb = SYN_SITES[b];
    const synSites = (sa + sb) / 2;
    S += synSites;
    N += 3 - synSites;
    if (a === b) continue;
    const pc = countPathDifferences(CODONS[a], CODONS[b]);
    if (pc !== null) {
      Sd += pc.syn;
      Nd += pc.nonsyn;
    }
  }
  const pS = S > 0 ? Sd / S : null;
  const pN = N > 0 ? Nd / N : null;
  const dS = pS === null ? null : jukesCantor(pS);
  const dN = pN === null ? null : jukesCantor(pN);
  return {
    dN,
    dS,
    omega: calcOmega(dN, dS),
    sites,
    S,
    N,
    Sd,
    Nd,
    pS,
    pN,
  };
}

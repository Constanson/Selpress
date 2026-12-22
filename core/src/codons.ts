/**
 * Codon-level helpers shared by the counting methods (NG86, LWL85).
 */

import {
  CODONS, AA_OF_INDEX, isTransition, isStopCodon, translate,
} from './geneticCode.ts';

/**
 * Synonymous-site count S(c) for a sense codon, following the fraction rule
 * used by NG86: at each of the three positions, among the 3 possible
 * single-base substitutions, count the fraction that produce a *sense* codon
 * encoding the same amino acid. Substitutions that create stop codons are
 * treated as non-synonymous (denominator stays 3). N(c) = 3 - S(c).
 *
 * Precomputed for all 64 codon indices; stop codons get S = 0 (unused).
 */
export const SYN_SITES: Float64Array = (() => {
  const table = new Float64Array(64);
  for (let idx = 0; idx < 64; idx++) {
    const codon = CODONS[idx];
    const aa = AA_OF_INDEX[idx];
    if (aa === '*') continue;
    let s = 0;
    for (let pos = 0; pos < 3; pos++) {
      let syn = 0;
      for (const b of 'ACGT') {
        if (b === codon[pos]) continue;
        const next = codon.slice(0, pos) + b + codon.slice(pos + 1);
        const aaNext = translate(next);
        if (aaNext !== '*' && aaNext === aa) syn++;
      }
      s += syn / 3;
    }
    table[idx] = s;
  }
  return table;
})();

export interface PathCounts {
  /** Number of differing nucleotide positions (1..3). */
  steps: number;
  /** Number of valid (stop-free) shortest substitution pathways. */
  validPaths: number;
  /** Average number of synonymous steps per valid pathway. */
  syn: number;
  /** Average number of non-synonymous steps per valid pathway. */
  nonsyn: number;
  /** Average number of synonymous transitions per valid pathway. */
  synTrans: number;
  /** Average number of synonymous transversions per valid pathway. */
  synTransv: number;
  /** Average number of non-synonymous transitions per valid pathway. */
  nonTrans: number;
  /** Average number of non-synonymous transversions per valid pathway. */
  nonTransv: number;
}

function permutationsOf3(arr: number[]): number[][] {
  if (arr.length <= 1) return [arr.slice()];
  const out: number[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutationsOf3(rest)) out.push([arr[i], ...p]);
  }
  return out;
}

/**
 * Count synonymous / non-synonymous differences between two sense codons by
 * averaging over all shortest substitution pathways that do not pass through a
 * stop codon (Nei & Gojobori 1986 pathway rule). Transitions and transversions
 * are counted separately so the result can also drive LWL85.
 *
 * Returns null when the two codons are identical.
 *
 * Edge case: if every shortest pathway passes through a stop codon (very rare),
 * the changes are counted as non-synonymous steps using the direct c1->c2
 * substitutions (documented fallback).
 */
export function countPathDifferences(c1: string, c2: string): PathCounts | null {
  if (c1 === c2) return null;
  const diffs: number[] = [];
  for (let p = 0; p < 3; p++) if (c1[p] !== c2[p]) diffs.push(p);
  const steps = diffs.length;

  const paths = permutationsOf3(diffs);
  let validPaths = 0;
  let sumSyn = 0;
  let sumNon = 0;
  let sumSt = 0;
  let sumSv = 0;
  let sumNt = 0;
  let sumNv = 0;

  for (const perm of paths) {
    const cur = c1.split('');
    let ok = true;
    let syn = 0;
    let non = 0;
    let st = 0;
    let sv = 0;
    let nt = 0;
    let nv = 0;
    for (const pos of perm) {
      const from = cur[pos];
      const to = c2[pos];
      const before = cur.join('');
      cur[pos] = to;
      const after = cur.join('');
      if (isStopCodon(after)) { ok = false; break; }
      const isSyn = translate(after) === translate(before);
      const trans = isTransition(from, to);
      if (isSyn) {
        syn++;
        if (trans) st++; else sv++;
      } else {
        non++;
        if (trans) nt++; else nv++;
      }
    }
    if (ok) {
      validPaths++;
      sumSyn += syn;
      sumNon += non;
      sumSt += st;
      sumSv += sv;
      sumNt += nt;
      sumNv += nv;
    }
  }

  if (validPaths > 0) {
    return {
      steps,
      validPaths,
      syn: sumSyn / validPaths,
      nonsyn: sumNon / validPaths,
      synTrans: sumSt / validPaths,
      synTransv: sumSv / validPaths,
      nonTrans: sumNt / validPaths,
      nonTransv: sumNv / validPaths,
    };
  }

  // Fallback: no stop-free pathway exists.
  let st = 0; let sv = 0; let nt = 0; let nv = 0;
  for (const pos of diffs) {
    if (isTransition(c1[pos], c2[pos])) nt++; else nv++;
  }
  return {
    steps,
    validPaths: 0,
    syn: 0,
    nonsyn: steps,
    synTrans: 0,
    synTransv: 0,
    nonTrans: nt,
    nonTransv: nv,
  };
}

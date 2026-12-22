/** Shared helpers for the pairwise counting methods. */

export function calcOmega(dN: number | null, dS: number | null): number | null {
  if (dN === null || dS === null) return null;
  if (!Number.isFinite(dN) || !Number.isFinite(dS)) return null;
  if (!(dS > 1e-12)) return null;
  const w = dN / dS;
  return Number.isFinite(w) ? w : null;
}

/** Number of aligned codon positions usable for both sequences (both are sense codons). */
export function usableSiteCount(seq1: Int16Array, seq2: Int16Array): number {
  const n = Math.min(seq1.length, seq2.length);
  let sites = 0;
  for (let i = 0; i < n; i++) if (seq1[i] >= 0 && seq2[i] >= 0) sites++;
  return sites;
}

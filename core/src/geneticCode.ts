/**
 * Standard genetic code (NCBI table 1).
 * Codon indices use base order T=0, C=1, A=2, G=3: index = b1*16 + b2*4 + b3.
 */

export const BASES = 'TCAG';
const BASE_INDEX: Record<string, number> = { T: 0, C: 1, A: 2, G: 3 };

const AA_BY_CODON: Record<string, string> = {
  TTT: 'F', TTC: 'F', TTA: 'L', TTG: 'L',
  CTT: 'L', CTC: 'L', CTA: 'L', CTG: 'L',
  ATT: 'I', ATC: 'I', ATA: 'I', ATG: 'M',
  GTT: 'V', GTC: 'V', GTA: 'V', GTG: 'V',
  TCT: 'S', TCC: 'S', TCA: 'S', TCG: 'S',
  CCT: 'P', CCC: 'P', CCA: 'P', CCG: 'P',
  ACT: 'T', ACC: 'T', ACA: 'T', ACG: 'T',
  GCT: 'A', GCC: 'A', GCA: 'A', GCG: 'A',
  TAT: 'Y', TAC: 'Y', TAA: '*', TAG: '*',
  CAT: 'H', CAC: 'H', CAA: 'Q', CAG: 'Q',
  AAT: 'N', AAC: 'N', AAA: 'K', AAG: 'K',
  GAT: 'D', GAC: 'D', GAA: 'E', GAG: 'E',
  TGT: 'C', TGC: 'C', TGA: '*', TGG: 'W',
  CGT: 'R', CGC: 'R', CGA: 'R', CGG: 'R',
  AGT: 'S', AGC: 'S', AGA: 'R', AGG: 'R',
  GGT: 'G', GGC: 'G', GGA: 'G', GGG: 'G',
};

/** All 64 codons ordered by index. */
export const CODONS: string[] = (() => {
  const out: string[] = new Array(64);
  for (let i = 0; i < 64; i++) {
    out[i] = BASES[(i >> 4) & 3] + BASES[(i >> 2) & 3] + BASES[i & 3];
  }
  return out;
})();

/** Amino acid ('*' for stop) for each of the 64 codon indices. */
export const AA_OF_INDEX: string[] = CODONS.map((c) => AA_BY_CODON[c]);

/** Convert a 3-letter codon (uppercase A/C/G/T) to its 0..63 index, or -1. */
export function codonToIndex(codon: string): number {
  if (codon.length !== 3) return -1;
  const b1 = BASE_INDEX[codon[0]];
  const b2 = BASE_INDEX[codon[1]];
  const b3 = BASE_INDEX[codon[2]];
  if (b1 === undefined || b2 === undefined || b3 === undefined) return -1;
  return b1 * 16 + b2 * 4 + b3;
}

/** Translate a 3-letter codon to an amino-acid letter ('*' for stop); 'X' if invalid. */
export function translate(codon: string): string {
  const idx = codonToIndex(codon);
  return idx < 0 ? 'X' : AA_OF_INDEX[idx];
}

/** True if the codon is a stop codon (TAA, TAG, TGA). */
export function isStopCodon(codon: string): boolean {
  const idx = codonToIndex(codon);
  return idx >= 0 && AA_OF_INDEX[idx] === '*';
}

/** True if the 64-codon index is a stop codon. */
export function isStopIndex(idx: number): boolean {
  return idx >= 0 && idx < 64 && AA_OF_INDEX[idx] === '*';
}

/**
 * True for transition-type nucleotide differences (A<->G, C<->T).
 * Both arguments must be uppercase A/C/G/T.
 */
export function isTransition(a: string, b: string): boolean {
  return (a === 'A' && b === 'G') || (a === 'G' && b === 'A')
    || (a === 'C' && b === 'T') || (a === 'T' && b === 'C');
}

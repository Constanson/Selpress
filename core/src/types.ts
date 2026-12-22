export type MethodName = 'ng86' | 'lwl85' | 'yn00';

export const METHOD_NAMES: readonly MethodName[] = ['ng86', 'lwl85', 'yn00'];

export interface PairResult {
  seq1: string;
  seq2: string;
  method: MethodName;
  dN: number | null;
  dS: number | null;
  omega: number | null;
  sites: number;
  /** YN00 only */
  kappa?: number | null;
  /** YN00 only */
  lnL?: number | null;
  /** YN00 only: outer optimisation iterations */
  iterations?: number;
}

export interface AnalyzeResult {
  tool: 'selpress';
  version: string;
  input: {
    file: string | null;
    format: 'fasta' | 'phylip';
    sequences: number;
    codons: number;
  };
  results: PairResult[];
}

/** A sequence converted to codon indices: 0..63 = sense codon, -1 = unusable site. */
export interface PreparedSequence {
  name: string;
  codons: Int16Array;
}

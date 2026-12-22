/**
 * Orchestration: parse input -> prepare codon arrays -> run selected pairwise
 * methods for every sequence pair -> assemble the result object.
 */

import { AA_OF_INDEX, codonToIndex } from './geneticCode.ts';
import { parseAlignment, InputError, type Alignment } from './parse.ts';
import type {
  AnalyzeResult, MethodName, PairResult, PreparedSequence,
} from './types.ts';
import { METHOD_NAMES } from './types.ts';
import { ng86 } from './methods/ng86.ts';
import { lwl85 } from './methods/lwl85.ts';
import { yn00 } from './methods/yn00.ts';

export const VERSION = '0.1.0';

/** Convert aligned sequences into codon-index arrays; unusable sites become -1. */
export function prepareAlignment(al: Alignment): PreparedSequence[] {
  return al.records.map((rec) => {
    const codons = new Int16Array(al.codons);
    for (let j = 0; j < al.codons; j++) {
      const codon = rec.seq.slice(j * 3, j * 3 + 3);
      const idx = codonToIndex(codon);
      if (idx < 0 || AA_OF_INDEX[idx] === '*') codons[j] = -1;
      else codons[j] = idx;
    }
    return { name: rec.name, codons };
  });
}

/** Validate and normalise a method list (array or comma-separated string). */
export function parseMethods(input: string | string[] | undefined): MethodName[] {
  if (input === undefined) return [...METHOD_NAMES];
  const parts = (Array.isArray(input) ? input.join(',') : input)
    .split(',').map((s) => s.trim().toLowerCase()).filter((s) => s.length > 0);
  if (parts.length === 0) return [...METHOD_NAMES];
  const out: MethodName[] = [];
  for (const p of parts) {
    if (!(METHOD_NAMES as readonly string[]).includes(p)) {
      throw new InputError(`未知方法 "${p}"；可用方法：${METHOD_NAMES.join(', ')}`);
    }
    if (!out.includes(p as MethodName)) out.push(p as MethodName);
  }
  return out;
}

/** Run pairwise analyses on a validated alignment. */
export function analyzeAlignment(
  al: Alignment,
  methods: MethodName[],
  file: string | null = null,
): AnalyzeResult {
  const prepared = prepareAlignment(al);
  const results: PairResult[] = [];
  for (let i = 0; i < prepared.length; i++) {
    for (let j = i + 1; j < prepared.length; j++) {
      const s1 = prepared[i];
      const s2 = prepared[j];
      for (const method of methods) {
        if (method === 'ng86') {
          const r = ng86(s1, s2);
          results.push({
            seq1: s1.name, seq2: s2.name, method,
            dN: r.dN, dS: r.dS, omega: r.omega, sites: r.sites,
          });
        } else if (method === 'lwl85') {
          const r = lwl85(s1, s2);
          results.push({
            seq1: s1.name, seq2: s2.name, method,
            dN: r.dN, dS: r.dS, omega: r.omega, sites: r.sites,
          });
        } else {
          const r = yn00(s1, s2);
          results.push({
            seq1: s1.name, seq2: s2.name, method,
            dN: r.dN, dS: r.dS, omega: r.omega, sites: r.sites,
            kappa: r.kappa, lnL: r.lnL, iterations: r.iterations,
          });
        }
      }
    }
  }
  return {
    tool: 'selpress',
    version: VERSION,
    input: {
      file,
      format: al.format,
      sequences: al.records.length,
      codons: al.codons,
    },
    results,
  };
}

export interface AnalyzeTextOptions {
  format?: 'auto' | 'fasta' | 'phylip';
  file?: string | null;
}

/** Parse FASTA/PHYLIP text and run the selected methods. */
export function analyzeText(
  text: string,
  methodsInput?: string | string[],
  options: AnalyzeTextOptions = {},
): AnalyzeResult {
  const methods = parseMethods(methodsInput);
  const al = parseAlignment(text, options.format ?? 'auto');
  return analyzeAlignment(al, methods, options.file ?? null);
}

/** Format results as a plain-text table. */
export function formatTable(result: AnalyzeResult): string {
  const rows: string[][] = [['pair', 'method', 'dN', 'dS', 'dN/dS', 'kappa', 'lnL', 'sites']];
  const fmt = (n: number | null | undefined, dec: number): string => (
    n === null || n === undefined || !Number.isFinite(n) ? '-' : n.toFixed(dec)
  );
  for (const r of result.results) {
    rows.push([
      `${r.seq1}-${r.seq2}`,
      r.method,
      fmt(r.dN, 4),
      fmt(r.dS, 4),
      fmt(r.omega, 4),
      fmt(r.kappa, 3),
      fmt(r.lnL, 3),
      String(r.sites),
    ]);
  }
  const widths: number[] = rows[0].map((_, c) => Math.max(...rows.map((row) => row[c].length)));
  return rows.map((row) => row.map((cell, c) => (c === 0 || c === 1 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join('  ')).join('\n');
}

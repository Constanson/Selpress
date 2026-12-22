import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeText } from '../src/analyze.ts';
import type { AnalyzeResult } from '../src/types.ts';

function closeEnough(a: number | null | undefined, b: number | null | undefined): boolean {
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a ?? null) === (b ?? null);
  }
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

test('fixture regression: demo.fa matches demo.expected.json', () => {
  const fasta = readFileSync(new URL('../../data/examples/demo.fa', import.meta.url), 'utf8');
  const expectedRaw = readFileSync(
    new URL('../../data/fixtures/demo.expected.json', import.meta.url), 'utf8',
  );
  const expected = JSON.parse(expectedRaw) as AnalyzeResult;
  const actual = analyzeText(fasta, ['ng86', 'lwl85', 'yn00'], { file: null });

  assert.equal(actual.tool, expected.tool);
  assert.equal(actual.version, expected.version);
  assert.deepEqual(actual.input, expected.input);
  assert.equal(actual.results.length, expected.results.length);

  for (let i = 0; i < expected.results.length; i++) {
    const e = expected.results[i];
    const a = actual.results[i];
    assert.equal(a.seq1, e.seq1);
    assert.equal(a.seq2, e.seq2);
    assert.equal(a.method, e.method);
    assert.equal(a.sites, e.sites);
    assert.ok(closeEnough(a.dN, e.dN), `dN mismatch row ${i}: ${a.dN} vs ${e.dN}`);
    assert.ok(closeEnough(a.dS, e.dS), `dS mismatch row ${i}: ${a.dS} vs ${e.dS}`);
    assert.ok(closeEnough(a.omega, e.omega), `omega mismatch row ${i}: ${a.omega} vs ${e.omega}`);
    assert.ok(closeEnough(a.kappa, e.kappa), `kappa mismatch row ${i}: ${a.kappa} vs ${e.kappa}`);
    assert.ok(closeEnough(a.lnL, e.lnL), `lnL mismatch row ${i}: ${a.lnL} vs ${e.lnL}`);
    assert.equal(a.iterations, e.iterations);
  }

  // Demo sanity: gap codons in TaxonD reduce usable sites for pairs involving it.
  assert.ok(actual.results.length === 18);
  for (const r of actual.results) {
    if (r.seq1 === 'TaxonD' || r.seq2 === 'TaxonD') assert.equal(r.sites, 158);
    else assert.equal(r.sites, 160);
  }
});

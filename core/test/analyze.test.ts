import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeText, analyzeAlignment, parseMethods, formatTable, VERSION,
} from '../src/analyze.ts';
import { parseAlignment, InputError } from '../src/parse.ts';

const seqA = 'GCT'.repeat(12);
const seqB = 'GCC'.repeat(4) + 'GCT'.repeat(8);
const seqC = 'GAT'.repeat(2) + 'GCT'.repeat(10);
const fasta = `>A\n${seqA}\n>B\n${seqB}\n>C\n${seqC}\n`;

test('parseMethods: defaults, normalisation, errors', () => {
  assert.deepEqual(parseMethods(undefined), ['ng86', 'lwl85', 'yn00']);
  assert.deepEqual(parseMethods('NG86, lwl85'), ['ng86', 'lwl85']);
  assert.deepEqual(parseMethods(['yn00', 'ng86', 'yn00']), ['yn00', 'ng86']);
  assert.deepEqual(parseMethods(''), ['ng86', 'lwl85', 'yn00']);
  assert.throws(() => parseMethods('m0'), InputError);
});

test('analyzeText: single method, all pairs in order', () => {
  const res = analyzeText(fasta, 'ng86');
  assert.equal(res.tool, 'selpress');
  assert.equal(res.version, VERSION);
  assert.equal(res.input.sequences, 3);
  assert.equal(res.input.codons, 12);
  assert.equal(res.input.format, 'fasta');
  assert.equal(res.input.file, null);
  assert.equal(res.results.length, 3);
  const pairs = res.results.map((r) => `${r.seq1}-${r.seq2}`);
  assert.deepEqual(pairs, ['A-B', 'A-C', 'B-C']);
  for (const r of res.results) {
    assert.equal(r.method, 'ng86');
    assert.equal(r.sites, 12);
    assert.ok(r.dN !== null && r.dS !== null);
    assert.equal('kappa' in r, false);
    assert.equal('lnL' in r, false);
  }
  // A-B: 4 synonymous transitions GCT->GCC: S=12, Sd=4
  const ab = res.results[0];
  const pS = 4 / 12;
  const expectedDS = -0.75 * Math.log(1 - (4 / 3) * pS);
  assert.ok(Math.abs(ab.dS! - expectedDS) < 1e-12);
  assert.equal(ab.dN, 0);
  assert.equal(ab.omega, 0);
});

test('analyzeText: all methods include YN00 extras', () => {
  const res = analyzeText(fasta, undefined, { format: 'auto', file: 'inline.fa' });
  assert.equal(res.input.file, 'inline.fa');
  assert.equal(res.results.length, 9);
  const yn = res.results.filter((r) => r.method === 'yn00');
  assert.equal(yn.length, 3);
  for (const r of yn) {
    assert.equal(typeof r.kappa, 'number');
    assert.equal(typeof r.lnL, 'number');
    assert.equal(typeof r.iterations, 'number');
    assert.ok(r.lnL! < 0);
  }
  const ng = res.results.filter((r) => r.method === 'ng86');
  assert.equal(ng.length, 3);
  assert.equal(ng[0].kappa, undefined);
});

test('analyzeText: PHYLIP input is auto-detected', () => {
  const phy = ` 2 36\nA    ${seqA}\nB    ${seqB}\n`;
  const res = analyzeText(phy, 'ng86');
  assert.equal(res.input.format, 'phylip');
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].sites, 12);
});

test('analyzeAlignment: manual alignment object', () => {
  const al = parseAlignment(fasta);
  const res = analyzeAlignment(al, ['lwl85'], 'manual');
  assert.equal(res.results.length, 3);
  assert.ok(res.results.every((r) => r.method === 'lwl85'));
});

test('formatTable: header, rows, null placeholders', () => {
  const res = analyzeText('>a\nGCT\n>b\nGCT\n', 'ng86,yn00');
  const table = formatTable(res);
  const lines = table.split('\n');
  assert.match(lines[0], /pair\s+method\s+dN\s+dS\s+dN\/dS\s+kappa\s+lnL\s+sites/);
  assert.equal(lines.length, 3); // header + 2 rows
  const ngRow = lines.find((l) => l.includes('ng86'));
  assert.ok(ngRow !== undefined && ngRow.includes('-'));
  assert.ok(ngRow !== undefined && ngRow.trim().endsWith('1'));
});

test('analyzeText: input errors propagate as InputError', () => {
  assert.throws(() => analyzeText('', 'ng86'), InputError);
  assert.throws(() => analyzeText(fasta, 'foo'), InputError);
  assert.throws(() => analyzeText('>a\nATGG\n>b\nATGG\n', 'ng86'), InputError);
});

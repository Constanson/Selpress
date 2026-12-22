import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yn00 } from '../src/methods/yn00.ts';
import { simulatePair, preparedFromSeq } from '../testlib/simulate.ts';

test('YN00: identical sequences', () => {
  const seq = 'GCT'.repeat(10) + 'TTT'.repeat(10);
  const r = yn00(preparedFromSeq('a', seq), preparedFromSeq('b', seq));
  assert.equal(r.sites, 20);
  assert.equal(r.dN, 0);
  assert.equal(r.dS, 0);
  assert.equal(r.omega, null);
  assert.equal(r.kappa, null);
  assert.equal(r.iterations, 0);
  // Pooled counts: GCT = 20, TTT = 20 of 40 -> pi = 0.5 each; lnL = 20 * ln(0.5)
  assert.ok(Math.abs(r.lnL! - 20 * Math.log(0.5)) < 1e-9);
});

test('YN00: no usable sites -> null result', () => {
  const r = yn00(preparedFromSeq('a', 'TAA---'), preparedFromSeq('b', 'TAA---'));
  assert.equal(r.sites, 0);
  assert.equal(r.dN, null);
  assert.equal(r.dS, null);
  assert.equal(r.omega, null);
  assert.equal(r.kappa, null);
  assert.equal(r.lnL, null);
  assert.equal(r.iterations, 0);
});

test('YN00: parameter recovery under simulation (purifying)', () => {
  const sim = simulatePair({ codons: 800, kappa: 3, omega: 0.3, tau: 1.5, seed: 1 });
  const r = yn00(preparedFromSeq('s1', sim.seq1), preparedFromSeq('s2', sim.seq2));
  const t = sim.truth;
  assert.equal(r.sites, 800);
  assert.ok(r.dN !== null && r.dS !== null && r.omega !== null && r.kappa !== null && r.lnL !== null);
  assert.ok(Math.abs(r.dS - t.dS) / t.dS < 0.1, `dS ${r.dS} vs ${t.dS}`);
  assert.ok(Math.abs(r.dN - t.dN) / t.dN < 0.2, `dN ${r.dN} vs ${t.dN}`);
  assert.ok(r.omega > 0.2 && r.omega < 0.35, `omega ${r.omega}`);
  assert.ok(r.kappa > 2 && r.kappa < 4, `kappa ${r.kappa}`);
  assert.ok(r.lnL < 0 && Number.isFinite(r.lnL));
  assert.ok(r.iterations > 0 && r.iterations <= 120);
  assert.ok(Math.abs(r.S + r.N - 3) < 1e-9);
  assert.ok(Math.abs(r.dN / r.dS - r.omega) < 1e-9);
});

test('YN00: parameter recovery under simulation (positive selection)', () => {
  const sim = simulatePair({ codons: 600, kappa: 1, omega: 1.5, tau: 1.0, seed: 7 });
  const r = yn00(preparedFromSeq('s1', sim.seq1), preparedFromSeq('s2', sim.seq2));
  const t = sim.truth;
  assert.ok(r.dS !== null && r.dN !== null && r.omega !== null && r.kappa !== null);
  assert.ok(Math.abs(r.dS - t.dS) / t.dS < 0.15, `dS ${r.dS} vs ${t.dS}`);
  assert.ok(r.omega > 1.0 && r.omega < 2.0, `omega ${r.omega}`);
  assert.ok(r.kappa > 0.3 && r.kappa < 2.0, `kappa ${r.kappa}`);
});

test('YN00: strong purifying selection recovery', () => {
  const sim = simulatePair({ codons: 800, kappa: 5, omega: 0.1, tau: 1.5, seed: 11 });
  const r = yn00(preparedFromSeq('s1', sim.seq1), preparedFromSeq('s2', sim.seq2));
  assert.ok(r.dS !== null && r.dN !== null && r.omega !== null && r.kappa !== null);
  assert.ok(Math.abs(r.dS - sim.truth.dS) / sim.truth.dS < 0.2, `dS ${r.dS}`);
  assert.ok(r.omega > 0.05 && r.omega < 0.15, `omega ${r.omega}`);
  assert.ok(r.kappa > 3.5 && r.kappa < 7.5, `kappa ${r.kappa}`);
});

test('YN00: deterministic for identical input', () => {
  const sim = simulatePair({ codons: 120, kappa: 2, omega: 0.5, tau: 0.8, seed: 5 });
  const a = yn00(preparedFromSeq('s1', sim.seq1), preparedFromSeq('s2', sim.seq2));
  const b = yn00(preparedFromSeq('s1', sim.seq1), preparedFromSeq('s2', sim.seq2));
  assert.deepEqual(a, b);
});

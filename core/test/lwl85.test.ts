import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lwl85, k2pDistance } from '../src/methods/lwl85.ts';
import { preparedFromSeq } from '../testlib/simulate.ts';

test('k2pDistance values and domain', () => {
  assert.equal(k2pDistance(0, 0), 0);
  for (const [P, Q] of [[0.1, 0.05], [0.2, 0.02], [0.05, 0.1]]) {
    const expected = -0.5 * Math.log(1 - 2 * P - Q) - 0.25 * Math.log(1 - 2 * Q);
    assert.ok(Math.abs(k2pDistance(P, Q)! - expected) < 1e-12);
  }
  assert.equal(k2pDistance(0.6, 0.2), null); // 1 - 2P - Q < 0
  assert.equal(k2pDistance(0.1, 0.5), null); // 1 - 2Q < 0
  assert.equal(k2pDistance(-0.1, 0), null);
});

test('LWL85: identical sequences', () => {
  const seq = 'GCT'.repeat(12);
  const r = lwl85(preparedFromSeq('a', seq), preparedFromSeq('b', seq));
  assert.equal(r.sites, 12);
  assert.ok(Math.abs(r.S - 12) < 1e-12);
  assert.ok(Math.abs(r.N - 24) < 1e-12);
  assert.equal(r.dN, 0);
  assert.equal(r.dS, 0);
  assert.equal(r.omega, null);
});

test('LWL85: synonymous transitions and transversions', () => {
  // GCT -> GCC: syn transition (T<->C); GCT -> GCA: syn transversion (T<->A)
  const s1 = 'GCT'.repeat(30);
  const s2 = 'GCC'.repeat(6) + 'GCT'.repeat(24);
  const r = lwl85(preparedFromSeq('a', s1), preparedFromSeq('b', s2));
  assert.equal(r.sites, 30);
  assert.ok(Math.abs(r.S - 30) < 1e-9);
  assert.ok(Math.abs(r.N - 60) < 1e-9);
  assert.ok(Math.abs(r.synTrans - 6) < 1e-12);
  assert.equal(r.synTransv, 0);
  assert.equal(r.nonTrans, 0);
  assert.equal(r.nonTransv, 0);
  const expectedDS = -0.5 * Math.log(1 - 2 * (6 / 30)) - 0.25 * Math.log(1);
  assert.ok(Math.abs(r.dS! - expectedDS) < 1e-12);
  assert.equal(r.dN, 0);
  assert.equal(r.omega, 0);

  const s3 = 'GCA'.repeat(6) + 'GCT'.repeat(24);
  const r2 = lwl85(preparedFromSeq('a', s1), preparedFromSeq('b', s3));
  assert.ok(Math.abs(r2.synTransv - 6) < 1e-12);
  assert.equal(r2.synTrans, 0);
  const pSv = 6 / 30;
  const expectedDS2 = -0.5 * Math.log(1 - pSv) - 0.25 * Math.log(1 - 2 * pSv);
  assert.ok(Math.abs(r2.dS! - expectedDS2) < 1e-12);
});

test('LWL85: non-synonymous transversion (GCT -> GAT)', () => {
  const s1 = 'GCT'.repeat(30);
  const s2 = 'GAT'.repeat(6) + 'GCT'.repeat(24);
  const r = lwl85(preparedFromSeq('a', s1), preparedFromSeq('b', s2));
  assert.equal(r.sites, 30);
  // 24 unchanged GCT/GCT sites (S = 1) + 6 GCT/GAT sites (S = 2/3) -> S = 28, N = 62
  assert.ok(Math.abs(r.S - 28) < 1e-9);
  assert.ok(Math.abs(r.N - 62) < 1e-9);
  assert.equal(r.synTrans, 0);
  assert.equal(r.synTransv, 0);
  assert.equal(r.nonTrans, 0);
  assert.ok(Math.abs(r.nonTransv - 6) < 1e-12);
  assert.equal(r.dS, 0);
  const pNv = 6 / 62;
  const expectedDN = -0.5 * Math.log(1 - pNv) - 0.25 * Math.log(1 - 2 * pNv);
  assert.ok(Math.abs(r.dN! - expectedDN) < 1e-12);
  assert.equal(r.omega, null);
});

test('LWL85: no usable sites -> null distances', () => {
  const r = lwl85(preparedFromSeq('a', 'NNN'), preparedFromSeq('b', 'NNN'));
  assert.equal(r.sites, 0);
  assert.equal(r.dN, null);
  assert.equal(r.dS, null);
  assert.equal(r.omega, null);
});

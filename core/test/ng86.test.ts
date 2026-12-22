import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ng86, jukesCantor } from '../src/methods/ng86.ts';
import { preparedFromSeq } from '../testlib/simulate.ts';

test('jukesCantor values and domain', () => {
  assert.equal(jukesCantor(0), 0);
  for (const p of [0.05, 0.1, 0.3, 0.6, 0.74]) {
    const expected = -0.75 * Math.log(1 - (4 / 3) * p);
    assert.ok(Math.abs(jukesCantor(p)! - expected) < 1e-12);
  }
  assert.equal(jukesCantor(0.75), null);
  assert.equal(jukesCantor(0.8), null);
  assert.equal(jukesCantor(-0.1), null);
});

test('NG86: identical sequences', () => {
  const seq = 'GGG'.repeat(10);
  const r = ng86(preparedFromSeq('a', seq), preparedFromSeq('b', seq));
  assert.equal(r.sites, 10);
  assert.ok(Math.abs(r.S - 10) < 1e-12); // Gly S = 1 per codon
  assert.ok(Math.abs(r.N - 20) < 1e-12);
  assert.equal(r.Sd, 0);
  assert.equal(r.Nd, 0);
  assert.equal(r.dN, 0);
  assert.equal(r.dS, 0);
  assert.equal(r.omega, null); // dS = 0
});

test('NG86: synonymous-only differences (GCT -> GCC)', () => {
  const s1 = 'GCT'.repeat(30);
  const s2 = 'GCC'.repeat(6) + 'GCT'.repeat(24);
  const r = ng86(preparedFromSeq('a', s1), preparedFromSeq('b', s2));
  assert.equal(r.sites, 30);
  assert.ok(Math.abs(r.S - 30) < 1e-9); // Ala fourfold: S = 1 per codon
  assert.ok(Math.abs(r.N - 60) < 1e-9);
  assert.ok(Math.abs(r.Sd - 6) < 1e-12);
  assert.equal(r.Nd, 0);
  const pS = 6 / 30;
  assert.ok(Math.abs(r.pS! - pS) < 1e-12);
  const expectedDS = -0.75 * Math.log(1 - (4 / 3) * pS);
  assert.ok(Math.abs(r.dS! - expectedDS) < 1e-12);
  assert.equal(r.dN, 0);
  assert.equal(r.omega, 0);
});

test('NG86: non-synonymous transversion (GCT -> GAT)', () => {
  const s1 = 'GCT'.repeat(30);
  const s2 = 'GAT'.repeat(6) + 'GCT'.repeat(24);
  const r = ng86(preparedFromSeq('a', s1), preparedFromSeq('b', s2));
  assert.equal(r.sites, 30);
  // 24 unchanged GCT/GCT sites (S = 1 each) + 6 GCT/GAT sites (S = (1 + 1/3)/2 = 2/3)
  assert.ok(Math.abs(r.S - 28) < 1e-9);
  assert.ok(Math.abs(r.N - 62) < 1e-9);
  assert.equal(r.Sd, 0);
  assert.ok(Math.abs(r.Nd - 6) < 1e-12);
  assert.equal(r.dS, 0);
  const pN = 6 / 62;
  const expectedDN = -0.75 * Math.log(1 - (4 / 3) * pN);
  assert.ok(Math.abs(r.dN! - expectedDN) < 1e-12);
  assert.equal(r.omega, null); // dS = 0
});

test('NG86: gaps, ambiguous codons and stops are excluded pairwise', () => {
  // Codons: ATG, GGG, TAA(stop), ---(gap), NNN, GCT
  const s1 = 'ATGGGGTAA---NNNGCT';
  const s2 = 'ATGGGGTAA---NNNGCT';
  const r = ng86(preparedFromSeq('a', s1), preparedFromSeq('b', s2));
  assert.equal(r.sites, 3); // ATG, GGG, GCT
  assert.equal(r.Sd, 0);
  assert.equal(r.Nd, 0);
  assert.equal(r.dN, 0);
  assert.equal(r.dS, 0);
});

test('NG86: no usable sites -> null distances', () => {
  const r = ng86(preparedFromSeq('a', 'TAA---'), preparedFromSeq('b', 'TAA---'));
  assert.equal(r.sites, 0);
  assert.equal(r.dN, null);
  assert.equal(r.dS, null);
  assert.equal(r.omega, null);
});

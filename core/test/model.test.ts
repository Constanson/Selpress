import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jacobiEigen, symmetricEigen } from '../src/methods/linalg.ts';
import {
  classifyEdge, uniformStateSpace, buildSymmetricModel, deriveRates,
  transitionMatrix,
} from '../src/model.ts';
import { mulberry32 } from '../testlib/simulate.ts';

test('classifyEdge: synonymous vs non-synonymous, transition vs transversion', () => {
  assert.equal(classifyEdge('TTT', 'TTC'), 2); // Phe->Phe, T<->C transition
  assert.equal(classifyEdge('TCT', 'TCA'), 1); // Ser->Ser, T<->A transversion
  assert.equal(classifyEdge('TTT', 'TTA'), 3); // Phe->Leu, T<->A transversion
  assert.equal(classifyEdge('ATG', 'ATA'), 4); // Met->Ile, G<->A transition
  assert.equal(classifyEdge('TTT', 'GGG'), 0); // >1 differences
  assert.equal(classifyEdge('TTT', 'TTT'), 0);
});

test('symmetricEigen matches jacobiEigen and reconstructs matrices', () => {
  for (const n of [2, 7, 25]) {
    const rng = mulberry32(900 + n);
    const A = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        const v = rng() - 0.5;
        A[i * n + j] = v;
        A[j * n + i] = v;
      }
    }
    const fast = symmetricEigen(A, n);
    const slow = jacobiEigen(A, n);
    let reconErr = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let k = 0; k < n; k++) s += fast.vectors[i * n + k] * fast.values[k] * fast.vectors[j * n + k];
        reconErr = Math.max(reconErr, Math.abs(s - A[i * n + j]));
      }
    }
    assert.ok(reconErr < 1e-10, `reconstruction error ${reconErr} for n=${n}`);
    const v1 = Array.from(fast.values).sort((a, b) => a - b);
    const v2 = Array.from(slow.values).sort((a, b) => a - b);
    for (let i = 0; i < n; i++) assert.ok(Math.abs(v1[i] - v2[i]) < 1e-9);
  }

  const ss = uniformStateSpace();
  const { A } = buildSymmetricModel(ss, 2.3, 0.5);
  const fast = symmetricEigen(A, ss.K);
  const slow = jacobiEigen(A, ss.K);
  const v1 = Array.from(fast.values).sort((a, b) => a - b);
  const v2 = Array.from(slow.values).sort((a, b) => a - b);
  for (let i = 0; i < ss.K; i++) assert.ok(Math.abs(v1[i] - v2[i]) < 1e-9);
});

test('buildSymmetricModel: symmetric, aS/aNBase semantics', () => {
  const ss = uniformStateSpace();
  const m = buildSymmetricModel(ss, 2.5, 0.4);
  const m1 = buildSymmetricModel(ss, 2.5, 1);
  for (let i = 0; i < ss.K; i++) {
    for (let j = 0; j < ss.K; j++) {
      assert.equal(m.A[i * ss.K + j], m.A[j * ss.K + i]);
    }
  }
  assert.ok(m.aS > 0);
  assert.ok(m.aNBase > 0);
  assert.equal(m.aS, m1.aS); // synonymous rate does not depend on omega
  assert.equal(m.aNBase, m1.aNBase);
});

test('transitionMatrix: stochastic, stationary, reversible, P(0)=I', () => {
  const ss = uniformStateSpace();
  const P = transitionMatrix(ss, 2.5, 0.4, 0.8);
  const K = ss.K;
  for (let i = 0; i < K; i++) {
    let rowSum = 0;
    for (let j = 0; j < K; j++) {
      const p = P[i * K + j];
      assert.ok(Number.isFinite(p));
      assert.ok(p >= -1e-12);
      rowSum += p;
    }
    assert.ok(Math.abs(rowSum - 1) < 1e-10, `row sum ${rowSum}`);
  }
  for (let j = 0; j < K; j++) {
    let col = 0;
    for (let i = 0; i < K; i++) col += ss.pi[i] * P[i * K + j];
    assert.ok(Math.abs(col - ss.pi[j]) < 1e-10);
  }
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      assert.ok(Math.abs(ss.pi[i] * P[i * K + j] - ss.pi[j] * P[j * K + i]) < 1e-10);
    }
  }
  const P0 = transitionMatrix(ss, 2.5, 0.4, 0);
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      assert.ok(Math.abs(P0[i * K + j] - (i === j ? 1 : 0)) < 1e-10);
    }
  }
});

test('deriveRates: S + N = 3 and dN/dS equals omega exactly', () => {
  const ss = uniformStateSpace();
  for (const [kappa, omega, tau] of [[2.5, 0.4, 0.7], [1, 1.5, 1.2], [5, 0.1, 1.5]]) {
    const d = deriveRates(ss, kappa, omega, tau);
    assert.ok(Math.abs(d.S + d.N - 3) < 1e-12);
    assert.ok(Math.abs(d.dN / d.dS - omega) < 1e-9);
    assert.ok(d.t > 0);
    assert.ok(d.S > 0 && d.N > 0);
  }
});

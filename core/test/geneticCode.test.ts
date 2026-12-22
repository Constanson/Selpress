import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CODONS, AA_OF_INDEX, codonToIndex, translate, isStopCodon, isTransition,
} from '../src/geneticCode.ts';
import { SYN_SITES, countPathDifferences } from '../src/codons.ts';

test('codon index roundtrip and translation', () => {
  assert.equal(CODONS.length, 64);
  assert.equal(codonToIndex('TTT'), 0);
  assert.equal(codonToIndex('GGG'), 63);
  assert.equal(CODONS[63], 'GGG');
  assert.equal(codonToIndex('XYZ'), -1);
  assert.equal(codonToIndex('TA'), -1);
  assert.equal(translate('ATG'), 'M');
  assert.equal(translate('TAA'), '*');
  assert.equal(translate('TAG'), '*');
  assert.equal(translate('TGA'), '*');
  assert.equal(translate('TGG'), 'W');
  assert.equal(translate('ATC'), 'I');
  assert.equal(translate('XYZ'), 'X');
  assert.equal(isStopCodon('TAA'), true);
  assert.equal(isStopCodon('TTA'), false);
  assert.equal(AA_OF_INDEX[codonToIndex('GGG')], 'G');
});

test('transitions vs transversions', () => {
  assert.equal(isTransition('A', 'G'), true);
  assert.equal(isTransition('G', 'A'), true);
  assert.equal(isTransition('C', 'T'), true);
  assert.equal(isTransition('T', 'C'), true);
  assert.equal(isTransition('A', 'C'), false);
  assert.equal(isTransition('T', 'G'), false);
  assert.equal(isTransition('A', 'T'), false);
  assert.equal(isTransition('C', 'G'), false);
});

test('synonymous site counts per codon (fraction rule)', () => {
  const s = (c: string): number => SYN_SITES[codonToIndex(c)];
  assert.ok(Math.abs(s('TTT') - 1 / 3) < 1e-12); // Phe: 1 of 3 changes at pos3
  assert.ok(Math.abs(s('GGG') - 1) < 1e-12); // Gly: fourfold pos3
  assert.ok(Math.abs(s('ATT') - 2 / 3) < 1e-12); // Ile: ATA/ATC syn, ATG Met not
  assert.equal(s('TGG'), 0); // Trp: no synonymous single-step change
  assert.ok(Math.abs(s('GCT') - 1) < 1e-12); // Ala fourfold
  assert.equal(s('TAA'), 0); // stop codon unused
});

test('pathway counting: single, stop-avoiding, three differences', () => {
  assert.equal(countPathDifferences('TTT', 'TTT'), null);

  const p1 = countPathDifferences('TTT', 'TTC');
  assert.ok(p1 !== null);
  assert.equal(p1.steps, 1);
  assert.equal(p1.validPaths, 1);
  assert.equal(p1.syn, 1);
  assert.equal(p1.nonsyn, 0);
  assert.equal(p1.synTrans, 1); // T<->C transition
  assert.equal(p1.synTransv, 0);

  // TGG (Trp) vs TCA (Ser): one of the two shortest pathways goes through TGA (stop).
  const p2 = countPathDifferences('TGG', 'TCA');
  assert.ok(p2 !== null);
  assert.equal(p2.steps, 2);
  assert.equal(p2.validPaths, 1);
  assert.equal(p2.syn, 1); // TCG -> TCA, Ser -> Ser, G->A transition
  assert.equal(p2.nonsyn, 1); // TGG -> TCG, Trp -> Ser, G->C transversion
  assert.equal(p2.synTrans, 1);
  assert.equal(p2.nonTransv, 1);
  assert.equal(p2.synTransv, 0);
  assert.equal(p2.nonTrans, 0);

  // TTT (Phe) vs GGG (Gly): 6 stop-free pathways, all changes are T<->G transversions.
  // Hand enumeration: syn steps per pathway = 1,1,1,0,0,0 -> mean 0.5; nonsyn mean 2.5.
  const p3 = countPathDifferences('TTT', 'GGG');
  assert.ok(p3 !== null);
  assert.equal(p3.steps, 3);
  assert.equal(p3.validPaths, 6);
  assert.ok(Math.abs(p3.syn - 0.5) < 1e-12);
  assert.ok(Math.abs(p3.nonsyn - 2.5) < 1e-12);
  assert.ok(Math.abs(p3.synTransv - 0.5) < 1e-12);
  assert.ok(Math.abs(p3.nonTransv - 2.5) < 1e-12);
  assert.equal(p3.synTrans, 0);
  assert.equal(p3.nonTrans, 0);
});

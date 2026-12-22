import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAlignment, parseFasta, parsePhylip, InputError,
} from '../src/parse.ts';
import { prepareAlignment } from '../src/analyze.ts';

test('FASTA parsing: multiline, lowercase, whitespace', () => {
  const text = '>seqA\nATG aaa\nTTT\n>seqB\natgAAATTC\n';
  const al = parseAlignment(text);
  assert.equal(al.format, 'fasta');
  assert.equal(al.records.length, 2);
  assert.equal(al.records[0].name, 'seqA');
  assert.equal(al.records[0].seq, 'ATGAAATTT');
  assert.equal(al.records[1].seq, 'ATGAAATTC');
  assert.equal(al.codons, 3);
  assert.equal(al.length, 9);
});

test('FASTA: U is converted to T', () => {
  const al = parseAlignment('>a\nAUGAAAUUU\n>b\nAUGAAAUUC\n');
  assert.equal(al.records[0].seq, 'ATGAAATTT');
});

test('PHYLIP sequential parsing', () => {
  const text = [
    ' 2 9',
    'seqA      ATGAAA',
    'TTT',
    'seqB      ATGAAA',
    'TTC',
  ].join('\n');
  const records = parsePhylip(text);
  assert.equal(records.length, 2);
  assert.equal(records[0].name, 'seqA');
  assert.equal(records[0].seq, 'ATGAAATTT');
  assert.equal(records[1].seq, 'ATGAAATTC');
  const al = parseAlignment(text, 'auto');
  assert.equal(al.format, 'phylip');
});

test('validation errors', () => {
  assert.throws(() => parseAlignment(''), InputError);
  assert.throws(() => parseAlignment('>only\nATG\n'), InputError); // <2 sequences
  assert.throws(() => parseAlignment('>a\nATG\n>a\nATG\n'), InputError); // duplicate names
  assert.throws(() => parseAlignment('>a\nATG\n>b\nATGA\n'), InputError); // length mismatch
  assert.throws(() => parseAlignment('>a\nATGA\n>b\nATGA\n'), InputError); // not multiple of 3
  assert.throws(() => parseAlignment('>a\nATG1\n>b\nATG1\n'), InputError); // illegal char
  assert.throws(() => parsePhylip('2 3\n'), InputError); // missing sequences
  assert.throws(() => parseFasta('ATG\nTTT\n'), InputError); // data before header
  assert.throws(() => parsePhylip('abc def\n'), InputError); // bad header
});

test('prepareAlignment: gaps, ambiguity and stop codons become -1', () => {
  const al = parseAlignment('>a\nATGGGGTAA---NNN\n>b\nATGGGGTAA---NNN\n');
  const prep = prepareAlignment(al);
  assert.equal(prep.length, 2);
  assert.equal(prep[0].codons.length, 5);
  assert.ok(prep[0].codons[0] >= 0); // ATG
  assert.ok(prep[0].codons[1] >= 0); // GGG
  assert.equal(prep[0].codons[2], -1); // TAA stop
  assert.equal(prep[0].codons[3], -1); // --- gap
  assert.equal(prep[0].codons[4], -1); // NNN ambiguous
});

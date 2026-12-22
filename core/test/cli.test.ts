import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCli } from '../src/cli.ts';

const demoPath = fileURLToPath(new URL('../../data/examples/demo.fa', import.meta.url));
const tmpDir = mkdtempSync(join(tmpdir(), 'selpress-cli-'));

test.after(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

test('CLI: --help and --version', () => {
  const help = runCli(['--help']);
  assert.equal(help.exitCode, 0);
  assert.match(help.stdout, /用法:/);
  assert.match(help.stdout, /--methods/);
  const version = runCli(['--version']);
  assert.equal(version.exitCode, 0);
  assert.match(version.stdout, /selpress \d+\.\d+\.\d+/);
});

test('CLI: argument and input errors -> exit 1', () => {
  const missing = runCli(['--methods', 'ng86']);
  assert.equal(missing.exitCode, 1);
  assert.match(missing.stderr, /缺少必需参数 --input/);
  assert.equal(missing.stdout, '');

  const notFound = runCli(['--input', join(tmpDir, 'nope.fa')]);
  assert.equal(notFound.exitCode, 1);
  assert.match(notFound.stderr, /无法读取输入文件/);

  const badFlag = runCli(['--input', demoPath, '--bogus']);
  assert.equal(badFlag.exitCode, 1);
  assert.match(badFlag.stderr, /未知参数/);

  const badFormat = runCli(['--input', demoPath, '--format', 'nexus']);
  assert.equal(badFormat.exitCode, 1);
  assert.match(badFormat.stderr, /--format 取值无效/);

  const badMethod = runCli(['--input', demoPath, '--methods', 'ng86,m0']);
  assert.equal(badMethod.exitCode, 1);
  assert.match(badMethod.stderr, /未知方法 "m0"/);

  const badArgs = runCli(['--input']);
  assert.equal(badArgs.exitCode, 1);
  assert.match(badArgs.stderr, /缺少取值/);
});

test('CLI: JSON to stdout by default', () => {
  const out = runCli(['--input', demoPath, '--methods', 'ng86']);
  assert.equal(out.exitCode, 0);
  assert.equal(out.stderr, '');
  const parsed = JSON.parse(out.stdout) as {
    tool: string; input: { sequences: number; codons: number; file: string }; results: unknown[];
  };
  assert.equal(parsed.tool, 'selpress');
  assert.equal(parsed.input.sequences, 4);
  assert.equal(parsed.input.codons, 160);
  assert.equal(parsed.input.file, demoPath);
  assert.equal(parsed.results.length, 6);
});

test('CLI: --table prints a readable table', () => {
  const out = runCli(['--input', demoPath, '--methods', 'ng86,yn00', '--table']);
  assert.equal(out.exitCode, 0);
  assert.equal(out.stderr, '');
  const lines = out.stdout.trimEnd().split('\n');
  assert.match(lines[0], /pair\s+method\s+dN\s+dS\s+dN\/dS\s+kappa\s+lnL\s+sites/);
  assert.equal(lines.length, 1 + 6 * 2);
  assert.ok(lines.some((l) => l.includes('TaxonA-TaxonB') && l.includes('ng86')));
  assert.ok(lines.some((l) => l.includes('TaxonA-TaxonB') && l.includes('yn00')));
});

test('CLI: --out writes JSON and suppresses stdout', () => {
  const outPath = join(tmpDir, 'result.json');
  const out = runCli(['--input', demoPath, '--methods', 'lwl85', '--out', outPath]);
  assert.equal(out.exitCode, 0);
  assert.equal(out.stdout, '');
  assert.match(out.stderr, /已写入结果 JSON/);
  assert.ok(existsSync(outPath));
  const parsed = JSON.parse(readFileSync(outPath, 'utf8')) as {
    results: { method: string }[];
  };
  assert.equal(parsed.results.length, 6);
  assert.ok(parsed.results.every((r) => r.method === 'lwl85'));
});

test('CLI: --out and --table together', () => {
  const outPath = join(tmpDir, 'both.json');
  const out = runCli(['--input', demoPath, '--methods', 'ng86', '--out', outPath, '--table']);
  assert.equal(out.exitCode, 0);
  assert.match(out.stdout, /pair\s+method/);
  assert.ok(existsSync(outPath));
});

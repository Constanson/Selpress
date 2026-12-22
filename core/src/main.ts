/**
 * Entry point for both `node src/main.ts ...` and the Single Executable
 * Application (SEA) build. Dispatches to the CLI (`run`) or the local web
 * server (default / `serve`).
 */

import { isSea } from 'node:sea';
import { runCli, CLI_HELP } from './cli.ts';
import { runServerCli, SERVER_HELP } from './server.ts';
import { VERSION } from './analyze.ts';

function userArgs(): string[] {
  if (isSea()) {
    const a = process.argv.slice(1);
    if (a.length > 0 && a[0].toLowerCase() === process.execPath.toLowerCase()) a.shift();
    return a;
  }
  return process.argv.slice(2);
}

async function main(): Promise<void> {
  const args = userArgs();
  const cmd = args[0];
  if (cmd === undefined) {
    await runServerCli([]);
    return;
  }
  if (cmd === 'run') {
    const out = runCli(args.slice(1));
    if (out.stdout) process.stdout.write(out.stdout);
    if (out.stderr) process.stderr.write(out.stderr);
    process.exitCode = out.exitCode;
    return;
  }
  if (cmd === 'serve') {
    await runServerCli(args.slice(1));
    return;
  }
  if (cmd === '--help' || cmd === '-h' || cmd === 'help') {
    console.log(CLI_HELP + '\n\n' + SERVER_HELP);
    return;
  }
  if (cmd === '--version') {
    console.log(`selpress ${VERSION}`);
    return;
  }
  console.error(`错误: 未知命令 "${cmd}"（使用 --help 查看用法）`);
  process.exitCode = 1;
}

void main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});

/**
 * Command-line interface:
 *   selpress run --input seq.fa [--methods ng86,lwl85,yn00] [--out result.json] [--table]
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { analyzeText, formatTable, VERSION } from './analyze.ts';
import { InputError } from './parse.ts';

export interface CliOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface RunArgs {
  input: string;
  methods?: string;
  out?: string;
  table: boolean;
  format: 'auto' | 'fasta' | 'phylip';
  help: boolean;
  version: boolean;
}

export const CLI_HELP = [
  'selpress - 成对选择压力分析 (dN/dS)',
  '',
  '用法:',
  '  selpress run --input <文件> [选项]',
  '  selpress serve [--port <端口>] [--no-open]',
  '',
  'run 选项:',
  '  --input, -i <文件>      必需。FASTA 或 PHYLIP(sequential) 密码子比对文件',
  '  --methods, -m <列表>    逗号分隔: ng86,lwl85,yn00（默认全部）',
  '  --out, -o <文件>        输出 JSON 结果到文件',
  '  --table                 在终端打印可读表格',
  '  --format <类型>         auto (默认) | fasta | phylip',
  '  --version               显示版本',
  '  --help, -h              显示本帮助',
  '',
  '若既没有 --out 也没有 --table，结果 JSON 输出到标准输出。',
].join('\n');

function parseArgs(argv: string[]): RunArgs {
  const args: RunArgs = {
    input: '',
    table: false,
    format: 'auto',
    help: false,
    version: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = (): string => {
      if (i + 1 >= argv.length) throw new InputError(`参数 ${a} 缺少取值`);
      i++;
      return argv[i];
    };
    if (a === '--input' || a === '-i') args.input = next();
    else if (a === '--methods' || a === '-m') args.methods = next();
    else if (a === '--out' || a === '-o') args.out = next();
    else if (a === '--table') args.table = true;
    else if (a === '--format') {
      const v = next();
      if (v !== 'auto' && v !== 'fasta' && v !== 'phylip') {
        throw new InputError(`--format 取值无效："${v}"（应为 auto、fasta 或 phylip）`);
      }
      args.format = v;
    } else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--version') args.version = true;
    else throw new InputError(`未知参数："${a}"（使用 --help 查看用法）`);
  }
  return args;
}

/** Execute `run` with the arguments following the command name. */
export function runCli(argv: string[]): CliOutput {
  try {
    const args = parseArgs(argv);
    if (args.help) return { exitCode: 0, stdout: CLI_HELP + '\n', stderr: '' };
    if (args.version) return { exitCode: 0, stdout: `selpress ${VERSION}\n`, stderr: '' };
    if (!args.input) throw new InputError('缺少必需参数 --input <文件>（使用 --help 查看用法）');

    let text: string;
    try {
      text = readFileSync(args.input, 'utf8');
    } catch {
      throw new InputError(`无法读取输入文件：${args.input}`);
    }
    const result = analyzeText(text, args.methods, {
      format: args.format,
      file: args.input,
    });

    let stdout = '';
    let stderr = '';
    if (args.out) {
      writeFileSync(args.out, JSON.stringify(result, null, 2) + '\n', 'utf8');
      stderr += `已写入结果 JSON: ${args.out}\n`;
    }
    if (args.table) {
      stdout += formatTable(result) + '\n';
    } else if (!args.out) {
      stdout += JSON.stringify(result, null, 2) + '\n';
    }
    return { exitCode: 0, stdout, stderr };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, stdout: '', stderr: `错误: ${msg}\n` };
  }
}

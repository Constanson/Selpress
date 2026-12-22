export interface SequenceRecord {
  name: string;
  seq: string;
}

export type AlignmentFormat = 'fasta' | 'phylip';

export interface Alignment {
  format: AlignmentFormat;
  records: SequenceRecord[];
  length: number;
  codons: number;
}

/** Error thrown for invalid user input (bad format, bad alignment, etc.). */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

function cleanSequenceText(body: string): string {
  return body.replace(/\s+/g, '').toUpperCase();
}

/**
 * Parse FASTA. Sequence body characters are uppercased and whitespace is
 * stripped; characters other than A/C/G/T or IUPAC ambiguity letters and '-'
 * are rejected.
 */
export function parseFasta(text: string): SequenceRecord[] {
  const lines = text.replace(/\r/g, '').split('\n');
  const records: SequenceRecord[] = [];
  let name: string | null = null;
  let chunks: string[] = [];
  const flush = (): void => {
    if (name === null) return;
    records.push({ name, seq: cleanSequenceText(chunks.join('')) });
    chunks = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('>')) {
      flush();
      name = line.slice(1).trim() || `seq${records.length + 1}`;
    } else if (line.length > 0) {
      if (name === null) {
        throw new InputError('FASTA 格式错误：序列数据出现在第一条 ">" 标题之前');
      }
      chunks.push(line);
    }
  }
  flush();
  return records;
}

/**
 * Parse PHYLIP sequential format: first non-empty line holds "<nseq> <nsite>",
 * then for each sequence a name token followed by nsite sequence characters
 * (may span multiple lines; whitespace and digits are ignored).
 */
export function parsePhylip(text: string): SequenceRecord[] {
  const lines = text.replace(/\r/g, '').split('\n')
    .map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length === 0) throw new InputError('PHYLIP 格式错误：文件为空');
  const header = lines[0].split(/\s+/);
  if (header.length < 2 || !/^\d+$/.test(header[0]) || !/^\d+$/.test(header[1])) {
    throw new InputError('PHYLIP 格式错误：第一行应为 "<序列数> <位点数>"');
  }
  const nseq = Number(header[0]);
  const nsite = Number(header[1]);
  if (nseq < 1) throw new InputError('PHYLIP 格式错误：序列数必须 >= 1');

  // Rebuild a token stream with line information so names stay line-based:
  // sequential PHYLIP: name is the first whitespace-delimited token of the
  // line starting a sequence; the remainder of the line (and following lines)
  // supplies sequence characters until nsite characters are collected.
  const records: SequenceRecord[] = [];
  let li = 1;
  for (let s = 0; s < nseq; s++) {
    while (li < lines.length && lines[li].length === 0) li++;
    if (li >= lines.length) {
      throw new InputError(`PHYLIP 格式错误：期望 ${nseq} 条序列，实际只有 ${records.length} 条`);
    }
    const parts = lines[li].split(/\s+/);
    const name = parts[0] || `seq${s + 1}`;
    let seq = cleanSequenceText(parts.slice(1).join(''));
    li++;
    while (seq.length < nsite) {
      if (li >= lines.length) {
        throw new InputError(`PHYLIP 格式错误：序列 "${name}" 的长度不足 ${nsite}`);
      }
      seq += cleanSequenceText(lines[li]);
      li++;
    }
    if (seq.length > nsite) {
      throw new InputError(`PHYLIP 格式错误：序列 "${name}" 长度超过 ${nsite}`);
    }
    records.push({ name, seq });
  }
  return records;
}

const VALID_SEQ_CHARS = /^[ACGTURYSWKMBDHVN-]+$/;

function validateRecords(records: SequenceRecord[], format: AlignmentFormat): Alignment {
  if (records.length < 2) {
    throw new InputError('至少需要 2 条序列才能进行成对比较');
  }
  const names = new Set<string>();
  for (const r of records) {
    if (r.name === '') throw new InputError('存在空名称的序列');
    if (names.has(r.name)) throw new InputError(`序列名称重复："${r.name}"`);
    names.add(r.name);
    if (r.seq.length === 0) throw new InputError(`序列 "${r.name}" 为空`);
    if (!VALID_SEQ_CHARS.test(r.seq)) {
      const bad = r.seq.match(/[^ACGTURYSWKMBDHVN-]/);
      throw new InputError(
        `序列 "${r.name}" 含有非法字符${bad ? ` "${bad[0]}"` : ''}（仅允许 A/C/G/T、IUPAC 简并碱基与 "-"）`,
      );
    }
  }
  const len = records[0].seq.length;
  for (const r of records) {
    if (r.seq.length !== len) {
      throw new InputError(
        `序列长度不一致：序列 "${records[0].name}" 为 ${len} 个字符，而 "${r.name}" 为 ${r.seq.length} 个字符；成对方法要求密码子比对的等长序列`,
      );
    }
  }
  if (len % 3 !== 0) {
    throw new InputError(`序列总长度 ${len} 不是 3 的倍数，无法按密码子划分；请提供密码子对齐的序列`);
  }
  return { format, records, length: len, codons: len / 3 };
}

/** Parse text as FASTA ('>' first) or PHYLIP sequential (otherwise) and validate. */
export function parseAlignment(text: string, format: 'auto' | AlignmentFormat = 'auto'): Alignment {
  if (text.trim().length === 0) throw new InputError('输入为空');
  let fmt: AlignmentFormat;
  if (format === 'auto') {
    fmt = text.trimStart().startsWith('>') ? 'fasta' : 'phylip';
  } else {
    fmt = format;
  }
  const records = fmt === 'fasta' ? parseFasta(text) : parsePhylip(text);
  for (const r of records) r.seq = r.seq.replace(/U/g, 'T');
  return validateRecords(records, fmt);
}

export interface Block {
  /** `resource`, `module`, `data`, ... */
  kind: string;
  labels: string[];
  body: string;
}

/**
 * Top-level blocks of a Terraform file. This is not a full HCL parser: it only needs to
 * find where blocks start and end, so it skips over strings, comments and heredocs.
 */
export function parseBlocks(source: string): Block[] {
  // A copy without comments, with string and heredoc text blanked, so braces can be counted.
  const code: string[] = [];
  const plain: string[] = [];
  const skip = /\/\*[\s\S]*?(?:\*\/|$)|(?:#|\/\/)[^\n]*|<<-?(\w+)[^\n]*\n[\s\S]*?^\s*\1\b|"(?:\$\{(?:[^{}"]|"[^"]*"|\{[^{}]*\})*\}|\\.|[^"\\\n])*"/gm;
  let last = 0;
  for (const m of source.matchAll(skip)) {
    const before = source.slice(last, m.index);
    code.push(before);
    plain.push(before);
    const comment = /^(#|\/)/.test(m[0]);
    const blank = m[0].replace(/[^\n]/g, " ");
    code.push(comment ? blank : m[0]);
    plain.push(blank);
    last = m.index + m[0].length;
  }
  code.push(source.slice(last));
  plain.push(source.slice(last));
  const text = code.join("");
  const braces = plain.join("");

  const blocks: Block[] = [];
  const head = /^[ \t]*(\w+)((?:[ \t]+(?:"[^"]*"|[\w-]+))*)[ \t]*\{/gm;
  for (let m = head.exec(text); m; m = head.exec(text)) {
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < braces.length && depth; i++) depth += braces[i] === "{" ? 1 : braces[i] === "}" ? -1 : 0;
    blocks.push({ kind: m[1], labels: [...m[2].matchAll(/"([^"]*)"|([\w-]+)/g)].map((l) => l[1] ?? l[2]), body: text.slice(m.index + m[0].length, i - 1) });
    // Nested blocks belong to this one.
    head.lastIndex = i;
  }
  return blocks;
}

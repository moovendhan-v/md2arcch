export interface DiffLine {
  type: "same" | "add" | "remove";
  text: string;
}

const MAX_CELLS = 4_000_000;

/** Line diff by longest common subsequence. */
export function diffLines(before: string, after: string): DiffLine[] {
  const split = (s: string) => (s ? s.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n") : []);
  const a = split(before);
  const b = split(after);
  const line = (type: DiffLine["type"]) => (text: string) => ({ type, text });
  // Too big to compare cheaply: show it as replaced.
  if (a.length * b.length > MAX_CELLS) return [...a.map(line("remove")), ...b.map(line("add"))];

  const lcs = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (i < a.length && (j === b.length || lcs[i + 1][j] >= lcs[i][j + 1])) out.push({ type: "remove", text: a[i++] });
    else out.push({ type: "add", text: b[j++] });
  }
  return out;
}

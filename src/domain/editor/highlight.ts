import { stripComment } from "@/domain/dsl/parse";

export type TokenType = "plain" | "keyword" | "string" | "arrow" | "attr" | "value" | "comment" | "punct" | "label" | "step" | "heading" | "bold";
export interface Token {
  type: TokenType;
  text: string;
}

const PART = /("[^"]*"?)|(<->|-->|->)|([[\]{}])|([\w.-]*?(?=<->|-->|->)|#[0-9a-fA-F]{3,8}|[\w.-]+)|(:)|(\s+|.)/g;

/** Colour classes for one line. The token texts always add up to the line itself. */
export function highlightLine(line: string): Token[] {
  const code = stripComment(line);
  const tokens: Token[] = [];
  const push = (type: TokenType, text: string) => void (text && tokens.push({ type, text }));
  let attrs = false;
  let value = false;
  let seenArrow = false;
  let first = true;

  // The number of a connection.
  const step = /^\s*\d{1,3}[a-z]?[.)](?=\s)/i.exec(code)?.[0] ?? "";
  push("step", step);
  for (const m of code.slice(step.length).matchAll(PART)) {
    const [text, str, arrow, bracket, word, colon] = m;
    if (!text) continue;
    if (str) push("string", str);
    else if (arrow) {
      seenArrow = true;
      push("arrow", arrow);
    } else if (bracket) {
      attrs = bracket === "[";
      value = false;
      push("punct", bracket);
    } else if (colon) {
      push("punct", colon);
      if (seenArrow && !attrs) {
        push("label", code.slice(step.length + m.index + 1));
        break;
      }
      value = attrs;
    } else if (word) {
      const keyword = first && /^(diagram|title|direction|group|entity)$/.test(word) && /^\s+[^\s<-]/.test(code.slice(step.length + m.index + word.length));
      push(keyword ? "keyword" : attrs ? (value ? "value" : "attr") : "plain", word);
    } else {
      if (text === ",") value = false;
      push("plain", text);
    }
    if (text.trim()) first = false;
  }
  push("comment", line.slice(code.length));
  return tokens;
}

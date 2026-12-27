export type Piece = { text: string; bold?: boolean; italic?: boolean; code?: boolean; strike?: boolean; href?: string };
export type Block =
  | { kind: "paragraph"; pieces: Piece[] }
  | { kind: "heading"; level: number; pieces: Piece[] }
  | { kind: "item"; marker: string; depth: number; digits?: number; pieces: Piece[] }
  | { kind: "quote"; pieces: Piece[] }
  | { kind: "code"; text: string }
  | { kind: "table"; rows: Piece[][][] }
  | { kind: "rule" };

const INLINE =
  /(`+)([\s\S]+?)\1|!?\[((?:[^[\]\n]|\[[^[\]\n]*\])+)\]\(<?((?:[^()\s<>]|\([^()\s<>]*\))+)>?(?:\s+"[^"]*")?\)|<(https?:\/\/[^>\s]+)>|(\*\*|__)(?=\S)([\s\S]*?\S)\6(?!\*)|~~(?=\S)([\s\S]*?\S)~~|\*(?=[^\s*])([^*]*[^\s*])\*|(?<![A-Za-z0-9_])_(?=[^\s_])([^_]*[^\s_])_(?![A-Za-z0-9_])|\\([!-/:-@[-`{-~])|(?<![A-Za-z0-9])(https?:\/\/(?:[^\s<>"`|()]|\([^\s<>"`|()]*\))*(?:[^\s<>"`|.,;:!?'*_~()\]]|\([^\s<>"`|()]*\)))/;

// A bare address is shown short: its site and the start of what comes after.
function brief(url: string): string {
  const text = url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
  return text.length > 36 ? `${text.slice(0, 35)}…` : text;
}

export function inline(source: string, style: Omit<Piece, "text"> = {}): Piece[] {
  const out: Piece[] = [];
  const add = (text: string, extra: Omit<Piece, "text"> = {}) => {
    if (text) out.push({ text, ...style, ...extra });
  };
  let rest = source;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      add(rest);
      break;
    }
    add(rest.slice(0, match.index));
    if (match[2] !== undefined) add(match[2].trim(), { code: true });
    else if (match[3] !== undefined) out.push(...inline(match[3], { ...style, href: match[4] }));
    else if (match[5] !== undefined) add(brief(match[5]), { href: match[5] });
    else if (match[7] !== undefined) out.push(...inline(match[7], { ...style, bold: true }));
    else if (match[8] !== undefined) out.push(...inline(match[8], { ...style, strike: true }));
    else if (match[9] !== undefined) out.push(...inline(match[9], { ...style, italic: true }));
    else if (match[10] !== undefined) out.push(...inline(match[10], { ...style, italic: true }));
    else if (match[11] !== undefined) add(match[11]);
    else if (match[12] !== undefined) add(style.href ? match[12] : brief(match[12]), { href: style.href ?? match[12] });
    rest = rest.slice(match.index + match[0].length);
  }
  return out;
}

export function plain(pieces: Piece[]): string | null {
  return pieces.every((piece) => !piece.bold && !piece.italic && !piece.code && !piece.strike && !piece.href)
    ? pieces.map((piece) => piece.text).join("")
    : null;
}

export function words(pieces: Piece[]): Piece[][] {
  const out: Piece[][] = [];
  let word: Piece[] = [];
  for (const piece of pieces) {
    if (piece.code && piece.text.length <= 28) {
      word.push(piece);
      continue;
    }
    for (const part of piece.text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        if (word.length) out.push(word);
        word = [];
      } else word.push({ ...piece, text: part });
    }
  }
  if (word.length) out.push(word);
  return out;
}

export const ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/;
const FENCE = /^(\s*)(```+|~~~+)/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;

const DASHES = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const cells = (line: string): string[] => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));

export function blocks(source: string): Block[] {
  const out: Block[] = [];
  let text: string[] = [];
  let quote: string[] = [];
  const flush = () => {
    if (text.length) out.push({ kind: "paragraph", pieces: inline(text.join(" ")) });
    if (quote.length) out.push({ kind: "quote", pieces: inline(quote.join(" ")) });
    text = [];
    quote = [];
  };
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      while (++index < lines.length && !lines[index].trim().startsWith(fence[2])) body.push(lines[index].replace(new RegExp(`^\\s{0,${fence[1].length}}`), ""));
      out.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    if (line.includes("|") && lines[index + 1]?.includes("|") && DASHES.test(lines[index + 1])) {
      flush();
      const rows = [cells(line)];
      index += 1;
      while (lines[index + 1]?.includes("|")) rows.push(cells(lines[++index]));
      out.push({ kind: "table", rows: rows.map((row) => rows[0].map((_, at) => inline(row[at] ?? ""))) });
      continue;
    }
    if (RULE.test(line)) {
      flush();
      out.push({ kind: "rule" });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      out.push({ kind: "heading", level: heading[1].length, pieces: inline(heading[2].trimEnd().replace(/(^|\s)#+$/, "").trimEnd()) });
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      flush();
      const depth = Math.min(3, Math.floor(item[1].replace(/\t/g, "  ").length / 2));
      const marker = /^\d/.test(item[2]) ? item[2].replace(")", ".") : "•";
      let body = item[3];
      while (index + 1 < lines.length && /^\s+\S/.test(lines[index + 1]) && !ITEM.test(lines[index + 1]) && !FENCE.test(lines[index + 1])) {
        body += ` ${lines[++index].trim()}`;
      }
      out.push({ kind: "item", marker, depth, pieces: inline(body) });
      continue;
    }
    const quoted = /^\s{0,3}>\s?(.*)$/.exec(line);
    if (quoted) {
      if (text.length || !quoted[1].trim()) flush();
      if (!quoted[1].trim()) continue;
      quote.push(quoted[1]);
      continue;
    }
    if (quote.length) flush();
    text.push(line.trim().replace(/\\$/, ""));
    if (/( {2}|\\)$/.test(line)) flush();
  }
  flush();
  return level(out);
}

// Every row of a numbered list gets the room its longest number needs, so the texts line up.
export function level(all: Block[]): Block[] {
  let longest: number[] = [];
  let rows: Extract<Block, { kind: "item" }>[] = [];
  const settle = () => {
    for (const row of rows) if (row.marker !== "•") row.digits = longest[row.depth];
    longest = [];
    rows = [];
  };
  for (const block of all) {
    if (block.kind !== "item") {
      settle();
      continue;
    }
    rows.push(block);
    if (block.marker !== "•") longest[block.depth] = Math.max(longest[block.depth] ?? 0, block.marker.length - 1);
  }
  settle();
  return all;
}

export type Line = { text: string; caret: number; anchor: number; accent?: boolean };
export type Key = { key: string; keyChar: string | null; held: boolean; modifiers: { shift: boolean; control: boolean; alt: boolean; platform: boolean } };
export type Does = "send" | "paste" | "copy" | "cut" | "undo" | "redo" | null;

export const empty: Line = { text: "", caret: 0, anchor: 0 };
export const ending = (text: string): Line => ({ text, caret: text.length, anchor: text.length });

const clamp = (at: number, text: string) => Math.max(0, Math.min(text.length, at));
export const span = (line: Line): [number, number] => [Math.min(line.caret, line.anchor), Math.max(line.caret, line.anchor)];
export const picked = (line: Line): string => line.text.slice(...span(line));

// Where the cursor is after a change only the text of which is known: behind what's new.
export function grown(old: string, text: string): Line {
  const short = Math.min(old.length, text.length);
  let front = 0;
  while (front < short && old[front] === text[front]) front += 1;
  let same = 0;
  while (same < short - front && old[old.length - 1 - same] === text[text.length - 1 - same]) same += 1;
  const caret = text.length - same;
  return { text, caret, anchor: caret };
}

export function insert(line: Line, added: string): Line {
  const [from, to] = span(line);
  const caret = from + added.length;
  return { text: line.text.slice(0, from) + added + line.text.slice(to), caret, anchor: caret };
}

// What the eye sees as one: a flag, a family, a letter with its accent.
const ONE = /(?:\p{RI}\p{RI}|\p{Emoji}(?:\p{EMod}|\ufe0f\u20e3?)?(?:\u200d\p{Emoji}(?:\p{EMod}|\ufe0f)?)*|[\s\S])[\u0300-\u036f]*/gu;
const NEAR = 40;

function before(text: string, at: number): number {
  let from = Math.max(0, at - NEAR);
  if (/[\udc00-\udfff]/.test(text[from] ?? "")) from += 1;
  const last = text.slice(from, at).match(ONE)?.at(-1) ?? "";
  return clamp(at - Math.max(1, last.length), text);
}

function after(text: string, at: number): number {
  return clamp(at + Math.max(1, text.slice(at, at + NEAR).match(ONE)?.[0].length ?? 1), text);
}

function wordBefore(text: string, at: number): number {
  while (at > 0 && /\s/.test(text[at - 1])) at -= 1;
  while (at > 0 && !/\s/.test(text[at - 1])) at -= 1;
  return at;
}

function wordAfter(text: string, at: number): number {
  while (at < text.length && /\s/.test(text[at])) at += 1;
  while (at < text.length && !/\s/.test(text[at])) at += 1;
  return at;
}

const lineStart = (text: string, at: number) => text.lastIndexOf("\n", at - 1) + 1;

function lineEnd(text: string, at: number): number {
  const next = text.indexOf("\n", at);
  return next < 0 ? text.length : next;
}

// One row up or down, as far into it as it goes. From the first row it goes to the very start, from the last to the very end.
function rowAway(text: string, at: number, by: -1 | 1): number {
  const start = lineStart(text, at);
  const next = by < 0 ? start - 1 : lineEnd(text, at) + 1;
  if (next < 0) return 0;
  if (next > text.length) return text.length;
  const from = lineStart(text, next);
  const to = Math.min(from + at - start, lineEnd(text, from));
  return /[\udc00-\udfff]/.test(text[to] ?? "") ? to - 1 : to;
}

function moved(line: Line, to: number, keep: boolean): Line {
  return { text: line.text, caret: to, anchor: keep ? line.anchor : to };
}

function erase(line: Line, to: number): Line {
  return insert(line.caret === line.anchor ? { ...line, anchor: to } : line, "");
}

// Accents typed first and the letter after, as with Option E and then E. On a keyboard where ^ and ~ are typed with Shift they are only themselves.
const ACCENTS: { [mark: string]: string } = { "´": "\u0301", "¨": "\u0308", "ˆ": "\u0302", "˜": "\u0303", "`": "\u0300", "^": "\u0302", "~": "\u0303" };
function accentIn({ keyChar, modifiers }: Key): string {
  const mark = keyChar?.[0] ?? "";
  if (!ACCENTS[mark] || !/^.\u00a0?$/.test(keyChar as string)) return "";
  return /[´¨ˆ˜]/.test(mark) || (keyChar as string).length > 1 || (mark !== "`" && !modifiers.shift) ? mark : "";
}

function accented(line: Line, letter: string): Line | null {
  const both = (letter + ACCENTS[line.text[line.caret - 1]]).normalize("NFC");
  return both.length === 1 ? insert({ ...line, anchor: line.caret - 1 }, both) : null;
}

// The keys that move and delete everywhere on a Mac.
const CONTROL: { [key: string]: string } = { a: "home", e: "end", d: "delete", h: "backspace", f: "right", b: "left", n: "down", p: "up" };

export function press(line: Line, event: Key): { line: Line; does: Does } | null {
  const { key, keyChar } = event;
  const { shift, control, alt, platform } = event.modifiers;
  const { text, caret } = line;
  const [from, to] = span(line);
  const only = (next: Line) => ({ line: next, does: null });
  if (control && !platform && !alt) {
    if (key === "k") return only(erase(line, lineEnd(text, caret)));
    return CONTROL[key] ? press(line, { ...event, key: CONTROL[key], modifiers: { ...event.modifiers, control: false } }) : null;
  }
  if (key === "backspace") return only(erase(line, platform ? lineStart(text, caret) : alt ? wordBefore(text, caret) : before(text, caret)));
  if (key === "delete") return only(erase(line, platform ? lineEnd(text, caret) : alt ? wordAfter(text, caret) : after(text, caret)));
  if (key === "left") {
    if (!shift && from !== to && !platform && !alt) return only(moved(line, from, false));
    return only(moved(line, platform ? lineStart(text, caret) : alt ? wordBefore(text, caret) : before(text, caret), shift));
  }
  if (key === "right") {
    if (!shift && from !== to && !platform && !alt) return only(moved(line, to, false));
    return only(moved(line, platform ? lineEnd(text, caret) : alt ? wordAfter(text, caret) : after(text, caret), shift));
  }
  if (key === "up") return only(moved(line, platform ? 0 : rowAway(text, caret, -1), shift));
  if (key === "down") return only(moved(line, platform ? text.length : rowAway(text, caret, 1), shift));
  if (key === "home") return only(moved(line, platform ? 0 : lineStart(text, caret), shift));
  if (key === "end") return only(moved(line, platform ? text.length : lineEnd(text, caret), shift));
  if (key === "enter") {
    if (event.held) return null;
    return shift || alt ? only(insert(line, "\n")) : { line, does: "send" };
  }
  if (platform && !control && !alt) {
    if (key === "a") return only({ text, caret: text.length, anchor: 0 });
    if (key === "z") return { line, does: shift ? "redo" : "undo" };
    if (key === "v") return { line, does: "paste" };
    if (key === "c" && from !== to) return { line, does: "copy" };
    if (key === "x" && from !== to) return { line, does: "cut" };
    return null;
  }
  if (platform || control || !keyChar || /[\u0000-\u001f\u007f\uf700-\uf8ff]/.test(keyChar)) return null;
  const mark = accentIn(event);
  if (mark) return only({ ...insert(line, mark), accent: true });
  if (line.accent && from === to && caret) {
    if (keyChar === " ") return only({ ...line, accent: false });
    const letter = /^\p{L}$/u.test(keyChar) ? accented(line, keyChar) : null;
    if (letter) return only(letter);
  }
  return only(insert(line, keyChar));
}

export type Mark = { from: number; to: number; id: string };

// Where the text says @name for a tab that was added that way.
export function named(text: string, tabs: { id: string; name?: string }[]): Mark[] {
  const out: Mark[] = [];
  const names = tabs.filter((tab) => tab.name).sort((a, b) => (b.name as string).length - (a.name as string).length);
  if (!names.length) return out;
  for (let at = text.indexOf("@"); at >= 0; at = text.indexOf("@", at + 1)) {
    const tab = names.find((one) => text.startsWith(one.name as string, at + 1));
    if (tab) out.push({ from: at, to: at + 1 + (tab.name as string).length, id: tab.id });
  }
  return out;
}

export type Piece = { text: string; picked: boolean; caret: boolean; mark?: boolean };

export function rows(line: Line, marks: Mark[] = []): Piece[][] {
  const [from, to] = span(line);
  const plain = from === to && marks.length === 0;
  const out: Piece[][] = [];
  let at = 0;
  for (const row of line.text.split("\n")) {
    const end = at + row.length;
    if (plain && (line.caret < at || line.caret > end)) {
      out.push(row ? [{ text: row, picked: false, caret: false }] : []);
      at = end + 1;
      continue;
    }
    const pieces: Piece[] = [];
    let placed = false;
    const words = row.match(/\s*\S+\s?|\s+/g);
    if (plain) {
      if (words) {
        for (let i = 0; i < words.length; i++) {
          const word = words[i];
          const start = at;
          const stop = at + word.length;
          if (!placed && line.caret >= start && line.caret < stop) {
            if (line.caret === start) {
              pieces.push({ text: "", picked: false, caret: true }, { text: word, picked: false, caret: false });
            } else {
              const split = line.caret - start;
              pieces.push({ text: word.slice(0, split), picked: false, caret: false }, { text: "", picked: false, caret: true }, { text: word.slice(split), picked: false, caret: false });
            }
            placed = true;
          } else {
            pieces.push({ text: word, picked: false, caret: false });
          }
          at = stop;
        }
      }
      if (!placed && line.caret === end) pieces.push({ text: "", picked: false, caret: true });
      out.push(pieces);
      at = end + 1;
      continue;
    }
    for (const word of words ?? []) {
      let start = at;
      const stop = at + word.length;
      const cuts = [from, to, ...marks.flatMap((mark) => [mark.from, mark.to])].filter((cut) => cut > start && cut < stop).sort((a, b) => a - b);
      for (const cut of [...new Set(cuts), stop]) {
        if (!placed && line.caret === start) {
          pieces.push({ text: "", picked: false, caret: true });
          placed = true;
        }
        pieces.push({ text: line.text.slice(start, cut), picked: start >= from && cut <= to && from !== to, caret: false, mark: marks.some((mark) => start >= mark.from && cut <= mark.to) });
        start = cut;
      }
      at = stop;
    }
    if (!placed && line.caret === end) pieces.push({ text: "", picked: false, caret: true });
    out.push(pieces);
    at = end + 1;
  }
  return out;
}

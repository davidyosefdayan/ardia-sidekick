import { blocks, plain, words } from "./markdown";
import type { Block, Piece } from "./markdown";

// The smallest things of a message that can be selected, in the order they are drawn, with what goes before each when copied.
export type Unit = { text: string; before: string };

// These scripts have no spaces to split at, so such a line is selected as a whole.
export const SPACELESS = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/;
export function parts(pieces: Piece[]): Piece[][] {
  const text = plain(pieces);
  return text !== null && SPACELESS.test(text) ? [pieces] : words(pieces);
}

// A shortened address is copied whole.
const written = (piece: Piece): string => (piece.href && piece.text.endsWith("…") ? piece.href : piece.text);
const line = (pieces: Piece[], first: string): Unit[] => parts(pieces).map((part, at) => ({ text: part.map(written).join(""), before: at ? " " : first }));

function unitsOf(block: Block, gap: string): Unit[] {
  if (block.kind === "rule") return [];
  if (block.kind === "code") return [{ text: block.text, before: gap }];
  if (block.kind === "table") return block.rows.flatMap((row, at) => row.flatMap((cell, index) => line(cell, index ? "\t" : at ? "\n" : gap)));
  if (block.kind === "item") return line(block.pieces, `${gap}${"  ".repeat(block.depth)}${block.marker} `);
  return line(block.pieces, gap);
}

export const count = (block: Block): number => unitsOf(block, "").length;

export function answerUnits(source: string): Unit[] {
  const all = blocks(source);
  return all.flatMap((block, at) => unitsOf(block, block.kind === "item" && all[at - 1]?.kind === "item" ? "\n" : "\n\n"));
}

export const rowPieces = (row: string): Piece[] => [{ text: row }];
// A pasted log of thousands of lines is one thing to select. Word by word it would be more than Ardia can draw.
export const HUGE = 20_000;
export const messageUnits = (text: string): Unit[] => (text.length > HUGE ? [{ text, before: "\n" }] : text.split("\n").flatMap((row) => line(rowPieces(row), "\n")));

export const joined = (units: Unit[]): string => units.map((unit, at) => (at ? unit.before : "") + unit.text).join("");

// The paragraph, list row or table cell around one unit.
export function around(units: Unit[], at: number): [from: number, to: number] {
  if (!units.length) return [0, 0];
  let from = Math.max(0, Math.min(at, units.length - 1));
  let to = from;
  while (from > 0 && units[from].before === " ") from -= 1;
  while (units[to + 1]?.before === " ") to += 1;
  return [from, to];
}

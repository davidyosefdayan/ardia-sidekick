import { state } from "./chat";
import type { Rgb } from "./look";

// What Ardia's start page does in a tab that was opened just now, from its own source (v0.2.53): a light runs from the middle of the bottom edge up both sides of the box
// (crates/ardia-app/src/power_up/halo.metal) while the sun and the hills of the logo rise into place (crates/ardia-ui/src/ntp/mod.rs).
const FRESH = 2000;
const LENGTH = 1.1;
const intro = { began: 0, asked: 0 };

export function introTime(redraw: () => void): number {
  const now = performance.now();
  if (state.fresh) {
    if (Date.now() - state.fresh < FRESH) intro.began = now;
    state.fresh = 0;
  }
  const seconds = intro.began ? (now - intro.began) / 1000 : LENGTH;
  if (seconds >= LENGTH) return LENGTH;
  if (now - intro.asked > 12) {
    intro.asked = now;
    requestAnimationFrame(redraw);
  }
  return seconds;
}

const LOGO = [
  { part: "sun", hidden: 80, drift: 6, delay: 0.25, hop: -5 },
  { part: "back", hidden: 46, drift: 0, delay: 0.17, hop: -2.4 },
  { part: "front", hidden: 48, drift: 0, delay: 0.08, hop: -1.2 },
] as const;
const HOP = 0.14;

// Coming from Ardia's start page the same logo is already there, so it stays and only hops a little. Anywhere else it rises into place.
export function logoParts(seconds: number) {
  return LOGO.map(({ part, hidden, drift, delay, hop }) => {
    if (state.stays) return { part, x: 0, y: seconds >= delay && seconds < delay + HOP ? hop : 0 };
    return { part, x: seconds < delay ? drift : 0, y: seconds < delay ? hidden : 0 };
  });
}
// Its spring answers in 0.4 s with a damping of 0.85.
export const RISE = { stiffness: 246.74, damping: 26.7 };

// The box is 113 points tall and the light may reach 50 points around it. Lengths in the shader are in halves of that height.
const BOX = { tall: 113, room: 50, round: 30.6 };
export const GLOW = { room: BOX.room, height: BOX.tall + 2 * BOX.room };
const UNIT = GLOW.height / 2;
const BANDS = [[0, 0.75], [0.75, 1.5], [1.5, 2.66], [2.66, 7], [7, 13]] as const;

type Command = { type: "rect"; x: number; y: number; w: number; h: number; fill: string } | { type: "polygon"; points: [number, number][]; fill: string };
type Piece = { way: number; draw: (near: number, far: number, fill: string) => Command };

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
const hex = (n: number) => Math.round(clamp(n) * 255).toString(16).padStart(2, "0");

// How far along the light's way a point is: 0 in the middle of the bottom edge, 1 in the middle of the top edge.
function wayOf(half: number, x: number, y: number): number {
  const turn = Math.atan2((y - UNIT) / (BOX.tall / 2), (x - half - BOX.room) / half) / (2 * Math.PI);
  const around = (1.25 - (turn < 0 ? turn + 1 : turn)) % 1;
  return 2 * (around > 0.5 ? 1 - around : around);
}

// The left half of the outline in short pieces. The right half is the same one mirrored.
function piecesOf(half: number): Piece[] {
  const { room, round, tall } = BOX;
  const wide = half + room;
  const out: Piece[] = [];
  const add = (x: number, y: number, draw: Piece["draw"]) => out.push({ way: wayOf(half, x, y), draw });
  const left = room + round;
  const top = room + round;
  const bottom = room + tall - round;
  const split = (from: number, to: number, size: number) => {
    const count = Math.ceil((to - from) / size);
    return Array.from({ length: count }, (_, at) => [from + ((to - from) * at) / count, (to - from) / count] as const);
  };
  for (const [x, w] of split(left, wide, 9)) {
    add(x + w / 2, room + tall, (near, far, fill) => ({ type: "rect", x, y: room + tall + near, w, h: far - near, fill }));
    add(x + w / 2, room, (near, far, fill) => ({ type: "rect", x, y: room - far, w, h: far - near, fill }));
  }
  for (const [y, h] of split(top, bottom, 3)) add(room, y + h / 2, (near, far, fill) => ({ type: "rect", x: room - far, y, w: far - near, h, fill }));
  for (const [middle, from] of [[top, Math.PI], [bottom, Math.PI / 2]] as const) {
    for (const [turn, size] of split(from, from + Math.PI / 2, 0.13)) {
      const at = (angle: number, off: number): [number, number] => [left + Math.cos(angle) * (round + off), middle + Math.sin(angle) * (round + off)];
      const [x, y] = at(turn + size / 2, 0);
      add(x, y, (near, far, fill) => ({ type: "polygon", points: [at(turn, near), at(turn + size, near), at(turn + size, far), at(turn, far)], fill }));
    }
  }
  return out;
}
let pieces: { half: number; all: Piece[] } = { half: 0, all: [] };

function mirrored(command: Command, wide: number): Command {
  if (command.type === "rect") return { ...command, x: wide - command.x - command.w };
  return { ...command, points: command.points.map(([x, y]) => [wide - x, y]) };
}

export function glow(seconds: number, dark: boolean, color: Rgb, half: number): { left: Command[]; right: Command[] } | null {
  const t = 0.8 * seconds - 0.18;
  if (t <= 0 || seconds >= LENGTH) return null;
  if (pieces.half !== half) pieces = { half, all: piecesOf(half) };
  const sweep = (1 - 2 ** (-10 * t)) * 1.25;
  const left: Command[] = [];
  const looks = BANDS.map(([near, far]) => {
    const away = (near + far) / 2 / UNIT;
    const line = smooth(clamp(1 - away / 0.025)) * (dark ? 0.4 : 1);
    const halo = smooth(clamp(1 - away / ((1 - t) * 0.95))) * smooth(clamp(1 - away / 0.15)) * (dark ? 0.1 : 0.12);
    return { near, far, line, halo };
  });
  for (const piece of pieces.all) {
    const lit = smooth(clamp((0.22 - Math.abs(piece.way - sweep)) / 0.22));
    if (lit < 0.02) continue;
    for (const { near, far, line, halo } of looks) {
      const ink = (line + halo) * lit;
      if (ink >= 0.006) left.push(piece.draw(near, far, `#${color.map((part) => hex(part + line * lit)).join("")}${hex(ink)}`));
    }
  }
  return left.length ? { left, right: left.map((command) => mirrored(command, half + BOX.room)) } : null;
}

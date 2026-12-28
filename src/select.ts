import { after } from "./after";
import { isOpened, redraw, state, textsOf } from "./chat";
import type { Along, Message } from "./chat";
import { answerUnits, around, joined, messageUnits } from "./units";
import type { Unit } from "./units";
import { takeKeys } from "./typing";

// Ardia has no selectable text for plugins, so the chat selects by itself, word by word. Each word says when the pointer is on it,
// and a canvas under the words says whether the button is held, which it knows even while the view is being redrawn.
type Spot = { owner: object; at: number };
type Press = { clickCount: number; modifiers: { shift: boolean } };
type Pointer = { x: number; y: number; pressed: boolean; modifiers: { shift: boolean } };

let from: Spot | null = null;
let to: Spot | null = null;
let shown = false;
let held = false;
let since = 0;
let touched = 0;
let start = { x: 0, y: 0 };
// Only the message you pressed on is drawn word by word, so a long chat stays light and no text moves under the pointer.
let awake: object | null = null;

const SAME = 60;
// Every text in view, from top to bottom.
const inView = (): (Along | Message)[] => state.current.messages.flatMap((message, at) => (isOpened(message, at) ? textsOf(message) : [message]));
const place = (spot: Spot): number => inView().indexOf(spot.owner as Message);

const known = new WeakMap<object, { text: string; units: Unit[] }>();
function unitsIn(message: Along | Message): Unit[] {
  const kept = known.get(message);
  if (kept?.text === message.text) return kept.units;
  const units = "role" in message && message.role === "user" ? messageUnits(message.text) : answerUnits(message.text);
  known.set(message, { text: message.text, units });
  return units;
}

function ends(): { first: number; last: number; a: Spot; b: Spot } | null {
  if (!shown || !from || !to) return null;
  const one = place(from);
  const other = place(to);
  if (one < 0 || other < 0) return null;
  return one < other || (one === other && from.at <= to.at)
    ? { first: one, last: other, a: from, b: to }
    : { first: other, last: one, a: to, b: from };
}

export const isAwake = (owner: object): boolean => awake === owner;
export const selecting = (): boolean => ends() !== null;

export function rangeIn(owner: object): [from: number, to: number] | null {
  if (!shown || !from || !to) return null;
  if (from.owner === to.owner) {
    if (owner !== from.owner) return null;
    return from.at <= to.at ? [from.at, to.at] : [to.at, from.at];
  }
  const range = ends();
  if (!range) return null;
  const at = place({ owner, at: 0 });
  if (at < range.first || at > range.last) return null;
  return [at === range.first ? range.a.at : 0, at === range.last ? range.b.at : Infinity];
}

export function selected(): string {
  if (!shown) return "";
  const range = ends();
  if (!range) return "";
  const out: string[] = [];
  const texts = inView();
  for (let at = range.first; at <= range.last; at++) {
    const begin = at === range.first ? range.a.at : 0;
    const end = at === range.last ? range.b.at : Infinity;
    const part = joined(unitsIn(texts[at]).slice(begin, end + 1));
    if (part) out.push(part);
  }
  return out.join("\n\n");
}

export function unselect(): void {
  if (!shown) return;
  shown = false;
  redraw();
}

export function wake(owner: object): void {
  if (awake === owner) return;
  awake = owner;
  redraw();
}

export const passing = (owner: object): void => void (held && wake(owner));

// The word and the canvas both hear a press, in either order.
function begin(): void {
  if (Date.now() - since < SAME) return;
  since = Date.now();
  held = true;
  from = to = null;
  unselect();
}

export function pressOn(owner: object, at: number, { clickCount, modifiers }: Press): void {
  const spot = { owner, at };
  if (modifiers.shift && from && place(from) >= 0) {
    since = Date.now();
    held = true;
    to = spot;
    shown = true;
    return redraw();
  }
  begin();
  from = to = spot;
  if (clickCount < 2) return;
  if (clickCount > 2) {
    const [first, last] = around(unitsIn(owner as Message), at);
    from = { owner, at: first };
    to = { owner, at: last };
  }
  shown = true;
  redraw();
}

export function reach(owner: object, at: number): void {
  touched = Date.now();
  extend(owner, at);
}

// The empty space behind a short line counts as its last word. A word there says so itself, so this waits for it.
export const reachEnd = (owner: object, at: number): void => void (held && after(0, () => void (Date.now() - touched > 30 && extend(owner, at))));

function extend(owner: object, at: number): void {
  if (!held || (to?.owner === owner && to.at === at)) return;
  to = { owner, at };
  from ??= to;
  shown = true;
  redraw();
}

export const pointer = {
  onPointerDown: ({ x, y, modifiers }: Pointer): void => {
    start = { x, y };
    // With shift, the word under the pointer makes the selection longer.
    if (!modifiers.shift) begin();
  },
  onPointerMove: ({ x, y, pressed }: Pointer): void => {
    if (!pressed) held = false;
    else if (held && from && !shown && Math.abs(x - start.x) + Math.abs(y - start.y) > 4) {
      shown = true;
      redraw();
    }
  },
  onPointerUp: (): void => {
    held = false;
    // So that ⌘C reaches the chat.
    if (selecting()) after(0, () => takeKeys(true));
  },
};

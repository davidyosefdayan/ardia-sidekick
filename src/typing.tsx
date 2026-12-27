/** @jsxImportSource ./size */
import { readText, writeText } from "ardia/clipboard";
import { after, cancel, every } from "./after";
import type { Timer } from "./after";
import { change, leaveEdit, line, newChat, onChatPage, send, state, stop, type, unedited } from "./chat";
import type { Menu } from "./chat";
import { ending, grown, insert, named, picked, press, rows } from "./keys";
import type { Key, Line } from "./keys";
import { follow, hush, hushSkill, mention, pickSkill, pickTab, skillMarks, skillMenu, steer, steerSkill } from "./mention";
import { selected, unselect } from "./select";
import { cut } from "./text";

const LONG = 1600;
const BEATS = 20;
let again: Timer | null = null;
let blinking: Timer | null = null;

function beat(): void {
  cancel(blinking);
  state.blink = true;
  let left = BEATS;
  if (!state.keys) return;
  blinking = every(530, () => {
    left -= 1;
    if (left <= 0) cancel(blinking);
    // Don't redraw for a hidden caret under a menu/settings, or bypass CALM while aimed at a button during streaming.
    if (state.menu || state.settings || (state.aimed && state.runs.size)) {
      state.blink = true;
      return;
    }
    change({ blink: left <= 0 || !state.blink });
  });
}

function listen(): void {
  for (const ear of state.ears.values()) ear();
}

// Ardia has no way to put the cursor in a plugin's box, so a hidden pop-up takes the keyboard and hearKey gets each key.
export function takeKeys(twice = false): void {
  cancel(again);
  const take = () => {
    state.grab += 1;
    listen();
  };
  change({ keys: true });
  take();
  beat();
  if (twice) again = after(140, () => void (state.keys && take()));
}

export function leaveKeys(): void {
  cancel(again);
  if (!state.keys && !state.grab) return;
  Object.assign(state, { keys: false, grab: 0 });
  beat();
  listen();
}

// A new chat you ask for yourself takes along what you were typing.
export function freshChat(): void {
  const { draft, added } = unedited(state);
  newChat();
  change({ draft, added });
  takeKeys(true);
}

export function handOver(): void {
  if (!state.keys) return;
  leaveKeys();
  change({});
}

// Undo goes back a word or so at a time, not a letter.
const undo = { back: [] as Line[], ahead: [] as Line[], at: 0, text: "" };
const PAUSE = 700;
const MOST = 100;

function remember(now: Line, next: Line): void {
  if (undo.text !== now.text) Object.assign(undo, { back: [], ahead: [], at: 0 });
  if (next.text !== now.text) {
    const small = Math.abs(next.text.length - now.text.length) === 1 && !/\s$/.test(next.text);
    if (!small || Date.now() - undo.at > PAUSE || !undo.back.length) undo.back = [...undo.back, now].slice(-MOST);
    Object.assign(undo, { ahead: [], at: small ? Date.now() : 0 });
  }
  undo.text = next.text;
}

function step(from: Line[], to: Line[]): void {
  const now = line();
  const next = undo.text === now.text ? from.pop() : undefined;
  if (!next) return;
  to.push(now);
  Object.assign(undo, { at: 0, text: next.text });
  show(next);
}

function put(next: Line): void {
  remember(line(), next);
  show(next);
}

function show(next: Line): void {
  state.line = next;
  type(next.text, true);
  beat();
  change({});
}

// While the list of tabs or skills is open, the arrows, Return, Tab and Escape belong to it. No other key needs what is in it.
const PICKS = new Set(["up", "down", "escape", "tab", "enter"]);
function chosen(event: Key): boolean {
  const { shift, control, alt, platform } = event.modifiers;
  if (control || alt || platform) return false;
  if (!PICKS.has(event.key)) {
    follow();
    return false;
  }
  const open = mention();
  if (open?.tabs.length) {
    if (event.key === "up" || event.key === "down") steer(open, event.key === "up" ? -1 : 1);
    else if (event.key === "escape") hush();
    else if (event.key === "tab" || (event.key === "enter" && !shift)) {
      if (event.held) return true;
      pickTab(open.tabs[open.index]);
      takeKeys(true);
    } else return false;
    return true;
  }
  const skills = skillMenu();
  if (!skills || (event.key === "enter" && skills.whole)) return false;
  if (event.key === "up" || event.key === "down") steerSkill(skills, event.key === "up" ? -1 : 1);
  else if (event.key === "escape") hushSkill();
  else if (event.key === "tab" || (event.key === "enter" && !shift)) {
    if (event.held) return true;
    pickSkill(skills.skills[skills.index]);
    takeKeys(true);
  } else return false;
  return true;
}

// Ardia's own text field, there after a click, has one row and keeps the arrows to itself. So once the text needs a second row or has an @,
// the keyboard moves to the drawn box, with the cursor where it was. Not in scripts written with an input method, which only Ardia's field has.
export const box = { room: 250 };
const COMPOSED = /[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u3400-\u9fff\uac00-\ud7af]/;
const outgrown = (text: string): boolean => text.includes("\n") || (text.length * 6.6 > box.room && !COMPOSED.test(text));

export function wrote(value: string): void {
  const before = state.draft;
  if (value === before) return;
  handOver();
  type(value);
  const next = grown(before, value);
  // Between words, or an accent or a syllable that is only half typed would be torn apart. A pasted text is whole.
  const whole = value.includes("\n") || /\s/.test(value[next.caret - 1] ?? "") || value.length - before.length > 8;
  if (!mention() && !skillMenu() && !(outgrown(value) && whole)) return;
  state.line = next;
  takeKeys(true);
}

// The keys come along to a menu, so Escape closes it and the arrows and Return pick from it.
export function openMenu(menu: Menu): void {
  change({ menu });
  if (menu && !state.keys) takeKeys();
}

export const choices: { list: (() => void)[]; keyed: boolean } = { list: [], keyed: false };
function inMenu({ key, held }: Key): void {
  const { list } = choices;
  if (!list.length || state.sure) return;
  if (key === "up" || key === "down") choices.keyed = true;
  if (key === "up" || key === "down") change({ aim: state.aim < 0 && key === "up" ? list.length - 1 : (state.aim + (key === "up" ? -1 : 1) + list.length) % list.length });
  else if (key === "enter" && !held) list[state.aim]?.();
}

// Escape goes one step back: a list, a menu, then an answer that is still being written.
export function escape(): void {
  if (state.settings) change({ settings: false, setup: null, bare: null, picking: null });
  else if (state.sure) change({ sure: "" });
  else if (state.menu) change({ menu: null });
  else if (mention()) hush();
  else if (skillMenu()) hushSkill();
  else if (selected()) unselect();
  else if (state.editing) leaveEdit();
  else if (state.runs.has(state.current.id)) stop();
  else if (onChatPage() && !state.draft && !state.added.length && !state.current.messages.length) return state.leavePage?.();
  takeKeys(true);
}

export function submit(value: string): void {
  const open = mention();
  if (open?.tabs.length) return pickTab(open.tabs[open.index]);
  const skills = skillMenu();
  if (skills && !skills.whole) return pickSkill(skills.skills[skills.index]);
  void send(value);
}

export function hearKey(event: Key): void {
  if (!state.keys || state.settings) return;
  if (state.menu) return inMenu(event);
  if (chosen(event)) return;
  const now = line();
  if (event.key === "up" && !now.text && !state.editing) {
    const asked = state.current.messages.findLast((message) => message.role === "user");
    return asked && put(ending(asked.text));
  }
  const mark = event.key === "backspace" && now.caret === now.anchor ? [...named(now.text, state.added), ...skillMarks(now.text)].find((one) => one.to === now.caret) : null;
  if (mark) return put(insert({ ...now, anchor: mark.from }, ""));
  const { platform, shift, control, alt } = event.modifiers;
  // With nothing picked in the box, ⌘C is for the chat above it.
  if (event.key === "c" && platform && !shift && !control && !alt && now.caret === now.anchor && selected()) return void writeText(selected()).catch(() => {});
  const done = press(now, event);
  if (!done) return;
  if (done.does === "send") {
    void send(now.text);
    takeKeys(true);
  } else if (done.does === "undo") step(undo.back, undo.ahead);
  else if (done.does === "redo") step(undo.ahead, undo.back);
  else if (done.does === "paste") {
    readText()
      .then((text: string | null) => text && put(insert(line(), text.replace(/\r\n?/g, "\n"))))
      .catch(() => {});
  } else if (done.does === "copy" || done.does === "cut") {
    writeText(picked(now)).catch(() => {});
    if (done.does === "cut") put(insert(now, ""));
  } else put(done.line);
}

// The box shows the end of what it is given. So when the cursor is further up in a long text, that ends a row below the cursor.
const ROWS = 6;
function lastSeen({ text, caret }: Line): number {
  const wide = onChatPage() ? 100 : Math.max(20, Math.floor(box.room / 6.6));
  let ends = 0;
  let row = 0;
  for (let at = 0; at < text.length; row++) {
    const next = text.indexOf("\n", at);
    const line = next < 0 ? text.length : next;
    ends = Math.min(line, at + wide);
    if (row >= ROWS && at > caret) return ends;
    at = ends === line ? line + 1 : ends;
  }
  return text.length;
}

function near(all: Line): Line {
  const end = lastSeen(all);
  const whole = { ...all, text: cut(all.text, end) };
  if (whole.text.length <= LONG) return whole;
  let from = Math.max(0, whole.caret - LONG + 200);
  if (/[\udc00-\udfff]/.test(whole.text[from] ?? "")) from += 1;
  const text = cut(whole.text.slice(from), LONG);
  const at = (place: number) => Math.max(0, Math.min(text.length, place - from));
  return { text, caret: at(whole.caret), anchor: at(whole.anchor) };
}

export function Written(props: { placeholder: string; look: string; row: string; caret: string; hint?: string }) {
  const now = line();
  const caret = () => (
    <div class={`relative shrink-0 w-[0px] ${props.caret}`}>
      <div class={`absolute top-0 left-[-1px] w-[2px] rounded-full bg-foreground ${props.caret} ${state.keys && state.blink ? "" : "opacity-0"}`} />
    </div>
  );
  if (!now.text) {
    return (
      <div class={`flex flex-row items-center w-full min-w-0 ${props.row} ${props.look}`}>
        {caret()}
        <div class={`flex-1 min-w-0 truncate ${props.hint ?? "text-muted"}`}>{props.placeholder}</div>
      </div>
    );
  }
  const shown = near(now);
  const marks = [...(state.added.length ? named(shown.text, state.added) : []), ...skillMarks(shown.text)];
  return (
    <div class={`flex flex-col w-full min-w-0 text-foreground ${props.look}`}>
      {rows(shown, marks).map((row, index) => (
        <div key={index} class={`flex flex-row flex-wrap items-center w-full min-w-0 ${props.row}`}>
          {row.map((piece) => {
            if (piece.caret) return caret();
            const cls = piece.picked ? (piece.mark ? "max-w-full bg-selected text-accent" : "max-w-full bg-selected") : piece.mark ? "max-w-full text-accent" : "max-w-full";
            return <div class={cls}>{piece.text}</div>;
          })}
        </div>
      ))}
    </div>
  );
}

import { MAX_ADDED, change, line, openTabs, state, type } from "./chat";
import type { Added } from "./chat";
import { hostOf } from "./claude";
import { named } from "./keys";
import { cut as clip } from "./text";
import type { Line } from "./keys";

const SHOW = 6;
export type Mention = { from: number; tabs: Added[]; index: number };

// The word being typed after an @ that starts a word, so an email address never counts.
export function wordAt(now: Line): { from: number; query: string } | null {
  if (now.caret !== now.anchor) return null;
  const found = /(?:^|[\s(])@([^\s@]{0,40})$/.exec(now.text.slice(0, now.caret));
  return found ? { from: now.caret - found[1].length - 1, query: found[1].toLowerCase() } : null;
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

function isWordStart(text: string, query: string, first: number): boolean {
  for (let at = first; at >= 0; at = text.indexOf(query, at + 1)) {
    if (at === 0) return true;
    const prev = text.charCodeAt(at - 1);
    // Fast ASCII check before Unicode regex (covers spaces, punctuation, slashes, hyphens, dots)
    if (prev < 128) {
      if (!((prev >= 48 && prev <= 57) || (prev >= 97 && prev <= 122) || (prev >= 65 && prev <= 90))) return true;
    } else {
      const ch = prev >= 0xdc00 && prev <= 0xdfff && at >= 2 ? text.slice(at - 2, at) : text[at - 1];
      if (!WORD_CHAR.test(ch)) return true;
    }
  }
  return false;
}

function matching(query: string): Added[] {
  const taken = state.added.length ? new Set(state.added.filter((tab) => tab.name).map((tab) => tab.id)) : null;
  if (!query) {
    const tabs = openTabs(SHOW + (taken?.size ?? 0));
    return taken?.size ? tabs.filter((tab) => !taken.has(tab.id)).slice(0, SHOW) : tabs.slice(0, SHOW);
  }
  const tabs = openTabs(Infinity);
  const prefix: Added[] = [];
  const contains: Added[] = [];
  for (const tab of tabs) {
    if (taken?.has(tab.id)) continue;
    const hay = `${tab.title} ${hostOf(tab.url)}`.toLowerCase();
    const first = hay.indexOf(query);
    if (first < 0) continue;
    if (isWordStart(hay, query, first)) {
      prefix.push(tab);
      if (prefix.length >= SHOW) return prefix;
    } else if (contains.length < SHOW) {
      contains.push(tab);
    }
  }
  return prefix.length ? [...prefix, ...contains].slice(0, SHOW) : contains;
}

export function mention(): Mention | null {
  const at = state.mention;
  const now = line();
  const word = state.menu || !now.text.includes("@") ? null : wordAt(now);
  if (!word || named(now.text, state.added).some((mark) => word.from >= mark.from && word.from < mark.to)) {
    Object.assign(at, { from: -1, closed: -1 });
    return null;
  }
  if (at.from !== word.from || at.query !== word.query) Object.assign(at, { ...word, index: 0 });
  if (at.closed === word.from) return null;
  const found = matching(word.query);
  const tabs = state.added.length < MAX_ADDED ? found : found.filter((tab) => state.added.some((other) => other.id === tab.id));
  return found.length ? { from: word.from, tabs, index: Math.min(at.index, Math.max(0, tabs.length - 1)) } : null;
}

export function steer(open: Mention, by: number): void {
  state.mention.index = (open.index + by + open.tabs.length) % open.tabs.length;
  change({});
}

export function aim(index: number): void {
  if (state.mention.index === index) return;
  state.mention.index = index;
  change({});
}

export function hush(): void {
  state.mention.closed = state.mention.from;
  change({});
}

export function nameFor(tab: { title: string; url: string }, taken: string[]): string {
  const cut = (text: string, most: number) => (text.length <= most ? text : clip(clip(text, most + 1).replace(/\s+\S*$/, ""), most)).replace(/[\s,.:;|·–—-]+$/, "");
  const title = tab.title.replace(/^\(\d+\+?\)\s*/, "").replace(/@/g, "").replace(/\s+/g, " ").trim();
  const first = cut(title.split(/\s+[-–—|·•]\s+|:\s+/)[0], 24) || hostOf(tab.url);
  if (!taken.includes(first)) return first;
  const longer = cut(title, 40);
  if (longer && !taken.includes(longer)) return longer;
  let count = 2;
  while (taken.includes(`${first} ${count}`)) count += 1;
  return `${first} ${count}`;
}

export function pickTab(tab: Added): void {
  const now = line();
  const word = wordAt(now);
  if (!word) return;
  const others = state.added.filter((other) => other.id !== tab.id);
  const name = nameFor(tab, others.flatMap((other) => other.name ?? []));
  const rest = now.text.slice(now.caret);
  const text = `${now.text.slice(0, word.from)}@${name}${/^\s/.test(rest) ? "" : " "}${rest}`;
  const caret = word.from + name.length + 2;
  state.added = [...others, { ...tab, name }];
  state.line = { text, caret, anchor: caret };
  type(text, true);
  change({});
}

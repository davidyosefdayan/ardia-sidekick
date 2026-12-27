import { attach, detach, detached, event, send as command } from "ardia/cdp";
import { actCall, checkCall, hideCall, lookCall, privateCall } from "./hands";
import { after, cancel } from "./after";
import type { Timer } from "./after";
import type { Control, Controls, Deed, Outcome } from "./hands";
import { cut } from "./text";
import { type Transcript, transcriptCall } from "./transcript";

export type PageText = { url: string; title: string; text: string; length: number };
export type Highlight = { text: string; length: number };

const WORLD = "ardia-sidekick";
const BINDING = "ardiaSidekickSelection";
export const MAX_PAGE = 50_000;
export const MAX_TAB = 20_000;
export const MAX_HIGHLIGHT = 8_000;
export const PRIVATE = "private";

const WATCH = `(() => {
  if (globalThis.ardiaSidekickWatch) return globalThis.ardiaSidekickWatch.again();
  let last = null, timer = 0;
  const read = () => {
    let box = document.activeElement;
    while (box?.shadowRoot?.activeElement) box = box.shadowRoot.activeElement;
    if (box && box.tagName === "INPUT") return "";
    const picked = String(getSelection() ?? "").trim();
    return picked || (box && box.tagName === "TEXTAREA" ? box.value.slice(box.selectionStart, box.selectionEnd).trim() : "");
  };
  const tell = () => {
    const text = read(), kept = text.slice(0, ${MAX_HIGHLIGHT}).toWellFormed();
    if (kept === last || typeof globalThis.${BINDING} !== "function") return;
    last = kept;
    globalThis.${BINDING}(JSON.stringify({ text: kept, length: text.length }));
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(tell, 80); };
  document.addEventListener("selectionchange", later);
  globalThis.ardiaSidekickWatch = {
    again() { last = null; tell(); },
    stop() { clearTimeout(timer); document.removeEventListener("selectionchange", later); delete globalThis.ardiaSidekickWatch; },
  };
  tell();
})()`;

const READ = `(() => {
  const clean = (text) => (text || "").replace(/[ \\t\\u00a0]+/g, " ").replace(/ ?\\n ?/g, "\\n").replace(/\\n{3,}/g, "\\n\\n").trim();
  const articles = document.querySelectorAll("article");
  const main = document.querySelector("main,[role=main]") || (articles.length === 1 ? articles[0] : null);
  let text = main ? clean(main.innerText) : "";
  if (text.length < 200) text = clean(document.body && document.body.innerText);
  const inFront = (el) => { const box = el.getBoundingClientRect(); return box.width * box.height > innerWidth * innerHeight * 0.15 && box.bottom > 0 && box.top < innerHeight && getComputedStyle(el).visibility !== "hidden"; };
  const front = [...document.querySelectorAll("[aria-modal=true],[role=dialog],dialog[open]")].filter(inFront).pop();
  const said = front && !(main && front.contains(main)) ? clean(front.innerText) : "";
  if (said.length > 40) text = "(Open in front of the page:)\\n" + said + "\\n\\n(The page behind it:)\\n" + text;
  return { url: location.href, title: document.title, text: text.slice(0, ${MAX_PAGE}).toWellFormed(), length: text.length };
})()`;

type Place = { tab: string; session: number; context: number; work: Promise<void> };

const places = new Map<string, Place>();
const kept = new Map<string, number>();
let watched: string | null = null;
let onHighlight: (highlight: Highlight | null) => void = () => {};

const needed = (tab: string) => tab === watched || (kept.get(tab) ?? 0) > 0;

async function send<T>(session: number, method: string, params: Record<string, unknown>): Promise<T> {
  const reply = (await command(session, method, params)) as { result?: T; error?: { message?: string } };
  if (!reply || reply.error || !reply.result) throw new Error(reply?.error?.message ?? `${method} didn't answer`);
  return reply.result;
}

async function letGo(place: Place): Promise<void> {
  const { session, context } = place;
  Object.assign(place, { session: 0, context: 0 });
  if (!session) return;
  await send(session, "Runtime.evaluate", { contextId: context, expression: "globalThis.ardiaSidekickWatch?.stop()" }).catch(() => {});
  await detach(session).catch(() => {});
}

async function enter(place: Place): Promise<void> {
  const { session } = place;
  if (!session) return;
  const tree = await send<{ frameTree: { frame: { id: string } } }>(session, "Page.getFrameTree", {});
  const world = await send<{ executionContextId: number }>(session, "Page.createIsolatedWorld", { frameId: tree.frameTree.frame.id, worldName: WORLD });
  if (place.session !== session) return;
  place.context = world.executionContextId;
  await send(session, "Runtime.addBinding", { name: BINDING, executionContextName: WORLD });
  await send(session, "Runtime.evaluate", { contextId: place.context, expression: WATCH });
}

async function settle(place: Place): Promise<void> {
  if (!needed(place.tab)) {
    await letGo(place);
    if (!needed(place.tab) && places.get(place.tab) === place) places.delete(place.tab);
    return;
  }
  if (place.session) return;
  const { session } = (await attach(place.tab)) as { session: number };
  Object.assign(place, { session, context: 0 });
  if (!needed(place.tab)) return settle(place);
  await enter(place);
}

function queue(place: Place, job: (place: Place) => Promise<void>): Promise<void> {
  place.work = place.work.then(() => job(place)).catch(() => letGo(place));
  return place.work;
}

function placeFor(tab: string): Place {
  let place = places.get(tab);
  if (!place) places.set(tab, (place = { tab, session: 0, context: 0, work: Promise.resolve() }));
  return place;
}

export function watch(tab: string | null): void {
  if (tab === watched) return;
  const before = watched;
  watched = tab;
  onHighlight(null);
  if (before) void queue(placeFor(before), settle);
  if (!tab) return;
  const known = placeFor(tab).session > 0;
  void queue(placeFor(tab), known ? enter : settle);
}

// Holds on to a tab while a question about it is being answered, whichever tab is in front.
export function keep(tab: string): () => void {
  kept.set(tab, (kept.get(tab) ?? 0) + 1);
  void queue(placeFor(tab), settle);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const left = (kept.get(tab) ?? 1) - 1;
    if (left > 0) kept.set(tab, left);
    else kept.delete(tab);
    void queue(placeFor(tab), settle);
  };
}

export function reloaded(): void {
  if (!watched) return;
  const place = placeFor(watched);
  void queue(place, () => (place.session ? enter(place) : settle(place)));
}

function within<T>(job: Promise<T | null>, most = 2500): Promise<T | null> {
  let timer: Timer | null = null;
  return Promise.race([
    job.catch(() => null),
    new Promise<null>((resolve) => {
      timer = after(most, () => resolve(null));
    }),
  ]).finally(() => cancel(timer));
}

async function visit(tab: string): Promise<PageText | null> {
  const { session } = (await attach(tab)) as { session: number };
  try {
    const tree = await send<{ frameTree: { frame: { id: string } } }>(session, "Page.getFrameTree", {});
    const world = await send<{ executionContextId: number }>(session, "Page.createIsolatedWorld", { frameId: tree.frameTree.frame.id, worldName: WORLD });
    const reply = await send<{ result?: { value?: PageText } }>(session, "Runtime.evaluate", { contextId: world.executionContextId, expression: READ, returnByValue: true });
    const page = reply.result?.value;
    return page ? { ...page, text: cut(page.text, MAX_TAB) } : null;
  } finally {
    detach(session).catch(() => {});
  }
}

export function readTab(tab: string): Promise<PageText | null> {
  return within(visit(tab));
}

async function run<T>(tab: string, expression: string, more: Record<string, unknown> = {}, tries = 2): Promise<T | null> {
  const place = places.get(tab);
  if (!place) return null;
  await place.work;
  for (let attempt = 0; attempt < tries; attempt++) {
    if (!place.session) await queue(place, settle);
    if (!place.session) return null;
    const asked = { contextId: place.context, expression, returnByValue: true, ...more };
    const reply = await send<{ result?: { value?: T }; exceptionDetails?: unknown }>(place.session, "Runtime.evaluate", asked).catch(() => null);
    if (reply?.result && !reply.exceptionDetails) return reply.result.value ?? null;
    if (attempt + 1 < tries) await queue(place, enter);
  }
  return null;
}

export function readPage(tab: string): Promise<PageText | null> {
  return within(run<PageText>(tab, READ));
}

async function snap(tab: string): Promise<string | null> {
  const place = places.get(tab);
  await place?.work;
  const hidden = await run<boolean>(tab, privateCall);
  if (hidden !== false) return hidden && PRIVATE;
  // Ardia hands over at most 900 KB at a time and refuses a bigger picture.
  for (const quality of [72, 45, 20]) {
    if (!place?.session) return null;
    const { data } = await send<{ data?: string }>(place.session, "Page.captureScreenshot", { format: "jpeg", quality }).catch(() => ({ data: "" }));
    if (data) return data;
  }
  return null;
}

export function picture(tab: string): Promise<string | null> {
  return within(snap(tab), 6000);
}

// A small picture of a tab that isn't in front, for its card beside the chat. Never of the tab in front: taking a part of it could make it flicker.
const CARD = { width: 322, height: 169 };
async function small(tab: string): Promise<string | null> {
  const { session } = (await attach(tab)) as { session: number };
  try {
    const { cssVisualViewport: view } = await send<{ cssVisualViewport: { clientWidth: number; pageY: number } }>(session, "Page.getLayoutMetrics", {});
    const scale = CARD.width / view.clientWidth;
    const clip = { x: 0, y: view.pageY, width: view.clientWidth, height: Math.round(CARD.height / scale), scale };
    const { data } = await send<{ data?: string }>(session, "Page.captureScreenshot", { format: "jpeg", quality: 70, clip });
    return data ? `data:image/jpeg;base64,${data}` : null;
  } finally {
    detach(session).catch(() => {});
  }
}

export function cardPicture(tab: string): Promise<string | null> {
  return within(small(tab), 4000);
}

export function lookAround(tab: string): Promise<Controls | null> {
  return within(run<Controls>(tab, lookCall));
}

export function checkControl(tab: string, ref: number): Promise<Control | null> {
  return within(run<Control>(tab, checkCall(ref)));
}

// Blanks out what's in private boxes. Gives nothing at all if the page couldn't be asked.
export function hide(tab: string, text: string): Promise<string | null> {
  return within(run<string>(tab, hideCall(text)));
}

// Notes where every part of the page is scrolled to, then says which part moved, how far it goes and which words are in view there.
export type Moved = { url: string; title: string; moved: number; at: number; end: number; height: number; text: string };
const SCROLLED = `(() => {
  const parts = [document.scrollingElement, ...[...document.querySelectorAll("*")].filter((el) => el !== document.scrollingElement && (el.scrollHeight > el.clientHeight + 8 || el.scrollWidth > el.clientWidth + 8) && el.clientHeight > 60 && el.clientWidth > 60)].filter(Boolean);
  const before = globalThis.ardiaSidekickSpots, spots = new Map(parts.map((el) => [el, [el.scrollLeft, el.scrollTop]]));
  globalThis.ardiaSidekickSpots = spots;
  let best = null, moved = 0, side = false;
  for (const [el, [left, top]] of spots) {
    const was = before?.get(el);
    if (!was) continue;
    for (const [far, across] of [[top - was[1], false], [left - was[0], true]]) if (Math.abs(far) > Math.abs(moved)) { best = el; moved = far; side = across; }
  }
  const el = best ?? document.scrollingElement, whole = el === document.scrollingElement;
  const box = whole ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : el.getBoundingClientRect();
  const words = document.createTreeWalker(whole ? document.body : el, NodeFilter.SHOW_TEXT), lines = [], range = document.createRange();
  let size = 0;
  for (let node = words.nextNode(); node && size < 6000; node = words.nextNode()) {
    const text = node.data.replace(/\\s+/g, " ").trim(), on = node.parentElement;
    if (!text || !on || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA)$/.test(on.tagName)) continue;
    range.selectNodeContents(node);
    const at = range.getBoundingClientRect();
    if (at.width < 2 || at.height < 2 || at.bottom <= box.top || at.top >= box.bottom || at.right <= box.left || at.left >= box.right) continue;
    if (!on.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    lines.push(text);
    size += text.length + 1;
  }
  return { url: location.href, title: document.title, moved: Math.round(moved), at: Math.round(side ? el.scrollLeft + el.clientWidth : el.scrollTop + el.clientHeight), end: side ? el.scrollWidth : el.scrollHeight, height: innerHeight, text: lines.join("\\n").slice(0, 6000).toWellFormed() };
})()`;

export function scrolled(tab: string): Promise<Moved | null> {
  return within(run<Moved>(tab, SCROLLED));
}

export function transcript(tab: string, from: number): Promise<Transcript | null> {
  return within(run<Transcript>(tab, transcriptCall(from, MAX_PAGE), { awaitPromise: true }, 1), 16_000);
}

// Tried once only: a second try could repeat something that already happened.
export function act(tab: string, control: Control, deed: Deed): Promise<Outcome | null> {
  return within(run<Outcome>(tab, actCall(control, deed), { userGesture: true }, 1));
}

export function start(listener: (highlight: Highlight | null) => void): void {
  onHighlight = listener;
  event.on((message: { session: number; method: string; params?: unknown }) => {
    if (message.method !== "Runtime.bindingCalled" || !watched || message.session !== places.get(watched)?.session) return;
    const call = message.params as { name?: string; payload?: string };
    if (call?.name !== BINDING || typeof call.payload !== "string") return;
    try {
      const { text, length } = JSON.parse(call.payload) as Highlight;
      onHighlight(typeof text === "string" && text ? { text: cut(text, MAX_HIGHLIGHT), length: Number(length) || text.length } : null);
    } catch {}
  });
  detached.on((gone: { session: number }) => {
    for (const place of places.values()) {
      if (place.session !== gone.session) continue;
      Object.assign(place, { session: 0, context: 0 });
      if (place.tab === watched) onHighlight(null);
    }
  });
}

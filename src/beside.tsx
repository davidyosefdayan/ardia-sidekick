/** @jsxImportSource ./size */
import { activate, active, close, closed, list, open, updated } from "ardia/tabs";
import { Animated, Favicon, Icon, ScrollView } from "ardia/widgets";
import { after, nap } from "./after";
import { change, keepChoices, onChatPage, save, soon, state } from "./chat";
import type { Chat, Tab } from "./chat";
import { cardPicture, readTab } from "./page";
import type { PageText } from "./page";

// The tabs Claude opened for a chat, shown beside it on the chat's own page.
export const MOST = 8;
export const WIDE = 354;
const STALE = 20_000;
const TOP = "h-[34px]";
export type OpenTab = NonNullable<Tab> & { windowId?: string; active?: boolean; asleep?: boolean; discarded?: boolean; unloaded?: boolean };
type Open = OpenTab;
type Shot = { src: string; url: string; at: number };
const shots = new Map<string, Shot>();
const loading = new Set<string>();
let work: Promise<void> = Promise.resolve();

export function tabsOf(chat: Chat, all?: Open[]): Open[] {
  const wanted = chat.beside;
  if (!wanted?.length) return [];
  const source = all ?? (list() as Open[]);
  if (wanted.length === 1) {
    const found = source.find((tab) => tab.id === wanted[0]);
    return found ? [found] : [];
  }
  const need = new Set(wanted);
  const byId = new Map<string, Open>();
  for (const tab of source) if (need.has(tab.id)) byId.set(tab.id, tab);
  const out: Open[] = [];
  for (const id of wanted) {
    const tab = byId.get(id);
    if (tab) out.push(tab);
  }
  return out;
}
// In half a small window there is only room for the chat.
export const room = { wide: true };
export const besides = (chat: Chat): boolean => state.side && room.wide && tabsOf(chat).length > 0;

export function remember(chat: Chat, id: string): void {
  if (chat.beside?.includes(id)) return;
  chat.beside = [...(chat.beside ?? []), id];
  save(chat);
  soon();
}

export async function openBeside(chat: Chat, urls: string[], over: () => boolean): Promise<number[]> {
  // A private chat opens nothing in the other windows, and the other way round.
  const kin = (tab: Open | null) => tab !== null && (tab.private === true) === (chat.private === true);
  const front = active() as Open | null;
  const here = kin(front) ? front : (list() as Open[]).find(kin);
  if (!here) return [];
  let last = tabsOf(chat).at(-1)?.id ?? here.id;
  const numbers: number[] = [];
  for (const url of urls) {
    if (over()) break;
    const id = (await open(url, { background: true, ...(last ? { after: last } : {}), ...(here.windowId ? { windowId: here.windowId } : {}) })) as string | null;
    if (!id) continue;
    remember(chat, id);
    loading.add(id);
    numbers.push((chat.beside ?? []).indexOf(id) + 1);
    last = id;
  }
  return numbers;
}

export const numbered = (chat: Chat): { number: number; tab: Open }[] => tabsOf(chat).map((tab) => ({ number: (chat.beside ?? []).indexOf(tab.id) + 1, tab }));

// Ardia doesn't carry out a plugin's change of address in a tab that has loaded something. So a new tab takes the old one's place and number.
export async function changeBeside(chat: Chat, number: number, url: string): Promise<string> {
  const old = numbered(chat).find((one) => one.number === number)?.tab;
  if (!old) return "";
  const id = (await open(url, { background: !old.active, after: old.id, ...(old.windowId ? { windowId: old.windowId } : {}) }).catch(() => null)) as string | null;
  if (!id) return "";
  chat.beside = (chat.beside ?? []).map((one) => (one === old.id ? id : one));
  loading.add(id);
  save(chat);
  await close(old.id).catch(() => {});
  soon();
  return id;
}

export async function closeBeside(chat: Chat, number: number): Promise<boolean> {
  const tab = numbered(chat).find((one) => one.number === number)?.tab;
  return tab ? close(tab.id).then(() => true, () => false) : false;
}

// Claude names these tabs by their number, so a number stays with its tab even after another one is closed.
export async function settledBeside(chat: Chat, number: number): Promise<string> {
  const id = chat.beside?.[number - 1] ?? "";
  const now = () => tabsOf(chat).find((tab) => tab.id === id);
  for (let waited = 0; now() && (now()?.loading || loading.has(id)) && waited < 8000; waited += 200) await nap(200);
  return now() ? id : "";
}

export async function readBeside(chat: Chat, number: number): Promise<PageText | null> {
  const id = await settledBeside(chat, number);
  return id ? readTab(id) : null;
}

function shoot(id: string): void {
  work = work
    .then(async () => {
      const tab = tabsOf(state.current).find((other) => other.id === id);
      if (!tab || !state.side || !onChatPage() || tab.loading || tab.active || tab.asleep || tab.discarded || tab.unloaded || !/^https?:/.test(tab.url)) return;
      const src = await cardPicture(id);
      if (!src) return;
      shots.set(id, { src, url: tab.url, at: Date.now() });
      soon();
    })
    .catch(() => {});
}

// Pictures that are missing or old, taken one after the other while the chat page is in front.
export function refresh(): void {
  for (const tab of tabsOf(state.current)) {
    const shot = shots.get(tab.id);
    if (!shot || shot.url !== tab.url || Date.now() - shot.at > STALE) shoot(tab.id);
  }
}

export function startBeside(): void {
  updated.on((tab: Tab) => {
    if (!tab || !state.current.beside?.includes(tab.id)) return void (tab && !tab.loading && loading.delete(tab.id));
    if (tab.loading) loading.add(tab.id);
    else if (loading.delete(tab.id) && state.side && onChatPage()) for (const wait of [500, 3000]) after(wait, () => shoot(tab.id));
    if (onChatPage()) soon();
  });
  closed.on(({ id }: { id: string }) => {
    shots.delete(id);
    loading.delete(id);
    if (onChatPage() && state.current.beside?.includes(id)) soon();
  });
}

export function toggleSide(): void {
  change({ side: !state.side });
  keepChoices();
  refresh();
}

function Card(props: { tab: Open; live: boolean }) {
  const { tab, live } = props;
  const shot = shots.get(tab.id);
  const look = state.menu ? "" : "cursor-pointer";
  const go = live ? () => void activate(tab.id).catch(() => {}) : undefined;
  return (
    <div class="shrink-0 flex flex-col w-full rounded-[16px] border border-border bg-surface overflow-hidden">
      <div class={`flex flex-row items-center w-full shrink-0 ${TOP} pr-[5px]`}>
        <div class={`flex flex-row items-center gap-[8px] flex-1 min-w-0 h-full pl-[12px] ${look}`} onClick={go}>
          <Favicon url={tab.url} favicon={tab.favicon ?? undefined} title={tab.title} size={15} />
          <div class="flex-1 min-w-0 truncate text-[13px] text-foreground">{tab.title || tab.url}</div>
        </div>
        <div class={`shrink-0 size-[24px] flex items-center justify-center rounded-[7px] ${look} ${state.menu ? "" : "hover:bg-surface-hover"}`} onClick={live ? () => void close(tab.id).catch(() => {}) : undefined}>
          <Icon name="xmark" size={10} color="foreground" />
        </div>
      </div>
      <div class={`flex items-center justify-center w-full aspect-[322/169] ${look}`} onClick={go}>
        {shot ? <img class="size-full rounded-b-[15px]" src={shot.src} /> : <Icon name="globe" size={26} color="selected" />}
      </div>
    </div>
  );
}

export function Beside(props: { live: boolean; tabs?: Open[] }) {
  const tabs = props.tabs ?? tabsOf(state.current);
  const shown = state.side && room.wide && tabs.length > 0;
  return (
    <Animated class="relative shrink min-w-0 h-full overflow-hidden" width={shown ? WIDE : 0} durationMs={200} easing="ease-out">
      <div class="absolute top-[40px] bottom-0 left-0 right-0 flex flex-col">
        {shown ? (
          <ScrollView key={`beside ${state.current.id}`} class="flex-1 min-h-0 w-full">
            <div class="flex flex-col gap-[14px] w-full pl-[14px] pr-[16px] pt-[8px] pb-[16px]">
              {tabs.map((tab) => (
                <Card key={tab.id} tab={tab} live={props.live} />
              ))}
            </div>
          </ScrollView>
        ) : null}
      </div>
    </Animated>
  );
}

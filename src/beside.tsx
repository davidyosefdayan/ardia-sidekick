/** @jsxImportSource ./size */
import { activate, active, close, closed, list, open, updated } from "ardia/tabs";
import { Animated, Favicon, Icon, ScrollView } from "ardia/widgets";
import { after, nap } from "./after";
import { change, keepChoices, onChatPage, save, soon, state } from "./chat";
import type { Chat, Tab } from "./chat";
import { cli, nameFolder, newFolder, openInFolder } from "./drive";
import { cardPicture, readTab } from "./page";
import type { PageText } from "./page";

// The tabs Claude opened for a chat, shown beside it on the chat's own page.
export const MOST = 8;
export const WIDE = 354;
const STALE = 20_000;
const TOP = "h-[34px]";
export type OpenTab = NonNullable<Tab> & { windowId?: string; pinned?: boolean; active?: boolean; asleep?: boolean; discarded?: boolean; unloaded?: boolean };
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

// One after the other for each chat, so two calls at once don't make two folders.
const opening = new Map<string, Promise<unknown>>();
export function openBeside(chat: Chat, urls: string[], over: () => boolean): Promise<number[]> {
  const job = (opening.get(chat.id) ?? Promise.resolve()).then(() => openNow(chat, urls, over));
  const done = job.catch(() => {}).then(() => void (opening.get(chat.id) === done && opening.delete(chat.id)));
  opening.set(chat.id, done);
  return job;
}

async function openNow(chat: Chat, urls: string[], over: () => boolean): Promise<number[]> {
  // A private chat opens nothing in the other windows, and the other way round.
  const kin = (tab: Open | null) => tab !== null && (tab.private === true) === (chat.private === true);
  const front = active() as Open | null;
  const here = kin(front) ? front : (list() as Open[]).find(kin);
  if (!here || over()) return [];
  const numbers: number[] = [];
  const took = (id: string) => {
    remember(chat, id);
    numbers.push((chat.beside ?? []).indexOf(id) + 1);
  };
  const inside = chat.private ? null : await openFolded(chat, urls, here);
  if (inside) {
    for (const id of inside) {
      // It may have loaded before Ardia's command had answered.
      const tab = (list() as Open[]).find((one) => one.id === id);
      if (!tab || tab.loading || !tab.title) loading.add(id);
      took(id);
    }
    return numbers;
  }
  // Without Ardia's command, or in a private window: loose, after the tab in front. Never among the pinned ones.
  let last = tabsOf(chat).at(-1)?.id ?? (here.pinned ? undefined : here.id);
  for (const url of urls) {
    if (over()) break;
    const id = (await open(url, { background: true, ...(last ? { after: last } : {}), ...(here.windowId ? { windowId: here.windowId } : {}) })) as string | null;
    if (!id) continue;
    loading.add(id);
    took(id);
    last = id;
  }
  return numbers;
}

// All tabs Claude opens for a chat are in one folder in the sidebar, closed and named after the chat. It stays until the user closes it.
async function openFolded(chat: Chat, urls: string[], here: Open): Promise<string[] | null> {
  const more = chat.folder && (await openInFolder(chat.folder, urls));
  if (more) return more;
  if (cli.on === false) return null;
  const made = await newFolder(chat.title, urls, { after: here.pinned ? undefined : here.id, window: here.windowId });
  if (!made) return null;
  chat.folder = made.folder;
  void renameFolder(chat);
  return made.tabs;
}

// The chat gets its real title a moment after its first question.
export async function renameFolder(chat: Chat): Promise<void> {
  if (chat.folder && (await nameFolder(chat.folder, chat.title).catch(() => false))) save(chat);
}

export const numbered = (chat: Chat): { number: number; tab: Open }[] => tabsOf(chat).map((tab) => ({ number: (chat.beside ?? []).indexOf(tab.id) + 1, tab }));

// Ardia doesn't carry out a plugin's change of address in a tab that has loaded something. So a new tab takes the old one's place and number.
export async function changeBeside(chat: Chat, number: number, url: string): Promise<string> {
  const old = numbered(chat).find((one) => one.number === number)?.tab;
  if (!old) return "";
  const folded = chat.folder && !old.active ? await openInFolder(chat.folder, [url], old.id) : null;
  const id = folded?.[0] ?? ((await open(url, { background: !old.active, after: old.id, ...(old.windowId ? { windowId: old.windowId } : {}) }).catch(() => null)) as string | null);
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
    else if (loading.delete(tab.id)) for (const wait of [500, 3000]) after(wait, () => shoot(tab.id));
    soon();
  });
  closed.on(({ id }: { id: string }) => {
    shots.delete(id);
    loading.delete(id);
    if (state.current.beside?.includes(id)) soon();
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

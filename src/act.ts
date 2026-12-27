import { nap } from "./after";
import { controlsBlock, hostOf, newBlock, pageBlock, resultBlock, skillBlock } from "./claude";
import type { Control, Deed, Outcome } from "./hands";
import { address, cli, history, named, saidIt, stillOff } from "./drive";
import type { Candidate } from "./drive";
import { MOST } from "./beside";
import type { PageText } from "./page";
import { SECRET } from "./hands";
import { inside } from "./prompt";
import { cut } from "./text";
import * as pages from "./page";
import { numbered, order, short } from "./suite";
import type { Order, Suite, Thing, Told } from "./suite";
import { secondsOf } from "./transcript";
import { opens, stepOf, weight } from "./weigh";
import type { Step } from "./weigh";

export type Ask = Omit<Deed, "action"> & { action: Deed["action"] | "open" | "switch" | "press" | "other"; title?: string; control: Control; site: string; step: Step; at: number; answer: (yes: boolean, always?: boolean) => void };
export type Site = { tab: string; gone: () => string; here: () => string; front: () => boolean; still: () => Promise<string | null>; ask: (ask: Omit<Ask, "at" | "answer">) => Promise<boolean>; loading: () => boolean; asked: string; said: string[]; seen: (url: string) => boolean; tabFor: (words: string) => Candidate | null; go: (to: { url: string; id?: string }) => Promise<{ problem: string; behind: boolean }>; steer: () => Promise<unknown>; own: boolean; at: <T>(number: number, job: (there: Site) => Promise<T>) => Promise<T | null>; beside: (urls: string[]) => Promise<number[]>; readBeside: (number: number) => Promise<PageText | null>; opened: () => { number: number; url: string; title: string }[]; change: (number: number, url: string) => Promise<boolean>; shut: (number: number) => Promise<boolean>; stopped: () => boolean; suite: Suite; url: () => string; tabs: () => Candidate[]; note: (step: string) => void; readSkill: (name: string, file: string) => Promise<{ skill: string; text: string } | { error: string }>; skillsAt: (urls: string[]) => string };
type Answer = { content: ({ type: "text"; text: string } | { type: "image"; data: string; mimeType: string })[]; isError?: boolean };

export const LOOKED = "Looked at the page";
const NO_TRANSCRIPT = {
  elsewhere: "This page isn't a YouTube video, so there is no transcript to read.",
  none: "YouTube has no transcript for this video. Say so in one line, and answer from the title, the description and one see_page. Don't scroll, search the web or open tabs to make up for it unless the user asks.",
  slow: "YouTube didn't show the transcript in time. Try once more. If it fails again, say that it didn't load, not that there is none.",
};
export const MAX_TYPED = 5_000;
const CHANGED = "The page changed, so nothing was done. Call look again and use the new numbers.";
const SECRET_ONLY = "Only the user may fill that in. Nothing was done. Tell them to do it themselves.";

const say = (text: string): Answer => ({ content: [{ type: "text", text }] });
const no = (text: string): Answer => ({ content: [{ type: "text", text }], isError: true });

export function nameOf(control: Control): string {
  return control.label ? `“${control.label}”` : `a ${control.kind} with no name`;
}

export function question(ask: Ask): string {
  if (ask.title) return ask.title;
  const name = nameOf(ask.control);
  if (ask.action === "open") return "Open this address?";
  if (ask.action === "switch") return "Switch to this tab?";
  if (ask.action === "click") return `Click ${name}?`;
  if (ask.action === "return") return `Press Return in ${name}?`;
  if (ask.control.kind === "dropdown") return `Choose this in ${name}?`;
  if (ask.replace) return ask.text ? `Replace what’s in ${name} with this?` : `Clear ${name}?`;
  return `Type this in ${name}?`;
}

function past(deed: Deed, control: Control): string {
  const name = nameOf(control);
  if (deed.action === "click") return `Clicked ${name}`;
  if (deed.action === "return") return `Pressed Return in ${name}`;
  return control.kind === "dropdown" ? `Chose ${deed.text} in ${name}` : `Typed in ${name}`;
}

function doing(deed: Deed, control: Control): string {
  const name = nameOf(control);
  if (deed.action === "click") return `clicking ${name}`;
  if (deed.action === "return") return `pressing Return in ${name}`;
  return control.kind === "dropdown" ? `choosing ${deed.text} in ${name}` : `typing in ${name}`;
}

function wanted(name: string, input: Record<string, unknown>): Deed | null {
  if (name === "click") return { action: "click", text: "", replace: false };
  if (name === "press_return") return { action: "return", text: "", replace: false };
  if (name === "type" && typeof input.text === "string") return { action: "type", text: input.text, replace: input.replace === true };
  return null;
}

function trouble(outcome: Outcome | null): Answer {
  if (!outcome) return no("It isn't clear whether that worked: the page didn't answer. Call look to check before anything else, and don't just repeat it.");
  if (outcome.problem === "changed") return no(CHANGED);
  if (outcome.problem === "secret") return no(SECRET_ONLY);
  return no(`That didn't work. ${resultBlock(outcome.problem ?? "")}`);
}

// What a click or a word typed did to the page, in the page's own words. Without it a click that missed looks like one that worked.
const NEW_MOST = 1500;
export function changes(before: PageText | null, now: PageText | null): string {
  if (!before || !now) return "";
  const moved = before.url === now.url ? "" : `The address is now ${inside(now.url).slice(0, 300)}\n`;
  const old = new Set(before.text.split("\n").map((line) => line.trim()));
  const fresh = [...new Set(now.text.split("\n").map((line) => line.trim()))].filter((line) => line && !old.has(line)).join("\n");
  if (fresh) return `${moved}New words on the page:\n${newBlock(cut(fresh, NEW_MOST))}\n`;
  return moved || (before.text === now.text ? "No words on the page changed. If something should have, look closer before you go on.\n" : "");
}

async function settled(site: Site): Promise<void> {
  await nap(450);
  for (let waited = 0; site.loading() && waited < 6000; waited += 150) await nap(150);
}

const place = (url: string): Control => ({ ref: 0, kind: "site", label: "", to: url, value: "", state: "", secret: false, sign: url });
const DECLINED = "The user said no, so nothing was done. Don't try another way. Ask what they'd like instead.";

async function visit(name: string, input: Record<string, unknown>, site: Site): Promise<Answer> {
  if (site.stopped()) return no("The user stopped this.");
  const words = String(input.words ?? "");
  const tab = name === "switch_tab" ? site.tabFor(words) : null;
  if (name === "switch_tab" && !tab) return no("No other open tab matches those words. Say so, and offer to open the site instead.");
  const to = tab ? { url: tab.url } : address(String(input.url ?? ""));
  if (!to) return no("Only a plain web address that starts with https:// or http:// can be opened.");
  const host = hostOf(to.url);
  const clear = "host" in to ? named(site.asked, to) : saidIt(site.asked, words);
  if (!clear && !(await site.ask({ action: tab ? "switch" : "open", text: tab ? tab.title || tab.url : to.url, replace: false, control: place(to.url), site: to.url, step: tab || ("host" in to && opens(to, site)) ? "free" : "final" }))) {
    site.note(tab ? `You said no to switching to ${host}` : `You said no to opening ${host}`);
    return no(DECLINED);
  }
  const { problem, behind } = await site.go({ url: to.url, id: tab?.id });
  if (problem) return no(problem);
  site.note(behind ? (tab ? `Went on with ${host}` : `Opened ${host} in the background`) : tab ? `Switched to ${host}` : `Opened ${host}`);
  await settled(site);
  const skills = also(site, [to.url]);
  if (behind) return say(`The user is somewhere else now, so ${host} stays in the background. Reading, looking and scrolling work on it there, so carry on. Only clicking and typing wait until they go to that tab.${skills}`);
  return say(`Done: ${host} is in front of the user now, and the other tools work on that page. If they asked for more than this, carry on with read_page or look. If not, just say it's open.${skills}`);
}

// A site that was just opened can have a skill of its own.
function also(site: Site, urls: string[]): string {
  const skills = site.skillsAt(urls);
  return skills && `\n\n${skills}`;
}

// Several sites at once, in background tabs beside the chat. If one of them has to be asked, the question lists every address the user didn't name.
async function openTabs(input: Record<string, unknown>, site: Site): Promise<Answer> {
  if (site.stopped()) return no("The user stopped this.");
  const all = (Array.isArray(input.urls) ? input.urls : []).map((url) => address(String(url))).filter((to) => to !== null);
  if (!all.length || all.length > MOST || all.length !== (input.urls as unknown[]).length) return no(`Give 1 to ${MOST} plain web addresses that start with https:// or http://.`);
  if (!(await agreed(all, site))) return no(DECLINED);
  const hosts = hostsOf(all);
  const numbers = await site.beside(all.map((to) => to.url));
  if (!numbers.length) return no("The tabs couldn't be opened.");
  site.note(numbers.length === 1 ? `Opened ${hosts} in a new tab` : `Opened ${numbers.length} tabs: ${hosts}`);
  return say(`Opened in the background, and shown beside the chat: ${numbers.map((number, at) => `${number} is ${hostOf(all[at].url)}`).join(", ")}. To know what's on one, call read_page with its number as tab. If they only asked to open them, just say they're open.${also(site, all.map((to) => to.url))}`);
}

type To = NonNullable<ReturnType<typeof address>>;
const hostsOf = (all: To[]) => [...new Set(all.map((to) => hostOf(to.url)))].join(", ");

async function agreed(all: To[], site: Site): Promise<boolean> {
  const others = all.filter((to) => !named(site.asked, to));
  const unnamed = [...new Set(others.map((to) => to.url))];
  if (!unnamed.length) return true;
  const hosts = hostsOf(all);
  const title = unnamed.length === 1 ? "Open this address?" : `Open these ${unnamed.length} addresses?`;
  const text = unnamed.length === 1 ? unnamed[0] : unnamed.map((url, at) => `${at + 1}. ${url}`).join("\n");
  const yes = await site.ask({ action: "open", title, text, replace: false, control: place(""), site: hosts, step: others.every((to) => opens(to, site)) ? "free" : "final" });
  if (!yes) site.note(`You said no to opening ${hosts}`);
  return yes;
}

const tabCount = (many: number) => (many === 1 ? "1 tab" : `${many} tabs`);
const openNow = (site: Site) => {
  const all = site.opened();
  return all.length ? `Tabs you opened that are open now: ${all.map(({ number, url }) => `${number} is ${hostOf(url)}`).join(", ")}.` : "None of the tabs you opened is open now.";
};

// Only tabs Claude opened itself in this chat. Without numbers it means all of them.
function chosen(input: Record<string, unknown>, site: Site): { number: number; url: string; title: string }[] | null {
  const all = site.opened();
  if (input.tabs === undefined) return all.length ? all : null;
  const wanted = Array.isArray(input.tabs) ? [...new Set(input.tabs.map(Number))] : [];
  const found = wanted.flatMap((number) => all.find((tab) => tab.number === number) ?? []);
  return found.length && found.length === wanted.length ? found : null;
}

async function changeTabs(input: Record<string, unknown>, site: Site): Promise<Answer> {
  if (site.stopped()) return no("The user stopped this.");
  const tabs = chosen(input, site);
  if (!tabs) return no(`You can only change tabs you opened. ${openNow(site)}`);
  const given = Array.isArray(input.urls) ? input.urls.map((url) => address(String(url))) : [];
  const all = given.filter((to) => to !== null);
  if (!all.length || all.length !== given.length || (all.length > 1 && all.length !== tabs.length)) return no("Give one plain web address for all of them, or one for each tab in the same order.");
  if (!(await agreed(all, site))) return no(DECLINED);
  let changed = 0;
  for (const [at, { number }] of tabs.entries()) if (await site.change(number, (all[at] ?? all[0]).url)) changed += 1;
  if (!changed) return no(`Nothing was changed. ${openNow(site)}`);
  site.note(`Changed ${tabCount(changed)} to ${hostsOf(all)}`);
  return say(`${changed === tabs.length ? "Done" : `Only ${changed} of ${tabs.length} changed`}. They kept their numbers. ${openNow(site)}`);
}

const SHUT = /\b(close|shut|remove|clear|get rid of|delete|kill)\b(?! to\b)/i;
async function closeTabs(input: Record<string, unknown>, site: Site): Promise<Answer> {
  if (site.stopped()) return no("The user stopped this.");
  const tabs = chosen(input, site);
  if (!tabs) return no(`You can only close tabs you opened. ${openNow(site)}`);
  if (!SHUT.test(site.asked)) {
    const text = tabs.map(({ title, url }) => (title || url).replace(/\s+/g, " ")).join("\n");
    if (!(await site.ask({ action: "other", title: `Close ${tabCount(tabs.length)}?`, text, replace: false, control: place(""), site: [...new Set(tabs.map(({ url }) => hostOf(url)))].join(", "), step: "final" }))) {
      site.note(`You said no to closing ${tabCount(tabs.length)}`);
      return no(DECLINED);
    }
  }
  let closed = 0;
  for (const { number } of tabs) if (await site.shut(number)) closed += 1;
  if (!closed) return no(`Nothing was closed. ${openNow(site)}`);
  site.note(`Closed ${tabCount(closed)}`);
  await nap(60);
  return say(`Closed ${tabCount(closed)}. ${openNow(site)}`);
}

// Everything Ardia answers about a page passes here first: its commands can read a private box when pointed straight at it.
async function ordered(site: Site, what: Pick<Order, "kind" | "name" | "args">): Promise<Told> {
  await pages.hide(site.tab, "");
  const told = await site.suite.do(site.tab, what);
  const text = told.text && (await pages.hide(site.tab, told.text));
  return { ok: told.ok, text: text === null ? "(The page couldn't be checked for private boxes, so its answer isn't shown. Call look or read_page.)" : short(text) };
}

const called = (thing: Thing) => (thing.label ? `“${thing.label}”` : `a ${thing.kind} with no name`);
const SAID = { back: /\b(go|going|take me|head|move|jump|step) back\b|\bback (a|one) (page|step)\b|\bprevious page\b/i, forward: /\b(go|step|one page|a page) forward\b|\bnext page in history\b/i, reload: /^\W*(please )?(reload|refresh)\b|\b(reload|refresh) (it|(the|this|that|my) (page|tab|site))\b/i };
const TURNS = { back: ["Go back one page?", "Went back one page"], forward: ["Go forward one page?", "Went forward one page"], reload: ["Reload this page?", "Reloaded the page"] };

async function turn(which: keyof typeof SAID, site: Site): Promise<Answer> {
  const [title, done] = TURNS[which];
  if (!SAID[which].test(site.asked) && !(await site.ask({ action: "other", title, text: "", replace: false, control: place(site.url()), site: site.url(), step: "free" }))) {
    site.note(`You said no to ${which === "reload" ? "reloading the page" : `going ${which} one page`}`);
    return no(DECLINED);
  }
  const moved = site.here();
  if (moved) return no(moved);
  site.steer();
  await history(which, site.tab);
  site.note(done);
  await settled(site);
  return say("Done. Call read_page or look to see the page now.");
}

function titleOf({ name, bare }: Order, on: Thing[]): string {
  if (name === "press") return `Press ${bare[0].replace("Arrow", "Arrow ")}?`;
  if (name === "drag") return `Drag ${called(on[0])} to ${called(on[1])}?`;
  if (name === "select") return `Choose this in ${called(on[0])}?`;
  return `${{ dblclick: "Double-click", check: "Tick", uncheck: "Untick" }[name]} ${called(on[0])}?`;
}

function didOf({ name, bare }: Order, on: Thing[]): string {
  if (name === "press") return `Pressed ${bare[0].replace("Arrow", "Arrow ")}`;
  if (name === "drag") return `Dragged ${called(on[0])} to ${called(on[1])}`;
  if (name === "select") return `Chose ${bare.slice(1).join(", ")} in ${called(on[0])}`;
  return `${{ dblclick: "Double-clicked", check: "Ticked", uncheck: "Unticked" }[name]} ${called(on[0])}`;
}

const same = (a: Thing | undefined, b: Thing | undefined) => !!a && !!b && a.kind === b.kind && a.label === b.label;

async function handle(what: Order, site: Site): Promise<Answer> {
  const refs = what.bare.filter((_, at) => what.name !== "press" && (what.name === "select" ? at === 0 : true));
  const find = async (): Promise<(Thing | undefined)[]> => {
    const all = refs.some(numbered) ? await site.suite.now(site.tab) : null;
    const found: (Thing | undefined)[] = [];
    for (const ref of refs) found.push(numbered(ref) ? all?.get(ref) : await site.suite.item(site.tab, ref));
    return found;
  };
  const on = await find();
  if (!on.every((thing): thing is Thing => !!thing)) return no("That isn't on the page now. Run snapshot with -i again and use the new numbers.");
  if (on.some((thing) => SECRET.test(thing.label))) return no(SECRET_ONLY);
  if (what.name === "dblclick" && on[0].kind === "link") return no("That's a link. Use click, which shows the user where it goes.");
  const fits = { select: /combobox|listbox/, check: /checkbox|radio|switch/, uncheck: /checkbox|radio|switch/ }[what.name];
  if (fits && !fits.test(on[0].kind)) return no(`${what.name} doesn't work on a ${on[0].kind}. Use click or type.`);
  const title = titleOf(what, on);
  const text = what.name === "select" ? what.bare.slice(1).join("\n") : "";
  if (!(await site.ask({ action: what.name === "press" ? "press" : "other", title, text, replace: false, control: place(site.url()), site: site.url(), step: weight(what.name, on, what.name === "select" ? what.bare.slice(1) : []) }))) {
    site.note(`You said no to: ${title.slice(0, -1)}`);
    return no(DECLINED);
  }
  const moved = site.here();
  if (moved) return no(moved);
  if (refs.length) {
    const now = await find();
    if (!now.every((thing, at) => same(thing, on[at]))) return no("The page changed, so nothing was done. Run snapshot with -i again.");
  }
  site.steer();
  const told = await ordered(site, what);
  if (!told.ok) return no(`That didn't work.\n${resultBlock(told.text)}`);
  site.note(didOf(what, on));
  await settled(site);
  return say(`Done.\n${resultBlock(told.text)}`);
}

async function scroll(what: Order, site: Site, most: number, again = site.own): Promise<Answer> {
  const before = await pages.scrolled(site.tab);
  const words = what.bare.join(" ").split(" ");
  const way = words.find((word) => /^[a-z]/.test(word)) ?? "down";
  const far = words.find((word) => /^\d/.test(word)) ?? String(Math.round((before?.height ?? 800) * 0.85));
  const at = what.args.indexOf("-s");
  const told = await ordered(site, { ...what, args: [way, far, ...(at < 0 ? [] : ["-s", what.args[at + 1]])] });
  if (!told.ok) return no(`That didn't work.\n${resultBlock(told.text)}`);
  await nap(350);
  const after = await pages.scrolled(site.tab);
  if (!after) return say("Scrolled, but the page couldn't be read yet. Call see_page or read_page.");
  // A page that only just opened may still be empty, so it gets a second go.
  if (!after.moved && again) {
    await nap(1500);
    return scroll(what, site, most, false);
  }
  if (!after.moved) return say(`Nothing moved. It's already at the end that way, or that part doesn't scroll: give another part with -s.`);
  site.note(`Scrolled ${way}`);
  const more = after.end - after.at;
  return say(`Scrolled ${Math.abs(after.moved)} pixels. ${more > 4 ? `There are ${more} pixels more after this, and it may load more.` : "This is the end for now, but it may load more."} In view now, as text (see_page shows it as a picture):\n${pageBlock({ url: after.url, title: after.title, text: cut(after.text, most), length: after.text.length })}`);
}

const AT_ONCE = 3;
const steps = (list: string[]) => [...new Set(list)];

// The same in several of the tabs Claude opened, in the background and a few at a time.
async function inTabs(input: Record<string, unknown>, site: Site, job: (there: Site, most: number) => Promise<Answer>): Promise<Answer> {
  const tabs = chosen(input, site);
  if (!tabs) return no(`Only tabs you opened have a number. ${openNow(site)}`);
  const most = tabs.length === 1 ? 6000 : 1500;
  const notes: string[][] = [];
  const answers: Answer[] = [];
  const one = async (at: number) => {
    notes[at] = [];
    answers[at] = (await site.at(tabs[at].number, (there) => job({ ...there, note: (step) => void notes[at].push(step) }, most)).catch(() => null)) ?? no("That tab was closed or can't be read.");
  };
  for (let at = 0; at < tabs.length; at += AT_ONCE) await Promise.all(tabs.slice(at, at + AT_ONCE).map((_, more) => one(at + more)));
  for (const step of steps(notes.flat())) {
    const where = notes.flatMap((list, at) => (list.includes(step) ? [tabs[at]] : []));
    site.note(where.length === 1 ? `${step} on ${hostOf(where[0].url)}` : `${step} in ${where.length} tabs`);
  }
  if (tabs.length === 1) return answers[0];
  const content = answers.flatMap((answer, at) => answer.content.map((part) => (part.type === "text" ? { ...part, text: `Tab ${tabs[at].number}${answer.isError ? " failed" : ""}: ${part.text}` } : part)));
  return { content, ...(answers.every((answer) => answer.isError) ? { isError: true } : {}) };
}

// On the chat's own page no page goes along, but there may be tabs to work on.
const orTabs = (problem: string, site: Site) => (site.tab || !site.opened().length ? problem : `No page is attached, so say which of your tabs you mean by number. ${openNow(site)}`);

async function suite(input: Record<string, unknown>, site: Site, most = 0): Promise<Answer> {
  const name = String(input.command ?? "");
  if (name === "tabs") {
    const lines = site.tabs().slice(0, 100).map((tab) => `${tab.title || "No title"} (${hostOf(tab.url)})`);
    return say(resultBlock(lines.join("\n") || "No other tabs are open."));
  }
  const what = order(name, input.args);
  if (typeof what === "string") return no(what);
  if (input.tabs !== undefined && !most) {
    if (what.kind === "ask" && !(Array.isArray(input.tabs) && input.tabs.length === 1)) return no("Do this in one tab at a time.");
    return inTabs(input, site, (there, each) => suite(input, there, each));
  }
  const problem = what.kind === "ask" ? site.here() : site.gone();
  if (problem) return no(orTabs(problem, site));
  if (name === "back" || name === "forward" || name === "reload") return turn(name, site);
  if (what.kind === "ask") return handle(what, site);
  if (name === "wait" && /^\d+$/.test(what.bare[0] ?? "")) {
    await nap(Number(what.bare[0]));
    return say("Waited.");
  }
  if (what.kind === "move" && name !== "snapshot") {
    const held = site.steer();
    if (site.own) await held;
  }
  if (name === "scroll") return scroll(what, site, most || 6000);
  const got = await ordered(site, what);
  const told = most ? { ...got, text: cut(got.text, most * 2) } : got;
  if (told.ok && name === "read") site.note("Scrolled through the page");
  return told.ok ? say(resultBlock(told.text || "(nothing)")) : no(`That didn't work.\n${resultBlock(told.text)}`);
}

// Said before the user is asked anything, and also when it turns out on the way.
const OFF =
  "Ardia's Command Line plugin is off, so scrolling, keys and the other page commands don't work. Do what you can with the other tools. If that isn't enough, tell the user in one line that this works once they turn on Command Line in Ardia's Settings › Plugins.";
async function ardia(input: Record<string, unknown>, site: Site): Promise<Answer> {
  if (!["tabs", "wait"].includes(String(input.command)) && (await stillOff())) return no(OFF);
  const answer = await suite(input, site).catch((error) => {
    if (cli.on === false) return no(OFF);
    throw error;
  });
  const [part] = answer.content;
  return answer.isError && cli.on === false && !(part.type === "text" && part.text === DECLINED) ? no(OFF) : answer;
}

export async function use(name: string, input: Record<string, unknown>, site: Site): Promise<Answer> {
  if (name === "read_skill") {
    if (site.stopped()) return no("The user stopped this.");
    const got = await site.readSkill(String(input.name ?? ""), String(input.file ?? "").trim());
    if ("error" in got) return no(got.error);
    site.note(`Used skill: ${got.skill}`);
    return say(skillBlock(got.skill, got.text));
  }
  if (name === "open_site" || name === "switch_tab") return visit(name, input, site);
  if (name === "open_tabs") return openTabs(input, site);
  if (name === "change_tabs") return changeTabs(input, site);
  if (name === "close_tabs") return closeTabs(input, site);
  if (name === "read_page" && input.tab !== undefined) {
    const page = await site.readBeside(Number(input.tab));
    return page ? say(pageBlock(page)) : no(`That tab is closed or can't be read. ${openNow(site)}`);
  }
  if (name === "see_page" && input.tab !== undefined) return inTabs({ tabs: [input.tab] }, site, (there) => use(name, {}, there));
  if (name === "read_transcript" && input.tab !== undefined) return inTabs({ tabs: [input.tab] }, site, (there) => use(name, { from: input.from }, there));
  if (name === "ardia") return ardia(input, site);
  const deed = wanted(name, input);
  const problem = deed ? site.here() : site.gone();
  if (problem) return no(orTabs(problem, site));
  if (name === "look") {
    const list = await pages.lookAround(site.tab);
    return list ? say(controlsBlock(list)) : no("The page couldn't be read.");
  }
  if (name === "see_page") {
    const now = site.front() || site.own;
    const data = now ? await pages.picture(site.tab) : await site.still();
    if (data === pages.PRIVATE) return no("There's something in a private box on the screen, like a card number or a code, so no picture is taken. Say so, and answer from the page's words.");
    if (!data) return no("The page couldn't be pictured. Say so, and answer from its words.");
    site.note(LOOKED);
    return { content: [{ type: "image", data, mimeType: "image/jpeg" }, { type: "text", text: site.own ? "This is how that tab looks now." : now ? "This is the part of the page the user can see now." : "This is how the page looked when the user asked. They have another tab in front now." }] };
  }
  if (name === "read_transcript") {
    const got = await pages.transcript(site.tab, secondsOf(String(input.from ?? "")));
    if (!got || "problem" in got) return no(NO_TRANSCRIPT[got?.problem ?? "slow"]);
    site.note("Read the transcript");
    const more = got.next ? `\nThe transcript goes on after this. Call read_transcript with from "${got.next}" for the next part.` : "";
    return say(`${pageBlock({ url: got.url, title: `Transcript of ${got.title}`, text: got.text, length: got.text.length })}${more}`);
  }
  if (name === "read_page") {
    const page = await pages.readPage(site.tab);
    return page ? say(pageBlock(page)) : no("The page couldn't be read.");
  }
  if (!deed) return no("That isn't something you can do here.");
  if (deed.text.length > MAX_TYPED) return no(`That's too long to type at once. Keep it under ${MAX_TYPED} characters.`);
  const control = await pages.checkControl(site.tab, Number(input.ref));
  if (!control) return no(CHANGED);
  if (control.kind === "file picker" || (control.secret && deed.action !== "click")) return no(SECRET_ONLY);
  if (deed.action !== "click" && control.kind !== "text box" && !(control.kind === "dropdown" && deed.action === "type")) return no("That isn't a text box.");
  // Nothing to replace in an empty box, and what you type there in the meantime stays.
  if (control.kind === "text box" && !control.value) deed.replace = false;
  const allowed = await site.ask({ ...deed, control, site: control.sign.split(" | ")[0], step: stepOf(deed, control, input.final === true) });
  if (!allowed) {
    site.note(`You said no to ${doing(deed, control)}`);
    return no(DECLINED);
  }
  const moved = site.here();
  if (moved) return no(moved);
  site.steer();
  const front = site.front();
  const before = await pages.readPage(site.tab);
  const outcome = await pages.act(site.tab, control, deed);
  if (!outcome?.done) return trouble(outcome);
  site.note(past(deed, control));
  await settled(site);
  const left = site.gone();
  if (left) return say(`Done. ${left}`);
  // A link that opens a tab of its own leaves this page as it was.
  if (front && deed.action !== "type" && !site.front()) return say("Done. It opened in a new tab, which is in front of the user now. To go on there, call switch_tab with words from its name. list_tabs shows them.");
  const [list, now] = await Promise.all([pages.lookAround(site.tab), pages.readPage(site.tab)]);
  return say(`Done. ${deed.action === "type" ? "" : changes(before, now)}This is what you can click and type in now.\n${list ? controlsBlock(list) : "(It couldn't be read yet. Call look in a moment.)"}`);
}

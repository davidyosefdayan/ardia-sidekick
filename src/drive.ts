import { exit, kill, output } from "ardia/process";
import { after, cancel } from "./after";
import { start } from "./programs";

const HOLD = 300;
const LONG = 8_000;
const MOST_OUT = 200_000;
export const ICON = "symbol:bubble.left";

// Ardia gives plugins no call for its blue ring, for naming a tab or for its page commands, so these go through its own `ardia` command.
// It is always started with a list of arguments, never a shell line, and src/suite.ts decides what Claude may ask of it.
type Ran = { code: number | null; out: string };
type Job = { out: string; code?: number | null; end?: (ran: Ran) => void };
const jobs = new Map<number, Job>();
let starting = 0;
let listening = false;

function listen(): void {
  if (listening) return;
  listening = true;
  // A quick command can answer before its number is known here.
  const jobFor = (id: number) => {
    let job = jobs.get(id);
    if (!job && starting) jobs.set(id, (job = { out: "" }));
    return job;
  };
  output.on(({ id, data }: { id: number; data: string }) => {
    const job = jobFor(id);
    if (job && job.out.length < MOST_OUT) job.out += data;
  });
  exit.on(({ id, code }: { id: number; code: number | null }) => {
    const job = jobFor(id);
    if (!job) return;
    job.code = code;
    job.end?.({ code: code ?? 1, out: job.out });
  });
}

export const stop = (pid: number): Promise<unknown> => Promise.resolve(kill(pid));

export async function run(args: string[], most = LONG, started?: (pid: number) => void): Promise<Ran> {
  listen();
  starting += 1;
  let id = 0;
  try {
    ({ id } = await start("ardia", args));
  } finally {
    starting -= 1;
    if (!starting) for (const [other, job] of jobs) if (other !== id && !job.end) jobs.delete(other);
  }
  const job = jobs.get(id) ?? { out: "" };
  jobs.set(id, job);
  started?.(id);
  const ran = await new Promise<Ran>((resolve) => {
    if (job.code !== undefined) return resolve({ code: job.code ?? 1, out: job.out });
    const late = after(most, () => {
      void stop(id).catch(() => {});
      resolve({ code: null, out: job.out });
    });
    job.end = (ran) => {
      cancel(late);
      resolve(ran);
    };
  });
  jobs.delete(id);
  return ran;
}

async function ardia(method: "apply" | "tabs.hold" | "tabs.release" | "tabs.back" | "tabs.forward" | "tabs.reload", params: object): Promise<void> {
  const { code } = await run(["call", method, "--params", JSON.stringify(params)]);
  if (code !== 0) throw new Error(`ardia ${method} didn't work.`);
}

export const history = (which: "back" | "forward" | "reload", tab: string): Promise<void> => ardia(`tabs.${which}`, { tab });

// The ring shows around a tab that is held. Only a tab Claude is steering is held, never one it only reads.
// Held live, a tab goes on drawing behind the others, so a feed there keeps loading while it is scrolled.
export const ring = (who: string, tabs: string[]): Promise<void> => ardia("tabs.hold", { session: who, tabs, seconds: HOLD, live: true });
export const unring = (who: string): Promise<void> => ardia("tabs.release", { session: who });

export async function nameTab(tab: string, title: string | null): Promise<void> {
  const name = [...(title ?? "").replace(/[\p{Cc}\s]+/gu, " ").trim()].slice(0, 80).join("") || null;
  await ardia("apply", { ops: [{ op: "tab.rename", tab, title: name }] });
  await ardia("apply", { ops: [{ op: "tab.icon", tab, icon: name && ICON }] }).catch(() => {});
}

const KNOWN: { [word: string]: string[] } = {
  fb: ["facebook.com"],
  messenger: ["messenger.com", "facebook.com"],
  ig: ["instagram.com"],
  insta: ["instagram.com"],
  yt: ["youtube.com"],
  x: ["x.com"],
  twitter: ["x.com", "twitter.com"],
  gmail: ["mail.google.com"],
  drive: ["drive.google.com"],
  docs: ["docs.google.com"],
  sheets: ["docs.google.com"],
  calendar: ["calendar.google.com"],
  maps: ["maps.google.com", "google.com"],
  wiki: ["wikipedia.org"],
  wikipedia: ["wikipedia.org"],
  twitch: ["twitch.tv"],
  hn: ["news.ycombinator.com"],
  hackernews: ["news.ycombinator.com"],
  nyt: ["nytimes.com"],
  newyorktimes: ["nytimes.com"],
  bbc: ["bbc.com", "bbc.co.uk"],
  arxiv: ["arxiv.org"],
  telegram: ["web.telegram.org", "telegram.org"],
  npm: ["npmjs.com"],
  huggingface: ["huggingface.co"],
};
const ASKS = /\b(open|go|goto|visit|switch|show|bring|pull|launch|load|take|jump|back|move|head|check|search|find|look|watch|play|change|swap|replace|turn|redirect|navigate)\b/i;
const PLAIN = new Set("the this that then there here and for with from into about page post site website web tab tabs link links open visit switch show bring pull launch load take jump back move head check search find look watch play first second third last next new news image images photo photos video videos picture story article comment profile account message messages login sign click type read what when where which who why how please can you his her their your one two all any some more now again just also change swap replace turn redirect navigate them these those they four five six seven eight".split(" "));
const SHAPE = new Set("search results result query q k s p www web html en us watch maps explore home inbox mail u 0 r tag tags all wiki".split(" "));

export const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);
// Words in front of a site's own name can carry something along, so they have to be plain ones or the user's own.
const FRONT = new Set(["www", "m", "mobile", "web", "app", "en"]);
export const at = (host: string, domain: string, own: Set<string>) => under(host, domain) && host.slice(0, -domain.length).split(".").every((part) => !part || FRONT.has(part) || own.has(part));

// A web address with nothing hidden in it, or null. "facebook.com@other.site" and the like are refused.
export function address(raw: string): { url: string; host: string; port: string; rest: string } | null {
  const text = raw.trim();
  if (!text || text.length > 2000 || /[\s\\\p{Cc}]/u.test(text)) return null;
  const parts = /^(https?):\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*)(:\d{1,5})?(?:([/?#].*))?$/i.exec(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  if (!parts) return null;
  const host = parts[2].toLowerCase();
  if (!host.includes(".") && host !== "localhost") return null;
  return { url: `${parts[1].toLowerCase()}://${host}${parts[3] ?? ""}${parts[4] ?? "/"}`, host, port: parts[3] ?? "", rest: parts[4] ?? "" };
}

export function decoded(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "));
  } catch {
    return text;
  }
}

// True only when the user's own message names the site and everything else in the address. The others are weighed in src/weigh.ts.
export function named(asked: string, to: { host: string; port?: string; rest: string }): boolean {
  const said = words(asked);
  const own = new Set(said);
  const asks = ASKS.test(asked) || said.length <= 4;
  if (!asks || (to.port && !asked.includes(to.port))) return false;
  // Not what comes after an @: that is somebody's mail address.
  const typed = asked.toLowerCase().match(/(?<![@\w.-])(?:localhost\b|[a-z0-9-]+(?:\.[a-z0-9-]+)+)/g) ?? [];
  const joined = said.flatMap((word, index) => [word, word + (said[index + 1] ?? ""), word + (said[index + 1] ?? "") + (said[index + 2] ?? "")]);
  const site =
    typed.some((domain) => at(to.host, domain.replace(/^www\./, ""), own)) ||
    (ASKS.test(asked) && (joined.some((word) => (Object.hasOwn(KNOWN, word) ? KNOWN[word] : []).some((domain) => at(to.host, domain, own))) || joined.some((word) => word.length > 2 && !PLAIN.has(word) && at(to.host, `${word}.com`, own))));
  if (!site) return false;
  if (!to.rest || asked.includes(to.rest)) return true;
  // Marks, capitals and repeats could carry something along too.
  const rest = decoded(to.rest).replace(/_/g, " "), parts = words(rest), extra = parts.filter((word) => !own.has(word));
  const plain = !/[^\p{L}\p{N}/?#&=.+\- ]|[^\p{L}\p{N}]{3}/u.test(rest) && rest.split(/[^\p{L}\p{N}]+/u).every((word) => word.slice(1) === word.slice(1).toLowerCase() || asked.includes(word));
  return plain && new Set(parts).size === parts.length && extra.length <= 4 && extra.every((word) => SHAPE.has(word));
}

export type Candidate = { id: string; url: string; title: string };

export function matching<T extends Candidate>(wanted: string, tabs: T[]): T | null {
  const parts = words(wanted).filter((word) => !["the", "my", "tab", "page"].includes(word));
  if (!parts.length) return null;
  const fits = (tab: T, word: string) => {
    const host = address(tab.url)?.host ?? "";
    return words(`${tab.title} ${host}`).some((other) => other.startsWith(word)) || (Object.hasOwn(KNOWN, word) ? KNOWN[word] : []).some((domain) => under(host, domain));
  };
  return tabs.find((tab) => parts.every((word) => fits(tab, word))) ?? null;
}

export function saidIt(asked: string, wanted: string): boolean {
  const said = new Set(words(asked));
  const parts = words(wanted);
  return parts.length > 0 && ASKS.test(asked) && parts.every((word) => said.has(word)) && parts.some((word) => word.length > 1 && !PLAIN.has(word));
}

import { run, stop } from "./drive";

// Ardia's own page commands, straight from its command line, each with the options it may use here.
// "look" only reads. "move" scrolls or points, so the ring shows. "ask" does something, so the user allows it first.
// What isn't listed is off: scripts, cookies, saved logins, storage, network traffic, uploads, downloads and raw values of boxes.
type Kind = "look" | "move" | "ask";
type Rule = { kind: Kind; least: number; most: number; flags?: string; values?: string };
const RULES: Record<string, Rule> = {
  scroll: { kind: "move", least: 0, most: 2, values: "-s" },
  scrollintoview: { kind: "move", least: 1, most: 1 },
  hover: { kind: "move", least: 1, most: 1 },
  read: { kind: "move", least: 0, most: 0, flags: "--scroll", values: "-s --limit --match" },
  snapshot: { kind: "move", least: 0, most: 2, flags: "-i -c -u --all --fold", values: "-d -s" },
  form: { kind: "look", least: 0, most: 0, flags: "--all", values: "-s" },
  wait: { kind: "look", least: 0, most: 1, flags: "--exact", values: "--text --state --load" },
  links: { kind: "look", least: 0, most: 1, values: "--limit" },
  query: { kind: "look", least: 1, most: 1, flags: "--all", values: "--fields --field --limit" },
  text: { kind: "look", least: 0, most: 1 },
  is: { kind: "look", least: 2, most: 2 },
  styles: { kind: "look", least: 1, most: 1, values: "--property" },
  console: { kind: "look", least: 0, most: 0 },
  press: { kind: "ask", least: 1, most: 1 },
  dblclick: { kind: "ask", least: 1, most: 1 },
  drag: { kind: "ask", least: 2, most: 2, flags: "--before --after" },
  select: { kind: "ask", least: 2, most: 12 },
  check: { kind: "ask", least: 1, most: 1 },
  uncheck: { kind: "ask", least: 1, most: 1 },
  back: { kind: "ask", least: 0, most: 0 },
  forward: { kind: "ask", least: 0, most: 0 },
  reload: { kind: "ask", least: 0, most: 0 },
};
export const COMMANDS = Object.keys(RULES);
// Return, Space and Delete work on whatever is in focus, and the question couldn't say what that is: click, press_return and type name it.
const KEY = /^(Shift\+)?(Tab|Escape|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right))$/;
const REF = /^@e\d+$/;
const MOST = 2000;
const WAIT = 8_000;

export type Order = { name: string; kind: Kind; args: string[]; bare: string[] };

export function order(name: string, given: unknown): Order | string {
  const rule = Object.hasOwn(RULES, name) ? RULES[name] : null;
  if (!rule) return `${name || "That"} isn't one of the commands you can use here.`;
  const list = given === undefined || given === null ? [] : given;
  if (!Array.isArray(list) || list.length > 24 || !list.every((arg) => (typeof arg === "string" || typeof arg === "number") && String(arg).length <= MOST)) return "args has to be a short list of texts.";
  const args = list.map(String);
  const flags = rule.flags?.split(" ") ?? [];
  const values = rule.values?.split(" ") ?? [];
  const bare: string[] = [];
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (values.includes(arg)) {
      const value = args[++at];
      if (value === undefined || value.startsWith("-")) return `${arg} needs a value after it.`;
    } else if (arg.startsWith("-") && !flags.includes(arg)) return `${name} can't use ${arg.slice(0, 40)} here.`;
    else if (!arg.startsWith("-")) bare.push(arg);
  }
  if (bare.length < rule.least || bare.length > rule.most) return `${name} was given the wrong number of things to work on.`;
  if (name === "read" && !args.includes("--scroll")) return "Use read_page to read the page. read here is only for --scroll.";
  if (name === "snapshot" && bare.length && bare[0] !== "find") return "snapshot takes only options, or find and some words.";
  if (name === "scroll" && !/^(up|down|left|right)?( ?\d{1,5})?$/.test(bare.join(" "))) return "scroll takes up, down, left or right, then how many pixels.";
  if (name === "wait" && /^\d+$/.test(bare[0] ?? "") && Number(bare[0]) > WAIT) return `Wait at most ${WAIT} ms at a time.`;
  if (name === "press" && !KEY.test(bare[0])) return "Only Escape, Tab, the arrows, Home, End, PageUp and PageDown can be pressed. Use type for text and to clear a box, press_return for Return and click for a button.";
  const refs = ["dblclick", "select", "check", "uncheck"].includes(name) ? bare.slice(0, 1) : [];
  if (!refs.every((ref) => REF.test(ref))) return `${name} works on an @e number from snapshot. Run snapshot with -i first.`;
  return { name, kind: rule.kind, args, bare };
}

export type Thing = { kind: string; label: string };
export function things(snapshot: string): Map<string, Thing> {
  const found = new Map<string, Thing>();
  for (const line of snapshot.split("\n")) {
    const match = /^\s*- ([a-z]+)(?: "(.*)")? \[(?:[^\]]*, )?ref=(e\d+)\]/i.exec(line);
    if (match) found.set(`@${match[3]}`, { kind: match[1], label: match[2] ?? "" });
  }
  return found;
}

export const numbered = (ref: string): boolean => REF.test(ref);
export { short };
export type Told = { ok: boolean; text: string };
const MOST_TOLD = 14_000;
const short = (text: string) => (text.length > MOST_TOLD ? `${text.slice(0, MOST_TOLD)}\n(Cut here: ask for a smaller part of the page.)` : text);
const tidy = (text: string) =>
  text
    .split("\n")
    .filter((line) => !/^<<<(END_)?UNTRUSTED_PAGE_CONTENT nonce=/.test(line) && !/^\s*remedy: /.test(line))
    .join("\n")
    .trim();

// What is typed in a box isn't told here: Ardia also looks into frames of other sites, where nothing can check if it is private.
const BOX = /^(\s*)- (textbox|searchbox|spinbutton|combobox)\b.*?\]/;
export function unfilled(list: string): string {
  let inside = -1;
  const out: string[] = [];
  for (const line of list.split("\n")) {
    const deep = line.length - line.trimStart().length;
    if (inside >= 0 && (deep > inside || !/^\s*- /.test(line)) && !/^\s*- option\b/.test(line)) continue;
    const box = BOX.exec(line);
    inside = box ? box[1].length : -1;
    const options = box && / \[options: .*\]$/.exec(line)?.[0];
    out.push(!box ? line : line.length > box[0].length && !options ? `${box[0]} (has something in it)` : line);
  }
  return out.join("\n");
}

// One command session for each answer, so its numbers stay good. A plain look gets its own, gone at once: a session that stays draws the ring.
export class Suite {
  private tab = "";
  private open = false;
  private closed = false;
  private pid = 0;
  private looks = 0;
  constructor(private session: string) {}

  private async go(session: string, args: string[], most: number): Promise<Told> {
    if (this.closed) return { ok: false, text: "The user stopped this." };
    const { code, out } = await run(["browse", "--session", session, ...args], most, (pid) => {
      this.pid = pid;
      if (this.closed) void stop(pid).catch(() => {});
    });
    this.pid = 0;
    return code === null ? { ok: false, text: "That took too long, so it was stopped. It may have worked in part: check the page before trying again." } : { ok: code === 0, text: tidy(out) };
  }

  async do(tab: string, { kind, name, args }: Pick<Order, "kind" | "name" | "args">): Promise<Told> {
    const session = kind === "look" ? `${this.session}-look${++this.looks}` : this.session;
    if (kind === "look" || this.tab !== tab) {
      if (kind !== "look") this.open = true;
      const got = await this.go(session, ["tab", tab], WAIT);
      if (!got.ok) return got;
      if (kind !== "look") this.tab = tab;
    }
    const words = name === "text" ? ["get", "text", ...(args.length ? args : ["body"])] : [name, ...args];
    // Ardia answers a list it gave before with "no changes", but the last one may have been only for this file.
    if (name === "snapshot" && args[0] !== "find" && !args.includes("--full")) words.push("--full");
    const told = await this.go(session, [...words, ...(name === "wait" || name === "read" ? ["--timeout", String(WAIT)] : [])], WAIT * 2);
    if (kind === "look") void run(["browse", "--session", session, "close"], WAIT).catch(() => {});
    return name === "snapshot" || name === "form" ? { ...told, text: unfilled(told.text) } : told;
  }

  // What a selector points at, for the things that have no number.
  async item(tab: string, sel: string): Promise<Thing | undefined> {
    const told = await this.do(tab, { kind: "ask", name: "text", args: [sel] });
    const label = told.text.replace(/\s+/g, " ").trim().slice(0, 80);
    return told.ok && label ? { kind: "item", label } : undefined;
  }

  // The things on the page as they are right now, so the question names what will really be touched.
  async now(tab: string): Promise<Map<string, Thing>> {
    const told = await this.do(tab, { kind: "ask", name: "snapshot", args: ["-i", "--full"] });
    return told.ok ? things(told.text) : new Map();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.pid) void stop(this.pid).catch(() => {});
    if (this.open) void run(["browse", "--session", this.session, "close"], WAIT).catch(() => {});
  }
}

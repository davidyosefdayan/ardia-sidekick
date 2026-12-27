import { readFileSync } from "node:fs";

// What it doesn't do twice: writing down what was just read, looking for Ardia's command, going through the tabs, and reading a list from its top.
const G = globalThis as any;
G.__quiet = true;
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : JSON.stringify(more));
};
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const until = async (there: () => boolean) => {
  for (let tries = 0; tries < 400 && !there(); tries++) await wait(5);
};
{
  const source = readFileSync(process.env.RT!, "utf8").replace("__MAX_NODES__", "50000").replace("__FLUENT__", "[]").replace(/const G = globalThis;/, "const G = arguments[0]; ");
  const inside: any = { __ardiaNative: new Proxy({}, { get: () => () => 0 }) };
  new Function("globalThis", "__ardiaNative", source)(inside, inside.__ardiaNative);
  G.__ui = inside.__ardiaUi;
}

// Ardia starts again, and everything is as it was left.
const CHAT = "ardia://plugin/ardia-sidekick/chat";
const profile = { id: "default", color: "green", theme: null, default: true };
const site = { id: "site", url: "https://example.com/", title: "Example", favicon: null, private: false, loading: false, active: true, windowId: "w" };
const chatTabs = ["Story", "Ferries"].map((title, at) => ({ id: `t${at}`, url: CHAT, title, favicon: null, private: false, loading: false, windowId: "w" }));
const page = { id: "p", url: "https://news.example/", title: "Storm warning", favicon: null, private: false, loading: false, windowId: "w" };
G.__kv = {};
G.__tab = site;
G.__told = { "profiles.list": [profile], "settings.get": { addressBar: "sidebar", tabLayout: "sidebar", interfaceStyle: "classic", glassTintWithTheme: false, glassTintAmount: 0 } };
const { barAbove, hueFrom } = await import("../src/look.ts");
const hue = hueFrom(profile);
Object.assign(G.__kv, {
  open: "false",
  look: JSON.stringify({ above: false, classic: true, tint: 0, hues: { default: hue, "": hue } }),
  tabs: JSON.stringify({ t0: { chat: "a", name: "Story" }, t1: { chat: "b", name: "Ferries" } }),
});
for (const [id, title] of [["a", "Story"], ["b", "Ferries"]]) G.__kv[`chat:${id}`] = JSON.stringify({ id, title, session: "", updatedAt: 1, messages: [{ role: "user", text: title, at: 1 }, { role: "assistant", text: "ok", at: 1, endedAt: 2 }] });
const before = { ...G.__kv };
let through = 0;
Object.defineProperty(G, "__more", { get: () => (through++, [...chatTabs, page]) });
const host = await import("./host.ts");
const { newChat, state } = await import("../src/chat.ts");
const { show } = await import("../src/main.ts");
await wait(400);
const wrote = () => Object.keys(G.__sets ?? {}).filter((name) => ["open", "look", "tabs"].includes(name));
ok("a start with nothing new writes nothing down", !wrote().length && ["open", "look", "tabs"].every((name) => G.__kv[name] === before[name]), [G.__sets, G.__kv]);
ok("and is as it was left", state.chats.length === 2 && !state.open && !barAbove(), [state.chats.length, state.open, barAbove()]);
show(true);
await wait(20);
ok("opened by you: that is written", G.__kv.open === "true" && G.__sets.open === 1, G.__sets);
(G.__gone ??= []).push("t1");
host.closed.emit({ id: "t1" });
await wait(20);
ok("a closed chat tab too", G.__sets.tabs === 1 && Object.keys(JSON.parse(G.__kv.tabs)).join() === "t0", G.__kv.tabs);
G.__told["profiles.list"] = [{ ...profile, color: "red" }];
const { askLook } = await import("../src/look.ts");
const clock = Date.now;
Date.now = () => clock() + 10_000;
await askLook(() => {});
Date.now = clock;
await wait(20);
ok("and a new theme", G.__sets.look === 1 && JSON.parse(G.__kv.look).hues.default.logo[0] > 0.7, G.__kv.look);

// Only the keys that pick from the list go through the tabs. Drawing the list does it once more.
const { hearKey } = await import("../src/typing.tsx");
const { mention } = await import("../src/mention.ts");
const press = (key: string) => hearKey({ key, keyChar: key.length === 1 ? key : null, held: false, modifiers: { shift: false, control: false, alt: false, platform: false } } as never);
const looksFor = (job: () => void) => {
  through = 0;
  job();
  return through;
};
state.redraw = null;
state.keys = true;
press("@");
ok("letters after an @ don't go through the tabs", looksFor(() => [..."st"].forEach(press)) === 0 && state.draft === "@st", [through, state.draft]);
ok("the list is there all the same", mention()?.tabs[0]?.id === "p", mention());
ok("the arrows do", looksFor(() => press("down")) > 0);
press("enter");
ok("and Return picks the tab", state.draft === "@Storm warning " && state.added[0]?.id === "p", [state.draft, state.added]);
newChat();
state.keys = true;
press("@");
press("escape");
press("s");
ok("closed with Escape, it stays closed for that word", mention() === null && state.draft === "@s", state.draft);
["backspace", "backspace", "@", "s"].forEach(press);
ok("but not for a new one, however fast it is typed", mention()?.tabs[0]?.id === "p", [state.draft, state.mention]);

// Ardia's command isn't there.
const { cli, stillOff, watchCli } = await import("../src/drive.ts");
const { run } = await import("../src/drive.ts");
const now = performance.now.bind(performance);
let later = 0;
performance.now = () => now() + later;
G.__missing = ["ardia"];
G.__at = "";
await wait(20);
const { lookAgain } = await import("../src/programs.ts");
lookAgain();
await run(["call", "profiles.list"]).catch(() => {});
G.__tried = [];
const answers = await Promise.all([1, 2, 3, 4, 5].map(() => stillOff()));
ok("five commands at once look for it once", answers.every(Boolean) && G.__tried.length === 4 && G.__tried[1] === "/Users/me/.local/bin/ardia", G.__tried);
await stillOff();
ok("one right after them doesn't look again", G.__tried.length === 4, G.__tried);
later += 2_100;
await stillOff();
ok("a moment later one does", G.__tried.length === 8, G.__tried.length);

// The notice stays there for a while. Its two pauses are over at once here.
const real = globalThis.setTimeout;
const pauses: number[] = [];
(globalThis as any).setTimeout = (job: () => void, ms = 0, ...more: unknown[]) => {
  if (ms !== 5_000 && ms !== 20_000) return real(job, ms, ...(more as []));
  pauses.push(ms);
  later += ms;
  return real(job, 0);
};
const soon = cli.changed;
let drawing = true;
cli.changed = () => void (drawing && watchCli());
later += 60_000;
watchCli();
await until(() => pauses.length >= 15);
ok("every 5 s for a minute, then every 20 s", pauses.slice(0, 12).every((ms) => ms === 5_000) && pauses.slice(12, 15).every((ms) => ms === 20_000), pauses);
drawing = false;
await wait(60);
const ended = pauses.length;
await wait(60);
ok("not once the notice is gone", pauses.length === ended, pauses);
later += 60_000;
drawing = true;
watchCli();
await wait(5);
ok("quick again for a new one", pauses[ended] === 5_000, pauses.slice(ended));
G.__missing = [];
G.__told["profiles.list"] = [profile];
await until(() => cli.on !== false);
ok("and it's found once it is there", (cli.on as boolean | null) === true);
(globalThis as any).setTimeout = real;
performance.now = now;
cli.changed = soon;

// A long list without an empty line in it, as it comes in.
const { Rich, stableLength } = await import("../src/rich.tsx");
const { blocks } = await import("../src/markdown.ts");
const rows = Array.from({ length: 100 }, (_, at) => `${at + 1}. Row ${at + 1} of them`);
const list = rows.join("\n");
ok("all rows of a list are settled but the one coming in and the one above it", stableLength(list) === rows.slice(0, 98).join("\n").length, stableLength(list));
ok("a row that isn't whole yet doesn't settle anything", stableLength("- a\n- b") === 0 && stableLength("- a\n- b\n") === 3, [stableLength("- a\n- b"), stableLength("- a\n- b\n")]);
ok("not below what can be a table", stableLength("a | b\n- | -\n1 | 2") === 0, stableLength("a | b\n- | -\n1 | 2"));
ok("not in a code block", stableLength("```\n- a\n- b\n- c\n") === 0);

const widths = (source: string, owner: object): string[] => {
  const seen: string[] = [];
  const go = (node: any): void => {
    if (!node || typeof node !== "object" || !node.$c) return;
    const look = JSON.stringify([node.$s, node.$p]);
    if (/text-right/.test(look)) seen.push(/w-\[([\d.]+)px\]/.exec(look)?.[1] ?? "?");
    node.$c.forEach(go);
  };
  go(Rich({ owner, source, growing: true }));
  return seen;
};
const owner = {};
let uneven = "";
for (let at = 1; at <= 12; at++) {
  for (const source of [`${rows.slice(0, at).join("\n")}`, `${rows.slice(0, at).join("\n")}\n`]) {
    const all = widths(source, owner);
    if (all.length !== at || new Set(all).size !== 1) uneven ||= `${at}: ${all.join()}`;
  }
}
ok("the numbers of a growing list line up, also from 9 to 10", !uneven, uneven);

// Cut anywhere, it reads the same as in one go.
const LINES = ["- one two", "  - nested", "    more of it", "1. first", "10. tenth", "2) b", "text here", "", "```js", "- in code", "```", "- ```js", "| a | b |", "|---|---|", "- | - |", "- a | b", "| 1 | 2 |", "> said", "---", "* * *", "# Head", "- [ ] todo **bold", "still** bold", "  indented", "- a\r"];
let seed = 7;
const any = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
const plain = (all: object[]) => JSON.stringify(all.map((block) => ({ ...block, digits: 0 })));
let cuts = 0;
let odd = "";
for (let run = 0; run < 3000; run++) {
  const source = Array.from({ length: 3 + any(9) }, () => LINES[any(LINES.length)]).join("\n");
  const cut = stableLength(source);
  if (!cut) continue;
  cuts++;
  if (plain([...blocks(source.slice(0, cut)), ...blocks(source.slice(cut))]) !== plain(blocks(source))) odd ||= source;
}
ok("cut where it is settled, it reads the same", cuts > 1000 && !odd, [cuts, odd]);

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

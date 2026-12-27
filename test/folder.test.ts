import { readFileSync } from "node:fs";

// Claude's tabs in one folder for each chat, and the notice while Ardia's Command Line plugin is off.
const G = globalThis as any;
G.__quiet = true;
G.__folders = [];
G.__tab = { id: "1", url: "https://example.com/", title: "Example", favicon: null, private: false, loading: false, windowId: "w-1" };
let bad = 0;
const ok = (name: string, cond: boolean, extra: unknown = "") => {
  if (!cond) bad++;
  console.log(cond ? "pass" : "FAIL", name, cond ? "" : JSON.stringify(extra));
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
{
  const source = readFileSync(process.env.RT!, "utf8").replace("__MAX_NODES__", "50000").replace("__FLUENT__", "[]").replace(/const G = globalThis;/, "const G = arguments[0]; ");
  const inside: any = { __ardiaNative: new Proxy({}, { get: () => () => 0 }) };
  new Function("globalThis", "__ardiaNative", source)(inside, inside.__ardiaNative);
  G.__ui = inside.__ardiaUi;
}

const host = await import("./host.ts");
const chat = await import("../src/chat.ts");
const { state } = chat;
const side = await import("../src/beside.tsx");
const { cli, CLI_OFF } = await import("../src/drive.ts");
const { use } = await import("../src/act.ts");
const { instructions } = await import("../src/prompt.ts");
await chat.start();
const fresh = (title: string, more: object = {}) => {
  chat.newChat();
  const made = Object.assign(state.current, { title, messages: [{ role: "user", text: title, at: 1 }], ...more }) as any;
  if (!state.chats.includes(made)) state.chats = [made, ...state.chats];
  return made;
};
const never = () => false;
const loose = () => host.nav.filter((step) => step.startsWith("behind"));
const made = () => G.__folders as any[];

// One folder for each chat
const one = fresh("Loonie's arrest story");
let numbers = await side.openBeside(one, ["https://a.example/", "https://b.example/"], never);
let folder = made()[0];
ok("the tabs are in a folder, none loose", made().length === 1 && folder.tabs.length === 2 && !loose().length, [made(), loose()]);
ok("closed, not pinned, named after the chat, after the tab in front", folder.collapsed === true && folder.pinned === false && folder.name === "Loonie's arrest story" && folder.after === "1", folder);
ok("Claude knows them by number", numbers.join() === "1,2" && one.beside.join() === folder.tabs.join(), [numbers, one.beside]);
await side.openBeside(one, ["https://c.example/"], never);
ok("more go in the same one", made().length === 1 && folder.tabs.length === 3 && one.beside.length === 3, made());
await wait(400);
ok("the folder is saved with the chat", JSON.parse(G.__kv[`chat:${one.id}`] ?? "{}").folder?.id === folder.id, Object.keys(G.__kv));
ok("the page in one can be read", !!(await side.readBeside(one, 1)));
await side.changeBeside(one, 2, "https://changed.example/");
ok("a changed one stays in the folder, in its place", folder.tabs[2] === one.beside[1] && host.list().find((tab: any) => tab.id === one.beside[1])?.url === "https://changed.example/" && !loose().length, [folder.tabs, one.beside]);

const two = fresh("Two calls");
await Promise.all([side.openBeside(two, ["https://a.example/"], never), side.openBeside(two, ["https://b.example/"], never)]);
ok("two calls at once make one folder", made().length === 2 && made()[1].tabs.length === 2, made());
two.title = "A better name";
await side.renameFolder(two);
ok("it takes the chat's name when that comes later", made()[1].name === "A better name", made()[1]);
G.__folders = [];
await side.openBeside(two, ["https://d.example/"], never);
ok("closed by you: the next tabs get a new one", made().length === 1 && made()[0].name === "A better name" && two.folder.id === made()[0].id, made());
ok("stopped before it began: nothing opens", !(await side.openBeside(fresh("Stopped"), ["https://a.example/"], () => true)).length && made().length === 1, made());

G.__quickload = true;
const quick = fresh("Quick");
await side.openBeside(quick, ["https://a.example/"], never);
const began = Date.now();
await side.settledBeside(quick, 1);
ok("a page that loaded at once isn't waited for", Date.now() - began < 500, Date.now() - began);
G.__quickload = false;

// Where it can't go after the tab in front
G.__tab.pinned = true;
await side.openBeside(fresh("Pinned"), ["https://a.example/"], never);
ok("never placed by a pinned tab", made().at(-1).name === "Pinned" && made().at(-1).after === undefined, made().at(-1));
G.__tab.pinned = false;
G.__noafter = true;
await side.openBeside(fresh("Refused"), ["https://a.example/"], never);
ok("refused there: a folder all the same", made().at(-1).name === "Refused" && !loose().length, made().at(-1));
G.__noafter = false;

const count = made().length;
G.__tab = { ...G.__tab, id: "p1", private: true };
await side.openBeside(fresh("Secret", { private: true }), ["https://a.example/"], never);
ok("a private chat makes no folder", made().length === count && loose().length === 1 && !JSON.stringify(G.__calls).includes("Secret"), [loose(), made().length]);
G.__tab = { ...G.__tab, id: "1", private: false };

// The notice
const { default: Panel } = await import("../src/panel.tsx");
const { default: Full } = await import("../src/full.tsx");
const { Settings } = await import("../src/settings.tsx");
const cx: any = { notify() {}, useState: (v: any) => [v, () => {}], useRef: (v: any) => ({ current: v }) };
const text = (node: any): string => (node && node.$c ? node.$c.map(text).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");
const account = (at: string) => (state.accounts.claude = { state: at, who: "sam@example.com", plan: "", problem: "", ...(state.accounts.claude as any), ...{ state: at, who: "sam@example.com" } });
const shown = (tree: any) => text(tree).includes(CLI_OFF.title);
account("in");
chat.newChat();
ok("on: no notice anywhere", cli.on === true && !shown(Panel({}, cx)) && !shown(Settings({ wide: true })), cli.on);
G.__cliOff = true;
const before = loose().length;
const off = fresh("Off");
numbers = await side.openBeside(off, ["https://a.example/", "https://b.example/"], never);
ok("off: the tabs open loose, once each", numbers.join() === "1,2" && loose().length === before + 2 && !off.folder, [numbers, loose()]);
const site: any = { tab: "1", gone: () => "", here: () => "", front: () => true, own: false, opened: () => [], stopped: () => false, note: () => {}, steer: () => async () => {}, loading: () => false, asked: "", url: () => "https://example.com/", ask: async () => true, skillsAt: () => "", suite: new (await import("../src/suite.ts")).Suite("test") };
const told = await use("ardia", { command: "scroll" }, site);
ok("Claude is told what to say when it needs it", !!told.isError && /Command Line plugin is off/.test((told.content[0] as any).text) && /one line/.test((told.content[0] as any).text), told);
let asks = 0;
site.ask = async () => (asks++, true);
const key = await use("ardia", { command: "press", args: ["Escape"] }, site), back = await use("ardia", { command: "back" }, site);
ok("before it asks you anything", asks === 0 && [key, back].every((answer) => /Command Line plugin is off/.test((answer.content[0] as any).text)), [asks, key, back]);
cli.on = null;
const late = await use("ardia", { command: "select", args: ["@e1", "x"] }, site);
ok("also when it only turns out then", /Command Line plugin is off/.test((late.content[0] as any).text), late);
chat.newChat();
ok("off: a new chat shows it", cli.on === false && shown(Panel({}, cx)));
state.tab = { ...G.__tab, url: "ardia://plugin/ardia-sidekick/chat" };
ok("on the chat page too", shown(Full({}, cx)));
account("missing");
ok("Claude Code missing: only that is shown", !shown(Panel({}, cx)));
account("in");
fresh("Going");
ok("not in a chat that is going", !shown(Panel({}, cx)));
chat.newChat();
chat.change({ cliHidden: true });
chat.keepChoices();
await wait(20);
ok("hidden for good, but still in the settings", !shown(Panel({}, cx)) && shown(Settings({ wide: true })) && JSON.parse(G.__kv.choices).cliHidden === true, G.__kv.choices);
state.cliHidden = false;
Panel({}, cx);
G.__cliOff = false;
await wait(5400);
ok("goes away by itself once it is on", (cli.on as boolean | null) === true && !shown(Panel({}, cx)) && !shown(Settings({ wide: true })), cli.on);
ok("Claude leaves its tabs open", /Use close_tabs only when the user asks/.test(instructions("Claude")));

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

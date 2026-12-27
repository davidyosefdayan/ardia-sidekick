import { readFileSync } from "node:fs";

// Claude's tabs in one folder for each chat.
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

ok("Claude leaves its tabs open", /Use close_tabs only when the user asks/.test(instructions("Claude")));

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

// A private window beside a normal one: its own drawer, its own chats, and nothing left once it is closed.
// Ardia draws the drawer once for all windows, for the one in front. Chat pages are two: one for normal windows and one for private ones.
import { readFileSync } from "node:fs";
import { savedChats } from "./saved.ts";
const G = globalThis as any;
let bad = 0;
const ok = (name: string, yes: boolean, seen: unknown = "") => {
  if (!yes) bad++;
  console.log(yes ? "pass" : "FAIL", name, yes ? "" : JSON.stringify(seen)?.slice(0, 500));
};
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
{
  const native = new Proxy({}, { get: () => () => 0 });
  const source = readFileSync(process.env.RT!, "utf8").replace("__MAX_NODES__", "50000").replace("__FLUENT__", "[]").replace(/const G = globalThis;/, "const G = arguments[0]; ");
  const inside: any = { __ardiaNative: native };
  new Function("globalThis", "__ardiaNative", source)(inside, native);
  G.__ui = inside.__ardiaUi;
}

const saved = Array.from({ length: 100 }, (_, index) => ({ id: `old${index}`, title: index ? `Chat ${index}` : "Ferries", session: "11111111-2222-3333-4444-555555555555", updatedAt: Date.now() - index, messages: [{ role: "user", text: "when?", at: 1 }, { role: "assistant", text: "At 7:40.", at: 2, endedAt: 3 }] }));
G.__quiet = true;
G.requestAnimationFrame = () => 0;
G.__kv = { open: "true", chats: JSON.stringify(saved) };
const tab = (id: string, windowId: string, url: string, title = id) => ({ id, windowId, url, title, favicon: null, private: windowId === "dark", loading: false, active: true, lastActiveAt: 1 });
const site = tab("site", "day", "https://example.com/", "Ferry times");
const secret = tab("secret", "dark", "https://clinic.example/", "Clinic");
G.__gone = ["1", "2", "3"];
G.__more = [site];
G.__tab = site;

const host = await import("./host.ts");
const got: string[] = [], killed: number[] = [], live = new Map<number, string[]>();
let last = 0;
G.__fake = {
  ids: new Set(),
  start(id: number, args: string[]) { this.ids.add(id); live.set(id, args); last = id; },
  kill(id: number) { killed.push(id); if (live.delete(id)) setTimeout(() => host.exit.emit({ id, code: null, signal: "SIGTERM" }), 1); },
  write(_: number, data: string) {
    for (const line of data.split("\n").filter(Boolean)) {
      const message = JSON.parse(line);
      if (message.type === "user") got.push(typeof message.message.content === "string" ? message.message.content : message.message.content.at(-1).text);
    }
  },
};
const say = (event: object, id = last) => host.output.emit({ id, stream: "stdout", data: `${JSON.stringify(event)}\n` });
const chat = await import("../src/chat.ts"), { state } = chat;
await import("../src/main.ts");
const { default: Panel } = await import("../src/panel.tsx"), { default: Full } = await import("../src/full.tsx");
const { openBeside } = await import("../src/beside.tsx");
await wait(150);

const cx = { notify() {}, useState: (value: any) => [value, () => {}], useRef: (value: any) => ({ current: value }) } as any;
const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");
const drawer = () => words((Panel as any)({}, cx)).replace(/\s+/g, " ").trim();
const page = (secret: boolean) => words((Full as any)({ secret }, cx)).replace(/\s+/g, " ").trim();
const to = async (next: any) => { G.__tab = next; host.activeChanged.emit(next); await wait(60); };
const shut = async (id: string, next: any) => { G.__gone.push(id); host.closed.emit({ id }); await to(next); };
const commandE = async () => { host.fired.emit({ command: "ardia-sidekick.toggle" }); await wait(260); };
const disk = () => JSON.stringify(G.__kv);

// The normal window
const old = state.chats.find((one) => one.id === "old0")!;
chat.openChat(old);
chat.type("half a normal question");
ok("the normal drawer shows its chat", drawer().includes("At 7:40."), drawer());

// Going to a private window
G.__more = [site, secret];
await to(secret);
ok("a private window starts with its drawer closed", !state.open);
ok("and with an empty chat of its own", state.current.private === true && !state.current.messages.length && state.draft === "", state.current);
await commandE();
ok("Command E opens one there, with nothing of the normal chat in it", state.open && drawer().includes("New chat") && !/7:40|Ferries|half a normal/.test(drawer()), drawer());
ok("that it is open there isn't written down", JSON.parse(G.__kv.open) === true, G.__kv.open);
state.menu = "history";
ok("the list of chats there is empty", drawer().includes("No chats yet") && !drawer().includes("Ferries"), drawer());
state.menu = null;
ok("@ offers no tabs from normal windows", chat.openTabs(Infinity).length === 0, chat.openTabs(Infinity));

// Asking there
void chat.send("a very private question");
await wait(120);
const quiet = state.current, helper = last;
ok("Claude Code writes nothing down", live.get(helper)?.includes("--no-session-persistence") === true, live.get(helper));
ok("and hears nothing of the normal chat", !/7:40|half a normal/.test(got.at(-1) ?? ""), got.at(-1));
state.runs.get(quiet.id)!.asking = { at: 1, answer() {}, control: { to: "" }, site: "" } as any;

// Back to the normal window, while the private one is still answering
await to(site);
ok("the normal window has its chat and what was typed", state.current === old && state.draft === "half a normal question" && state.open, [state.current.id, state.draft]);
ok("the question for an OK stays in the private window", !/needs your OK|private question/.test(drawer()), drawer());
state.menu = "history";
ok("private chats aren't in the normal list", drawer().includes("Ferries") && !drawer().includes("private question"));
state.menu = null;
state.runs.get(quiet.id)!.asking = null;
host.nav.length = 0;
await openBeside(quiet, ["https://clinic.example/hours"], () => false);
ok("a site the private chat opens goes beside the private tab", host.nav.at(-1) === "behind https://clinic.example/hours after secret", host.nav);
say({ type: "result", result: "A private answer." }, helper);
await wait(400);
ok("its answer lands in the private chat only", quiet.messages.at(-1)?.text === "A private answer." && !drawer().includes("private answer"), quiet.messages.at(-1));

// A normal chat goes on while the private window is in front
void chat.send("and on Sunday?");
await wait(120);
const open = last;
await to(secret);
ok("the private chat is still there", state.current === quiet && drawer().includes("A private answer."), drawer());
say({ type: "result", result: "At 9:00." }, open);
await wait(700);
ok("a normal answer is kept and saved", savedChats(G.__kv).find((one: any) => one.id === "old0")?.messages.at(-1)?.text === "At 9:00.");
ok("Claude Code's own record of it stays", !G.__removed.some((path: string) => path.includes("11111111-2222")), G.__removed);
ok("and doesn't show up in the private window", !drawer().includes("At 9:00."), drawer());
ok("private chats push no saved ones out", savedChats(G.__kv).length === 100, savedChats(G.__kv).length);
ok("nothing private is written down", !/private question|private answer|clinic/i.test(disk()));
await commandE();
ok("closing the private drawer leaves the normal one alone", !state.open && JSON.parse(G.__kv.open) === true);
await to(site);
ok("which is still open", state.open && drawer().includes("At 9:00."), drawer());

// The chat page
const start = tab("start", "dark", "ardia://newtab", "");
secret.active = false;
G.__more = [site, secret, start];
await to(start);
host.nav.length = 0;
await commandE();
ok("Command E on a private new tab opens the private page", host.nav.includes("go start ardia://plugin/ardia-sidekick/private"), host.nav);
ok("which is empty", state.current.private === true && !state.current.messages.length && !/At 9:00|Ferries|half a normal/.test(page(true)), page(true));
ok("its tab is just called Chat", chat.nameOfTab() === "Chat");
void chat.send("a second private question");
await wait(120);
say({ type: "result", result: "A second private answer." });
await wait(300);
ok("the private page shows its chat", page(true).includes("A second private answer."), page(true));
ok("a normal chat page never does", !/private/.test(page(false)), page(false));
const day = { ...tab("daypage", "day", chat.CHAT_PAGE, "Chat") };
site.active = false;
const shown = { ...G.__tab, active: true };
G.__more = [site, secret, shown, day];
await to(day);
ok("with a normal one in front, the private page beside it keeps its own", page(true).includes("A second private answer.") && !page(false).includes("private"), [page(true), page(false)]);
await to(shown);
ok("and the other way round", page(true).includes("A second private answer.") && !page(false).includes("private"), [page(true), page(false)]);

// Closing it all
secret.active = true;
await to(secret);
chat.openChat(quiet);
void chat.send("one more, still being answered");
await wait(120);
const busy = state.helpers.get(quiet.id)!.pid;
chat.type("half a private question");
G.__more = [site, secret, day];
await shut(shown.id, secret);
ok("closing one of two private tabs keeps the chats", state.chats.includes(quiet));
await shut("secret", site);
await wait(100);
ok("closing the last one drops them all", !state.chats.some((one) => one.private) && !state.current.private, state.chats.filter((one) => one.private));
ok("and stops what was still being answered", killed.includes(busy) && !state.runs.size, [busy, killed]);
ok("the saved ones are all there", state.chats.length === 100 && savedChats(G.__kv).length === 100, state.chats.length);
const next = tab("later", "dark", "https://bank.example/", "Bank");
G.__more = [site, next];
await to(next);
ok("a new private window starts empty and closed again", !state.open && state.draft === "" && !state.current.messages.length && state.current.private === true, [state.open, state.draft]);
await wait(300);
ok("still nothing private on the disk", !/private question|private answer|still being answered|clinic|bank/i.test(disk()));

console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);

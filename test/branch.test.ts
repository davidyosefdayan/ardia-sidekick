// The row under your messages, changing a message, and branches. The views are really drawn here and their buttons really pressed.
import { readFileSync } from "node:fs";
import { savedChats } from "./saved.ts";
const G = globalThis as any;
{
  const native = new Proxy({}, { get: () => () => 0 });
  const source = readFileSync(process.env.RT!, "utf8").replace("__MAX_NODES__", "50000").replace("__FLUENT__", "[]").replace(/const G = globalThis;/, "const G = arguments[0]; ");
  const inside: any = { __ardiaNative: native };
  new Function("globalThis", "__ardiaNative", source)(inside, native);
  G.__ui = inside.__ardiaUi;
}
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : (JSON.stringify(more) ?? "").slice(0, 600));
};
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Claude is played by a stand-in.
const host = await import("./host.ts");
const got: string[] = [], starts: string[][] = [], live = new Set<number>();
let last = 0;
const say = (id: number, event: object) => host.output.emit({ id, stream: "stdout", data: JSON.stringify(event) + "\n" });
G.__fake = {
  ids: new Set<number>(),
  start(id: number, args: string[]) { this.ids.add(id); live.add(id); last = id; starts.push(args); },
  kill(id: number) { if (live.delete(id)) setTimeout(() => host.exit.emit({ id, code: null, signal: 15 }), 5); },
  write(id: number, data: string) {
    for (const line of data.trim().split("\n")) {
      const message = JSON.parse(line);
      if (message.type !== "user") continue;
      const { content } = message.message;
      got.push(typeof content === "string" ? content : content[1].text);
      say(id, { type: "system", subtype: "init", session_id: `11111111-2222-3333-4444-${String(got.length).padStart(12, "0")}` });
    }
  },
};
const answer = (text: string) => { say(last, { type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } }); say(last, { type: "result", result: text }); };
G.__kv ??= {};
G.__kv.open = "true";
G.__tab = { id: "1", url: "https://example.com/", title: "Ferry times", favicon: null, private: false, loading: false };
const chat = await import("../src/chat.ts"), { state } = chat;
await import("../src/main.ts");
const { default: Panel } = await import("../src/panel.tsx"), { default: Full } = await import("../src/full.tsx");
const { escape, hearKey } = await import("../src/typing.tsx");
await wait(100);

const cx = { notify() {}, useState: (value: any) => [value, () => {}], useRef: (value: any) => ({ current: value }) } as any;
const all = (node: any): any[] => (node && node.$c ? [node, ...node.$c.flatMap(all)] : []);
const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");
const has = (node: any, icon: string) => all(node).some((one) => JSON.stringify([one.$p, one.$x]).includes(`"${icon}"`));
const smallest = (list: any[]) => list.sort((a, b) => all(a).length - all(b).length)[0];
const draw = (view: any = Panel) => view({}, cx);
const button = (icon: string, at = 0, view: any = Panel) => all(draw(view)).filter((node) => node.$h?.click && has(node, icon) && all(node).length <= 3)[at];
const link = (text: string, view: any = Panel) => smallest(all(draw(view)).filter((node) => node.$h?.click && words(node).trim() === text));
const mine = (text: string) => smallest(all(draw()).filter((node) => node.$h?.hover && !node.$h.click && words(node).includes(text)));
const over = (text: string, hovered = true) => mine(text).$h.hover({ hovered });
const ask = async (text: string, back: string) => { const done = chat.send(text); await wait(60); answer(back); await done; await wait(60); };
const texts = (of = state.current) => of.messages.map((message) => message.text).join(" | ");

await ask("what time is the ferry", "At 7:40 AM.");
await ask("and the fare", "2,150 yen.");
await ask("thanks", "You're welcome.");
const home = state.current;
home.title = "Ferry";
home.named = true;

// The row
ok("nothing under your message without the pointer", !button("pencil"));
over("and the fare");
ok("the pointer brings time, copy and edit", !!button("pencil") && /\d+:\d\d [AP]M/.test(words(mine("and the fare"))) && has(mine("and the fare"), "doc.on.doc"), words(mine("and the fare")));
ok("only under that message", !has(mine("thanks"), "pencil"));
smallest(all(mine("and the fare")).filter((node) => node.$h?.click && has(node, "doc.on.doc"))).$h.click({});
await wait(20);
ok("copy takes that message, and says so there", G.__clip === "and the fare" && has(mine("and the fare"), "checkmark"), G.__clip);
over("and the fare", false);
ok("and it goes again", !button("pencil"));
mine("thanks").$h.mouseMove({});
ok("an entry Ardia dropped is made up for by the next movement", has(mine("thanks"), "pencil"));
const column = () => all(draw()).find((node) => node.$h?.mouseMove && !node.$h?.hover && !node.$h?.mouseDown);
column()!.$h.mouseMove({});
ok("moving over it keeps it", has(mine("thanks"), "pencil"));
await wait(80);
column()!.$h.mouseMove({});
ok("a dropped exit too", !button("pencil") && !column());
state.menu = "history";
ok("nothing reacts under an open menu", !all(draw()).some((node) => node.$h?.hover && has(node, "bubble")) && !button("pencil"));
state.menu = null;

// Branches
ok("every answer has a branch button", all(draw()).filter((node) => node.$h?.click && has(node, "arrow.triangle.branch") && all(node).length <= 3).length === 3, words(draw()));
button("arrow.triangle.branch", 1).$h.click({});
await wait(40);
const one = state.current;
ok("a branch keeps everything up to that answer", one !== home && texts() === "what time is the ferry | At 7:40 AM. | and the fare | 2,150 yen.", texts());
ok("and its name says so", one.title === "Ferry (Branch 1)", one.title);
ok("the first chat stays whole", home.messages.length === 6 && state.chats.includes(home));
ok("the line says where it came from", /Branched from\s+Ferry/.test(words(draw())) && /Branched from\s+Ferry/.test(words(draw(Full))), words(draw()));
ok("you can type right away", state.keys);
await ask("in a van?", "Vans cost more.");
ok("whoever answers there hears the story so far", got.at(-1)!.includes("<earlier>") && got.at(-1)!.includes("2,150 yen.") && !got.at(-1)!.includes("thanks"), got.at(-1));
ok("with a helper of its own", !starts.at(-1)!.includes("--resume"));
ok("the line stays where the branch began", one.from?.at === 4 && one.messages.length === 6);
ok("the first chat heard nothing of it", home.messages.length === 6 && !texts(home).includes("van"));
button("arrow.triangle.branch", 0).$h.click({});
ok("a branch of a branch counts on", state.current.title === "Ferry (Branch 2)" && state.current.from?.id === one.id, state.current.title);
link("Ferry (Branch 1)").$h.click({});
link("Ferry").$h.click({});
ok("the link goes back", state.current === home);
await wait(400);
const kept = savedChats(G.__kv);
ok("branches are saved", kept.length === 3 && kept.find((other) => other.id === one.id)?.from.title === "Ferry", kept.map((other) => other.title));

// Changing a message
hearKey({ key: "x", keyChar: "x", held: false, modifiers: { shift: false, control: false, alt: false, platform: false } } as any);
state.draft = "half a thought";
over("thanks");
button("pencil").$h.click({});
ok("the message moves to the reply box", state.draft === "thanks" && /Editing your message/.test(words(draw())) && /Editing your message/.test(words(draw(Full))), state.draft);
escape();
ok("Escape leaves it as it was, and gives back what you were typing", state.draft === "half a thought" && !state.editing && home.messages.length === 6, state.draft);
over("thanks");
button("pencil").$h.click({});
const old = home.session;
await ask("thanks, and on Sunday?", "At 9 AM.");
ok("the last question is asked again in its place", state.current === home && texts() === "what time is the ferry | At 7:40 AM. | and the fare | 2,150 yen. | thanks, and on Sunday? | At 9 AM.", texts());
ok("without the old wording in anybody's memory", got.at(-1)!.includes("<earlier>") && !got.at(-1)!.includes("You're welcome") && !starts.at(-1)!.includes("--resume"), got.at(-1));
ok("with the page it was about", got.at(-1)!.includes("7:40 AM") && home.messages.at(-2)?.page?.url === "https://example.com/");
ok("what you were typing is still there", state.draft === "half a thought", state.draft);
await wait(1700);
ok("Claude Code's record of the old wording goes", host.removed.some((path: string) => path.endsWith(`${old}.jsonl`)), [old, host.removed]);
state.draft = "";
over("and the fare");
button("pencil").$h.click({});
await ask("and the fare for two", "4,300 yen.");
ok("an earlier one goes on in a branch", state.current !== home && state.current.title === "Ferry (Branch 3)" && texts() === "what time is the ferry | At 7:40 AM. | and the fare for two | 4,300 yen.", [state.current.title, texts()]);
ok("so nothing after it is lost", home.messages.length === 6 && texts(home).endsWith("At 9 AM."));
over("and the fare for two");
button("pencil").$h.click({});
chat.openChat(home);
ok("going to another chat leaves the message alone", !state.editing && state.draft === "", state.draft);
state.draft = "typed";
over("what time is the ferry");
button("pencil").$h.click({});
chat.newChat();
ok("so does a new chat", !state.editing && state.draft === "");
await ask("only one", "Yes.");
over("only one");
button("pencil").$h.click({});
state.current.title = "Old name";
await ask("another first question", "Right.");
ok("a changed first question gets a new name", state.current.title === "another first question" && state.current.messages.length === 2, state.current.title);
const running = chat.send("one more");
await wait(60);
over("one more");
ok("no editing while an answer is being written", !button("pencil") && has(mine("one more"), "doc.on.doc"));
answer("Done.");
await running;

// Ardia drops clicks during a redraw, so there are fewer of those while the pointer is on a button.
{
  const pace = async () => { let drawn = 0; const was = state.redraw; state.redraw = () => void drawn++; const until = Date.now() + 700; while (Date.now() < until) { chat.soon(); await wait(5); } state.redraw = was; return drawn; };
  const run = chat.send("a long one");
  await wait(60);
  const smooth = await pace();
  smallest(all(draw()).filter((node) => node.$h?.mouseMove && node.$h?.click)).$h.mouseMove({});
  const calm = await pace();
  ok("text comes in smoothly, and in bigger steps under a pointer on a button", smooth > 12 && calm > 0 && calm < 6, [smooth, calm]);
  answer("Done.");
  await run;
  ok("smooth again for the next answer", !state.aimed);
}

// Private, stopped, deleted, long
state.current.private = true;
button("arrow.triangle.branch", 0).$h.click({});
await wait(400);
ok("a branch of a private chat is private too", state.current.private === true && !JSON.stringify(G.__kv).includes(state.current.id));
chat.openChat(one);
chat.deleteChat(home);
ok("a deleted chat is named without a link", /Branched from\s+Ferry/.test(words(draw())) && !link("Ferry"));
one.title = "Ferry";
state.current = one;
const stopped = chat.send("never mind");
await wait(60);
chat.stop();
await stopped;
button("arrow.triangle.branch", 0).$h.click({});
ok("an old name that is free again is used again", state.current.title === "Ferry (Branch 1)", state.current.title);
const cutShort = state.current;
Object.assign(cutShort.messages.at(-1)!, { stopped: true });
chat.retry();
await wait(60);
answer("Again.");
await wait(60);
ok("trying again in a branch keeps the line above the new answer's question", cutShort.from?.at === 0 && cutShort.messages.length === 2 && words(draw()).indexOf("Branched from") < words(draw()).indexOf("what time is the ferry"), [cutShort.from, cutShort.messages.length]);
state.current = { ...chat.blank(), title: "👍".repeat(60), messages: [{ role: "user", text: "a", at: 1 }, { role: "assistant", text: "b", at: 1, endedAt: 2 }] };
chat.branch(state.current.messages[1]);
ok("a long name is cut without breaking an emoji", !/[\ud800-\udbff](?![\udc00-\udfff])/.test(state.current.title) && state.current.title.endsWith("(Branch 1)"), state.current.title);

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

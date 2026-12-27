// Where the chats are kept: moving over from 1.3.0, Ardia closed at any moment on the way, and only writing what changed.
import { savedChats } from "./saved.ts";

const G = globalThis as any;
// Ardia closed after so many writes: what comes later never happens.
let most = Infinity, writes = 0;
const alive = () => writes++ < most;
G.__kv = new Proxy({} as Record<string, string>, {
  set: (at, key, value) => (alive() && Reflect.set(at, key, value), true),
  deleteProperty: (at, key) => (alive() && Reflect.deleteProperty(at, key), true),
});
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : (JSON.stringify(more) ?? "").slice(0, 500));
};
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

// One time for all, or the clock can move on while they are made, and then they load in another order.
const made = Date.now();
const make = (id: string, title = `Title ${id}`, body = "hello ".repeat(300)) => ({
  id,
  title,
  session: "11111111-2222-3333-4444-555555555555",
  updatedAt: made,
  messages: [
    { role: "user", text: `ask ${id}`, at: 1 },
    { role: "assistant", text: body, at: 2, endedAt: 3 },
  ],
});

// Seed 20 legacy v1 chats before importing chat.ts
const seed = Array.from({ length: 20 }, (_, i) => make(`c${i}`));
Object.assign((G.__kv ??= {}), { chats: JSON.stringify(seed) });
G.__quiet = true;
G.__tab = { id: "1", url: "https://example.com/", title: "Example", favicon: null, private: false, loading: false };

const chat = await import("../src/chat.ts");
const { state } = chat;
await chat.start();

ok("v1 chats load with nothing missing", state.chats.length === 20 && state.chats[0].id === "c0" && state.chats[19].id === "c19", state.chats.length);

// The first save moves them over
state.chats[0].title = "Changed once";
chat.save(state.chats[0]);
await wait(350);
ok("each chat gets a place of its own", seed.every((one) => G.__kv[`chat:${one.id}`]), Object.keys(G.__kv));
ok("the old place is gone, not just empty", !("chats" in G.__kv), Object.keys(G.__kv));
ok("all 20 are there, just as they were", savedChats(G.__kv).length === 20 && seed.slice(1).every((one) => G.__kv[`chat:${one.id}`] === JSON.stringify(one)) && JSON.parse(G.__kv["chat:c0"]).title === "Changed once");

// Second save: changing 1 chat writes ONLY that 1 chat key (not all 20)
const setsBefore = { ...(G.__sets ?? {}) };
state.chats[0].title = "Changed twice";
chat.save(state.chats[0]);
await wait(350);
const deltaKeys = Object.entries((G.__sets ?? {}) as Record<string, number>)
  .filter(([k, n]) => n > (setsBefore[k] ?? 0))
  .map(([k, n]) => `${k}:${n - (setsBefore[k] ?? 0)}`);
ok("saving 1 changed chat writes only that single chat key", deltaKeys.length === 1 && deltaKeys[0] === "chat:c0:1", deltaKeys);

// Idle save when nothing changed writes 0 keys
const setsIdle = { ...(G.__sets ?? {}) };
chat.save();
await wait(350);
const idleKeys = Object.keys((G.__sets ?? {}) as Record<string, number>).filter((k) => G.__sets[k] > (setsIdle[k] ?? 0));
ok("idle save with nothing changed writes zero keys", idleKeys.length === 0, idleKeys);

// Private chat save writes 0 keys and leaks nothing to disk
const setsPriv = { ...(G.__sets ?? {}) };
const priv: any = { ...chat.blank(true), title: "Top secret", messages: [{ role: "user", text: "secret text", at: 10 }] };
state.chats = [priv, ...state.chats];
chat.save(priv);
await wait(350);
const privKeys = Object.keys((G.__sets ?? {}) as Record<string, number>).filter((k) => G.__sets[k] > (setsPriv[k] ?? 0));
ok("private chat save writes zero keys and nothing private on disk", privKeys.length === 0 && !JSON.stringify(G.__kv).includes("secret text"), privKeys);

// Deleting one takes its place away and writes nothing else
const setsDel = JSON.stringify(G.__sets);
writes = 0;
chat.deleteChat(state.chats.find((c) => c.id === "c5")!);
await wait(350);
ok("a deleted chat leaves nothing behind, in one write", !("chat:c5" in G.__kv) && writes === 1 && JSON.stringify(G.__sets) === setsDel && savedChats(G.__kv).length === 19, [writes, Object.keys(G.__kv)]);

// A new one is one write too
writes = 0;
state.chats = [{ ...make("fresh"), updatedAt: Date.now() + 1000 } as any, ...state.chats];
chat.save(state.chats[0]);
await wait(350);
ok("a new chat is one write", writes === 1 && savedChats(G.__kv)[0].id === "fresh", writes);

// Ardia can't take it away right now: the next save tries again
G.__dropfails = { "chat:c6": 1 };
chat.deleteChat(state.chats.find((c) => c.id === "c6")!);
await wait(350);
const still = "chat:c6" in G.__kv;
chat.save();
await wait(350);
ok("a chat that couldn't be deleted is deleted with the next save", still && !("chat:c6" in G.__kv), Object.keys(G.__kv));

// Lone surrogate in 1 chat only sanitizes & writes that 1 chat
const setsSur = { ...(G.__sets ?? {}) };
state.chats.find((c) => c.id === "c1")!.messages[1].text = "broken \ud83c surrogate";
chat.save();
await wait(350);
const surKeys = Object.keys((G.__sets ?? {}) as Record<string, number>).filter((k) => G.__sets[k] > (setsSur[k] ?? 0));
ok("lone surrogate fallback only touches the affected chat", surKeys.join(",") === "chat:c1" && JSON.parse(G.__kv["chat:c1"]).messages[1].text.includes("\ufffd"), [surKeys, G.__kv["chat:c1"]?.slice(0, 120)]);

// Ardia closed after every single write there is, first while they move over and then in everyday use
const reset = async (kv: Record<string, string>) => {
  most = Infinity;
  for (const key of Object.keys(G.__kv)) delete G.__kv[key];
  Object.assign(G.__kv, kv);
  state.chats = [];
  state.loaded = false;
  await chat.start();
};
const six = Array.from({ length: 6 }, (_, i) => ({ ...make(`m${i}`), updatedAt: 1_000_000 - i }));
const layouts = { "moving over": { chats: JSON.stringify(six) }, "everyday": Object.fromEntries(six.map((one) => [`chat:${one.id}`, JSON.stringify(one)])) };
for (const [when, kv] of Object.entries(layouts)) {
  const lost: unknown[] = [];
  let steps = 0;
  for (let at = 0; at <= 9; at++) {
    await reset(kv as Record<string, string>);
    writes = 0;
    most = at;
    const two = state.chats.find((one) => one.id === "m2")!;
    two.title = "Newer";
    chat.save(two);
    chat.deleteChat(state.chats.find((one) => one.id === "m4")!);
    state.chats = [{ ...make("n0"), updatedAt: 2_000_000 } as any, ...state.chats];
    chat.save(state.chats[0]);
    await wait(300);
    steps = writes;
    await reset({ ...G.__kv });
    const ids = state.chats.map((one) => one.id);
    if (["m0", "m1", "m2", "m3", "m5"].some((id) => !ids.includes(id)) || new Set(ids).size !== ids.length || state.chats.some((one) => one.messages.length !== 2)) lost.push([at, ids]);
    chat.save();
    await wait(300);
    if (savedChats(G.__kv).map((one) => one.id).join() !== ids.join() || "chats" in G.__kv) lost.push([at, "disk", Object.keys(G.__kv)]);
  }
  ok(`${when}: closed after any write, no chat is lost or there twice`, !lost.length, lost);
  ok(`${when}: no more writes than needed`, steps === (when === "everyday" ? 3 : 7), steps);
}

// A full list: Ardia turns away the 17th call that waits
{
  const many = Array.from({ length: 100 }, (_, i) => ({ ...make(`f${i}`), updatedAt: 1_000_000 - i }));
  await reset({ chats: JSON.stringify(many) });
  chat.save();
  await wait(900);
  ok("100 chats move over in one go", !("chats" in G.__kv) && savedChats(G.__kv).length === 100, savedChats(G.__kv).length);
  await reset({ ...G.__kv });
  ok("and are all there after a restart", state.loaded && state.chats.map((one) => one.id).join() === many.map((one) => one.id).join(), [state.loaded, state.chats.length]);
}

// Read again later instead of losing one
await reset(layouts.everyday);
const order = state.chats.map((one) => one.id).join();
for (const trouble of [{ __getfails: { "chat:m1": 1 } }, { __keysfail: 1 }]) {
  Object.assign(G, trouble);
  state.chats = [];
  state.loaded = false;
  await chat.start();
  ok("a place that can't be read at first is read again", state.chats.map((one) => one.id).join() === order && order === "m0,m1,m2,m3,m4,m5", state.chats.map((one) => one.id));
}
G.__getfails = { "chat:m1": 99 };
state.chats = [];
state.loaded = false;
writes = 0;
await chat.start();
chat.save();
await wait(350);
ok("and when it never can be, nothing is written or deleted", !state.loaded && writes === 0 && Object.keys(G.__kv).filter((key) => key.startsWith("chat:")).length === 6, [state.loaded, writes]);

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

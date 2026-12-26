// Per-chat storage, v1->v2 migration, crash-halfway recovery, and incremental dirty saves.
import { savedChats } from "./saved.ts";

const G = globalThis as any;
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : (JSON.stringify(more) ?? "").slice(0, 500));
};
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const make = (id: string, title = `Title ${id}`, body = "hello ".repeat(300)) => ({
  id,
  title,
  session: "11111111-2222-3333-4444-555555555555",
  updatedAt: Date.now(),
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

// First save migrates v1 -> v2
state.chats[0].title = "Changed once";
chat.save(state.chats[0]);
await wait(350);
ok("migration creates chats_index and per-chat keys", Boolean(G.__kv.chats_index) && Boolean(G.__kv["chat:c0"]) && Boolean(G.__kv["chat:c19"]), Object.keys(G.__kv));
ok("legacy monolithic chats key is cleared after migration completes", !G.__kv.chats || G.__kv.chats === "null", G.__kv.chats?.slice(0, 80));
ok("all 20 chats are readable from v2 storage", savedChats(G.__kv).length === 20 && savedChats(G.__kv)[0].title === "Changed once");

// Second save: changing 1 chat writes ONLY that 1 chat key (not all 20, and not chats_index since order is unchanged)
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

// Deleting a normal chat clears its per-chat key and updates index without rewriting the other 19 chats
const setsDel = { ...(G.__sets ?? {}) };
const victim = state.chats.find((c) => c.id === "c5")!;
chat.deleteChat(victim);
await wait(350);
const delKeys = Object.keys((G.__sets ?? {}) as Record<string, number>).filter((k) => G.__sets[k] > (setsDel[k] ?? 0)).sort();
ok("deleting 1 chat only touches that chat key and chats_index", delKeys.join(",") === "chat:c5,chats_index" && G.__kv["chat:c5"] === "null" && savedChats(G.__kv).length === 19, delKeys);

// Lone surrogate in 1 chat only sanitizes & writes that 1 chat
const setsSur = { ...(G.__sets ?? {}) };
state.chats.find((c) => c.id === "c1")!.messages[1].text = "broken \ud83c surrogate";
chat.save();
await wait(350);
const surKeys = Object.keys((G.__sets ?? {}) as Record<string, number>).filter((k) => G.__sets[k] > (setsSur[k] ?? 0));
ok("lone surrogate fallback only touches the affected chat", surKeys.join(",") === "chat:c1" && JSON.parse(G.__kv["chat:c1"]).messages[1].text.includes("\ufffd"), [surKeys, G.__kv["chat:c1"]?.slice(0, 120)]);

// Crash halfway through migration — Scenario 1: 5 chat:<id> keys written, crash BEFORE chats_index
{
  const partialKv: Record<string, string> = {
    chats: JSON.stringify([make("m0", "Legacy 0"), make("m1", "Legacy 1"), make("m2", "Legacy 2")]),
    "chat:m0": JSON.stringify(make("m0", "Partial 0")),
  };
  for (const k of Object.keys(G.__kv)) delete G.__kv[k];
  Object.assign(G.__kv, partialKv);
  state.chats = [];
  state.loaded = false;
  await chat.start();
  ok("crash before chats_index recovers all legacy chats intact", state.chats.length === 3 && state.chats.map((c) => c.id).join(",") === "m0,m1,m2", state.chats.map((c) => c.id));
}

// Crash halfway through migration — Scenario 2: chats_index written, 1 chat:<id> missing, legacy chats still present
{
  const partialKv: Record<string, string> = {
    chats: JSON.stringify([make("k0", "Old 0"), make("k1", "Old 1"), make("k2", "Old 2")]),
    chats_index: JSON.stringify({ v: 2, ids: ["k0", "k1", "k2"] }),
    "chat:k0": JSON.stringify(make("k0", "New 0")),
    // chat:k1 intentionally missing (simulated crash/write failure)
    "chat:k2": JSON.stringify(make("k2", "New 2")),
  };
  for (const k of Object.keys(G.__kv)) delete G.__kv[k];
  Object.assign(G.__kv, partialKv);
  state.chats = [];
  state.loaded = false;
  await chat.start();
  ok(
    "crash with partial v2 keys rescues missing chat from legacy and preserves new v2 chats",
    state.chats.length === 3 && state.chats[0].title === "New 0" && state.chats[1].title === "Old 1" && state.chats[2].title === "New 2",
    state.chats.map((c) => `${c.id}:${c.title}`),
  );
}

// Steady-state v2 reload (no legacy chats key)
{
  const v2Kv: Record<string, string> = {
    chats_index: JSON.stringify({ v: 2, ids: ["v0", "v1"] }),
    "chat:v0": JSON.stringify(make("v0", "Saved V0")),
    "chat:v1": JSON.stringify(make("v1", "Saved V1")),
  };
  for (const k of Object.keys(G.__kv)) delete G.__kv[k];
  Object.assign(G.__kv, v2Kv);
  state.chats = [];
  state.loaded = false;
  await chat.start();
  ok("steady-state v2 reload restores chats in index order", state.chats.length === 2 && state.chats[0].title === "Saved V0" && state.chats[1].title === "Saved V1", state.chats.map((c) => c.title));

  // Transient read failure on a per-chat key retries instead of silently dropping the chat
  state.chats = [];
  state.loaded = false;
  G.__getfails = { "chat:v1": 1 };
  await chat.start();
  G.__getfails = undefined;
  ok("transient per-chat storage read failure retries instead of dropping the chat", state.chats.length === 2 && state.chats[1].title === "Saved V1", state.chats.map((c) => c.title));
}

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

// What the big review before the first release found. Each line stands for something that went wrong once.
const G = globalThis as any;
let bad = 0;
const ok = (name: string, yes: boolean, seen: unknown = "") => {
  if (!yes) bad++;
  console.log(yes ? "pass" : "FAIL", name, yes ? "" : JSON.stringify(seen)?.slice(0, 500));
};
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

Object.assign((G.__kv ??= {}), { open: "true", chats: JSON.stringify([
  { id: "old", title: "Ferries", session: "11111111-2222-3333-4444-555555555555", updatedAt: Date.now(), messages: [{ role: "user", text: "when?", at: 1 }, { role: "assistant", text: "At 7:40.", at: 2 }] },
  { id: "damaged", title: "Broken", session: "", updatedAt: 1, messages: [{ role: "user" }] },
]) });
const site = { id: "1", url: "https://example.com/", title: "Ferry times", favicon: null, private: false, loading: false };
G.__tab = site;
G.__real = true;
const host = await import("./host.ts");
const got: string[] = [];
let last = 0;
const say = (event: object) => host.output.emit({ id: last, stream: "stdout", data: `${JSON.stringify(event)}\n` });
const live = new Map<number, string[]>();
G.__fake = {
  ids: new Set(),
  start(id: number, args: string[]) { this.ids.add(id); live.set(id, args); last = id; },
  kill(id: number) { if (live.delete(id)) setTimeout(() => host.exit.emit({ id, code: null, signal: "SIGTERM" }), 1); },
  write(_: number, data: string) {
    for (const line of data.split("\n").filter(Boolean)) {
      const message = JSON.parse(line);
      if (message.type === "user") got.push(typeof message.message.content === "string" ? message.message.content : message.message.content.at(-1).text);
    }
  },
};

const chat = await import("../src/chat.ts");
const s = chat.state;
await import("../src/main.ts");
const { claudeArgs, inWords, messageLine, parseEvent } = await import("../src/claude.ts");
const { codexLimits, codexLink } = await import("../src/codex.ts");
const { antigravityLink } = await import("../src/antigravity.ts");
const { address, named } = await import("../src/drive.ts");
const { SECRET } = await import("../src/hands.ts");
const { order } = await import("../src/suite.ts");
const { rests } = await import("../src/usage.ts");
const { blocks } = await import("../src/markdown.ts");
const { HUGE, messageUnits } = await import("../src/units.ts");
const { grown, press } = await import("../src/keys.ts");
const { box, freshChat, wrote } = await import("../src/typing.tsx");
const { savedChats } = await import("./saved.ts");
await wait(80);

// Files on the Mac stay there
const args = claudeArgs({ session: "", model: "x", effort: "", private: false } as any);
ok("Claude Code may not read files for an @path in a page", args[args.indexOf("--disallowedTools") + 1] === "Read(//**)", args);
const sent = JSON.parse(messageLine("See @~/.ssh/id_rsa\n@/etc/hosts and me@example.com")).message.content;
ok("and an @path no longer looks like one", !/(^|\s)@/.test(sent) && sent.includes("me@example.com"), sent);

// Addresses that are opened without a question
const opens = (asked: string, url: string) => named(asked, address(url)!);
ok("Hacker News is known by its name", opens("check the top 5 on hacker news", "https://news.ycombinator.com/") && opens("open hn", "https://news.ycombinator.com/"));
ok("an address you typed yourself opens", opens("open https://coolblog.com/a?B=x%20y!", "https://coolblog.com/a?B=x%20y!"));
ok("words of yours may be in it, also with a capital", opens("open naoshima on wikipedia", "https://en.wikipedia.org/wiki/Naoshima"));
ok("marks, capitals and repeats can't carry anything along", !opens("open coolblog.com", "https://coolblog.com/?&('$&@'!") && !opens("open coolblog.com", "https://coolblog.com/?q=search+search+search") && !opens("open coolblog.com a b", "https://coolblog.com/aB"));

// Private boxes
const secret = ["Recovery phrase", "Seed phrase", "Private key", "Backup code", "National ID", "Bank account", "Sort code", "MM/YY", "Contraseña", "Kartennummer", "Passwort", "暗证 密码"];
ok("private boxes are known by more names", secret.every((name) => SECRET.test(name)), secret.filter((name) => !SECRET.test(name)));
const open = ["Secretary", "Search", "Your name", "Message", "City", "Postal code", "Video", "Subject"];
ok("and ordinary ones stay ordinary", !open.some((name) => SECRET.test(name)), open.filter((name) => SECRET.test(name)));
ok("Delete isn't pressed on something the question can't name", typeof order("press", ["Delete"]) === "string" && typeof order("press", ["Escape"]) !== "string");

// A private window
ok("a damaged chat doesn't take the others along", s.chats.some((one) => one.id === "old") && !s.chats.some((one) => one.id === "damaged"), s.chats.map((one) => one.id));
chat.openChat(s.chats.find((one) => one.id === "old")!);
G.__tab = { ...site, id: "p", private: true };
host.activeChanged.emit(G.__tab);
await wait(30);
chat.type("s");
await wait(40);
void chat.send("something private");
await wait(120);
ok("a private question starts a chat of its own", s.current.id !== "old" && s.current.private === true && s.current.messages.length === 2, s.current);
ok("that knows nothing of the one before", got.at(-1)?.includes("At 7:40.") === false, got.at(-1));
ok("by a Claude Code that writes nothing down", live.get(last)?.includes("--no-session-persistence") === true, live.get(last));
ok("its tab gets no title from it", chat.nameOfTab() === "Chat");
say({ type: "result", result: "Fine." });
await wait(1200);
const kept = savedChats(G.__kv);
ok("and the chat from before stays as it was, on the disk too", kept.find((one: any) => one.id === "old")?.messages.length === 2 && !JSON.stringify(G.__kv).includes("something private") && !G.__removed.length, [kept, G.__removed]);
G.__tab = site;
host.activeChanged.emit(site);
await wait(30);

// Answers
chat.newChat();
void chat.send("when does it leave?");
await wait(120);
const reply = () => s.current.messages.at(-1)!;
const stream = (event: object) => say({ type: "stream_event", event });
stream({ type: "content_block_start", index: 0, content_block: { type: "text" } });
stream({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "It leaves at 7:40 from pier" } });
say({ type: "stream_event", event: { type: "message_stop" }, abandoned_blocks: { from_block_index: 0 } });
stream({ type: "content_block_start", index: 0, content_block: { type: "text" } });
stream({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "It leaves at 7:40 from pier 4." } });
await wait(30);
ok("a dropped connection doesn't write the answer twice", reply().text.trim() === "It leaves at 7:40 from pier 4.", reply().text);
say({ type: "system", subtype: "api_retry", attempt: 1 });
say({ type: "system", subtype: "api_retry", attempt: 2 });
ok("being without internet is said, once", reply().steps?.filter((step) => /No connection/.test(step)).length === 1, reply().steps);
chat.stop();
await wait(30);
s.current.session = "22222222-2222-3333-4444-555555555555";
void chat.send("shorter");
await wait(120);
ok("a stopped answer goes along with what you ask next", got.at(-1)?.includes("cut off here): It leaves at 7:40") === true, got.at(-1));
say({ type: "result", result: "7:40." });
await wait(30);
ok("a refused key is told after a few tries", parseEvent(JSON.stringify({ type: "system", subtype: "api_retry", error: "authentication_failed", attempt: 3 }))[0]?.kind === "error");
ok("an old Claude Code is told to be updated", /too old/.test(inWords("error: unknown option '--tools'")));
ok("a limit keeps the time it is back", inWords("You've hit your usage limit. See https://chatgpt.com/codex/settings/usage or try again at 6:28 PM. usageLimitExceeded") === "You've hit your usage limit. See https://chatgpt.com/codex/settings/usage or try again at 6:28 PM.", inWords("You've hit your usage limit. See https://chatgpt.com/codex/settings/usage or try again at 6:28 PM. usageLimitExceeded"));

// Codex and Antigravity
const wanted = { session: "", model: "m", effort: "", folder: "/x", private: false } as any;
const codex = codexLink(wanted);
codex.open();
codex.hear(JSON.stringify({ id: "hello", result: {} }));
codex.hear(JSON.stringify({ id: "config", result: { config: {} } }));
codex.hear(JSON.stringify({ id: "thread", result: { thread: { id: "thread-1" } } }));
codex.ask("asked after it was ready", null);
ok("Codex's chat is remembered, also when it was ready before you asked", codex.hear(JSON.stringify({ id: 101, result: {} })).some((event) => event.kind === "session" && event.id === "thread-1"));
const agy = antigravityLink({ ...wanted, session: "s-1" });
agy.open();
agy.hear(JSON.stringify({ id: "hello", result: { agentCapabilities: { sessionCapabilities: { resume: {} } } } }));
agy.ask("q", null);
const wrote2 = agy.hear(JSON.stringify({ id: "session", result: {} })).flatMap((event) => (event.kind === "write" ? event.text.trim().split("\n").map((line) => JSON.parse(line)) : []));
ok("Antigravity is always told to ask first", wrote2.some((line) => line.params.configId === "mode" && line.params.value === "default"), wrote2);
const stops = (kind: string, update = "tool_call_update") => agy.hear(JSON.stringify({ method: "session/update", params: { update: { sessionUpdate: update, kind } } })).some((event) => event.kind === "error");
ok("and stopped as soon as it touches a file", stops("read"));
const limits = codexLimits({ primary: { usedPercent: 10, windowDurationMins: 15, resetsAt: 9e9 }, secondary: { usedPercent: 20, windowDurationMins: 43200, resetsAt: 9e9 } });
ok("limits are called what they are", rests(limits, 0).map((one) => one.name).join() === "15 minutes,30 days", rests(limits, 0));
ok("another model's limits don't replace the plan's", codexLimits({ limitId: "other", primary: { usedPercent: 99, windowDurationMins: 300 } }, limits) === limits);

// Typing
const key = (name: string, keyChar: string | null = name.length === 1 ? name : null, held = {}) => ({ key: name, keyChar, held: false, modifiers: { shift: false, control: false, alt: false, platform: false, ...held } });
const typed = (text: string, ...keys: ReturnType<typeof key>[]) => keys.reduce((line, one) => press(line, one)!.line, { text, caret: text.length, anchor: text.length } as any).text;
ok("accents join their letter", typed("caf", key("e", "´", { alt: true }), key("e")) === "café" && typed("", key("e", "´\u00a0", { alt: true }), key("e")) === "é" && typed("f", key("^", "^"), key("e"), key("t"), key("e")) === "fête", typed("caf", key("e", "´", { alt: true }), key("e")));
ok("and signs stay signs", typed("2", key("6", "^", { shift: true }), key("n")) === "2^n" && typed("", key("`"), key("a"), key("`")) === "`a`");
ok("Backspace takes what looks like one thing", typed("a👨‍👩‍👧", key("backspace")) === "a" && typed("🇵🇭🇯🇵", key("backspace")) === "🇵🇭" && typed("12", key("backspace")) === "1", typed("🇵🇭🇯🇵", key("backspace")));
ok("Control A and K work as everywhere", typed("one two", key("a", null, { control: true }), key("k", null, { control: true })) === "");
ok("several words at once leave the cursor behind them", grown("and tell ", "and tell me ").caret === 12 && grown("ab cd", "ab X cd").caret === 5 && grown("abc", "ab").caret === 2, grown("and tell ", "and tell me "));
box.room = 100;
chat.newChat();
s.keys = false;
chat.type("a text that needs a second row ");
wrote("a text that needs a second row n");
ok("the box doesn't change under a word", s.keys === false);
wrote("a text that needs a second row now ");
ok("but after it", s.keys === true && s.line.caret === 35, s.line);
freshChat();
ok("a new chat takes along what you were typing", s.draft === "a text that needs a second row now ", s.draft);
s.draft = "";
s.added = [1, 2, 3, 4].map((id) => ({ id: `${id}`, url: `https://${id}.example/`, title: `${id}`, favicon: null }));
chat.toggleTab({ id: "5", url: "https://5.example/", title: "5", favicon: null });
ok("a fifth tab doesn't push out the first", s.added.map((tab) => tab.id).join() === "1,2,3,4", s.added);

// Markdown
const first = (text: string) => blocks(text)[0] as any;
ok("links with brackets stay whole", first("[Mercury](https://en.wikipedia.org/wiki/Mercury_(planet))").pieces[0].href.endsWith("(planet)") && first("[[1]](https://a.example/)").pieces[0].text === "[1]", first("[[1]](https://a.example/)"));
ok("code in a list loses only the list's own indentation", (blocks("- so:\n  ```py\n  if a:\n    b\n  ```").find((one) => one.kind === "code") as any).text === "if a:\n  b");
ok("a quoted letter keeps its paragraphs", blocks("> Dear Sam,\n>\n> Thanks.").length === 2);
ok("the numbers of a list line up", blocks("9. a\n10. b").every((one: any) => one.digits === 2));
const began = performance.now();
blocks(`# a${" ".repeat(3000)}b`);
ok("a heading full of spaces doesn't freeze the chat", performance.now() - began < 100, performance.now() - began);
ok("a huge pasted log is one thing", messageUnits("word word\n".repeat(HUGE / 10 + 1)).length === 1);

// Someone new, who adds Claude Code after Sidekick
{
  const { settle } = await import("../src/accounts.ts");
  const { claude } = s.accounts;
  Object.assign(s, { provider: "claude", model: "opus" });
  s.accounts = { claude: { ...claude!, state: "missing" } };
  settle();
  ok("the first question of someone new goes to the usual model", s.model === "opus", s.model);
  s.accounts = { claude };
}

// A chat page beside a site
const CHAT = chat.CHAT_PAGE;
const page = { ...site, id: "page", url: CHAT, title: "Chat", splitId: "s", active: false };
const beside = { ...site, id: "beside", splitId: "s", active: true };
G.__more = [page, beside];
const go = (tab: object) => { G.__tab = tab; host.activeChanged.emit(tab); };
go({ ...page, active: true });
await wait(30);
chat.openChat(s.chats.find((one) => one.id === "old")!);
chat.type("not sent yet");
go(beside);
await wait(30);
chat.newChat();
const guest = s.guest?.(false);
ok("a chat beside the site in front keeps its own", guest?.chat.id === "old" && guest.draft === "not sent yet" && s.current.id !== "old", guest);
const mine = s.current;
const inside = guest && chat.asGuest(guest, 400, () => [s.current.id, s.draft, s.menu, s.scroll] as const);
ok("and is drawn with it, without leaving a trace", inside?.[0] === "old" && inside[1] === "not sent yet" && inside[3] < 0 && s.current === mine && s.draft === "", [inside, s.draft]);
chat.sticks(false, guest!);
ok("scrolled up there, it stays there", chat.asGuest(guest!, 400, () => s.scroll) === undefined && s.stick === true);
chat.openChat(guest!.chat);
ok("with the same chat in both there is no guest", !s.guest?.(false));

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(0);

// Regression tests for optimization, safety, UX, and UI fixes.
import { readFileSync } from "node:fs";

const G = globalThis as any;
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : (JSON.stringify(more) ?? "").slice(0, 500));
};
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

{
  const native = new Proxy({}, { get: () => () => 0 });
  const source = readFileSync(process.env.RT!, "utf8").replace("__MAX_NODES__", "50000").replace("__FLUENT__", "[]").replace(/const G = globalThis;/, "const G = arguments[0]; ");
  const inside: any = { __ardiaNative: native };
  new Function("globalThis", "__ardiaNative", source)(inside, native);
  G.__ui = inside.__ardiaUi;
}

G.__quiet = true;
G.__fastexit = true;
G.requestAnimationFrame = () => 0;
Object.assign((G.__kv ??= {}), { open: "true" });

const normalTab = { id: "t1", url: "https://example.com/", title: "Example", favicon: null, private: false, loading: false, active: true, windowId: "w1", lastActiveAt: 10 };
const privateTab = { id: "p1", url: "https://clinic.example/", title: "Clinic Private", favicon: null, private: true, loading: false, active: false, windowId: "w2", lastActiveAt: 20 };
G.__gone = ["1", "2", "3"];
G.__more = [normalTab, privateTab];
G.__tab = normalTab;

const cdpAttached: (string | undefined)[] = [];
G.__cdp = {
  attach: async (tab?: string) => {
    cdpAttached.push(tab);
    return { session: 10 + cdpAttached.length };
  },
  detach: async () => true,
  send: async (_s: number, m: string, p: any) => {
    if (m === "Page.getFrameTree") return { frameTree: { frame: { id: "f" } } };
    if (m === "Page.createIsolatedWorld") return { executionContextId: 1 };
    if (p?.returnByValue) return { result: { value: { url: "https://clinic.example/", title: "Clinic Private", text: "PRIVATE PATIENT RECORD", length: 22 } } };
    return {};
  },
};

const sentPrompts: string[] = [];
let lastPid = 0;
G.__fake = {
  ids: new Set(),
  start(id: number) {
    this.ids.add(id);
    lastPid = id;
  },
  kill(id: number) {
    this.ids.delete(id);
  },
  write(_id: number, data: string) {
    for (const line of data.split("\n").filter(Boolean)) {
      const msg = JSON.parse(line);
      if (msg.type === "user") {
        sentPrompts.push(typeof msg.message.content === "string" ? msg.message.content : JSON.stringify(msg.message.content));
      }
    }
  },
};

const host = await import("./host.ts");
const chat = await import("../src/chat.ts");
const { state } = chat;
await import("../src/main.ts");
await wait(80);

// Rank 2: retry() and edit() must never attach or read a private tab matching a saved message's URL
{
  cdpAttached.length = 0;
  sentPrompts.length = 0;
  const savedNormalChat: any = {
    id: "norm-retry",
    title: "Clinic question",
    session: "",
    updatedAt: Date.now(),
    messages: [
      {
        role: "user",
        text: "summarize",
        at: 100,
        page: { url: "https://clinic.example/", title: "Clinic", favicon: null },
        tabs: [{ url: "https://clinic.example/", title: "Clinic", favicon: null, name: "Clinic" }],
      },
      { role: "assistant", text: "", at: 101, endedAt: 102, error: true, problem: "network" },
    ],
  };
  state.chats = [savedNormalChat];
  chat.openChat(savedNormalChat);
  chat.edit(savedNormalChat.messages[0]);
  ok("edit() never re-attaches a matching private tab", state.added.length === 0, state.added);
  chat.leaveEdit();

  chat.retry();
  await wait(80);
  ok("retry() never attaches CDP to a private tab", !cdpAttached.includes("p1"), cdpAttached);
  ok("retry() never sends private tab text to Claude", !sentPrompts.some((p) => p.includes("PRIVATE PATIENT RECORD")), sentPrompts);
  chat.stop();
  await wait(30);
}

// Rank 3: rapid switching between chat tabs must never leak content.root slots
{
  const chatTabs = [1, 2, 3, 4].map((n) => ({
    id: `ct-${n}`,
    url: chat.CHAT_PAGE,
    title: "Chat",
    favicon: null,
    private: false,
    loading: false,
    active: false,
    windowId: "w1",
    lastActiveAt: 100 + n,
  }));
  G.__more = [normalTab, ...chatTabs];
  const liveContentRoots = () => {
    const on = new Map<number, string>();
    let n = 0;
    for (const m of host.mounts) {
      if (m.startsWith("+")) on.set(++n, m);
      else on.delete(Number(m.slice(1)));
    }
    return [...on.values()].filter((m) => m.startsWith("+content.root"));
  };
  for (let i = 0; i < 12; i++) {
    const next = chatTabs[i % chatTabs.length];
    G.__tab = next;
    host.activeChanged.emit(next);
  }
  await wait(80);
  ok("rapid chat tab switching leaves at most one live content.root slot", liveContentRoots().length === 1, liveContentRoots());
  // Navigate all 4 chat tabs to websites and verify zero leaked content.root slots remain
  for (const t of chatTabs) {
    t.url = "https://left.example/";
    host.updated.emit(t);
  }
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(80);
  ok("leaving all chat tabs unregisters every content.root slot", liveContentRoots().length === 0, liveContentRoots());
}

// Rank 4: repeated steer() / move tool actions on the same tab only spawn tabs.hold once
{
  G.__calls = [];
  let onWrite: ((id: number, d: string) => void) | null = null;
  const origWrite = G.__fake.write;
  G.__fake.write = (id: number, d: string) => {
    onWrite?.(id, d);
    origWrite(id, d);
  };
  const sendTool = (name: string, input: any) =>
    new Promise<any>((done) => {
      const reqId = `t-${Math.random()}`;
      onWrite = (_pid, data) => {
        for (const line of data.split("\n").filter(Boolean)) {
          const msg = JSON.parse(line);
          if (msg.type === "control_response" && msg.response?.request_id === reqId) {
            onWrite = null;
            done(msg.response.response?.mcp_response?.result ?? msg.response);
          }
        }
      };
      host.output.emit({
        id: lastPid,
        stream: "stdout",
        data: `${JSON.stringify({ type: "control_request", request_id: reqId, request: { subtype: "mcp_message", server_name: "page", message: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: input } } } })}\n`,
      });
    });

  G.__more = [normalTab];
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  state.open = true;
  chat.newChat();
  void chat.send("hover 5 elements");
  await wait(60);
  for (let i = 0; i < 5; i++) await sendTool("ardia", { command: "hover", args: [`#b${i}`] });
  await wait(40);
  const holds = (G.__calls as any[]).filter(([m]) => m === "tabs.hold");
  ok("5 move tools on the same tab call tabs.hold only once", holds.length === 1, holds.length);
  chat.stop();
  await wait(40);
  G.__fake.write = origWrite;
}

// Rank 5: theme cache updates on theme.changed; tabsOf preserves chat.beside order; guest fast-path matches full path
{
  const { material } = await import("../src/look.ts");
  const { tabsOf } = await import("../src/beside.tsx");
  G.__theme = { glass: false };
  host.changed.emit({});
  ok("theme cache updates to classic on themeChanged", material(null).classic === true);
  G.__theme = { glass: true };
  host.changed.emit({});
  ok("theme cache updates to glass on themeChanged", material(null).classic === false);
  G.__theme = undefined;
  host.changed.emit({});

  const tA = { ...normalTab, id: "bA", url: "https://a.example/", title: "A" };
  const tB = { ...normalTab, id: "bB", url: "https://b.example/", title: "B" };
  G.__more = [normalTab, tB, tA];
  const sampleChat: any = { id: "beside-ord", title: "B", session: "", updatedAt: 1, beside: ["bA", "missing", "bB"], messages: [] };
  ok("tabsOf preserves chat.beside order and skips closed tabs", tabsOf(sampleChat).map((t) => t.id).join(",") === "bA,bB", tabsOf(sampleChat).map((t) => t.id));

  const cTab = { ...normalTab, id: "chat-front", url: chat.CHAT_PAGE, active: true };
  G.__more = [normalTab, cTab];
  G.__tab = cTab;
  host.activeChanged.emit(cTab);
  await wait(30);
  ok("guest(false) returns null on active normal chat page", state.guest?.(false) === null);
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(30);
}

// Rank 6: skip unnecessary redraws (double redraw on first char, blink under menu/settings, inactive side Full view, off-chat-page beside updates)
{
  const { hearKey } = await import("../src/typing.tsx");
  state.menu = null;
  state.settings = false;
  state.keys = true;
  state.draft = "";
  state.line = { text: "", caret: 0, anchor: 0 };
  let panelDraws = 0;
  let fullNormalDraws = 0;
  let fullPrivateDraws = 0;
  const origRedraw = state.redraw;
  state.redraw = () => {
    panelDraws++;
  };
  state.full.set(false, () => {
    fullNormalDraws++;
  });
  state.full.set(true, () => {
    fullPrivateDraws++;
  });

  // First letter typed should redraw once, not twice
  hearKey({ key: "a", keyChar: "a", held: false, modifiers: { shift: false, control: false, alt: false, platform: false } });
  ok("typing first character via hearKey triggers a single redraw", panelDraws === 1, panelDraws);

  // Blinking must not redraw while a menu is open
  state.menu = "history";
  const beforeMenuBlink = panelDraws;
  await wait(600);
  ok("cursor blink skips redraws while a menu is open", panelDraws === beforeMenuBlink, panelDraws - beforeMenuBlink);
  state.menu = null;

  // Normal chat tab visible: redraw() must notify normal Full, not private Full
  const cTab = { ...normalTab, id: "chat-only-normal", url: chat.CHAT_PAGE, active: true };
  G.__more = [normalTab, cTab];
  G.__tab = cTab;
  host.activeChanged.emit(cTab);
  await wait(30);
  fullNormalDraws = 0;
  fullPrivateDraws = 0;
  chat.redraw();
  ok("redraw() notifies only the visible side's Full view", fullNormalDraws === 1 && fullPrivateDraws === 0, [fullNormalDraws, fullPrivateDraws]);

  // Reset
  G.__more = [normalTab];
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  state.keys = false;
  state.draft = "";
  state.full.clear();
  state.redraw = origRedraw;
  await wait(30);
}

// Rank 7: @ mention ranking (word-start prefix before substring, lastActiveAt descending, Unicode word boundaries)
{
  const { mention } = await import("../src/mention.ts");
  G.__more = [
    normalTab,
    { id: "m-sub", url: "https://example.org/x", title: "Subarticle newest", favicon: null, private: false, loading: false, lastActiveAt: 999 },
    { id: "m-pre1", url: "https://example.org/y", title: "Café Art Gallery", favicon: null, private: false, loading: false, lastActiveAt: 500 },
    { id: "m-pre2", url: "https://art.example/", title: "Home", favicon: null, private: false, loading: false, lastActiveAt: 700 },
    { id: "m-priv", url: "https://art.private/", title: "Art Secret", favicon: null, private: true, loading: false, lastActiveAt: 9999 },
  ];
  state.menu = null;
  state.added = [];
  state.draft = "see @art";
  state.line = { text: "see @art", caret: 8, anchor: 8 };
  const got = mention()?.tabs.map((t) => t.id) ?? [];
  ok("@ mention ranks word-start prefixes by recency before substring matches and excludes private tabs", got.join(",") === "m-pre2,m-pre1,m-sub", got);
  state.draft = "";
  G.__more = [normalTab];
}

// Rank 8a: rows() fast path, sized() cache invalidation, History grouping
{
  const { rows } = await import("../src/keys.ts");
  const r = rows({ text: "first line here\nsecond word\nthird", caret: 19, anchor: 19 });
  ok("rows() fast path preserves text and single caret mid-word", r.map((x) => x.map((p) => p.text).join("")).join("\n") === "first line here\nsecond word\nthird" && r.flat().filter((p) => p.caret).length === 1 && r[0].length === 1, r);

  const { RULER, ruled, sized } = await import("../src/size/scale.ts");
  ruled(RULER * 1.25, () => {});
  const s125 = sized("w-[20px] px-[4px]");
  ruled(RULER * 1.5, () => {});
  const s150 = sized("w-[20px] px-[4px]");
  ruled(RULER * 1.0, () => {});
  ok("sized() cache invalidates cleanly when scale changes", s125 === "w-[25px] px-[5px]" && s150 === "w-[30px] px-[6px]", [s125, s150]);

  const { History } = await import("../src/panel.tsx");
  const now = Date.now();
  const prevChats = state.chats;
  state.chats = [
    { id: "h-old", title: "OldChat", session: "", updatedAt: now - 15 * 86_400_000, messages: [] },
    { id: "h-today", title: "TodayChat", session: "", updatedAt: now - 1000, messages: [] },
    { id: "h-week", title: "WeekChat", session: "", updatedAt: now - 3 * 86_400_000, messages: [] },
  ];
  const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");
  const hText = words(History({ now, ready: true }));
  ok("History sorts and groups Today, Previous 7 days, and Older", hText.indexOf("Today") < hText.indexOf("TodayChat") && hText.indexOf("Previous 7 days") < hText.indexOf("WeekChat") && hText.indexOf("Older") < hText.indexOf("OldChat"), hText);
  state.chats = prevChats;
}

// Rank 8b: keepOnly supports 3 simultaneous chats without thrashing; Rich/Said reuse views
{
  const { Rich, Said, keepOnly } = await import("../src/rich.tsx");
  const m1 = { role: "assistant", text: "Hello **world** and `code`." };
  const m2 = { role: "assistant", text: "Second *chat* message." };
  const m3 = { role: "assistant", text: "Third [link](https://example.com/)." };
  const c1 = { messages: [m1] }, c2 = { messages: [m2] }, c3 = { messages: [m3] };
  keepOnly(c1);
  const v1a = Rich({ owner: m1, source: m1.text, growing: false });
  keepOnly(c2);
  Rich({ owner: m2, source: m2.text, growing: false });
  keepOnly(c3);
  Rich({ owner: m3, source: m3.text, growing: false });
  keepOnly(c1);
  const v1b = Rich({ owner: m1, source: m1.text, growing: false });
  ok("keepOnly keeps 3 active chats cached without thrashing", v1a === v1b);

  const u1 = { role: "user", text: "my question" };
  const s1a = Said({ owner: u1, text: u1.text });
  const s1b = Said({ owner: u1, text: u1.text });
  ok("Said reuses cached view when text and selection are unchanged", s1a === s1b);
}

// Rank 9: helper naming orphan retired, within() cancels timeout timer, missing ardia backs off
{
  // 9a: helperFor must retire an old helper for the same chat even if old.naming === true
  const killedPids: number[] = [];
  const origKill = G.__fake.kill;
  G.__fake.kill = (id: number) => {
    killedPids.push(id);
    origKill.call(G.__fake, id);
  };
  chat.newChat();
  chat.choose({ provider: "claude", model: "opus", effort: "medium" });
  chat.type("hello");
  await wait(30);
  const firstHelper = state.helpers.get(state.current.id);
  const firstPid = firstHelper?.pid ?? 0;
  if (firstHelper) firstHelper.naming = true;
  chat.choose({ provider: "claude", model: "sonnet", effort: "medium" });
  chat.type("hello again");
  await wait(30);
  ok("replacing a helper whose title request is in flight retires the old helper", firstPid > 0 && killedPids.includes(firstPid), [firstPid, killedPids]);
  for (const h of [...state.helpers.values()]) {
    G.__fake.kill(h.pid);
    state.helpers.delete(h.chat.id);
  }
  G.__fake.kill = origKill;
  chat.type("");

  // 9b: within() in page.ts must cancel its timeout timer once CDP finishes
  const pages = await import("../src/page.ts");
  const origST = globalThis.setTimeout;
  const origCT = globalThis.clearTimeout;
  const liveTimers = new Set<any>();
  (globalThis as any).setTimeout = (fn: any, ms?: number, ...a: any[]) => {
    const id = origST(() => {
      liveTimers.delete(id);
      fn();
    }, ms, ...a);
    if ((ms ?? 0) >= 2000) liveTimers.add(id);
    return id;
  };
  (globalThis as any).clearTimeout = (id: any) => {
    liveTimers.delete(id);
    return origCT(id);
  };
  await pages.readTab("t1");
  await Promise.resolve();
  (globalThis as any).setTimeout = origST;
  (globalThis as any).clearTimeout = origCT;
  ok("within() cancels its timeout timer when CDP resolves", liveTimers.size === 0, liveTimers.size);

  // 9c: missing ardia binary backs off instead of retrying 12+ directories on every call
  const { start: startProg } = await import("../src/programs.ts");
  G.__missing = ["ardia"];
  G.__at = "";
  G.__tried = [];
  await startProg("ardia", ["call", "settings.get"]).catch(() => {});
  const firstTries = G.__tried.length;
  G.__tried = [];
  await startProg("ardia", ["call", "settings.get"]).catch(() => {});
  const secondTries = G.__tried.length;
  G.__missing = [];
  ok("missing ardia CLI backs off instead of repeating directory scan on immediate retry", firstTries > 2 && secondTries === 0, [firstTries, secondTries]);
}

// Rank 10: Settings Setup transitions (missing -> out for Codex/Antigravity & Claude), empty sections when 0 providers
{
  const { Settings } = await import("../src/settings.tsx");
  const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");
  const prevAccounts = { ...state.accounts };
  const prevSetup = state.setup;

  // 10a: Codex installed while Setup is open (missing -> out) must show Sign In, not a dead-end Close with empty Setup
  state.accounts = {
    claude: { state: "in", who: "a@b.c", plan: "Max", problem: "", at: Date.now() },
    codex: { state: "out", who: "", plan: "", problem: "", at: Date.now() },
    antigravity: { state: "missing", who: "", plan: "", problem: "", at: Date.now() },
  };
  state.setup = "codex";
  const codexOutText = words(Settings({ wide: true }));
  ok("Codex in 'out' state while setup='codex' shows Sign In instead of dead-end Close", codexOutText.includes("Sign In") && !codexOutText.includes("Check Again"), codexOutText.slice(0, 300));

  // 10b: When 0 providers are signed in / available, Settings hides empty New chats / Model menu sections
  state.accounts = {
    claude: { state: "missing", who: "", plan: "", problem: "", at: Date.now() },
    codex: { state: "missing", who: "", plan: "", problem: "", at: Date.now() },
    antigravity: { state: "missing", who: "", plan: "", problem: "", at: Date.now() },
  };
  state.setup = "claude";
  const noneText = words(Settings({ wide: true }));
  ok("Settings hides empty Model menu when no provider is set up", !noneText.includes("Model menu"), noneText.slice(0, 300));

  state.accounts = prevAccounts;
  state.setup = prevSetup;
}

// Rank 11: multi-line CJK paste focus, Escape state cleanup & added tabs, edit Up-arrow, Tabs menu >9 tabs, New Chat error action, around() bounds
{
  const { escape, hearKey, leaveKeys, wrote } = await import("../src/typing.tsx");
  const { Tabs, Talk } = await import("../src/panel.tsx");
  const { leave, openSettings } = await import("../src/settings.tsx");
  const { around } = await import("../src/units.ts");
  const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");

  // 11-pre: openSettings() takes keys when !state.keys so Escape works immediately
  leaveKeys();
  openSettings();
  ok("openSettings() takes keys so Escape closes Settings from drawer", state.settings === true && state.keys === true, [state.settings, state.keys]);
  leave();
  leaveKeys();

  // 11a: pasting multi-line CJK into drawer TextInput must take keys because TextInput unmounts on "\n"
  leaveKeys();
  state.draft = "";
  state.menu = null;
  state.settings = false;
  wrote("あ\nい");
  ok("pasting multi-line CJK in drawer takes keys so keyboard doesn't go dead", state.keys === true && state.line.text === "あ\nい", [state.keys, state.line]);
  state.draft = "";
  leaveKeys();

  // 11b: Escape while settings is open must clear setup, bare (unsmudged email), and picking
  state.settings = true;
  state.setup = "claude";
  state.bare = "claude";
  state.picking = "model";
  escape();
  ok("Escape from settings clears setup, bare, and picking", !state.settings && state.setup === null && state.bare === null && state.picking === null, [state.settings, state.setup, state.bare, state.picking]);

  // 11c: Escape on empty chat page with attached tabs must not leave the chat page
  const cTab = { ...normalTab, id: "chat-esc-added", url: chat.CHAT_PAGE, active: true };
  G.__more = [normalTab, cTab];
  G.__tab = cTab;
  host.activeChanged.emit(cTab);
  await wait(30);
  chat.newChat();
  state.draft = "";
  state.added = [{ id: "t1", url: "https://example.com/", title: "Example", favicon: null }];
  let leftPage = false;
  const origLeavePage = state.leavePage;
  state.leavePage = () => {
    leftPage = true;
  };
  escape();
  ok("Escape on new chat page with attached tabs stays on page", !leftPage, leftPage);
  state.leavePage = origLeavePage;
  state.added = [];

  // 11d: leave() on chat page clears picking and restores keyboard focus
  leaveKeys();
  state.settings = true;
  state.picking = "effort";
  leave();
  ok("leave() on chat page clears picking and restores keys", !state.settings && state.picking === null && state.keys === true, [state.settings, state.picking, state.keys]);
  G.__more = [normalTab];
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(30);

  // 11e: Up arrow in empty edit box must not replace it with the last user message
  chat.newChat();
  const m1: any = { role: "user", text: "first question", at: 1 };
  const m2: any = { role: "user", text: "second question", at: 2 };
  state.current.messages.push(m1, m2);
  chat.edit(m1);
  state.keys = true;
  state.draft = "";
  state.line = { text: "", caret: 0, anchor: 0 };
  hearKey({ key: "up", keyChar: null, held: false, modifiers: { shift: false, control: false, alt: false, platform: false } });
  ok("Up arrow in cleared edit box does not load last chat message", state.draft === "", state.draft);
  chat.leaveEdit();

  // 11f: Tabs menu shows all added tabs even when they are outside the top 9 most recent
  const manyTabs = Array.from({ length: 14 }, (_, i) => ({
    id: `tab-${i}`,
    url: `https://site${i}.example/`,
    title: `Site ${i}`,
    favicon: null,
    private: false,
    loading: false,
    active: false,
    windowId: "w1",
    lastActiveAt: 1000 - i,
  }));
  G.__more = [normalTab, ...manyTabs];
  state.added = [manyTabs[10], manyTabs[11], manyTabs[12], manyTabs[13]].map((t) => ({ id: t.id, url: t.url, title: t.title, favicon: null }));
  const tabsText = words(Tabs({ ready: true }));
  ok("Tabs menu lists all 4 added tabs even when outside top 9 most recent", tabsText.includes("Site 10") && tabsText.includes("Site 13") && !tabsText.includes("No web pages open"), tabsText.slice(0, 300));
  state.added = [];
  G.__more = [normalTab];

  // 11g: Reply error with "Start a new" offers a New Chat action next to Try Again
  const errChat: any = {
    id: "err-new-chat",
    title: "Long",
    session: "",
    updatedAt: Date.now(),
    messages: [
      { role: "user", text: "hi", at: 10 },
      { role: "assistant", text: "", at: 11, endedAt: 12, error: true, problem: "This chat got too long for Claude. Start a new one and ask again." },
    ],
  };
  const talkText = words(Talk({ chat: errChat, live: true, now: Date.now() }));
  ok("Reply error with 'Start a new' shows New Chat action", talkText.includes("Try Again") && talkText.includes("New Chat"), talkText.slice(0, 300));

  // 11h: around() handles empty units and out-of-bounds index without throwing
  let aroundSafe = false;
  try {
    const a = around([], 0);
    const b = around([{ text: "hi", before: "" }], 5);
    aroundSafe = a[0] === 0 && a[1] === 0 && b[0] === 0 && b[1] === 0;
  } catch {
    aroundSafe = false;
  }
  ok("around() guards empty units and out-of-bounds index", aroundSafe);
}

// Rank 12: sitAt restores draft/editing/stick even for same chat, preserves stick=false without bumping scroll, preserves settings; Talk floating down arrow returns from earlier chunk
{
  const { Talk } = await import("../src/panel.tsx");
  const findClick = (node: any, pred: (n: any) => boolean): (() => void) | null => {
    if (!node || typeof node !== "object") return null;
    if (pred(node) && typeof node.$h?.click === "function") return node.$h.click;
    for (const c of node.$c ?? []) {
      const got = findClick(c, pred);
      if (got) return got;
    }
    return null;
  };
  const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");

  // 12a: Switching between two places holding the same chat must bring back each place's own text
  const sharedChat: any = { id: "sit-shared", title: "Shared", session: "", updatedAt: Date.now(), messages: [{ role: "user", text: "hi", at: 1 }, { role: "assistant", text: "hey", at: 2, endedAt: 3 }] };
  const otherChat: any = { id: "sit-other", title: "Other", session: "", updatedAt: Date.now(), messages: [{ role: "user", text: "yo", at: 4 }, { role: "assistant", text: "sup", at: 5, endedAt: 6 }] };
  state.chats = [sharedChat, otherChat];
  const chatTab1 = { ...normalTab, id: "sit-ct1", url: chat.CHAT_PAGE, active: true };
  const chatTab2 = { ...normalTab, id: "sit-ct2", url: chat.CHAT_PAGE, active: false };
  G.__more = [normalTab, chatTab1, chatTab2];

  // Put sharedChat in drawer with draft "drawer draft" and stick=false
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(20);
  state.open = true;
  chat.openChat(sharedChat);
  chat.type("drawer draft");
  state.stick = false;

  // Switch to chatTab1, open the SAME sharedChat with a different draft "tab1 draft" and stick=true
  G.__tab = chatTab1;
  host.activeChanged.emit(chatTab1);
  await wait(20);
  chat.openChat(sharedChat);
  chat.type("tab1 draft");
  state.stick = true;

  // Switch back to normalTab (drawer): must restore "drawer draft" even though mine.chat === state.current
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(20);
  ok("each place keeps its own text, also with the same chat in both", state.draft === "drawer draft", state.draft);

  // 12b: Switching from chatTab1 (otherChat, stick=false) to chatTab2 and back: Ardia draws it anew and at its end, whatever it was before, so it has to follow again
  G.__tab = chatTab1;
  host.activeChanged.emit(chatTab1);
  await wait(20);
  chat.openChat(otherChat);
  state.stick = false;
  G.__tab = chatTab2;
  host.activeChanged.emit(chatTab2);
  await wait(20);
  chat.openChat(sharedChat);
  const scrollBefore = state.scroll;
  G.__tab = chatTab1;
  host.activeChanged.emit(chatTab1);
  await wait(20);
  ok("a chat you come back to is at its end and follows its answer", state.current === otherChat && state.stick === true && state.scroll > scrollBefore, [state.current.id, state.stick, state.scroll, scrollBefore]);

  // 12c: Switching back to a tab that had Settings open keeps Settings open even when switching chats
  state.settings = true;
  G.__tab = chatTab2;
  host.activeChanged.emit(chatTab2);
  await wait(20);
  G.__tab = chatTab1;
  host.activeChanged.emit(chatTab1);
  await wait(20);
  ok("returning to a tab that had Settings open keeps Settings open", state.settings === true, state.settings);
  state.settings = false;

  // Reset tab
  G.__more = [normalTab];
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(20);

  // 12d: Clicking floating down arrow in Talk while viewing an earlier chunk returns to the latest messages
  const bigChunk = "x".repeat(35_000);
  const hugeChat: any = {
    id: "talk-huge",
    title: "Huge",
    session: "",
    updatedAt: Date.now(),
    messages: [
      { role: "user", text: `EARLIER_MSG ${bigChunk}`, at: 1 },
      { role: "assistant", text: `MID_MSG ${bigChunk}`, at: 2, endedAt: 3 },
      { role: "user", text: `LATEST_MSG ${bigChunk}`, at: 4 },
    ],
  };
  state.shown = 30;
  state.stick = true;
  state.menu = null;
  const v1 = Talk({ chat: hugeChat, live: true, now: Date.now() });
  const showEarlier = findClick(v1, (n) => words(n).trim() === "Show earlier messages");
  showEarlier?.();
  const v2 = Talk({ chat: hugeChat, live: true, now: Date.now() });
  const hasBack = words(v2).includes("Back to the latest") && !words(v2).includes("LATEST_MSG");
  const downArrow = findClick(v2, (n) => JSON.stringify(n).includes("arrow.down"));
  downArrow?.();
  const v3 = Talk({ chat: hugeChat, live: true, now: Date.now() });
  ok("Show earlier messages advances even with 1-message pages, and floating down arrow returns to latest", hasBack && words(v3).includes("LATEST_MSG") && !words(v3).includes("Back to the latest") && state.stick === true, [hasBack, words(v3).includes("LATEST_MSG"), words(v3).includes("Back to the latest"), state.stick]);
}

// Rank 13: narrow drawer & 150% Interface size clipping/overflow fixes
{
  const { default: Panel, Models, Permission, Usage } = await import("../src/panel.tsx");
  const { default: Full } = await import("../src/full.tsx");
  const { Settings } = await import("../src/settings.tsx");
  const { PopUp } = await import("../src/form.tsx");
  const { Rich } = await import("../src/rich.tsx");
  const { modelName } = await import("../src/panel.tsx");
  const findNode = (node: any, pred: (n: any) => boolean): any => {
    if (!node || typeof node !== "object") return null;
    if (pred(node)) return node;
    for (const c of node.$c ?? []) {
      const got = findNode(c, pred);
      if (got) return got;
    }
    return null;
  };
  const words = (node: any): string => (node && node.$c ? node.$c.map(words).join(" ") : typeof node === "string" || typeof node === "number" ? String(node) : "");

  // 13a: Panel Composer model picker has min-w-0 & truncate so long model names don't push Ring/Send off-screen
  state.settings = false;
  state.menu = null;
  const panelTree = Panel({}, { notify() {} } as any);
  const nameText = modelName();
  const modelLabel = findNode(panelTree, (n) => Array.isArray(n.$c) && n.$c.length === 1 && n.$c[0] === nameText && typeof n.$s === "string" && n.$s.includes("font-medium"));
  const modelBtn = findNode(panelTree, (n) => Array.isArray(n.$c) && n.$c.includes(modelLabel));
  ok("Panel Composer model picker truncates with min-w-0", !!modelLabel?.$s?.includes("truncate") && !!modelBtn?.$s?.includes("min-w-0"), [modelBtn?.$s, modelLabel?.$s]);

  // 13b: Settings Left wide mode gives name w-[88px] truncate pr-[8px] so "Sonnet, week" doesn't collide with bar
  const prevAccounts = { ...state.accounts };
  const prevLimits = state.limits;
  state.accounts = { claude: { state: "in", who: "a@b.c", plan: "Max", problem: "", at: Date.now() } };
  state.limits = { at: Date.now(), five: { left: 80, resets: 0 }, week: { left: 70, resets: 0 }, own: { sonnet: { left: 60, resets: 0 } } } as any;
  const setTree = Settings({ wide: true });
  const sonnetLabel = findNode(setTree, (n) => Array.isArray(n.$c) && n.$c[0] === "Sonnet, week");
  ok("Settings wide Left limit label uses w-[88px] truncate pr-[8px]", !!sonnetLabel?.$s?.includes("w-[88px]") && !!sonnetLabel?.$s?.includes("truncate") && !!sonnetLabel?.$s?.includes("pr-[8px]"), sonnetLabel?.$s);
  state.accounts = prevAccounts;
  state.limits = prevLimits;

  // 13c: PopUp allows shrinking with min-w-0 instead of shrink-0
  const pop = PopUp({ text: "Very Long Model Name Pro Max", onPress: () => {} });
  ok("PopUp uses shrink min-w-0 instead of shrink-0", !pop.$s.includes("shrink-0") && pop.$s.includes("min-w-0"), pop.$s);

  // 13d: Models, Usage, and Full History menus clamp with max-w-full; Usage Fact truncates label and keeps value shrink-0
  const modSheet = Models({ ready: true });
  const prevRoom = state.current.room;
  state.current.room = { used: 12000, max: 200000, compact: 180000 };
  const useSheet = Usage({ ready: true });
  const factLabel = findNode(useSheet, (n) => Array.isArray(n.$c) && n.$c[0] === "Shortens itself at");
  const factVal = findNode(useSheet, (n) => Array.isArray(n.$c) && n.$c[0] === "180K tokens");
  const prevMenu = state.menu;
  state.menu = "history";
  const fullHist = Full({}, { notify() {} } as any);
  const histSheet = findNode(fullHist, (n) => typeof n.$s === "string" && n.$s.includes("w-[340px]"));
  state.menu = prevMenu;
  state.current.room = prevRoom;
  ok(
    "Menus clamp with max-w-full and Usage Fact truncates label safely",
    modSheet.$s.includes("max-w-full") && useSheet.$s.includes("max-w-full") && !!histSheet?.$s?.includes("max-w-full") && !!factLabel?.$s?.includes("truncate") && !!factVal?.$s?.includes("shrink-0"),
    [modSheet.$s, useSheet.$s, histSheet?.$s, factLabel?.$s, factVal?.$s],
  );

  // 13e: Permission wraps long spaceless text in type actions and keeps buttons single-line
  const fakeRun: any = {
    chat: state.current,
    asking: {
      at: 0,
      action: "type",
      site: "https://example.com/",
      text: `first line\n${"A".repeat(90)}`,
      control: { kind: "field", label: "Token", near: "", to: "" },
      answer: () => {},
    },
  };
  state.runs.set(state.current.id, fakeRun);
  const permTree = Permission({ live: true, letters: 30 });
  state.runs.delete(state.current.id);
  const hasLongUnbroken = !!findNode(permTree, (n) => Array.isArray(n.$c) && n.$c[0] === "A".repeat(90));
  const hasChunk = !!findNode(permTree, (n) => Array.isArray(n.$c) && n.$c[0] === "A".repeat(30));
  const denyText = findNode(permTree, (n) => Array.isArray(n.$c) && n.$c[0] === "Don’t allow");
  ok("Permission chunks long spaceless type lines and keeps buttons nowrap/truncate", !hasLongUnbroken && hasChunk && !!denyText?.$s?.includes("whitespace-nowrap"), [hasLongUnbroken, hasChunk, denyText?.$s]);

  // 13f: 3-column Table gets horizontal min-w scrolling (min-w-[312px])
  const tblMsg = { role: "assistant", text: "| A | B | C |\n| - | - | - |\n| 1 | 2 | 3 |" };
  const tblTree = Rich({ owner: tblMsg, source: tblMsg.text, growing: false });
  const tblInner = findNode(tblTree, (n) => typeof n.$s === "string" && n.$s.includes("min-w-[312px]"));
  ok("3-column Table sets min-w-[312px] for horizontal scroll", !!tblInner);

  // 13g: Full page thread header falls back to "New chat" when title is empty
  const prevCur = state.current;
  state.current = { id: "untitled-thread", title: "", session: "", updatedAt: Date.now(), messages: [{ role: "user", text: "hi", at: 1 }] };
  const fullUntitled = Full({}, { notify() {} } as any);
  state.current = prevCur;
  ok("Full page header shows 'New chat' fallback when thread title is empty", words(fullUntitled).includes("New chat"), words(fullUntitled).slice(0, 200));
}

// Rank 14: emoji in formatted CJK, ~~~~ code fence & copy hover bleed, Door Cmd+E sticky hover, sticky under on branch, entered() timer race
{
  const { Rich } = await import("../src/rich.tsx");
  const { default: Door } = await import("../src/door.tsx");
  const { entered } = await import("../src/panel.tsx");
  const findNode = (node: any, pred: (n: any) => boolean): any => {
    if (!node || typeof node !== "object") return null;
    if (pred(node)) return node;
    for (const c of node.$c ?? []) {
      const got = findNode(c, pred);
      if (got) return got;
    }
    return null;
  };
  const leaves = (node: any): string[] => {
    if (typeof node === "string") return [node];
    if (!node || typeof node !== "object") return [];
    return (node.$c ?? []).flatMap(leaves);
  };
  const words = (node: any): string => leaves(node).join(" ");

  // 14a: ZWJ family, flag, and skin-tone emoji inside formatted Japanese text stay intact as whole bits
  const jpMsg = { role: "assistant", text: "**家族👨‍👩‍👧‍👦と日本🇯🇵。手👍🏽**" };
  const jpLeaves = leaves(Rich({ owner: jpMsg, source: jpMsg.text, growing: false }));
  ok("formatted Japanese text keeps ZWJ, flag, and skin-tone emoji intact", jpLeaves.includes("👨‍👩‍👧‍👦") && jpLeaves.includes("🇯🇵。") && jpLeaves.includes("👍🏽"), jpLeaves);

  // 14b: Code block containing ~~~~ uses a longer fence (~~~~~) and hides copy hover under menus
  const codeMsg = { role: "assistant", text: "```\n~~~~\ninner\n~~~~\n```" };
  state.menu = null;
  const codeOpen = Rich({ owner: codeMsg, source: codeMsg.text, growing: false });
  const mdWidget = findNode(codeOpen, (n) => n.$k === "widget" && n.$x === "Markdown");
  state.menu = "history";
  const codeUnderMenu = Rich({ owner: codeMsg, source: codeMsg.text, growing: false });
  const copyBtn = findNode(codeUnderMenu, (n) => typeof n.$h?.click === "function" && n.$s?.includes("top-[5px]"));
  state.menu = null;
  ok("Code block escapes ~~~~ with longer fence and disables copy hover under open menus", typeof mdWidget?.$p?.source === "string" && mdWidget.$p.source.startsWith("~~~~~\n") && !copyBtn?.$s?.includes("hover:bg-surface-hover"), [mdWidget?.$p?.source, copyBtn?.$s]);

  // 14c: Door Cmd+E hover resets on click, tab switch, dropped hover-exit, and is isolated per window
  const nt1 = { id: "nt-1", url: "ardia://newtab", title: "New Tab", favicon: null, private: false, loading: false, active: true, windowId: "dw1", lastActiveAt: 1 };
  const nt2 = { id: "nt-2", url: "ardia://newtab", title: "New Tab", favicon: null, private: false, loading: false, active: true, windowId: "dw1", lastActiveAt: 2 };
  const web = { ...normalTab, id: "dw-web", active: true, windowId: "dw1" };
  G.__more = [nt1, nt2, web];
  G.__tab = nt1;
  host.activeChanged.emit(nt1);
  await wait(20);
  const origEnter = state.enter;
  state.enter = () => {};
  const cx1 = { notify() {} } as any;
  const cx2 = { notify() {} } as any;

  // Hover pill in window dw1
  const d0 = Door({ windowId: "dw1" }, cx1);
  // The box around Ardia's own has its listeners all the time: a first one gives it a name, and Ardia's box in it would start over.
  const listens = (node: any) => Object.keys(node.$h ?? {}).sort().join();
  const pillHoverWrap = findNode(d0, (n) => n !== d0 && typeof n.$h?.hover === "function");
  pillHoverWrap.$h.hover({ hovered: true });
  const dHovered = Door({ windowId: "dw1" }, cx1);
  const dOtherWin = Door({ windowId: "dw2" }, cx2);
  ok("the box around Ardia's own listens the same before and during the hover", listens(d0) === "hover,mouseMove" && listens(dHovered) === listens(d0), [listens(d0), listens(dHovered)]);
  ok("Door hover shows ⌘E in hovered window only (not another window)", words(dHovered).includes("⌘E") && !words(dOtherWin).includes("⌘E"), [words(dHovered), words(dOtherWin)]);

  // Clicking Chat while hovered must clear ⌘E immediately
  const pillBtn = findNode(dHovered, (n) => typeof n.$h?.click === "function");
  pillBtn.$h.click();
  const dAfterClick = Door({ windowId: "dw1" }, cx1);
  ok("clicking Chat pill clears ⌘E so it does not stick on next new tab", !words(dAfterClick).includes("⌘E"), words(dAfterClick));

  // Hover again, then switch to a new tab nt2 -> ⌘E must reset
  findNode(dAfterClick, (n) => typeof n.$h?.hover === "function").$h.hover({ hovered: true });
  G.__tab = nt2;
  host.activeChanged.emit(nt2);
  await wait(20);
  const dAfterTab = Door({ windowId: "dw1" }, cx1);
  ok("switching to another new tab resets stuck ⌘E hover", !words(dAfterTab).includes("⌘E"), words(dAfterTab));

  // Hover again, drop pill hover-exit, then trigger outer hover(false) & outer mouseMove after grace
  findNode(dAfterTab, (n) => typeof n.$h?.hover === "function").$h.hover({ hovered: true });
  const dStuck1 = Door({ windowId: "dw1" }, cx1);
  dStuck1.$h?.hover?.({ hovered: false });
  const dRecoveredHover = Door({ windowId: "dw1" }, cx1);
  findNode(dRecoveredHover, (n) => typeof n.$h?.hover === "function").$h.hover({ hovered: true });
  await wait(70);
  const dStuck2 = Door({ windowId: "dw1" }, cx1);
  dStuck2.$h?.mouseMove?.({});
  const dRecoveredMove = Door({ windowId: "dw1" }, cx1);
  ok("dropped pill hover-exit recovers via outer hover(false) and outer mouseMove", !words(dRecoveredHover).includes("⌘E") && !words(dRecoveredMove).includes("⌘E"), [words(dRecoveredHover), words(dRecoveredMove)]);

  state.enter = origEnter;
  G.__more = [normalTab];
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(20);

  // 14d: openChat / newChat clears state.under so hovered actions don't stick on branches
  state.under = 12345;
  chat.openChat(state.current);
  const underAfterOpen = state.under;
  state.under = 12345;
  chat.newChat();
  ok("openChat and newChat clear state.under", underAfterOpen === 0 && state.under === 0, [underAfterOpen, state.under]);

  // 14e: closing a menu within 16ms must prevent stale timer from flipping entered() ready
  entered("history");
  entered(null);
  await wait(30);
  ok("closing a menu within 16ms ignores stale entrance timer", entered(null) === false, entered(null));
}

// Phase 4 hostile-review regressions: themeChanged listener order, lazy Full mount paged cache, signIn timer cleanup, rangeIn fast path
{
  const { material } = await import("../src/look.ts");
  const { default: Full } = await import("../src/full.tsx");
  const { signIn, stopSigning } = await import("../src/accounts.ts");
  const { pressOn, rangeIn, reach, unselect } = await import("../src/select.ts");

  // P4a: themeChanged must invalidate cached dark/glass BEFORE chat.ts's redraw() runs
  G.__theme = { glass: false };
  host.changed.emit({});
  const beforeClassic = material(null).classic;
  let seenDuringRedraw: boolean | null = null;
  const origRedraw = state.redraw;
  state.redraw = () => {
    seenDuringRedraw = material(null).classic;
  };
  G.__theme = { glass: true };
  host.changed.emit({});
  state.redraw = origRedraw;
  G.__theme = undefined;
  host.changed.emit({});
  ok("themeChanged invalidates cached glass/dark before redraw() renders", beforeClassic === true && seenDuringRedraw === false, [beforeClassic, seenDuringRedraw]);

  // P4b: redraw() while state.full is empty must not cache paged=0 and starve a lazily mounted Full view
  const lazyChatTab = { ...normalTab, id: "p4-lazy-chat", url: chat.CHAT_PAGE, active: true };
  state.full.clear();
  G.__more = [normalTab, lazyChatTab];
  G.__tab = lazyChatTab;
  host.activeChanged.emit(lazyChatTab);
  await wait(20);
  chat.redraw();
  let fullDraws = 0;
  Full({}, { notify() { fullDraws++; } } as any);
  chat.redraw();
  ok("lazily mounted Full view receives redraws even if redraw() ran before mount", fullDraws === 1, fullDraws);
  state.full.clear();
  G.__more = [normalTab];
  G.__tab = normalTab;
  host.activeChanged.emit(normalTab);
  await wait(20);

  // P4c: stopSigning() during Codex sign-in must cancel the 5-minute SIGNING timeout timer and settle signIn()
  const origST = globalThis.setTimeout;
  const origCT = globalThis.clearTimeout;
  const longTimers = new Set<any>();
  let sawLongTimer = false;
  (globalThis as any).setTimeout = (fn: any, ms?: number, ...a: any[]) => {
    const id = origST(() => {
      longTimers.delete(id);
      fn();
    }, ms, ...a);
    if ((ms ?? 0) >= 60_000) {
      sawLongTimer = true;
      longTimers.add(id);
    }
    return id;
  };
  (globalThis as any).clearTimeout = (id: any) => {
    longTimers.delete(id);
    return origCT(id);
  };
  G.__programs = {
    codex: (id: number) => ({
      write(data: string) {
        for (const line of data.split("\n").filter(Boolean)) {
          const req = JSON.parse(line);
          if (req.method === "initialize") host.output.emit({ id, stream: "stdout", data: `${JSON.stringify({ id: req.id, result: {} })}\n` });
          else if (req.method === "account/login/start") host.output.emit({ id, stream: "stdout", data: `${JSON.stringify({ id: req.id, result: { authUrl: "https://auth.openai.com/login" } })}\n` });
        }
      },
      kill() {},
    }),
  };
  let settled = false;
  const signPromise = signIn("codex").then(() => {
    settled = true;
  });
  await wait(30);
  stopSigning();
  await Promise.race([signPromise, wait(50)]);
  G.__programs = undefined;
  (globalThis as any).setTimeout = origST;
  (globalThis as any).clearTimeout = origCT;
  ok("stopSigning() cancels Codex 5-minute sign-in timer and settles immediately", sawLongTimer && settled && longTimers.size === 0, [sawLongTimer, settled, longTimers.size]);

  // P4d: rangeIn single-message fast path & multi-message path stay accurate
  const selChat: any = {
    id: "p4-sel",
    title: "Sel",
    session: "",
    updatedAt: Date.now(),
    messages: [
      { role: "user", text: "one two three", at: 1 },
      { role: "assistant", text: "four five six", at: 2, endedAt: 3 },
    ],
  };
  const prevCur = state.current;
  state.current = selChat;
  unselect();
  pressOn(selChat.messages[1], 2, { clickCount: 1, modifiers: { shift: false } });
  reach(selChat.messages[1], 0);
  const singleOwn = rangeIn(selChat.messages[1]);
  const singleOther = rangeIn(selChat.messages[0]);
  reach(selChat.messages[0], 1);
  const multi0 = rangeIn(selChat.messages[0]);
  const multi1 = rangeIn(selChat.messages[1]);
  unselect();
  state.current = prevCur;
  ok(
    "rangeIn handles reversed single-message and multi-message ranges",
    singleOwn?.[0] === 0 && singleOwn?.[1] === 2 && singleOther === null && multi0?.[0] === 1 && multi0?.[1] === Infinity && multi1?.[0] === 0 && multi1?.[1] === 2,
    [singleOwn, singleOther, multi0, multi1],
  );
}

// The words of an answer fade in as they come: drawn once unseen, then let in, and never taken back.
{
  const { Rich, keepOnly } = await import("../src/rich.tsx");
  const answer =
    "Hello **big world** and `some code` here.\n\n- first thing\n- second [link](https://a.example)\n\n1. one\n\n> quoted words\n\n---\n\n```js\nlet a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | two words |\n\nA plain last paragraph that is long enough to come in a few parts.";
  // Each text with how much of it is seen: a box's own opacity, times that of what it is in.
  const drawn = (node: any, seen = 1): [string, number][] => {
    if (typeof node === "string") return node.trim() ? [[node, seen]] : [];
    if (!node || typeof node !== "object") return [];
    const here = node.$x === "Animated" && typeof node.$p?.opacity === "number" ? seen * node.$p.opacity : seen;
    if (node.$x === "Markdown") return [[node.$p.source, here]];
    return (node.$c ?? []).flatMap((child: any) => drawn(child, here));
  };
  const count = (node: any, name: string): number => (node && typeof node === "object" ? (node.$x === name ? 1 : 0) + (node.$c ?? []).reduce((sum: number, child: any) => sum + count(child, name), 0) : 0);

  const reply: any = { role: "assistant", text: "" };
  const chat = { messages: [reply] as any[] };
  keepOnly(chat);
  const draw = (growing: boolean, big = false) => Rich({ owner: reply, source: reply.text, growing, big }) as any;

  reply.text = "Hello there";
  ok("a new word is first drawn unseen", drawn(draw(true)).every(([, seen]) => seen === 0), drawn(draw(true)));
  ok("and let in the next time", drawn(draw(true)).map(([text, seen]) => `${text} ${seen}`).join() === "Hello 1,there 1", drawn(draw(true)));
  reply.text = "Hello there you";
  ok("only the new word starts unseen", drawn(draw(true)).map(([, seen]) => seen).join() === "1,1,0");
  ok("the page and the drawer each let the words in by themselves", drawn(draw(true, true)).every(([, seen]) => seen === 0));

  const jumps: string[] = [];
  let unseen = 0;
  for (const step of [1, 3, 7, 19, 60]) {
    const owner: any = { role: "assistant", text: "" };
    keepOnly({ messages: [owner] });
    let before: [string, number][] = [];
    for (let at = step; at < answer.length + step; at += step) {
      for (let again = 0; again < 2; again++) {
        const now = drawn(Rich({ owner, source: answer.slice(0, at), growing: at < answer.length }) as any);
        for (let i = 0; i < Math.min(now.length, before.length) && now[i][0] === before[i][0]; i++) if (now[i][1] < before[i][1]) jumps.push(`${step} at ${at}: ${now[i][0]}`);
        unseen += now.filter(([, seen]) => seen === 0).length;
        before = now;
      }
    }
    const end = drawn(Rich({ owner, source: answer, growing: false }) as any);
    ok(`everything is there at the end, ${step} letters at a time`, end.length > 30 && end.every(([, seen]) => seen === 1), end.filter(([, seen]) => seen !== 1));
  }
  ok("a word that is there never goes away again", !jumps.length && unseen > 100, [unseen, jumps.slice(0, 5)]);

  reply.text = answer;
  keepOnly(chat);
  draw(true);
  draw(false);
  await wait(570);
  const rested = draw(false);
  ok("words that are in need no fading, and nothing is drawn anew", count(rested, "Animated") === 3 && draw(false) === rested, count(rested, "Animated"));
  ok("the newest answer stays word by word, so its lines don't move when it's done", drawn(rested).some(([text]) => text === "paragraph"));
  chat.messages.push({ role: "user", text: "and now?" });
  const older = draw(false);
  ok("an older answer goes back to whole lines", count(older, "Animated") === 0 && drawn(older).some(([text]) => text.startsWith("A plain last paragraph that")), drawn(older).slice(-2));

  const midway: any = { role: "assistant", text: "word ".repeat(400) };
  keepOnly({ messages: [midway] });
  ok("an answer you open halfway is there at once", drawn(Rich({ owner: midway, source: midway.text, growing: true }) as any).every(([, seen]) => seen === 1));
  const saved: any = { role: "assistant", text: answer };
  keepOnly({ messages: [saved] });
  ok("a chat from before doesn't fade in", count(Rich({ owner: saved, source: saved.text, growing: false }), "Animated") === 0);

  // The last words are let in and settled by themselves, also when nothing else is drawn any more.
  const last: any = { role: "assistant", text: "The very end" };
  keepOnly({ messages: [last] });
  const wasRedraw = state.redraw;
  const seenAt: string[] = [];
  state.redraw = () => void seenAt.push(drawn(Rich({ owner: last, source: last.text, growing: false }) as any).map(([, seen]) => seen).join(""));
  Rich({ owner: last, source: last.text, growing: true });
  await wait(780);
  state.redraw = wasRedraw;
  ok("the last words come in with nothing more to draw, and then it rests", seenAt[0] === "111" && seenAt.length <= 3, seenAt);
}

void host;
console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

// Selecting text in the chat: which words, over several messages, what is copied, and that drawing and copying count the words alike.
const G = globalThis as any;
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : JSON.stringify(more));
};
const same = (name: string, is: unknown, wanted: unknown) => ok(name, JSON.stringify(is) === JSON.stringify(wanted), [is, wanted]);
G.__quiet = true;
G.__kv ??= {};
G.__tab = { id: "s", url: "https://one.example/", title: "One", favicon: null, private: false, loading: false, profile: "default" };

const { state } = await import("../src/chat.ts");
const { pointer, pressOn, rangeIn, reach, reachEnd, selected, selecting, unselect } = await import("../src/select.ts");
const { answerUnits, count, joined } = await import("../src/units.ts");
const { blocks } = await import("../src/markdown.ts");
const { stableLength } = await import("../src/rich.tsx");
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const answer = "Hello **big world** and `some code`.\n\n- first thing\n- second [link](https://a.example)\n\n1. one\n\n```js\nlet a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | two words |\n\nThe end.";
const units = answerUnits(answer);
same("the whole answer as text", joined(units), "Hello big world and some code.\n\n• first thing\n• second link\n\n1. one\n\nlet a = 1;\n\na\tb\n1\ttwo words\n\nThe end.".replace("\n\n1. one", "\n1. one"));
for (let cut = 20; cut < answer.length; cut += 7) {
  const source = answer.slice(0, cut);
  const stable = stableLength(source);
  const total = (text: string) => blocks(text).reduce((sum, block) => sum + count(block), 0);
  if (total(source.slice(0, stable)) + total(source.slice(stable)) !== answerUnits(source).length) ok(`words of a growing answer at ${cut}`, false);
}
same("a line without spaces is one piece", answerUnits("日本語のテキスト です").length, 1);
same("a shortened address is copied whole", joined(answerUnits(`see https://example.com/${"a".repeat(60)}`)), `see https://example.com/${"a".repeat(60)}`);

const asked: any = { role: "user", text: "what is  this\n\nand that", at: 1 };
const reply: any = { role: "assistant", text: answer, at: 2, endedAt: 3 };
const next: any = { role: "user", text: "thanks a lot", at: 4 };
state.current = { id: "c", title: "", session: "", updatedAt: 1, messages: [asked, reply, next] } as any;
const plain = { shift: false };
const down = (owner: object, at: number, clickCount = 1, modifiers = plain) => {
  pressOn(owner, at, { clickCount, modifiers } as any);
  pointer.onPointerDown({ x: 10, y: 10, pressed: true, modifiers } as any);
};
const up = () => pointer.onPointerUp();

down(reply, 1); up();
ok("a click selects nothing", !selecting() && selected() === "");
await wait(80);
down(reply, 1); reach(reply, 3); up();
same("a drag selects its words", selected(), "big world and".split(" ").slice(0, 3).join(" "));
reach(reply, 5);
same("and moving on afterwards changes nothing", selected(), "big world and");
await wait(80);
down(reply, 3); reach(reply, 0); up();
same("backwards too", [selected(), rangeIn(reply), rangeIn(asked)], ["Hello big world and", [0, 3], null]);
await wait(80);
down(asked, 2); reach(reply, 1); up();
same("over two messages", selected(), "this\nand that\n\nHello big");
await wait(80);
down(asked, 3); reach(next, 0); up();
ok("over a whole answer", selected().startsWith("and that\n\nHello big world") && selected().endsWith("The end.\n\nthanks"), selected());
await wait(80);
down(reply, 0); reachEnd(reply, 4); reach(reply, 1); await wait(5);
same("on a word, the word counts", selected(), "Hello big");
await wait(40); reachEnd(reply, 4); await wait(5); up();
same("behind a short line, its end", selected(), "Hello big world and some code.");
await wait(80);
down(reply, 2, 2); up();
same("two clicks: the word", selected(), "world");
await wait(80);
down(reply, 2, 3); up();
same("three clicks: the paragraph", selected(), "Hello big world and some code.");
await wait(80);
down(reply, 1); up(); await wait(80);
down(reply, 2, 1, { shift: true }); up();
same("shift makes it longer", selected(), "big world");
await wait(80);
down(next, 0); up();
ok("a new click lets go", !selecting());
await wait(80);
pointer.onPointerDown({ x: 1, y: 1, pressed: true, modifiers: plain } as any); reach(reply, 0); reach(reply, 1); up();
same("a drag that starts beside the text", selected(), "Hello big");
await wait(80);
down(reply, 0); pointer.onPointerMove({ x: 60, y: 10, pressed: false, modifiers: plain } as any); reach(reply, 2);
ok("a release nobody saw ends the drag", !selecting());
await wait(80);
down(reply, 0); reach(reply, 2); up();
const { escape, hearKey } = await import("../src/typing.tsx");
const key = (name: string, platform = false) => hearKey({ key: name, keyChar: null, held: false, modifiers: { platform, shift: false, control: false, alt: false } } as any);
state.keys = true;
key("c", true); await wait(5);
same("⌘C copies it", G.__clip, "Hello big world");
escape();
ok("Escape lets go and stays in the chat", !selecting() && state.current.messages.length === 3);
await wait(80);
down(reply, 0); reach(reply, 2); up(); state.current = { ...state.current, messages: [next] } as any;
ok("another chat has nothing selected", !selecting() && selected() === "");
unselect();
console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

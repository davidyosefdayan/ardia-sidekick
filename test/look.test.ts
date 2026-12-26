// The colour of the browser theme, where the address bar is, programs added a moment ago, and what a newcomer sees.
import { asks } from "./look.help.ts";
const G = globalThis as any;
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : JSON.stringify(more));
};
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const near = (one: number[], other: number[]) => one.every((part, at) => Math.abs(part - other[at]) < 0.003);
G.__quiet = true;
G.__kv ??= {};
G.__tab = { id: "s", url: "https://one.example/", title: "One", favicon: null, private: false, loading: false, profile: "default" };

const { askLook, barAbove, hueFrom, hueOf, material } = await import("../src/look.ts");
ok("without the ardia command: the plum theme, bar above the page", barAbove() && near(hueOf(null).logo, [0.753, 0.478, 0.596]), hueOf(null));
ok("a preset colour", near(hueFrom({ color: "blue", theme: null }).logo, [0.275, 0.569, 0.765]));
ok("a theme you made yourself", near(hueFrom({ color: "plum", theme: { stops: [{ color: { r: 0.8, g: 0.2, b: 0.1, a: 1 } }] } }).logo, [0.8, 0.2, 0.1]));
const two = hueFrom({ color: "plum", theme: { stops: [{ color: { r: 1, g: 0, b: 0 } }, { color: { r: 0, g: 0, b: 1 } }] } });
ok("two colours: the light takes the first, the logo their middle", near(two.light, [1, 0, 0]) && near(two.logo, [0.5, 0, 0.5]), two);
ok("nonsense doesn't break it", [null, 7, { color: "teal" }, { theme: { stops: "x" } }, { theme: { stops: [{ color: { r: "a", g: 9 } }] } }].every((odd) => hueFrom(odd).logo.every((part) => part >= 0 && part <= 1)));

let drawn = 0;
G.__told = { "profiles.list": [{ id: "default", color: "green", theme: null, default: true }, { id: "work", color: "red", theme: null }], "settings.get": { addressBar: "sidebar", tabLayout: "sidebar", interfaceStyle: "classic", glassTintWithTheme: true, glassTintAmount: 0.4 } };
await askLook(() => drawn++);
ok("asks ardia and draws again once", drawn === 1 && !barAbove(), [drawn, barAbove()]);
ok("each profile its own colour", near(hueOf({ profile: "work" }).logo, [0.757, 0.341, 0.361]) && near(hueOf({ profile: "default" }).logo, [0.243, 0.706, 0.537]));
ok("private windows are grey", near(hueOf({ private: true, profile: "work" }).logo, [0.557, 0.557, 0.576]));
ok("the style and tint of the glass", material({ profile: "work" }).classic && material({ profile: "work" }).tint === 0.4 && material({ profile: "default" }).hue[1] > 0.6 && new Set(material({ private: true }).hue).size === 1, material({ profile: "default" }));
const before = asks();
await askLook(() => drawn++);
ok("not again right away", asks() === before && drawn === 1);
ok("remembered for the next start", JSON.parse(G.__kv.look).above === false);

const { logo } = await import("../src/logo.ts");
const looks = ["plum", "blue", "neutral", "yellow"].flatMap((color) => [true, false].map((dark) => logo(dark, hueFrom({ color }).logo, "front")));
ok("the logo is a different drawing in every theme", new Set(looks).size === 8);
ok("and has no broken colours", looks.every((one) => !/NaN|undefined/.test(Buffer.from(one.split(",")[1], "base64").toString())));

const { start } = await import("../src/programs.ts");
G.__missing = ["claude"];
G.__at = "/Users/me/.local/bin/claude";
G.__tried = [];
ok("finds a program that was added after Ardia started", (await start("claude", ["-p"], { cwd: "chat" })).id > 0 && G.__tried.at(-1) === G.__at, G.__tried);
G.__tried = [];
await start("claude", ["-p"], { cwd: "chat" });
ok("and goes straight there the next time", G.__tried.join() === G.__at, G.__tried);
G.__at = "";
ok("says so when it really isn't there", await start("claude", ["-p"], { cwd: "chat" }).then(() => false, (error) => /wasn't found on PATH/.test(error.message)));

const { state } = await import("../src/chat.ts");
await import("../src/main.ts");
await wait(400);
const { missing } = await import("../src/panel.tsx");
ok("a newcomer is told what is missing before asking anything", missing() === "Claude Code isn’t on this Mac yet", [missing(), state.accounts.claude]);
const { setUp } = await import("../src/accounts.ts");
setUp("claude");
ok("and Set Up opens the settings right there", state.settings === true && state.setup === "claude");
state.accounts.claude = { state: "in", who: "", plan: "", problem: "", at: Date.now() };
ok("nothing of it once Claude Code is there", missing() === "");
const { claudeArgs } = await import("../src/claude.ts");
const args = (hidden: boolean) => claudeArgs({ session: "abc", model: "opus", effort: "", private: hidden });
ok("Claude Code writes nothing down in private windows", args(true).includes("--no-session-persistence") && !args(true).includes("--resume") && args(false).includes("--resume") && !args(false).includes("--no-session-persistence"));

console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

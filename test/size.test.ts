// Ardia's Interface size, and the glass, wash and Classic colours of everything that floats.
let bad = 0;
const ok = (name: string, good: boolean, more: unknown = "") => {
  if (!good) bad++;
  console.log(good ? "pass" : "FAIL", name, good ? "" : JSON.stringify(more));
};
const G = globalThis as any;
G.__quiet = true;
G.__kv ??= {};
const { RULER, recallScale, ruled, scaled, sized } = await import("../src/size/scale.ts");
const { glassFor } = await import("../src/surface.tsx");
let drawn = 0;
const draw = () => void drawn++;

ok("nothing changes at 100%", scaled() === 1);
ruled(RULER * 1.25, draw);
ok("125% is seen, and drawn once", scaled() === 1.25 && drawn === 1, [scaled(), drawn]);
ruled(RULER * 1.25, draw);
ok("the same size again draws nothing", drawn === 1);
ok("every length in a class grows", sized("w-[20px] mt-[-2px] text-[13.5px] flex w-full") === "w-[25px] mt-[-2.5px] text-[16.88px] flex w-full", sized("w-[20px] mt-[-2px] text-[13.5px] flex w-full"));
ok("colours don't", sized("bg-[#5bb29420] border") === "bg-[#5bb29420] border");
ruled(RULER * 0.8013, draw);
ok("a crooked measure lands on Ardia's step", Math.abs(scaled() - 0.8) < 1e-9, scaled());
for (const odd of [0, -5, NaN, Infinity, 100000]) ruled(odd, draw);
ok("nonsense is left out", scaled() >= 0.8 && scaled() <= 1.5, scaled());
ok("remembered for the next start", G.__kv.scale !== undefined);
await recallScale(draw);

const green: [number, number, number] = [0.36, 0.7, 0.58];
const grey: [number, number, number] = [0.527, 0.527, 0.527];
ok("without a tint: Ardia's plain glass", JSON.stringify(glassFor("box", false, 0, green)) === '{"strength":0.7,"wash":""}');
ok("a coloured tint lets more through and washes", glassFor("box", false, 0.11, green).strength === 0.35 && /^bg-\[#[0-9a-f]{8}\]$/.test(glassFor("box", false, 0.11, green).wash), glassFor("box", false, 0.11, green));
ok("a stronger tint washes more", glassFor("box", true, 1, green).wash.slice(-3) > glassFor("box", true, 0.2, green).wash.slice(-3));
ok("a grey theme stays as it was in light", glassFor("box", false, 1, grey).wash === "" && glassFor("box", false, 1, grey).strength === 0.7);
ok("a menu stays easy to read", glassFor("menu", false, 1, green).strength === 0.85);
console.log(bad ? `${bad} FAILED` : "all passed");
process.exit(bad ? 1 : 0);

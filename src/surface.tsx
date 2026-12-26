/** @jsxImportSource ./size */
import { isDark } from "ardia/theme";
import { LiquidGlass } from "ardia/widgets";
import { state } from "./chat";
import { material } from "./look";
import type { Rgb } from "./look";

// What everything of ours that floats is made of. Put it first in a `relative` box, so the content draws above it.
// Ardia gives a plugin its glass and its colours, but the glass comes without the theme's tint and stays glass in Classic, so both are settled here.
type Kind = "box" | "menu" | "bar";

const STRENGTH: { [kind in Kind]: number } = { box: 0.7, menu: 0.85, bar: 0.35 };
// A tint with a colour in it makes macOS let more of the page through. Measured beside Ardia's own box in eight themes, light and dark.
const COLOURED = 0.35;

const byte = (part: number): string => Math.round(Math.min(1, Math.max(0, part)) * 255).toString(16).padStart(2, "0");
const paint = (color: Rgb, alpha: number): string => `bg-[#${[...color, alpha].map(byte).join("")}]`;

export function glassFor(kind: Kind, dark: boolean, tint: number, hue: Rgb): { strength: number; wash: string } {
  const grey = Math.max(...hue) - Math.min(...hue) < 0.01;
  if (!tint || (grey && !dark)) return { strength: STRENGTH[kind], wash: "" };
  return { strength: grey || kind === "menu" ? STRENGTH[kind] : COLOURED, wash: paint(hue, dark ? 0.08 * tint : 0.06 + 0.08 * tint) };
}

// Ardia's shadow lies around its glass, never under it, where it would darken the box. A plugin's shadow always lies under, so this one is drawn as rings.
const DROP = 2;
const RINGS = [0.074, 0.05, 0.036, 0.027, 0.02, 0.015, 0.011, 0.008, 0.005, 0.003].map((alpha, at) => {
  const out = at + 1;
  const top = Math.max(0, out - DROP);
  return { out, alpha, look: `top-[${-top}px] left-[${-out}px] right-[${-out}px] bottom-[${-out - DROP}px] border-x ${top ? "border-t" : ""} ${at ? "border-b" : `border-b-[${out + DROP}px]`}` };
});

function Shade(props: { radius: number }) {
  return (
    <div class="absolute inset-0">
      {RINGS.map(({ out, alpha, look }) => (
        <div key={out} class={`absolute ${look} rounded-[${props.radius + out}px] border-[#000000${byte(alpha)}]`} />
      ))}
    </div>
  );
}

export function Surface(props: { kind: Kind; radius: number }) {
  const { kind, radius } = props;
  const { classic, tint, hue } = material(state.tab);
  if (classic) return <div class={`absolute inset-0 rounded-[${radius}px] bg-surface ${kind === "box" ? "border border-border shadow-lg" : ""}`} />;
  const { strength, wash } = glassFor(kind, isDark(), tint, hue);
  return (
    <div class="absolute inset-0">
      {kind === "box" ? <Shade radius={radius} /> : null}
      <LiquidGlass radius={radius} tint={strength} />
      {wash ? <div class={`absolute inset-0 rounded-[${radius}px] ${wash}`} /> : null}
    </div>
  );
}

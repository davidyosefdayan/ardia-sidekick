// Everything the chat draws goes through here, so it all follows Ardia's Interface size. A view asks for it with @jsxImportSource ./size in its first line.
import { Fragment, jsx as draw } from "ardia/ui/jsx-runtime";
import { Animated, Canvas, Favicon, Icon, LiquidGlass, NativeSlot, ScrollView, TextInput } from "ardia/widgets";
import { scaled, sized } from "./scale";

type Props = { [name: string]: unknown };

// The numbers Ardia takes as they are. An Icon's size isn't among them: Ardia makes that bigger itself.
const NUMBERS = new Map<unknown, string[]>([
  [Animated, ["x", "y", "width", "height", "radius"]],
  [Favicon, ["size"]],
  [LiquidGlass, ["radius"]],
  [Canvas, []],
  [Icon, []],
  [NativeSlot, []],
  [ScrollView, []],
  [TextInput, []],
]);
const DRAWN = new Set(["x", "y", "w", "h", "r", "cx", "cy", "x1", "y1", "x2", "y2", "radius", "width"]);

const bigger = (value: unknown) => (typeof value === "number" ? value * scaled() : value);
const command = (one: Props): Props =>
  Object.fromEntries(Object.entries(one).map(([name, value]) => [name, name === "points" ? (value as number[][]).map((point) => point.map(bigger)) : DRAWN.has(name) ? bigger(value) : value]));

function grown(type: unknown, props: Props): Props {
  const next = { ...props };
  if (typeof props.class === "string") next.class = sized(props.class);
  for (const name of NUMBERS.get(type) ?? []) if (name in props) next[name] = bigger(props[name]);
  if (type === Canvas && Array.isArray(props.commands)) next.commands = props.commands.map(command);
  return next;
}

// The chat's own parts are left alone: what they are made of comes through here too.
export const jsx = (type: unknown, props: Props, key?: unknown) => draw(type, scaled() !== 1 && props && (typeof type === "string" || NUMBERS.has(type)) ? grown(type, props) : props, key);
export const jsxs = jsx;
export { Fragment };
export type { JSX } from "ardia/ui/jsx-runtime";

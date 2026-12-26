import { get, set } from "ardia/storage";

// Ardia's Interface size (Settings, Appearance) makes its own icons bigger but not what a plugin draws, so the chat follows it here.
// Plugins aren't told that size. An icon of a known size in a hidden box gives it away, and at once when it changes.
export const RULER = 64;
// Ardia only tells a box's size when it changes, also to a plugin that was just updated and knows nothing yet. So each start brings a box of its own.
export const BORN = `ruler ${Date.now()}`;
let scale = 1;
const sizedCache = new Map<string, string>();

export const scaled = (): number => scale;

function take(next: number, redraw: () => void): boolean {
  // Ardia's own steps are 5% apart, from 80% to 150%.
  const step = Math.round(next * 20) / 20;
  if (!(step >= 0.5 && step <= 3) || step === scale) return false;
  scale = step;
  sizedCache.clear();
  redraw();
  return true;
}

export function ruled(height: number, redraw: () => void): void {
  if (take(height / RULER, redraw)) set("scale", scale).catch(() => {});
}

// Known from the last time, so the chat doesn't open at one size and jump to another.
export async function recallScale(redraw: () => void): Promise<void> {
  const kept = await get("scale").catch(() => null);
  if (typeof kept === "number") take(kept, redraw);
}

const PIXELS = /\[(-?[\d.]+)px\]/g;
export function sized(look: string): string {
  if (scale === 1 || !look.includes("px]")) return look;
  let out = sizedCache.get(look);
  if (out !== undefined) return out;
  out = look.replace(PIXELS, (_, size) => `[${Math.round(Number(size) * scale * 100) / 100}px]`);
  if (sizedCache.size >= 1024) sizedCache.clear();
  sizedCache.set(look, out);
  return out;
}

import { changed as themeChanged, current, isDark } from "ardia/theme";
import { get, set } from "ardia/storage";
import { after } from "./after";
import { run } from "./drive";

// Ardia tells a plugin light or dark, but neither the colour of the browser theme nor where the address bar is. Its own `ardia` command knows both.
// Without that command this is what a new Ardia looks like: the plum theme on plain glass, with the address bar above the page.
export type Rgb = [number, number, number];
type Hue = { logo: Rgb; light: Rgb; glass: Rgb };
type Look = { above: boolean; classic: boolean; tint: number; hues: { [profile: string]: Hue } };

const rgb = (hex: number): Rgb => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
// Ardia's own theme colours (crates/ardia-theme/src/tokens.rs, v0.2.53): the logo's, and the light's where that is another one.
const PRESETS: { [name: string]: [logo: number, light?: number] } = {
  plum: [0xc07a98, 0xb5556b],
  blue: [0x4691c3],
  purple: [0x7873af],
  pink: [0xd37b8b],
  red: [0xc1575c],
  orange: [0xd87249],
  yellow: [0xe3ac38],
  green: [0x3eb489],
  neutral: [0x8e8e93],
};
const preset = (name: string): Hue => {
  const [logo, light] = PRESETS[name] ?? PRESETS.plum;
  return { logo: rgb(logo), light: rgb(light ?? logo), glass: name === "plum" || !PRESETS[name] ? rgb(0xb25b6b) : calm(rgb(logo)) };
};
// Ardia tints glass with the theme's hue at one fixed strength (tint_for_hue: 36% saturated, 52.7% light). Grey stays grey.
function calm(color: Rgb): Rgb {
  const low = Math.min(...color);
  const range = Math.max(...color) - low;
  return range < 0.05 ? [0.527, 0.527, 0.527] : (color.map((part) => 0.357 + ((part - low) / range) * 0.34) as Rgb);
}

const PAUSE = 5_000;
let look: Look = { above: true, classic: false, tint: 0, hues: {} };
let asked = 0;
let asking = false;
let later = false;

let darkNow: boolean | null = null;
let glassNow: boolean | null | undefined = undefined;
let watchingTheme = false;

function watchTheme(): void {
  if (watchingTheme) return;
  watchingTheme = true;
  themeChanged.on(() => {
    darkNow = null;
    glassNow = undefined;
  });
}

export const dark = (): boolean => {
  watchTheme();
  return (darkNow ??= isDark());
};

export const hueOf = (tab: { private?: boolean; profile?: string } | null): Hue => (tab?.private ? preset("neutral") : (look.hues[tab?.profile ?? ""] ?? look.hues[""] ?? preset("plum")));
export const barAbove = (): boolean => look.above;
// Newer versions of Ardia say themselves whether they are drawn as glass.
const glassy = (): boolean | null => {
  watchTheme();
  if (glassNow !== undefined) return glassNow;
  const { glass } = current() as { glass?: unknown };
  return (glassNow = typeof glass === "boolean" ? glass : null);
};

export const material = (tab: Parameters<typeof hueOf>[0]): { classic: boolean; tint: number; hue: Rgb } => ({ classic: glassy() === null ? look.classic : !glassy(), tint: look.tint, hue: hueOf(tab).glass });

type Fields = { [key: string]: unknown };
const fields = (value: unknown): Fields => (value !== null && typeof value === "object" ? (value as Fields) : {});
const part = (value: unknown): number => (typeof value === "number" && value >= 0 && value <= 1 ? value : 0);

export function hueFrom(profile: unknown): Hue {
  const { color, theme } = fields(profile);
  const stops = fields(theme).stops;
  const own = (Array.isArray(stops) ? stops : []).map((stop) => fields(fields(stop).color)).map(({ r, g, b }): Rgb => [part(r), part(g), part(b)]);
  if (!own.length) return preset(typeof color === "string" ? color : "");
  const mean = (at: number) => own.reduce((sum, one) => sum + one[at], 0) / own.length;
  const middle: Rgb = [mean(0), mean(1), mean(2)];
  return { logo: middle, light: own[0], glass: middle };
}

async function told(method: string, params: object): Promise<unknown> {
  const { code, out } = await run(["call", method, "--params", JSON.stringify(params), "--json"]);
  if (code !== 0) throw new Error(`ardia ${method} didn't work.`);
  return JSON.parse(out);
}

function take(next: Look, redraw: () => void): void {
  if (JSON.stringify(next) === JSON.stringify(look)) return;
  look = next;
  set("look", next).catch(() => {});
  redraw();
}

// What an older version kept has no colour for the glass yet.
const ripe = (hues: unknown): Look["hues"] => Object.fromEntries(Object.entries(fields(hues) as Look["hues"]).map(([id, hue]) => [id, { ...hue, glass: hue.glass ?? hue.light }]));

export async function recallLook(redraw: () => void): Promise<void> {
  const kept = fields(await get("look").catch(() => null));
  if (typeof kept.above === "boolean" && kept.hues && !Object.keys(look.hues).length) take({ above: kept.above, classic: kept.classic === true, tint: part(kept.tint), hues: ripe(kept.hues) }, redraw);
  await askLook(redraw);
}

export async function askLook(redraw: () => void): Promise<void> {
  if (asking) return;
  const rest = asked + PAUSE - Date.now();
  if (rest > 0) {
    // Asked again too soon, so once more when the pause is over: a look changed in between would otherwise wait for the next tab.
    if (!later) after(rest, () => void ((later = false), askLook(redraw)));
    later = true;
    return;
  }
  asking = true;
  asked = Date.now();
  try {
    const [profiles, settings] = await Promise.all([told("profiles.list", {}).catch(() => null), told("settings.get", { keys: ["addressBar", "tabLayout", "interfaceStyle", "glassTintWithTheme", "glassTintAmount"] }).catch(() => null)]);
    const hues: Look["hues"] = {};
    for (const profile of Array.isArray(profiles) ? profiles.map(fields) : []) {
      if (typeof profile.id === "string") hues[profile.id] = hueFrom(profile);
      if (profile.default === true) hues[""] = hueFrom(profile);
    }
    const { addressBar, tabLayout, interfaceStyle, glassTintWithTheme, glassTintAmount } = fields(settings);
    take(
      {
        above: typeof addressBar === "string" ? addressBar === "toolbar" || (tabLayout !== undefined && tabLayout !== "sidebar") : look.above,
        classic: typeof interfaceStyle === "string" ? interfaceStyle === "classic" : look.classic,
        tint: typeof glassTintWithTheme === "boolean" ? (glassTintWithTheme ? part(glassTintAmount) : 0) : look.tint,
        hues: Object.keys(hues).length ? hues : look.hues,
      },
      redraw,
    );
  } finally {
    asking = false;
  }
}

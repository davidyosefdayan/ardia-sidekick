// Ardia's own start page logo, drawn the way crates/ardia-theme/src/winter_icon.rs draws it (v0.2.53), in the colour of the browser theme (src/look.ts).
import type { Rgb } from "./look";

const SUN = "M660.8 250.8C660.8 333 594.2 399.6 512 399.6C429.8 399.6 363.2 333 363.2 250.8C363.2 168.6 429.8 102 512 102C594.2 102 660.8 168.6 660.8 250.8Z";
const BACK = "M102 609.4C102 603.4 102 599.7 102 596.3C102 591.7 102.1 587.4 102.1 583.3C102.2 578.8 102.4 574.5 102.7 570.2C103 565.8 103.4 561.5 103.9 557.2C104.5 552.8 105.2 548.5 106.1 544.3C109.4 529.2 114.9 514.6 122.5 501.1C130 487.6 139.6 475.3 150.8 464.6C162 454 174.8 445 188.7 438.2C202.5 431.3 217.4 426.5 232.7 424.1C247.9 421.6 263.5 421.4 278.8 423.6C282 424 285.2 424.6 288.5 425.3C291.7 425.9 294.9 426.7 298.1 427.5C301.1 428.3 304.3 429.2 307.5 430.2C310.2 431 313.3 432 316.9 433.2C320.3 434.4 323.5 435.5 326.1 436.5C326.8 436.8 327.5 437 328.3 437.3C329 437.5 329.7 437.8 330.4 438.1C331.1 438.3 331.8 438.6 332.5 438.9C333.2 439.1 333.9 439.4 334.6 439.7C335.3 439.9 336 440.2 336.6 440.5C337.3 440.8 338 441 338.7 441.3C339.4 441.6 340.1 441.9 340.8 442.2C341.5 442.4 342.2 442.7 342.9 443C348.8 445.4 354.6 447.9 360.4 450.6C366.3 453.3 372 456 377.7 458.8C383.5 461.7 389.1 464.6 394.7 467.5C400.4 470.4 406 473.4 411.7 476.3C417.3 479.2 423 482.1 428.7 485C434.4 487.8 440.1 490.5 446 493.1C451.7 495.7 457.6 498.2 463.6 500.6C469.5 502.9 475.5 505.1 481.5 507.1C509.3 516.2 538.1 521.5 567.3 522.8C567.8 522.8 568.3 522.9 568.8 522.9C569.1 522.9 569.5 522.9 569.8 522.9C572 525.4 574.2 527.9 576.4 530.5C542.6 559.9 507.2 587.5 470.5 613.1C433.8 638.8 395.7 662.5 356.5 684.1C317.2 705.8 276.9 725.3 235.6 742.7C194.3 760.1 149.4 766.6 106.3 778.6C104.8 767.6 103.8 756.3 103.2 744.5C102.5 730.6 102.2 715.7 102.1 699.4C102 687 102 673.2 102 650.4C102 636.7 102 623.1 102 609.4Z";
const FRONT = "M106.4 779.1C150.6 765.2 194.1 749.5 236.7 731.4C279.2 713.3 320.8 692.8 361.1 670.1C401.4 647.4 440.4 622.6 478 595.6C515.6 568.6 551.6 539.6 586 508.6C595.6 500 603.6 492.4 611.7 484.9C620.6 476.6 629 468.7 637.4 461.3C646.2 453.5 655.2 446.1 664.6 439.3C673.8 432.7 683.7 426.5 694.4 421.3C704.8 416.2 715.6 412.1 727.2 409.4C740.3 406.2 753.9 404.7 767.4 405.1C781 405.4 794.4 407.5 807.4 411.4C820.4 415.2 832.9 420.7 844.4 427.8C856 434.9 866.6 443.5 875.9 453.3C885.2 463.2 893.2 474.2 899.6 486.1C904.5 495.2 908.4 504.6 911.5 514.3C914.6 524.3 916.8 534.3 918.3 544.2C919.8 554.2 920.7 564.4 921.2 574.7C921.7 584.4 921.9 594.5 921.9 605.3C922 613.1 922 621.8 922 636C922 640.8 922 645.6 922 650.4C922 673.2 922 687 921.9 699.4C921.8 715.7 921.5 730.6 920.8 744.5C920.1 758.3 918.9 771.3 917 783.6C915.2 795.1 912.7 806 909.4 816.2C906.2 826.1 902.3 835.1 897.7 843.3C895.1 847.9 892.3 852.2 889.3 856.5C886.3 860.7 883.1 864.7 879.6 868.6C876.1 872.5 872.5 876.1 868.6 879.6C864.7 883.1 860.7 886.3 856.5 889.3C852.2 892.3 847.9 895.1 843.3 897.7C835.1 902.3 826.1 906.2 816.2 909.4C806 912.7 795.1 915.2 783.6 917C771.3 918.9 758.3 920.1 744.5 920.8C730.6 921.5 715.7 921.8 699.4 921.9C687 922 673.2 922 650.4 922C558.1 922 465.9 922 373.6 922C350.8 922 337 922 324.6 921.9C308.3 921.8 293.4 921.5 279.5 920.8C265.7 920.1 252.7 918.9 240.4 917C228.9 915.2 218 912.7 207.8 909.4C197.9 906.2 188.9 902.3 180.7 897.7C176.1 895.1 171.8 892.3 167.5 889.3C163.3 886.3 159.3 883.1 155.4 879.6C151.5 876.1 147.9 872.5 144.4 868.6C140.9 864.7 137.7 860.7 134.7 856.5C131.7 852.2 128.9 847.9 126.3 843.3C121.7 835.1 117.8 826.1 114.6 816.2C111.3 806 108.8 795.1 107 783.6C106.8 782.1 106.6 780.6 106.4 779.1Z";

function hsl(h: number, s: number, l: number): string {
  const a = Math.min(1, s) * Math.min(l, 1 - l);
  const part = (n: number) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

type Stop = [at: number, color: string, opacity: number];
const stops = (list: Stop[]) => list.map(([at, color, opacity]) => `<stop offset="${at}%" stop-color="${color}" stop-opacity="${opacity}"/>`).join("");
const blend = (id: string, [x1, y1, x2, y2]: number[], list: Stop[]) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">${stops(list)}</linearGradient>`;
const shade = (id: string, dy: number, blur: number, color: string, opacity: number) => `<filter id="${id}" x="-18%" y="-18%" width="136%" height="144%"><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="${color}" flood-opacity="${opacity}"/></filter>`;
const clip = (id: string, path: string) => `<clipPath id="${id}"><path d="${path}"/></clipPath>`;
const edge = (path: string, color: string, width: number, opacity = 1) => `<path d="${path}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linejoin="round"/>`;

type Part = "sun" | "back" | "front";
const PARTS: Part[] = ["sun", "back", "front"];

function hueAndSat([r, g, b]: Rgb): { hue: number; sat: number } {
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const span = high - low;
  if (!span) return { hue: 0, sat: 0 };
  const turn = high === r ? (g - b) / span + 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return { hue: (turn / 6) % 1, sat: span / (1 - Math.abs(high + low - 1)) };
}

const SUNS = {
  warm: { night: ["#fcf2ce", "#f0ca73", "#de9b38", "#a67b34", "#4d3410"], day: ["#f7ebcf", "#eccc83", "#dca047", "#a58040", "#6d5122"] },
  grey: { night: ["#f5f8fb", "#d2dae3", "#a3aebc", "#7e8894", "#232830"], day: ["#ffffff", "#e6ecf2", "#c6cfd9", "#7d8794", "#4e5661"] },
};

export function drawing(dark: boolean, color: Rgb, parts = PARTS): string {
  const pick = <T,>(night: T, day: T): T => (dark ? night : day);
  const { hue, sat: strength } = hueAndSat(color);
  const grey = strength < 0.06;
  const sat = grey ? 0 : Math.min(0.55, Math.max(0.22, strength));
  const plate = pick(Math.min(0.42, sat * 0.8), Math.min(0.36, sat * 0.72));
  const soft = Math.min(0.36, sat * 0.66);
  const strong = pick(Math.min(0.48, sat * 0.94), Math.min(0.5, sat * 1.04));
  const near = (hue + 0.975) % 1;
  const sun = SUNS[grey ? "grey" : "warm"][dark ? "night" : "day"];
  const back = pick([hsl(hue, soft * 0.5, 0.79), hsl(hue, soft * 0.8, 0.56), hsl(hue, soft, 0.28)], [hsl(hue, plate * 0.5, 0.97), hsl(hue, plate * 0.76, 0.89), hsl(hue, plate * 0.9, 0.76)]);
  const backMid = pick(hsl(hue, soft * 0.75, 0.48), hsl(hue, plate * 0.96, 0.5));
  const front = pick([hsl(near, strong, 0.34), hsl(near, strong * 0.96, 0.24), hsl(hue, plate * 0.9, 0.17), hsl(hue, plate * 0.85, 0.14)], [hsl(near, strong, 0.27), hsl(near, strong * 0.96, 0.25), hsl(hue, plate * 0.94, 0.41), hsl(hue, plate * 0.88, 0.52)]);
  const deep = hsl((hue + 0.97) % 1, pick(Math.min(0.54, strong * 1.05), Math.min(0.56, strong * 1.06)), pick(0.1, 0.16));
  const high = pick(hsl(hue, soft * 0.5, 0.84), hsl(hue, plate * 0.65, 0.92));
  const mid = pick(hsl(hue, soft * 0.8, 0.54), hsl(hue, plate * 0.85, 0.62));
  const defs = {
    sun: [
      clip("a1", SUN),
      blend("a2", [405, 102, 625, 400], [[0, sun[0], 0.96], [40, sun[1], 0.9], [80, sun[2], 0.88], [100, sun[2], 0.84]]),
      blend("a3", [430, 102, 594, 400], [[0, "#ffffff", 0.96], [28, sun[0], 0.65], [58, sun[3], 0.34], [86, sun[1], 0.58], [100, sun[0], 0.85]]),
      shade("a4", 14, 16, sun[4], pick(0.3, 0.24)),
    ],
    back: [
      clip("b1", BACK),
      blend("b2", [240, 422, 430, 780], [[0, back[0], 0.96], [40, back[1], 0.86], [86, back[2], 0.78], [100, back[2], 0.8]]),
      blend("b3", [200, 422, 440, 780], [[0, "#ffffff", pick(0.72, 0.95)], [35, "#ffffff", pick(0.36, 0.5)], [72, backMid, 0.34], [100, back[1], pick(0.42, 0.58)]]),
      shade("b4", 14, 16, pick(hsl(hue, plate, 0.03), hsl(hue, plate * 0.98, 0.28)), pick(0.32, 0.2)),
    ],
    front: [
      clip("c1", FRONT),
      blend("c2", [660, 405, 480, 922], [[0, front[0], 0.95], [36, front[1], 0.9], [72, front[2], 0.76], [100, front[3], 0.68]]),
      `<radialGradient id="c3" cx="76%" cy="32%" r="62%">${stops([[0, deep, 0.55], [55, front[1], 0.18], [100, front[3], 0]])}</radialGradient>`,
      blend("c4", [106, 780, 880, 460], [[0, high, pick(0.62, 0.84)], [30, mid, pick(0.42, 0.58)], [60, front[0], 0.5], [100, mid, 0.52]]),
      blend("c5", [512, 405, 512, 922], [[0, mid, 0.52], [50, deep, 0.2], [86, high, pick(0.28, 0.38)], [100, high, pick(0.62, 0.86)]]),
      shade("c6", 18, 20, pick(hsl(hue, plate, 0.02), hsl(hue, Math.min(0.42, strong * 0.82), 0.17)), pick(0.42, 0.3)),
    ],
  };
  const shapes = {
    sun: `<g filter="url(#a4)"><path d="${SUN}" fill="url(#a2)"/></g><g clip-path="url(#a1)">${edge(SUN, "url(#a3)", 9)}${edge(SUN, "#ffffff", 2.2, 0.45)}</g>`,
    back: `<g filter="url(#b4)"><path d="${BACK}" fill="url(#b2)"/></g><g clip-path="url(#b1)">${edge(BACK, "url(#b3)", 8)}${edge(BACK, "#ffffff", 2.5, pick(0.24, 0.38))}</g>`,
    front: `<g filter="url(#c6)"><path d="${FRONT}" fill="url(#c2)"/></g><g clip-path="url(#c1)"><path d="${FRONT}" fill="url(#c3)"/>${edge(FRONT, "url(#c4)", 9)}${edge(FRONT, "url(#c5)", 5.5)}${edge(FRONT, high, 2.2, pick(0.22, 0.3))}</g>`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="75.83 49.66 872.34 872.34" width="256" height="256" fill="none"><defs>${parts.map((part) => defs[part].join("")).join("")}</defs>${parts.map((part) => shapes[part]).join("")}</svg>`;
}

function base64(text: string): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let at = 0; at < text.length; at += 3) {
    const n = (text.charCodeAt(at) << 16) | ((text.charCodeAt(at + 1) || 0) << 8) | (text.charCodeAt(at + 2) || 0);
    out += letters[n >> 18] + letters[(n >> 12) & 63] + (at + 1 < text.length ? letters[(n >> 6) & 63] : "=") + (at + 2 < text.length ? letters[n & 63] : "=");
  }
  return out;
}

const made: { [look: string]: string } = {};
export const svg = (look: string, draw: () => string): string => (made[look] ??= `data:image/svg+xml;base64,${base64(draw())}`);
export const logo = (dark: boolean, color: Rgb, part: Part): string => svg(`${part} ${dark} ${color.join()}`, () => drawing(dark, color, [part]));

// The same logo in one quiet grey. Ardia's own one-colour icon is a rougher shape, made for 16 points.
const GREY: [path: string, strength: number][] = [[SUN, 0.3], [BACK, 0.14], [FRONT, 0.23]];
export const mark = (dark: boolean): string =>
  svg(`mark ${dark}`, () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="102 102 820 820" width="256" height="256">${GREY.map(([path, strength]) => `<path d="${path}" fill="${dark ? "#ffffff" : "#000000"}" fill-opacity="${strength}"/>`).join("")}</svg>`);

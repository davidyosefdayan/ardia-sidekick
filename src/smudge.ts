import { svg } from "./logo";

// A smudge where an address stands, so it isn't readable in a screenshot. It is drawn from the length alone: the address itself isn't in it.
const LETTERS = [
  [4.6, "M0 5h4.6v1.5H0zM0 9.5h4.6V11H0zM0 5h1.5v6H0zM3.1 5h1.5v6H3.1z"],
  [1.5, "M0 1.5h1.5V11H0z"],
  [4.6, "M0 5h4.6v1.5H0zM0 5h1.5v6H0zM3.1 5h1.5v6H3.1z"],
  [4.4, "M0 5h4.4v1.4H0zM0 7.3h4.4v1.3H0zM0 9.6h4.4V11H0zM0 5h1.4v6H0z"],
  [7.4, "M0 5h7.4v1.4H0zM0 5h1.4v6H0zM3 5h1.4v6H3zM6 5h1.4v6H6z"],
  [4.8, "M3.3 1.5h1.5V11H3.3zM0 5h4.8v1.4H0zM0 9.6h4.8V11H0zM0 5h1.5v6H0z"],
  [2.8, "M0 5h2.8v1.5H0zM0 5h1.5v6H0z"],
  [4.8, "M0 5h1.5v9H0zM0 5h4.8v1.4H0zM0 9.6h4.8V11H0zM3.3 5h1.5v6H3.3z"],
  [1.5, "M0 9.4h1.5V11H0z"],
] as const;
const STEP = 6.5;
export const smudgeSize = (length: number): number => Math.round(length * STEP) + 12;
export function smudge(length: number, dark: boolean): string {
  return svg(`smudge ${length} ${dark}`, () => {
    const wide = smudgeSize(length);
    let seed = 7;
    let from = 6;
    let row = "";
    while (from < wide - 12) {
      seed = (seed * 16807) % 2147483647;
      const [room, path] = LETTERS[seed % LETTERS.length];
      row += `<path transform="translate(${from.toFixed(1)} 6)" d="${path}"/>`;
      from += room + 1.7;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} 29" width="${wide * 2}" height="58"><defs><filter id="s" x="0" y="0" width="${wide}" height="29" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="1.9"/></filter></defs><g filter="url(#s)" fill="${dark ? "#ffffff" : "#000000"}" fill-opacity="0.66">${row}</g></svg>`;
  });
}

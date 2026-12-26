// An emoji is two halves in a text. Ardia can't draw or save a text with only one of them, so no cut may leave one.
export function cut(text: string, most: number): string {
  const kept = text.slice(0, most);
  return /[\ud800-\udbff]$/.test(kept) ? kept.slice(0, -1) : kept;
}

const HALF = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
export const whole = (text: string): string => text.replace(HALF, "\ufffd");

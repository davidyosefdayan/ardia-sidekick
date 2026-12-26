/** @jsxImportSource ./size */
import { open } from "ardia/tabs";
import { writeText } from "ardia/clipboard";
import { Icon, Markdown } from "ardia/widgets";
import { after } from "./after";
import { change, state } from "./chat";
import { scaled } from "./size/scale";
import { blocks, plain, level } from "./markdown";
import type { Block, Piece } from "./markdown";
import { isAwake, passing, pressOn, rangeIn, reach, reachEnd, selecting, wake } from "./select";
import { HUGE, SPACELESS, count, parts, rowPieces } from "./units";

const SMALL = { body: "text-[13.5px] leading-[20px]", head: "text-[15.5px] leading-[22px]", code: "text-[12.5px]", gap: "gap-x-[3.5px]", markers: [18, 34, 50, 66] };
const BIG = { body: "text-[14px] leading-[22px]", head: "text-[16px] leading-[24px]", code: "text-[13px]", gap: "gap-x-[3.5px]", markers: [18, 35, 52, 69] };
type Size = typeof SMALL;
// Whose words these are, whether they are drawn to be selected, and which of them are selected.
type Ink = { owner: object; awake: boolean; range: [from: number, to: number] | null };
const inkOf = (owner: object): Ink => ({ owner, awake: isAwake(owner), range: rangeIn(owner) });

// Drawn once and kept, so whether it may react is asked at the click, not when it is drawn.
const free = () => !state.menu && !state.over && !selecting();

// The colour reaches over the space to the next word, except after the last one.
function Mark(props: { ink: Ink; at: number; more?: boolean }) {
  const { range } = props.ink;
  if (!range || props.at < range[0] || props.at > range[1]) return null;
  return <div class={`absolute top-0 bottom-0 left-0 bg-selection ${props.more && props.at < range[1] ? "right-[-3.5px]" : "right-0"}`} />;
}

// A message nobody has pressed on yet is woken by the first press, or by a selection that comes over it.
const sleeps = ({ owner, awake }: Ink) => (awake ? {} : { onMouseDown: () => void (state.menu || wake(owner)), onMouseMove: () => passing(owner) });

// Short enough to be one row in the side panel too.
const ONE_ROW = 40;
const behind = (ink: Ink, last: number, pieces: Piece[]) => (ink.awake && pieces.reduce((sum, piece) => sum + piece.text.length, 0) < ONE_ROW ? { onMouseMove: () => reachEnd(ink.owner, last) } : {});

const hears = ({ owner, awake }: Ink, at: number) =>
  awake ? { onMouseDown: (event: Parameters<typeof pressOn>[2]) => void (state.menu || pressOn(owner, at, event)), onMouseMove: () => void (state.menu || reach(owner, at)) } : {};

const BITS = /[\w.-]+|[\s\S][，。、！？：；）」』”]*/gu;

function Word(props: { word: Piece[]; size: Size; ink: Ink; at: number; more: boolean }) {
  const { ink, at, more } = props;
  const [only] = props.word;
  if (props.word.length === 1 && !only.bold && !only.italic && !only.strike && !only.code && !only.href) {
    if (!ink.awake && !ink.range) return <div class="max-w-full">{only.text}</div>;
    return (
      <div class="relative max-w-full" {...hears(ink, at)}>
        <Mark ink={ink} at={at} more={more} />
        <div class="relative">{only.text}</div>
      </div>
    );
  }
  // Text without spaces is one word here, so it goes in small bits that can each start a new row.
  const spaceless = props.word.some((piece) => SPACELESS.test(piece.text));
  const bits = spaceless ? props.word.flatMap((piece) => (piece.text.match(BITS) ?? []).map((text) => ({ ...piece, text }))) : props.word;
  return (
    <div class={`relative flex flex-row min-w-0 ${spaceless ? "flex-wrap" : ""}`} {...hears(ink, at)}>
      <Mark ink={ink} at={at} more={more} />
      {bits.map((piece) => {
        const link = piece.href && /^https?:\/\//i.test(piece.href) ? piece.href : null;
        const look = [
          piece.bold ? "font-semibold" : "",
          piece.italic ? "italic" : "",
          piece.strike ? "line-through" : "",
          piece.code ? `px-[4px] rounded-[5px] bg-surface-hover ${props.size.code}` : "",
          link ? "text-accent cursor-pointer" : "",
        ].join(" ");
        return (
          <div class={`relative min-w-0 ${look}`} onClick={link ? () => void (free() && open(link).catch(() => {})) : undefined}>
            {piece.text}
          </div>
        );
      })}
    </div>
  );
}

function Line(props: { pieces: Piece[]; size: Size; look?: string; ink: Ink; from: number }) {
  const { ink, from } = props;
  const text = ink.awake || ink.range ? null : plain(props.pieces);
  const look = props.look ?? `${props.size.body} text-foreground`;
  if (text !== null) return <div class={`w-full min-w-0 ${look}`} {...sleeps(ink)}>{text}</div>;
  const all = parts(props.pieces);
  return (
    <div class={`flex flex-row flex-wrap w-full min-w-0 ${props.size.gap} ${look}`} {...sleeps(ink)} {...behind(ink, from + all.length - 1, props.pieces)}>
      {all.map((word, at) => (
        <Word word={word} size={props.size} ink={ink} at={from + at} more={at < all.length - 1} />
      ))}
    </div>
  );
}

let copied = "";
const COPIED = 1500;

function Code(props: { text: string; ink: Ink; from: number }) {
  const show = (text: string) => {
    copied = text;
    change({});
  };
  const copy = () => {
    if (!free()) return;
    writeText(props.text).catch(() => {});
    show(props.text);
    after(COPIED, () => void (copied === props.text && show("")));
  };
  return (
    <div class="relative w-full min-w-0 overflow-hidden" {...sleeps(props.ink)} {...hears(props.ink, props.from)}>
      <Markdown source={`~~~~\n${props.text}\n~~~~`} />
      <Mark ink={props.ink} at={props.from} />
      <div class="absolute top-[5px] right-[5px] size-[26px] flex items-center justify-center rounded-[7px] bg-surface cursor-pointer hover:bg-surface-hover" onClick={copy}>
        <Icon name={copied === props.text ? "checkmark" : "doc.on.doc"} size={12} color="muted" />
      </div>
    </div>
  );
}

// A wide table scrolls sideways by itself. Allowed both ways, or Ardia would turn a scroll down the chat into one to the side.
function Table(props: { rows: Piece[][][]; size: Size; ink: Ink; from: number }) {
  let next = props.from;
  const starts = props.rows.map((row) => row.map((cell) => (next += parts(cell).length) - parts(cell).length));
  return (
    <div class="w-full min-w-0 rounded-[10px] border border-border overflow-x-scroll overflow-y-scroll">
      <div class={`flex flex-col w-full ${props.rows[0].length > 3 ? `min-w-[${props.rows[0].length * 104}px]` : ""}`}>
      {props.rows.map((row, index) => (
        <div key={index} class={`flex flex-row w-full min-w-0 ${index ? "border-t border-border" : "bg-subtle"}`}>
          {row.map((cell, at) => (
            <div key={at} class="flex-1 min-w-0 px-[10px] py-[6px]">
              <Line pieces={cell} size={props.size} look={`${props.size.body} ${index ? "text-foreground" : "font-medium text-muted"}`} ink={props.ink} from={starts[index][at]} />
            </div>
          ))}
        </div>
      ))}
      </div>
    </div>
  );
}

function BlockView(props: { block: Block; first: boolean; size: Size; ink: Ink; from: number }) {
  const { block, size, ink, from } = props;
  const gap = props.first ? "" : block.kind === "item" ? "mt-[6px]" : block.kind === "heading" ? "mt-[18px]" : "mt-[12px]";
  if (block.kind === "item") {
    return (
      <div class={`flex flex-row w-full min-w-0 ${gap}`}>
        <div class={`shrink-0 w-[${size.markers[block.depth] + (block.digits ? block.digits * 8.5 - 5 : 0)}px] pr-[7px] text-right whitespace-nowrap ${size.body} text-muted`}>
          {block.marker}
        </div>
        <div class="flex-1 min-w-0">
          <Line pieces={block.pieces} size={size} ink={ink} from={from} />
        </div>
      </div>
    );
  }
  if (block.kind === "heading") {
    const look = block.level <= 2 ? size.head : size.body;
    return (
      <div class={gap}>
        <Line pieces={block.pieces} size={size} look={`${look} font-semibold text-foreground`} ink={ink} from={from} />
      </div>
    );
  }
  if (block.kind === "quote") {
    return (
      <div class={`w-full pl-[12px] border-l-2 border-border ${gap}`}>
        <Line pieces={block.pieces} size={size} look={`${size.body} text-muted`} ink={ink} from={from} />
      </div>
    );
  }
  if (block.kind === "code") {
    return (
      <div class={`w-full min-w-0 ${gap}`}>
        <Code text={block.text} ink={ink} from={from} />
      </div>
    );
  }
  if (block.kind === "table") {
    return (
      <div class={`w-full min-w-0 ${gap}`}>
        <Table rows={block.rows} size={size} ink={ink} from={from} />
      </div>
    );
  }
  if (block.kind === "rule") return <div class={`w-full h-px bg-border ${gap}`} />;
  return (
    <div class={`w-full min-w-0 ${gap}`}>
      <Line pieces={block.pieces} size={size} ink={ink} from={from} />
    </div>
  );
}

// A message is read once, a piece at a time while it grows, and each of its blocks is drawn again only when something in it changes.
// The drawer and the chat page draw at two sizes and can both be there, so each keeps its own.
type Kept = { block: Block; from: number; to: number; look: string; view: unknown };
type Read = { source: string; units: number; blocks: Kept[] };
let kept = [new WeakMap<object, Read>(), new WeakMap<object, Read>()];
let of: object[] = [];

// Only what is on screen is kept drawn, the drawer's chat and one on a page beside it. Drawings take far more memory than the words.
export function keepOnly(chat: object): void {
  if (of.includes(chat)) return;
  kept = [new WeakMap(), new WeakMap()];
  of = [chat, ...of].slice(0, 2);
}

function readUp(owner: object, source: string, growing: boolean, big: boolean): Read {
  const had = kept[+big].get(owner);
  const read = had && source.startsWith(had.source) ? had : { source: "", units: 0, blocks: [] };
  const done = read.source.length;
  const more = growing ? source.slice(done, done + stableLength(source.slice(done))) : source.slice(done);
  for (const block of more ? blocks(more) : []) read.blocks.push({ block, from: read.units, to: (read.units += count(block)), look: "", view: null });
  if (more) level(read.blocks.map((one) => one.block));
  read.source += more;
  kept[+big].set(owner, read);
  return read;
}

function lookOf({ block, from, to }: Kept, { awake, range }: Ink): string {
  const part = range && range[0] < to && range[1] >= from ? [Math.max(range[0], from), Math.min(range[1], to)] : "";
  return `${scaled()} ${awake} ${range !== null} ${part} ${block.kind === "code" && copied === block.text} ${block.kind === "item" && block.digits}`;
}

// How much of a growing answer can't change any more: all up to the last empty line that isn't inside a code block.
export function stableLength(source: string): number {
  let cut = 0;
  let at = 0;
  let fence = "";
  for (const line of source.split("\n")) {
    const sign = /^\s*(```+|~~~+)/.exec(line)?.[1] ?? "";
    if (fence) fence = sign.startsWith(fence) ? "" : fence;
    else if (sign) fence = sign;
    else if (!line.trim() && at && at + line.length < source.length) cut = at - 1;
    at += line.length + 1;
  }
  return cut;
}

export function Rich(props: { owner: object; source: string; growing: boolean; big?: boolean }) {
  const { owner, source, growing, big = false } = props;
  const size = big ? BIG : SMALL;
  const ink = inkOf(owner);
  const read = readUp(owner, source, growing, big);
  const view = (block: Block, at: number, from: number) => <BlockView key={at} block={block} first={at === 0} size={size} ink={ink} from={from} />;
  let next = read.units;
  return (
    <div class="flex flex-col w-full min-w-0">
      {read.blocks.map((one, at) => {
        const look = lookOf(one, ink);
        if (one.look !== look) Object.assign(one, { look, view: view(one.block, at, one.from) });
        return one.view as never;
      })}
      {blocks(source.slice(read.source.length)).map((block, at) => {
        const from = next;
        next += count(block);
        return view(block, read.blocks.length + at, from);
      })}
    </div>
  );
}

// Your own message, just as you wrote it.
export function Said(props: { owner: object; text: string; big?: boolean }) {
  const ink = inkOf(props.owner);
  const size = props.big ? BIG : SMALL;
  if (props.text.length > HUGE) return <div class={`w-full min-w-0 ${size.body} text-foreground`} {...sleeps(ink)}><Word word={rowPieces(props.text)} size={size} ink={ink} at={0} more={false} /></div>;
  let next = 0;
  return (
    <div class="flex flex-col w-full min-w-0">
      {props.text.split("\n").map((row, index) => {
        const pieces = rowPieces(row);
        const from = next;
        if (ink.awake || ink.range) next += parts(pieces).length;
        return row.trim() ? <Line key={index} pieces={pieces} size={props.big ? BIG : SMALL} look="text-foreground" ink={ink} from={from} /> : <div key={index}> </div>;
      })}
    </div>
  );
}

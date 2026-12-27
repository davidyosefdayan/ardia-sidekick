/** @jsxImportSource ./size */
import type { ViewContext } from "ardia/ui";
import { Animated, Canvas, Icon, ScrollView } from "ardia/widgets";
import { after } from "./after";
import { Beside, WIDE as SIDE, room, tabsOf, toggleSide } from "./beside";
import type { OpenTab } from "./beside";
import { onInk } from "./form";
import { asGuest, busy, change, chatsHere, mountFull, openChat, redraw, send, state, stop, toggleTab } from "./chat";
import type { Desk } from "./chat";
import { mention, skillMenu } from "./mention";
import { Boost, Changing, Elsewhere, History, IconButton, Mentions, Missing, Models, Permission, Ring, TabChip, Tabs, Talk, Usage, closeMenu, effortName, entered, lit, modelName, noteOf, steady } from "./panel";
import { provider } from "./providers";
import { Back, Settings, openSettings } from "./settings";
import { GLOW, RISE, glow, introTime, logoParts } from "./intro";
import { logo } from "./logo";
import { barAbove, dark as isDark, hueOf } from "./look";
import { BORN, RULER, ruled, scaled } from "./size/scale";
import { Surface } from "./surface";
import { day } from "./time";
import { Written, freshChat, openMenu } from "./typing";

// Sizes and places below are Ardia's own (crates/ardia-ui/src/ntp/mod.rs, omnibox/view.rs and omnibox/frame.rs, v0.2.53).
// Ardia draws its start page one point right of the middle.
let view = 0;
const boxWide = (): number => (view >= 1700 ? 774 : view > 0 && view < 708 ? Math.min(616, view - 28) : 652);
const wide = () => `w-full max-w-[${boxWide()}px]`;
// The box sits a little lower where there is no toolbar above the page, so it stays in the same place in the window.
const lift = () => (barAbove() ? 20.5 : 0);
const topHalf = () => `shrink-0 h-[50%] min-h-[${278.5 - lift()}px]`;
// The thread is a column of 832 with a flat, 83 tall reply box as wide as the text.
const COLUMN = "w-full max-w-[832px]";
const SHIFTED = "absolute top-0 bottom-0 left-[1px] right-[-1px]";
const arriving = { chat: "", ready: false };

function arrived(chat: string): boolean {
  if (arriving.chat !== chat) {
    Object.assign(arriving, { chat, ready: false });
    after(16, () => {
      if (arriving.chat !== chat) return;
      arriving.ready = true;
      change({});
    });
  }
  return arriving.ready;
}

// Ardia's own pill (crates/ardia-ui/src/primitives/controls/buttons.rs, v0.2.53). Its outline is a little stronger in light than in dark.
export function Pill(props: { live: boolean; strong?: boolean; wide?: boolean; quiet?: boolean; lead?: boolean; small?: boolean; soft?: boolean; onPress?: () => void; children?: unknown }) {
  const look = props.strong ? `border border-transparent bg-foreground text-[${onInk()}] ${lit("hover:opacity-85")}` : `border ${isDark() ? "border-foreground/12" : "border-foreground/14"} ${lit("hover:bg-surface-hover")} ${props.quiet ? "text-foreground/35" : "text-foreground/60"}`;
  return (
    <div class={`flex flex-row items-center justify-center gap-[6px] ${props.soft ? "min-w-0" : "shrink-0"} h-[32px] ${props.small ? "w-[32px]" : props.lead ? "pl-[7px] pr-[11px]" : "pl-[11px] pr-[7px]"} ${props.wide ? `${props.small === false ? "" : "min-w-[99px]"} font-semibold` : ""} rounded-full text-[13px] ${props.onPress ? lit("cursor-pointer") : ""} ${look}`} onClick={props.live && props.onPress ? () => props.onPress?.() : undefined}>
      {props.children as never}
    </div>
  );
}

export function Glyph(props: { name: string; ink: number; size?: number }) {
  const color = props.ink === 0 ? onInk() : `${isDark() ? "#ffffff" : "#000000"}${Math.round(props.ink * 2.55).toString(16).padStart(2, "0")}`;
  return (
    <div class="shrink-0 size-[14px] flex items-center justify-center">
      <Icon name={props.name} size={props.size ?? 11} color={color} />
    </div>
  );
}

function Box(props: { live: boolean }) {
  const { live } = props;
  const ready = state.draft.trim().length > 0;
  return (
    <div class="relative w-full">
      <Surface kind="box" radius={30.5} />
      <div class="relative flex flex-col w-full p-[1px] rounded-[30.5px] cursor-text overflow-hidden">
        {state.added.length ? (
          <div class="flex flex-row flex-wrap gap-[6px] w-full px-[14px] pt-[14px]">
            {state.added.map((tab) => (
              <TabChip key={tab.id} page={tab} live={live} onRemove={() => toggleTab(tab)} />
            ))}
          </div>
        ) : null}
        <div class="flex flex-row items-start w-full">
          <div class="shrink-0 flex items-center justify-center w-[16px] h-[60px] ml-[21px] mr-[11px]">
            <Icon name="bubble.left" size={16.5} color="muted" />
          </div>
          <div class="flex flex-col flex-1 min-w-0 justify-end min-h-[60px] max-h-[216px] overflow-hidden pr-[18px] pt-[16.5px] pb-[17.5px]">
            <Written placeholder={`Ask ${provider(state.provider).name} anything`} look="text-[17px] leading-[26px]" row="min-h-[26px]" caret="h-[20px]" hint="text-foreground/53" />
          </div>
        </div>
        <div class="w-full px-[13.5px] pt-[5.5px] pb-[13.5px]">
          <div class="flex flex-row flex-wrap w-full h-[32px] overflow-hidden">
            <div class="flex flex-row grow basis-[0px] min-w-0 h-[32px] overflow-hidden">
              <Bar live={live} ready={ready} small />
            </div>
            <div class={`shrink-0 flex flex-row w-full min-w-[${roomy()}px] h-[32px]`}>
              <Bar live={live} ready={ready} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// About how wide the row is with everything written out.
const roomy = (): number => 222 + 46 + (modelName().length + effortName().length) * 7.2;

// Both sizes are always there. The full one takes the whole line, so where it doesn't fit it drops to the next line, out of sight, and the small one gets the room.
function Bar(props: { live: boolean; ready: boolean; small?: boolean }) {
  const { live, ready, small } = props;
  return (
    <div class="flex flex-row items-center gap-[8px] w-full min-w-0">
      <Pill live={live} lead small={small} onPress={() => openMenu("tabs")}>
        <Glyph name="plus" ink={60} />
        {small ? null : <div>Add a tab</div>}
      </Pill>
      <div class="flex-1" />
      <Pill live={live} soft onPress={() => openMenu("model")}>
        <div class="min-w-0 truncate">{modelName()}</div>
        {effortName() && !small ? <div class="shrink-0 opacity-70">{effortName()}</div> : null}
        <Glyph name="chevron.down" ink={60} size={9} />
      </Pill>
      {busy() ? (
        <Pill live={live} strong wide small={small ? false : undefined} onPress={() => stop()}>
          <div>Stop</div>
          <div class="shrink-0 size-[14px] flex items-center justify-center">
            <div class={`size-[9px] rounded-[2px] bg-[${onInk()}]`} />
          </div>
        </Pill>
      ) : (
        <Pill live={live} strong={ready} wide small={small ? false : undefined} quiet onPress={ready ? () => void send(state.draft) : undefined}>
          <div>Ask</div>
          <Glyph name="return" ink={ready ? 0 : 35} />
        </Pill>
      )}
    </div>
  );
}

function Light(props: { seconds: number }) {
  const half = Math.round(boxWide() / 2);
  const shown = glow(props.seconds, isDark(), hueOf(state.tab).light, half);
  if (!shown) return null;
  const size = `absolute top-[-50px] w-[${half + GLOW.room}px] h-[${GLOW.height}px]`;
  return (
    <div class="absolute inset-0">
      <Canvas class={`${size} left-[-50px]`} commands={shown.left} />
      <Canvas class={`${size} right-[-50px]`} commands={shown.right} />
    </div>
  );
}

function Start(props: { live: boolean; ready: boolean; now: number; intro: number }) {
  const recent = chatsHere().filter((chat) => chat.messages.length).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const open = mention();
  const skills = open ? null : skillMenu();
  const picking = open || skills;
  return (
    <div class={`${SHIFTED} flex flex-col items-center px-[14px]`}>
      <div class={topHalf()} />
      <div class={`relative shrink-0 mt-[${-98.5 - lift()}px] ${wide()}`}>
        <div class="absolute top-[-84.1px] left-0 right-0 h-[84.1px] flex flex-row justify-center overflow-hidden">
          <div class="relative shrink-0 w-[100px] h-full overflow-hidden">
            {logoParts(props.intro).map(({ part, x, y }) => (
              <Animated key={part} class="absolute size-[100px]" x={x} y={y} easing="spring" {...RISE}>
                <img class="size-[100px]" src={logo(isDark(), hueOf(state.tab).logo, part)} />
              </Animated>
            ))}
          </div>
        </div>
        <Light seconds={props.intro} />
        <Box live={props.live} />
        <Mentions open={open} skills={skills} class="left-[0px] w-[420px] max-w-full top-full mt-[8px]" />
      </div>
      <Animated class={`relative flex flex-col mt-[16px] px-[8px] ${wide()}`} y={props.ready ? 0 : 6} opacity={props.ready ? 1 : 0} durationMs={180} easing="ease-out">
        {(picking ? [] : recent.map((chat) => ({ chat, note: noteOf(chat) }))).map(({ chat, note }) => (
          <div key={chat.id} class={`flex flex-row items-center gap-[12px] w-full h-[34px] px-[12px] rounded-[10px] ${lit("cursor-pointer hover:bg-surface-hover")}`} onClick={props.live ? () => openChat(chat) : undefined}>
            <div class="flex-1 min-w-0 truncate text-[13.5px] text-foreground">{chat.title || "New chat"}</div>
            {note ? <Icon name={note.icon} size={13} color={note.color} /> : null}
            <div class="shrink-0 text-[12px] text-muted">{day(chat.updatedAt, props.now)}</div>
          </div>
        ))}
      </Animated>
      {picking || state.menu ? null : <Missing live={props.live} class="mt-[20px]" />}
      {picking || state.menu ? null : <Boost live={props.live} class="mt-[24px]" />}
      {picking || state.menu ? null : <div class="absolute bottom-[18px] left-0 right-0 flex justify-center text-[12px] leading-[16px] text-muted">⌘E goes back to the address box</div>}
    </div>
  );
}

// Where Ardia has its own Personalize button on a new tab, in the same size and ink.
const Gear = (props: { live: boolean }) => (
  <div class={`absolute right-[20px] bottom-[18.5px] size-[30px] flex items-center justify-center rounded-full ${lit("cursor-pointer hover:bg-surface-hover")}`} onClick={props.live ? openSettings : undefined}>
    <Icon name="gearshape" size={14} color={isDark() ? "#ffffff59" : "#00000059"} />
  </div>
);

// In a narrow window the chat and the tabs beside it both get narrower, so nothing is cut off.
const BESIDE = "grow shrink basis-[440px] min-w-0";

function Reply(props: { live: boolean }) {
  const { live } = props;
  const ready = state.draft.trim().length > 0;
  return (
    <div class="flex flex-col w-full rounded-[22px] bg-foreground/8 cursor-text">
      <Changing live={live} class="mt-[8px] pl-[14.5px] pr-[11px]" />
      {state.added.length ? (
        <div class="flex flex-row flex-wrap gap-[6px] w-full px-[9px] pt-[9px]">
          {state.added.map((tab) => (
            <TabChip key={tab.id} page={tab} live={live} onRemove={() => toggleTab(tab)} />
          ))}
        </div>
      ) : null}
      <div class="relative w-full">
        <Mentions class="left-[2px] w-[420px] max-w-full bottom-full mb-[-8px]" />
        <div class="flex flex-col justify-end w-full min-h-[47.5px] max-h-[233px] px-[14.5px] pt-[13px] pb-[14.5px] overflow-hidden">
          <Written placeholder={state.editing ? "Your message" : "Reply, @ for tabs, / for skills"} look="text-[14px] leading-[20px]" row="min-h-[20px]" caret="h-[17px]" hint="text-foreground/35" />
        </div>
      </div>
      <div class="flex flex-row items-center w-full h-[35.5px] pb-[9.5px] px-[9px]">
        <div class={`shrink-0 size-[26px] flex items-center justify-center rounded-full bg-foreground/8 ${lit("cursor-pointer hover:bg-foreground/14")}`} onClick={live ? () => openMenu("tabs") : undefined} {...steady}>
          <Glyph name="plus" ink={62} size={13} />
        </div>
        <div class="flex-1" />
        <div class={`flex flex-row items-center min-w-0 gap-[5px] h-[26px] px-[9px] mr-[2px] rounded-full ${lit("cursor-pointer")} text-[13px] text-foreground/60 ${lit("hover:bg-foreground/8")} ${state.menu === "model" ? "bg-foreground/8" : ""}`} onClick={live ? () => openMenu("model") : undefined} {...steady}>
          <div class="min-w-0 truncate">{modelName()}</div>
          {effortName() ? <div class="min-w-0 truncate opacity-70">{effortName()}</div> : null}
          <Glyph name="chevron.down" ink={45} size={9} />
        </div>
        <Ring live={live} />
        {busy() ? (
          <div class={`shrink-0 size-[26px] ml-[8px] flex items-center justify-center rounded-full bg-foreground ${lit("cursor-pointer hover:opacity-85")}`} onClick={live ? () => stop() : undefined} {...steady}>
            <div class={`size-[9px] rounded-[2px] bg-[${onInk()}]`} />
          </div>
        ) : (
          <div class={`shrink-0 size-[26px] ml-[8px] flex items-center justify-center rounded-full ${ready ? `bg-foreground ${lit("cursor-pointer hover:opacity-85")}` : "bg-foreground/12"}`} onClick={live && ready ? () => void send(state.draft) : undefined}>
            <Icon name="arrow.up" size={12} color={ready ? onInk() : "muted"} />
          </div>
        )}
      </div>
    </div>
  );
}

// The chat and the tab column share the page, and both give way when it gets tight.
const chatWide = (hasSide: boolean): number => (!view ? 652 : !hasSide ? view : view >= 440 + SIDE ? view - SIDE : (view * 440) / (440 + SIDE));

function Thread(props: { live: boolean; ready: boolean; now: number; sideTabs: OpenTab[]; hasSide: boolean; seat?: Desk }) {
  return (
    <div class="absolute inset-0 flex flex-row">
      <div class={`flex flex-col items-center ${BESIDE} h-full`}>
        <div class="shrink-0 h-[40px]" />
        <Talk chat={state.current} live={props.live} now={props.now} seat={props.seat} big />
        <div class={`shrink-0 ${COLUMN}`}>
          <Permission live={props.live} letters={Math.floor((Math.min(832, chatWide(props.hasSide)) - 64) / 7.3)} />
          <Elsewhere live={props.live} />
        </div>
        <Animated class="shrink-0 flex flex-col items-center w-full px-[14px] pb-[16.5px]" y={props.ready ? 0 : -14} opacity={props.ready ? 1 : 0} durationMs={190} easing="ease-out">
          <div class={COLUMN}>
            <Reply live={props.live} />
          </div>
        </Animated>
      </div>
      <Beside live={props.live} tabs={props.sideTabs} />
    </div>
  );
}

function Menus(props: { thread: boolean; ready: boolean; hasSide: boolean }) {
  const place = props.thread ? "bottom-[0px]" : "top-[0px]";
  const sheet =
    state.menu === "usage" ? (
      <Usage ready={props.ready} class={`${place} right-[0px] w-[240px] max-w-full`} />
    ) : state.menu === "model" ? (
      <Models ready={props.ready} class={`${place} ${props.thread ? "right-[36px]" : "right-[8px]"} w-[200px] max-w-full`} />
    ) : (
      <Tabs ready={props.ready} class={`${place} ${props.thread ? "left-[0px]" : "left-[8px]"} w-[380px] max-w-full`} />
    );
  if (props.thread) {
    return (
      <div class="absolute bottom-[56px] left-0 right-0 flex flex-row">
        <div class={`flex flex-col items-center ${BESIDE} px-[14px]`}>
          <div class={`relative h-[0px] ${COLUMN}`}>{sheet}</div>
        </div>
        {props.hasSide ? <div class={`shrink min-w-0 h-[0px] w-[${SIDE}px]`} /> : null}
      </div>
    );
  }
  return (
    <div class={`${SHIFTED} flex flex-col items-center px-[14px]`}>
      <div class={topHalf()} />
      <div class={`relative shrink-0 h-[0px] mt-[${(state.added.length ? 61.5 : 19.5) - lift()}px] ${wide()}`}>{sheet}</div>
    </div>
  );
}

function measured(now: number, redraw: () => void): void {
  const before = `${boxWide()} ${room.wide}`;
  view = now / scaled();
  room.wide = view >= 500;
  if (`${boxWide()} ${room.wide}` !== before) after(0, redraw);
}

type Props = { secret?: boolean };

export default function Full(props: Props, cx: ViewContext<Props>) {
  mountFull(props.secret === true, () => cx.notify());
  const desk = state.guest?.(props.secret === true);
  return desk ? asGuest(desk, view, () => page(cx, desk)) : page(cx);
}

function page(cx: ViewContext<Props>, guest?: Desk) {
  const live = state.menu === null && !guest;
  const chat = state.current;
  const thread = chat.messages.length > 0;
  const sideTabs = thread ? tabsOf(chat) : [];
  const hasSide = state.side && room.wide && sideTabs.length > 0;
  const now = Date.now();
  const settled = guest !== undefined || arrived(`${chat.id} ${thread}`);
  const ready = guest !== undefined || entered(state.menu);
  if (state.settings) {
    return (
      <div class="relative size-full overflow-hidden flex flex-col">
        <div class="shrink-0 flex flex-row items-center h-[40px] px-[8px]">
          <Back />
        </div>
        <Settings wide />
      </div>
    );
  }
  return (
    <div class="relative size-full overflow-hidden">
      <ScrollView key={BORN} class="absolute top-0 left-0 w-full h-[1px]" onViewport={(seen: { viewportWidth: number; contentHeight: number }) => {
        ruled(seen.contentHeight, redraw);
        measured(seen.viewportWidth, () => cx.notify());
      }}>
        <Icon name="circle" size={RULER} color="#00000000" />
      </ScrollView>
      {thread ? <Thread live={live} ready={settled} now={now} sideTabs={sideTabs} hasSide={hasSide} seat={guest} /> : <Start live={live} ready={settled} now={now} intro={introTime(() => cx.notify())} />}
      <div class={`absolute top-0 left-0 right-0 flex flex-row items-center ${thread ? "h-[40px] px-[4px]" : "h-[48px] px-[12px]"}`}>
        <div class={`flex flex-row items-center min-w-0 max-w-[520px] rounded-[8px] ${lit("cursor-pointer hover:bg-surface-hover")} ${thread ? "gap-[14px] h-[28px] px-[8px]" : "gap-[6px] h-[30px] px-[10px]"} ${state.menu === "history" ? "bg-surface-hover" : ""}`} onClick={live ? () => openMenu("history") : undefined} {...steady}>
          <div class={`truncate text-[13px] font-medium ${thread ? "text-foreground" : "text-muted"}`}>{thread ? chat.title || "New chat" : "Chats"}</div>
          <Icon name={thread ? "ellipsis" : "chevron.down"} size={thread ? 13 : 9} color="muted" />
        </div>
        <div class="flex-1" />
        {thread ? (
          <div class="shrink-0 flex flex-row items-center gap-[4px] mr-[4px]">
            {room.wide && sideTabs.length ? (
              <div class={`rounded-[8px] ${state.side ? "bg-surface-hover" : ""}`}>
                <IconButton icon="list.bullet" live={live} onPress={toggleSide} />
              </div>
            ) : null}
            <IconButton icon="gearshape" live={live} onPress={openSettings} />
            <IconButton icon="square.and.pencil" live={live} onPress={freshChat} />
          </div>
        ) : null}
      </div>
      {thread ? null : <Gear live={live} />}
      {live ? null : <div class="absolute inset-0" onClick={closeMenu} />}
      {state.menu === "history" ? <History now={now} ready={ready} class={`${thread ? "top-[38px] left-[4px]" : "top-[44px] left-[12px]"} w-[340px] max-w-full`} /> : null}
      {state.menu && state.menu !== "history" ? <Menus thread={thread} ready={ready} hasSide={hasSide} /> : null}
    </div>
  );
}

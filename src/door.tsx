/** @jsxImportSource ./size */
import type { ViewContext } from "ardia/ui";
import { Icon, NativeSlot, ScrollView } from "ardia/widgets";
import { onNewTab, state } from "./chat";
import { Glyph, Pill } from "./full";
import { BORN, RULER, ruled } from "./size/scale";

// The way into the chat from Ardia's own address box on a new tab: one more button in its bottom row. The box itself stays Ardia's.
// Its row, from crates/ardia-ui/src/omnibox/view.rs (v0.2.53): 13.5 from the edges, "Open a tab or file" 144 wide on the left, the microphone and Go on the right.
const AFTER_OPEN = 13.5 + 144 + 8;
const GO_AT_ITS_WIDEST = 230;
const GRACE = 60;
const doors = new Map<string, { over: boolean; seen: number; tab: string }>();

type Props = { windowId?: string };

export default function Door(props: Props, cx: ViewContext<Props>) {
  const key = props.windowId ?? "";
  // Ardia draws its box a moment before it says which tab is in front, so it is drawn again then.
  state.doors.set(key, () => cx.notify());
  let entry = doors.get(key);
  if (!entry) {
    entry = { over: false, seen: 0, tab: "" };
    doors.set(key, entry);
  }
  const tabId = state.tab?.id ?? "";
  const shown = onNewTab();
  if (!shown || entry.tab !== tabId) {
    entry.over = false;
    entry.tab = tabId;
  }
  const leave = () => {
    if (!entry.over) return;
    entry.over = false;
    cx.notify();
  };
  const outer = entry.over
    ? {
        onHover: (event: { hovered: boolean }) => {
          if (!event.hovered) leave();
        },
        onMouseMove: () => {
          if (Date.now() - entry.seen > GRACE) leave();
        },
      }
    : {};
  return (
    <div class="relative w-full" {...outer}>
      <NativeSlot />
      <ScrollView key={BORN} class="absolute top-0 left-0 w-[1px] h-[1px]" onViewport={(seen: { contentHeight: number }) => ruled(seen.contentHeight, () => cx.notify())}>
        <Icon name="circle" size={RULER} color="#00000000" />
      </ScrollView>
      {shown ? (
        // Without the room for it, the button drops to a second row that isn't shown.
        <div class={`absolute bottom-[13.5px] left-[${AFTER_OPEN}px] right-[${GO_AT_ITS_WIDEST}px] h-[32px] flex flex-row flex-wrap overflow-hidden`}>
          <div class="w-[1px] h-[32px]" />
          <div
            onHover={(event: { hovered: boolean }) => {
              if (event.hovered) {
                entry.seen = Date.now();
                if (!entry.over) {
                  entry.over = true;
                  cx.notify();
                }
              } else leave();
            }}
            onMouseMove={() => {
              if (entry.over) entry.seen = Date.now();
            }}
          >
            <Pill
              live
              lead
              onPress={() => {
                leave();
                state.enter?.();
              }}
            >
              <Glyph name="bubble.left" ink={60} />
              <div>Chat</div>
              {entry.over ? <div class="text-foreground/36">⌘E</div> : null}
            </Pill>
          </div>
        </div>
      ) : null}
    </div>
  );
}

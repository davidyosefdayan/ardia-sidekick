// What is said in a YouTube video, from YouTube's own transcript. It opens that part of the page, reads it and closes it again.

export type Transcript = { url: string; title: string; text: string; next: string } | { problem: "elsewhere" | "none" | "slow" };

export const secondsOf = (time: string): number => (/^\d+(:\d{1,2}){0,2}$/.test(time.trim()) ? time.trim().split(":").reduce((sum, part) => sum * 60 + Number(part), 0) : 0);

export const transcriptCall = (from: number, most: number): string => `(async (from, most) => {
  const LINE = "transcript-segment-view-model, ytd-transcript-segment-renderer", CHAPTER = "timeline-chapter-view-model, ytd-transcript-section-header-renderer";
  const video = () => new URL(location.href).searchParams.get("v");
  if (!/(^|\\.)youtube\\.com$/.test(location.hostname) || location.pathname !== "/watch" || !video()) return { problem: "elsewhere" };
  const until = async (ready, wait) => {
    for (const end = Date.now() + wait; ; ) {
      const got = ready();
      if (got || Date.now() > end) return got;
      await new Promise((next) => setTimeout(next, 100));
    }
  };
  // Just after you go to another video, the page still holds the last one's transcript.
  const asked = video(), loaded = () => video() === asked && document.querySelector("ytd-watch-flexy")?.getAttribute("video-id") === asked;
  if (!(await until(loaded, 5000))) return { problem: "slow" };
  const lines = () => document.querySelectorAll(LINE).length;
  const read = () => {
    const panel = document.querySelector(LINE)?.closest("ytd-engagement-panel-section-list-renderer") ?? document;
    const seconds = (time) => time.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
    const flat = (el) => (el?.textContent ?? "").replace(/\\s+/g, " ").trim();
    const out = [];
    let size = 0, chapter = "", next = "";
    for (const el of panel.querySelectorAll(LINE + ", " + CHAPTER)) {
      if (el.matches(CHAPTER)) { chapter = flat(el); continue; }
      const time = flat(el.querySelector(".ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp"));
      if (seconds(time) < from) continue;
      const line = (chapter ? "\\n" + chapter + "\\n" : "") + time + " " + flat(el.querySelector("[role=text], .segment-text") ?? el);
      if (size + line.length > most) { next = time; break; }
      out.push(line);
      size += line.length + 1;
      chapter = "";
    }
    return { url: location.href, title: document.title, text: out.join("\\n").trim().toWellFormed(), next };
  };
  if (lines()) return read();
  const button = await until(() => document.querySelector("ytd-video-description-transcript-section-renderer button"), 3000);
  if (!button) return { problem: "none" };
  const had = document.activeElement, spot = [scrollX, scrollY];
  button.click();
  let seen = 0;
  await until(() => { const now = lines(), still = now > 0 && now === seen; seen = now; return still; }, 6000);
  const got = lines() && loaded() ? read() : { problem: "slow" };
  document.querySelector('ytd-engagement-panel-section-list-renderer[target-id*="transcript"][visibility$="EXPANDED"] #visibility-button button')?.click();
  if (had && had !== document.body) had.focus({ preventScroll: true });
  // YouTube glides to what it opened for half a second. The answer doesn't wait for this, and your own scrolling ends it.
  let calm = 0, yours = false;
  for (const kind of ["wheel", "touchmove", "keydown", "mousedown"]) addEventListener(kind, () => (yours = true), { once: true, passive: true, capture: true });
  void until(() => {
    if (yours || (scrollX === spot[0] && scrollY === spot[1])) return yours || ++calm > 4;
    calm = 0;
    scrollTo({ left: spot[0], top: spot[1], behavior: "instant" });
  }, 2000);
  return got;
})(${from}, ${most})`;

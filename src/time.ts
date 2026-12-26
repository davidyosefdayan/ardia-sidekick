const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);

export function clock(at: number): string {
  const time = new Date(at);
  const hour = time.getHours();
  return `${hour % 12 || 12}:${String(time.getMinutes()).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export function day(at: number, now: number): string {
  const days = Math.round((midnight(now) - midnight(at)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  const date = new Date(at);
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function group(at: number, now: number): "Today" | "Previous 7 days" | "Older" {
  const days = Math.round((midnight(now) - midnight(at)) / DAY);
  return days <= 0 ? "Today" : days <= 7 ? "Previous 7 days" : "Older";
}

// When something ahead happens: a time when it is within a day, else a date.
export function until(at: number, now: number): string {
  const date = new Date(at);
  return at - now < DAY ? clock(at) : `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function span(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

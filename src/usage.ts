// What Claude Code itself reports: how full a chat is, and how much of the plan is left.
type Fields = { [key: string]: unknown };
export type Room = { used: number; max: number; compact: number };
export type Limit = { used: number; resets: number; name?: string };
export type Limits = { at: number; plan: string; five: Limit | null; week: Limit | null; own: { [model: string]: Limit } };

const fields = (value: unknown): Fields => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : {});
const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);
const none: Limits = { at: 0, plan: "", five: null, week: null, own: {} };

export function roomOf(answer: unknown): Room | null {
  const data = fields(answer);
  const whole = count(data.maxTokens);
  if (!whole) return null;
  // Until the first message goes out, Claude Code counts with the model's own size and only says which one will apply.
  const max = count(data.autoWindowAhead) || whole;
  const compact = data.isAutoCompactEnabled === false ? 0 : count(data.autoCompactThreshold);
  return { used: count(data.totalTokens), max, compact: compact && Math.max(0, compact - (whole - max)) };
}

function limit(used: unknown, resets: unknown): Limit | null {
  const at = typeof resets === "string" ? Date.parse(resets) : count(resets) * 1000;
  return typeof used === "number" && Number.isFinite(used) ? { used, resets: at || 0 } : null;
}

export function limitsOf(answer: unknown): Limits {
  const data = fields(answer);
  const rates = fields(data.rate_limits);
  const read = (value: unknown) => limit(fields(value).utilization, fields(value).resets_at);
  const own: Limits["own"] = {};
  for (const item of Array.isArray(rates.limits) ? rates.limits.map(fields) : []) {
    const model = fields(fields(item.scope).model).display_name;
    const found = limit(item.percent, item.resets_at);
    if (item.kind === "weekly_scoped" && typeof model === "string" && found) own[model.toLowerCase()] = found;
  }
  return { at: Date.now(), plan: typeof data.subscription_type === "string" ? data.subscription_type : "", five: read(rates.five_hour), week: read(rates.seven_day), own };
}

export function limitsAfter(before: Limits | null | undefined, info: unknown): Limits {
  const windows = fields(fields(info).unifiedWindows);
  const read = (value: unknown) => {
    const share = fields(value).utilization;
    return limit(typeof share === "number" ? Math.round(share * 100) : null, fields(value).resetsAt);
  };
  const old = before ?? none;
  return { ...old, at: Date.now(), five: read(windows.five_hour) ?? old.five, week: read(windows.seven_day) ?? old.week };
}

// How long a window of a plan is, in words.
export function lasting(minutes: number): string {
  const [size, name] = minutes >= 1440 ? [1440, "day"] : minutes >= 60 ? [60, "hour"] : [1, "minute"];
  const many = Math.round(minutes / size);
  return many === 7 && name === "day" ? "Week" : `${many} ${name}${many === 1 ? "" : "s"}`;
}

export function left(limit: Limit | null | undefined, now: number): string | null {
  if (!limit || (limit.resets && limit.resets < now)) return null;
  return `${Math.max(0, Math.min(100, Math.round(100 - limit.used)))}% left`;
}

const ALL = (limits: Limits): [name: string, limit: Limit | null][] => [
  [limits.five?.name ?? "5 hours", limits.five],
  [limits.week?.name ?? "Week", limits.week],
  ...Object.entries(limits.own).map(([model, limit]): [string, Limit] => [`${model[0].toUpperCase()}${model.slice(1)}, week`, limit]),
];
export type Rest = { name: string; left: number; resets: number };
export function rests(limits: Limits | null | undefined, now: number): Rest[] {
  if (!limits) return [];
  return ALL(limits).flatMap(([name, limit]) => (limit && left(limit, now) !== null ? [{ name, left: Math.max(0, Math.min(100, Math.round(100 - limit.used))), resets: limit.resets }] : []));
}

export function short(tokens: number): string {
  if (tokens >= 999_500) return `${(tokens / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  return tokens >= 1000 ? `${Math.round(tokens / 1000)}K` : `${tokens}`;
}

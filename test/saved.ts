// The saved chats, newest first, from where each has its place. Before the first write they can still be where 1.3.0 kept them all.
export function savedChats(kv: Record<string, string | undefined>): any[] {
  const chats = Object.keys(kv).filter((key) => key.startsWith("chat:")).map((key) => JSON.parse(kv[key]!));
  const old = kv.chats ? (JSON.parse(kv.chats) as any[]) : [];
  return [...chats, ...old.filter((one) => !chats.some((other) => other.id === one.id))].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function chatWriteCount(sets: Record<string, number> | undefined): number {
  return Object.entries(sets ?? {}).reduce((sum, [key, count]) => sum + (key === "chats" || key.startsWith("chat:") ? count : 0), 0);
}

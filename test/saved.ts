// Reads saved chats from either v2 per-chat storage (`chats_index` + `chat:<id>`) or legacy v1 (`chats`).
export function savedChats(kv: Record<string, string | undefined>): any[] {
  const indexRaw = kv.chats_index;
  if (indexRaw) {
    const index = JSON.parse(indexRaw);
    if (index && Array.isArray(index.ids)) {
      const legacy: any[] = kv.chats ? JSON.parse(kv.chats) ?? [] : [];
      return index.ids
        .map((id: string) => {
          const raw = kv[`chat:${id}`];
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed) return parsed;
          }
          return legacy.find((c) => c?.id === id) ?? null;
        })
        .filter(Boolean);
    }
  }
  return kv.chats ? JSON.parse(kv.chats) ?? [] : [];
}

export function chatWriteCount(sets: Record<string, number> | undefined): number {
  if (!sets) return 0;
  let total = 0;
  for (const [key, count] of Object.entries(sets)) {
    if (key === "chats" || key.startsWith("chat:")) total += count;
  }
  return total;
}

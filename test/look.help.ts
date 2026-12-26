export const asks = (): number => ((globalThis as any).__asks ?? []).length;

import * as host from "./host.ts";

export type BenchMetrics = {
  calls: Record<string, number>;
  bytesWritten: number;
  storageWrites: Record<string, { count: number; bytes: number }>;
  spawnsByCmd: Record<string, number>;
};

const G = globalThis as any;
export const benchMetrics: BenchMetrics = (G.__benchMetrics ??= {
  calls: {},
  bytesWritten: 0,
  storageWrites: {},
  spawnsByCmd: {},
});

export function resetBenchMetrics(): void {
  benchMetrics.calls = {};
  benchMetrics.bytesWritten = 0;
  benchMetrics.storageWrites = {};
  benchMetrics.spawnsByCmd = {};
}

function bump(name: string): void {
  benchMetrics.calls[name] = (benchMetrics.calls[name] ?? 0) + 1;
}

export const output = host.output;
export const exit = host.exit;
export const activeChanged = host.activeChanged;
export const updated = host.updated;
export const opened = host.opened;
export const fired = host.fired;
export const mounts = host.mounts;
export const event = host.event;
export const detached = host.detached;
export const spawns = host.spawns;
export const killHelper = host.killHelper;
export const nav = host.nav;
export const closed = host.closed;
export const changed = host.changed;
export const removed = host.removed;

export const openDock = async (edge: string) => {
  bump("chrome.openDock");
  return host.openDock(edge);
};
export const registerSlot = async (o: any) => {
  bump("chrome.registerSlot");
  return host.registerSlot(o);
};
export const registerDock = async (o: any) => {
  bump("chrome.registerDock");
  return host.registerDock(o);
};
export const unregister = async (h: number) => {
  bump("chrome.unregister");
  return host.unregister(h);
};

export const spawn = async (c: string, a: string[], o: any) => {
  bump("process.spawn");
  const key = c === "ardia" ? `${c} ${a.slice(0, 2).join(" ")}` : c;
  benchMetrics.spawnsByCmd[key] = (benchMetrics.spawnsByCmd[key] ?? 0) + 1;
  return host.spawn(c, a, o);
};
export const write = async (id: number, d: string) => {
  bump("process.write");
  return host.write(id, d);
};
export const closeStdin = (id: number) => {
  bump("process.closeStdin");
  return host.closeStdin(id);
};
export const kill = async (id: number) => {
  bump("process.kill");
  return host.kill(id);
};

export const get = async (k: string) => {
  bump("storage.get");
  return host.get(k);
};
export const set = async (k: string, v: any) => {
  bump("storage.set");
  const json = JSON.stringify(v);
  const bytes = Buffer.byteLength(json, "utf8");
  benchMetrics.bytesWritten += bytes;
  const entry = (benchMetrics.storageWrites[k] ??= { count: 0, bytes: 0 });
  entry.count += 1;
  entry.bytes += bytes;
  return host.set(k, v);
};

export const keys = async () => {
  bump("storage.keys");
  return host.keys();
};

export const mkdir = async (p: string) => {
  bump("fs.mkdir");
  return host.mkdir(p);
};
export const readDir = async (p: string) => {
  bump("fs.readDir");
  return host.readDir(p);
};
export const paths = () => {
  bump("fs.paths");
  return host.paths();
};
export const remove = async (p: string) => {
  bump("fs.remove");
  return host.remove(p);
};

export const active = () => {
  bump("tabs.active");
  return host.active();
};
export const list = () => {
  bump("tabs.list");
  return host.list();
};
export const navigate = async (id: string, url: string) => {
  bump("tabs.navigate");
  return host.navigate(id, url);
};
export const activate = async (id: string) => {
  bump("tabs.activate");
  return host.activate(id);
};
export const open = async (url: string, how: any = {}) => {
  bump("tabs.open");
  return host.open(url, how);
};
export const close = async (id: string) => {
  bump("tabs.close");
  return host.close(id);
};

export const attach = async (tab?: string) => {
  bump("cdp.attach");
  return host.attach(tab);
};
export const detach = async (s: number) => {
  bump("cdp.detach");
  return host.detach(s);
};
export const send = async (s: number, m: string, p: any) => {
  bump("cdp.send");
  return host.send(s, m, p);
};

export const isDark = () => {
  bump("theme.isDark");
  return host.isDark();
};
export const current = () => {
  bump("theme.current");
  return host.current();
};

export const readText = async (path?: string) => {
  bump(path === undefined ? "clipboard.readText" : "fs.readText");
  return host.readText(path);
};
export const writeText = async (t: string) => {
  bump("clipboard.writeText");
  return host.writeText(t);
};

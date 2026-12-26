import { paths, readDir } from "ardia/fs";
import { spawn } from "ardia/process";

// Ardia reads where programs live once, when it starts, and not from every shell file. So a program added a minute ago or by one of
// these tools may not be in its list, and the places the usual installers use are tried too.
const PLACES = [".local/bin", ".claude/local", ".bun/bin", ".volta/bin", ".local/share/mise/shims", ".asdf/shims", ".npm-global/bin", "Library/pnpm"];
const SHARED = ["/opt/homebrew/bin", "/usr/local/bin"];
const found = new Map<string, string>();

export const notFound = (error: unknown): boolean => /wasn't found on PATH|ENOENT/i.test(error instanceof Error ? error.message : String(error));

// nvm keeps one folder per version of Node: the newest first.
async function places(): Promise<string[]> {
  const { homeDir: home } = paths() as { homeDir: string | null };
  if (!home) return SHARED;
  const nvm = `${home}/.nvm/versions/node`;
  const major = (name: string) => parseInt(name.slice(1), 10) || 0;
  const versions = ((await readDir(nvm).catch(() => [])) as { name: string }[]).map((one) => one.name).sort((a, b) => major(b) - major(a));
  return [...PLACES.map((folder) => `${home}/${folder}`), ...SHARED, ...versions.map((name) => `${nvm}/${name}/bin`)];
}

// Codex from npm is a script that needs the node beside it, so that folder goes on its PATH.
const from = (place: string, program: string, args: string[], options: object) =>
  spawn(`${place}/${program}`, args, { ...options, env: { PATH: [place, ...SHARED, "/usr/bin:/bin:/usr/sbin:/sbin"].join(":") } }) as Promise<{ id: number }>;

export async function start(program: string, args: string[], options: object = {}): Promise<{ id: number }> {
  const known = found.get(program);
  try {
    return known ? await from(known, program, args, options) : ((await spawn(program, args, options)) as { id: number });
  } catch (error) {
    if (!notFound(error)) throw error;
    found.delete(program);
    for (const place of await places()) {
      try {
        const child = await from(place, program, args, options);
        found.set(program, place);
        return child;
      } catch (other) {
        if (!notFound(other)) throw other;
      }
    }
    throw error;
  }
}

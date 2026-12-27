import { paths, readDir, readText } from "ardia/fs";
import { BUILTINS } from "./builtins";
import { cut } from "./text";

// A skill is a short guide for one job or one website. Claude is told the names, and reads a guide only when it needs it.
// There are the ones in src/builtins.ts and the ones you put in Sidekick's own folder. Skills made for other agents stay out:
// they lean on a shell and files, which nothing here has.
export type Skill = {
  // What is typed after the /, so only small letters, digits, - and _.
  name: string;
  description: string;
  body: string;
  source: "builtin" | "user";
  dir?: string;
  // Left out of the list Claude always has. It hears of these only on their site, or when one of their words comes up.
  siteSpecific: boolean;
  // Only for when you call it with /.
  manual: boolean;
  keywords: string[];
  urls: string[];
};

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const CJK = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const URL_IN_TEXT = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
const MOST_TEXT = 32_768;
const TTL = 5_000;
// Half of the 16 calls Ardia lets wait at once, so there is room for others.
const READS = 8;

function unquote(raw: string): string {
  const text = raw.trim();
  if (text.length > 1 && text[0] === text.at(-1)) {
    if (text[0] === '"') return text.slice(1, -1).replace(/\\(["\\])/g, "$1");
    if (text[0] === "'") return text.slice(1, -1).replace(/''/g, "'");
  }
  return text;
}

const items = (raw: string): string[] => (raw.replace(/^\[|\]$/g, "").match(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[^,]+/g) ?? []).map(unquote).filter(Boolean);

type Value = string | string[] | { [key: string]: Value };

// The part of YAML that skills use: texts over one or more lines, lists, and names inside names.
export function parseFrontmatter(block: string): { [key: string]: Value } {
  const lines = block.split(/\r?\n/).filter((line) => !/^\s*#/.test(line));
  const deep = (line: string) => line.length - line.trimStart().length;
  let at = 0;

  // The lines that belong to the one before them, because they stand further in.
  function under(depth: number): string[] {
    const out: string[] = [];
    while (at < lines.length && (!lines[at].trim() || deep(lines[at]) > depth)) out.push(lines[at++].trim());
    return out;
  }

  function list(first: string): string[] {
    let all = first;
    while (!all.endsWith("]") && at < lines.length) all += ` ${lines[at++].trim()}`;
    return items(all);
  }

  function value(rest: string, depth: number): Value {
    if (/^[>|][+-]?$/.test(rest)) return under(depth).join(rest[0] === "|" ? "\n" : " ").trim();
    if (rest.startsWith("[")) return list(rest);
    if (rest) return unquote([rest, ...under(depth)].filter(Boolean).join(" "));
    while (at < lines.length && !lines[at].trim()) at++;
    const next = lines[at] ?? "";
    if (/^\s*-(\s|$)/.test(next) && deep(next) >= depth) {
      const out: string[] = [];
      for (; at < lines.length && (!lines[at].trim() || /^\s*-(\s|$)/.test(lines[at])); at++) out.push(unquote(lines[at].trim().slice(1)));
      return out.filter(Boolean);
    }
    if (deep(next) <= depth) return "";
    return next.trim().startsWith("[") ? list(lines[at++].trim()) : names(deep(next));
  }

  function names(depth: number): { [key: string]: Value } {
    const out: { [key: string]: Value } = {};
    while (at < lines.length && (!lines[at].trim() || deep(lines[at]) >= depth)) {
      const line = lines[at++];
      const found = /^\s*([^:]+?)\s*:(?:\s+(.*))?$/.exec(line);
      if (found) out[unquote(found[1])] = value((found[2] ?? "").trim(), deep(line));
    }
    return out;
  }
  return names(0);
}

const words = (value: Value | undefined): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
const many = (value: Value | undefined): string[] => (Array.isArray(value) ? value : words(value) ? [words(value)] : []);
const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^[-_]+/, "").slice(0, 48).replace(/-+$/, "");

export function parseSkill(raw: string, folder: string, source: Skill["source"], dir?: string): Skill | null {
  const match = FRONTMATTER.exec(raw);
  if (!match) return null;
  const top = parseFrontmatter(match[1]);
  const name = slug(words(top.name)) || slug(folder);
  const description = words(top.description);
  if (!name || !description || top.disabled === "true") return null;
  const auto = typeof top.autoInject === "object" && !Array.isArray(top.autoInject) ? top.autoInject : {};
  return {
    name,
    description,
    body: raw.slice(match[0].length).trim(),
    source,
    ...(dir ? { dir } : {}),
    siteSpecific: top.siteSpecific === "true",
    manual: top["disable-model-invocation"] === "true",
    keywords: many(auto.keywords),
    urls: many(auto.url),
  };
}

// Whole words only, except where Korean, Chinese or Japanese stands at the edge: those write words without spaces.
export function hasWord(text: string, word: string): boolean {
  const edge = (letter: string) => (CJK.test(letter) ? "" : "(?:^|$|[^\\p{L}\\p{N}_])");
  const plain = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !!plain && new RegExp(`${edge(word.trim()[0])}${plain}${edge(word.trim().at(-1)!)}`, "iu").test(text);
}

// In a site's name * is anything. In what comes after it, * stops at a / and ** doesn't.
const glob = (pattern: string, site: boolean): RegExp =>
  new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\?]/g, "\\$&").replace(/\*+/g, (stars) => (site || stars.length > 1 ? ".*" : "[^/]*"))}$`, "i");

export function onSite(url: string, patterns: string[]): boolean {
  const found = /^https?:\/\/(?:[^/?#]*@)?([^/?#:]+)(?::\d+)?([^?#]*)/i.exec(url.trim());
  if (!found) return false;
  const [, host, path] = found;
  return patterns.some((pattern) => {
    const slash = pattern.indexOf("/");
    if (!glob(slash < 0 ? pattern : pattern.slice(0, slash), true).test(host.replace(/\.$/, ""))) return false;
    // "site.com/docs/**" is also the page "site.com/docs" itself.
    const rest = slash < 0 ? "/**" : pattern.slice(slash);
    return glob(rest, false).test(path || "/") || (rest.endsWith("/**") && glob(rest.slice(0, -3), false).test(path.replace(/\/$/, "")));
  });
}

export const skillsForUrl = (skills: Skill[], url: string): Skill[] => skills.filter((skill) => !skill.manual && onSite(url, skill.urls));

// What Claude should hear of with this question. The ones on its list it picks by itself, so words count only for the others.
export function skillsForMessage(skills: Skill[], text: string, pages: string[] = []): Skill[] {
  const urls = [...pages, ...(text.match(URL_IN_TEXT) ?? [])];
  const plain = text.replace(URL_IN_TEXT, " ");
  return skills.filter((skill) => !skill.manual && (urls.some((url) => onSite(url, skill.urls)) || (skill.siteSpecific && skill.keywords.some((word) => hasWord(plain, word)))));
}

export type Slash = { from: number; to: number; name: string };
// Where the text says /name for one of these, never inside an address like https://site/path.
export function slashes(text: string, skills: Skill[]): Slash[] {
  if (!text.includes("/")) return [];
  const known = new Set(skills.map((skill) => skill.name));
  return [...text.matchAll(/(?<=^|[\s(])\/([a-z0-9][a-z0-9_-]*)(?=$|[\s.,;:!?)\]])/gi)].flatMap((match) => {
    const name = match[1].toLowerCase();
    return known.has(name) ? [{ from: match.index, to: match.index + match[0].length, name }] : [];
  });
}

export function explicitSkills(skills: Skill[], text: string): Skill[] {
  const called = new Set(slashes(text, skills).map((one) => one.name));
  return [...called].flatMap((name) => skills.find((skill) => skill.name === name) ?? []);
}

// The list Claude always has. It goes along with every question, so it stays short.
export function skillsCatalog(skills: Skill[]): string {
  const listed = skills.filter((skill) => !skill.siteSpecific && !skill.manual);
  const others = skills.length > listed.length;
  if (!listed.length && !others) return "";
  return [
    "# Skills",
    "- A skill is a short guide for one kind of job or one website. When one fits what the user asked, call read_skill with its name first and follow it. For anything simple, just answer.",
    ...(others ? ["- Not all are listed here. When another one fits the page or the question, a note says so."] : []),
    ...listed.map((skill) => `- ${skill.name}: ${skill.description}`),
  ].join("\n");
}

// The note that goes along with a question, or with a page that was just opened.
export function skillHint(auto: Skill[], called: Skill[] = []): string {
  const others = auto.filter((skill) => !called.includes(skill));
  const parts = [
    ...(called.length ? [`The user called ${called.map((skill) => `/${skill.name}`).join(" and ")}: read ${called.length > 1 ? "each" : "it"} with read_skill first and follow it.`] : []),
    ...(others.length ? [`Skills that may help here, read with read_skill if so: ${others.map((skill) => `${skill.name} (${skill.description})`).join("; ")}`] : []),
  ];
  return parts.length ? `(${parts.join(" ")})` : "";
}

const BUNDLED = BUILTINS.flatMap(({ name, raw }) => parseSkill(raw, name, "builtin") ?? []);

// Yours take the place of a built-in one with the same name.
export const mergeSkills = (...lists: Skill[][]): Skill[] =>
  [...new Map(lists.flat().map((skill) => [skill.name, skill])).values()].sort((a, b) => (a.name < b.name ? -1 : 1));

export function userSkillsDir(): string {
  const { homeDir } = paths() as { homeDir: string | null };
  return homeDir ? `${homeDir}/.config/ardia/sidekick/skills` : "";
}

// One folder for each skill, with a SKILL.md in it. A link to such a folder counts too.
async function yours(): Promise<Skill[]> {
  const root = userSkillsDir();
  const inside = root ? ((await readDir(root).catch(() => [])) as { name: string; kind: string }[]) : [];
  const names = inside.filter((entry) => entry.kind !== "file" && !entry.name.startsWith(".")).map((entry) => entry.name).sort();
  const found: Skill[] = [];
  for (let at = 0; at < names.length; at += READS) {
    const read = names.slice(at, at + READS).map(async (name) => {
      const raw: unknown = await readText(`${root}/${name}/SKILL.md`).catch(() => null);
      return typeof raw === "string" ? parseSkill(raw, name, "user", `${root}/${name}`) : null;
    });
    found.push(...(await Promise.all(read)).filter((skill) => skill !== null));
  }
  return found;
}

let all = mergeSkills(BUNDLED);
let readAt = 0;
let reading: Promise<boolean> | null = null;

export const allSkills = (): Skill[] => all;
export const enabledSkills = (off: Record<string, boolean>): Skill[] => all.filter((skill) => !off[skill.name]);

// Looks in your folder again, unless that was a moment ago, and says whether anything changed. No question waits for it.
export function refreshSkills(now = false): Promise<boolean> {
  if (reading) return reading;
  if (!now && Date.now() - readAt < TTL) return Promise.resolve(false);
  reading = yours()
    .then((mine) => {
      const next = mergeSkills(BUNDLED, mine);
      const changed = JSON.stringify(next) !== JSON.stringify(all);
      if (changed) all = next;
      return changed;
    })
    .catch(() => false)
    .finally(() => {
      readAt = Date.now();
      reading = null;
    });
  return reading;
}

const short = (text: string): string => (text.length > MOST_TEXT ? `${cut(text, MOST_TEXT)}\n(Cut here: there is more.)` : text);

export async function readSkill(name: string, file: string, off: Record<string, boolean>): Promise<{ skill: string; text: string } | { error: string }> {
  await refreshSkills();
  const skill = enabledSkills(off).find((one) => one.name === name.trim().replace(/^\//, "").toLowerCase());
  if (!skill) return { error: `There is no skill called ${name}. There are: ${enabledSkills(off).map((one) => one.name).join(", ") || "none"}.` };
  if (!file || file === "SKILL.md") return { skill: skill.name, text: short(skill.body) };
  const parts = file.replace(/^\.\//, "").split("/");
  // Only what lies in the skill's own folder, and nothing hidden.
  if (file.includes("\\") || parts.some((part) => !part || part.startsWith("."))) return { error: "Only files inside the skill's own folder can be read." };
  const raw: unknown = skill.dir ? await readText(`${skill.dir}/${parts.join("/")}`).catch(() => null) : null;
  if (typeof raw !== "string") return { error: `${skill.name} has no file called ${file}.` };
  return { skill: skill.name, text: short(raw) };
}

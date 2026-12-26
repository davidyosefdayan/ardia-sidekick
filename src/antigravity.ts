import { heard, say } from "./link";
import type { Link, Wanted } from "./link";
import type { StreamEvent } from "./claude";
import { READING } from "./prompt";
import { antigravityModels, choicesOf, fields, many, words } from "./providers";

// Antigravity, through the open Agent Client Protocol that its own command speaks. Google allows another program to show
// an Antigravity chat this way, as long as Antigravity itself runs unchanged and does its own sign-in (its terms, item 6).
// https://antigravity.google/docs/ide/extensions/acp
export const AGY = "agy";
export const AGY_ARGS = ["acp", "--sandbox", "--process-per-session"];
export const GREET = { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: "ardia-sidekick", title: "Sidekick for Ardia", version: "1" } };
const rpc = (message: { [key: string]: unknown }) => say({ jsonrpc: "2.0", ...message });
export const greet = (id: string) => rpc({ id, method: "initialize", params: GREET });
export const sit = (id: string, folder: string) => rpc({ id, method: "session/new", params: { cwd: folder, mcpServers: [] } });
export const signInto = (id: string) => rpc({ id, method: "authenticate", params: { methodId: "oauth-personal" } });

const TOUCHES = /^(read|edit|delete|move|execute)$/;

export function antigravityLink({ session, model, effort, folder }: Wanted): Link {
  let id = "";
  let turn = 100;
  let waiting: unknown[] | null = null;
  let loading = false;
  let stopped = false;
  let fresh = !session;

  const prompt = (content: unknown[]) => rpc({ id: ++turn, method: "session/prompt", params: { sessionId: id, prompt: content } });
  const set = (option: string, value: string) => rpc({ id: `set-${option}`, method: "session/set_config_option", params: { sessionId: id, configId: option, value } });

  function ready(options: unknown): StreamEvent[] {
    loading = false;
    const lines: string[] = [];
    const wish = (option: string, value: string) => {
      const { now, list } = choicesOf(options, option);
      if (value && now !== value && list.some((one) => one.value === value)) lines.push(set(option, value));
    };
    wish("model", model);
    wish("thought_level", effort);
    // The one that asks before it changes anything. Set unless it surely is already.
    if (choicesOf(options, "mode").now !== "default") lines.push(set("mode", "default"));
    const models = antigravityModels(options);
    const out: StreamEvent[] = models.length ? [{ kind: "models", models }] : [];
    if (waiting) {
      out.push({ kind: "session", id });
      lines.push(prompt(waiting));
      waiting = null;
    }
    if (lines.length) out.push({ kind: "write", text: lines.join("") });
    return out;
  }

  // It may answer, not act: every permission it asks for is turned down, and touching the Mac ends the answer.
  function asked(message: { [key: string]: unknown }): StreamEvent[] {
    if (message.method !== "session/request_permission") return [{ kind: "write", text: rpc({ id: message.id, error: { code: -32601, message: "Not available here." } }) }];
    const no = many(fields(message.params).options).find((one) => one.kind === "reject_once");
    return [{ kind: "write", text: rpc({ id: message.id, result: { outcome: no ? { outcome: "selected", optionId: no.optionId } : { outcome: "cancelled" } } }) }];
  }

  function told(message: { [key: string]: unknown }): StreamEvent[] {
    if (message.method !== "session/update" || loading || stopped) return [];
    const update = fields(fields(message.params).update);
    const content = fields(update.content);
    switch (update.sessionUpdate) {
      case "agent_message_chunk":
        return content.type === "text" && typeof content.text === "string" ? [{ kind: "text", text: content.text }] : [];
      case "tool_call":
      case "tool_call_update": {
        if (TOUCHES.test(words(update.kind))) {
          stopped = true;
          return [{ kind: "write", text: rpc({ method: "session/cancel", params: { sessionId: id } }) }, { kind: "error", text: "Antigravity tried to use a file or run something on your Mac, so this was stopped." }];
        }
        if (update.sessionUpdate === "tool_call_update") return [];
        return [...(update.kind === "search" || update.kind === "fetch" ? [{ kind: "step", text: words(update.title) || "Searched the web" } as StreamEvent] : []), { kind: "break" }];
      }
      case "usage_update":
        return typeof update.used === "number" && typeof update.size === "number" && update.size > 0 ? [{ kind: "room", room: { used: update.used, max: update.size, compact: 0 } }] : [];
      default:
        return [];
    }
  }

  function answered(message: { [key: string]: unknown }): StreamEvent[] {
    const result = fields(message.result);
    const problem = message.error === undefined ? "" : words(fields(message.error).message) || "Antigravity reported an error.";
    if (message.id === "hello") {
      if (problem) return [{ kind: "error", text: problem }];
      if (!session) return [{ kind: "write", text: sit("session", folder) }];
      const can = fields(result.agentCapabilities);
      const resume = fields(can.sessionCapabilities).resume !== undefined && fields(can.sessionCapabilities).resume !== null;
      loading = true;
      id = session;
      return [{ kind: "write", text: rpc({ id: "session", method: resume ? "session/resume" : "session/load", params: { sessionId: session, cwd: folder, mcpServers: [] } }) }];
    }
    if (message.id === "session") {
      if (problem) return [{ kind: "error", text: session && !/authentication/i.test(problem) ? "No conversation found" : problem }];
      id = words(result.sessionId) || id;
      return ready(result.configOptions);
    }
    if (typeof message.id !== "number") return [];
    stopped = false;
    if (problem) return [{ kind: "error", text: problem }];
    const reason = words(result.stopReason);
    if (reason === "refusal") return [{ kind: "error", text: "Antigravity didn't want to answer this." }];
    return reason === "cancelled" ? [] : [{ kind: "session", id }, { kind: "done", text: "" }];
  }

  return {
    program: AGY,
    args: AGY_ARGS,
    open: () => greet("hello"),
    hear(line) {
      const message = heard(line);
      if (!message) return [];
      if (message.method !== undefined) return message.id === undefined ? told(message) : asked(message);
      return answered(message);
    },
    ask(text, picture) {
      const content = [...(picture ? [{ type: "image", data: picture, mimeType: "image/jpeg" }] : []), { type: "text", text: fresh ? `${READING}\n\n${text}` : text }];
      fresh = false;
      if (id && !loading) return prompt(content);
      waiting = content;
      return "";
    },
    answer: () => "",
  };
}

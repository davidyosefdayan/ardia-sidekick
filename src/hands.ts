export type Control = {
  ref: number;
  kind: string;
  label: string;
  to: string;
  value: string;
  state: string;
  secret: boolean;
  near?: string;
  // A box to look something up with, and a button that sends off what is filled in.
  seeks?: boolean;
  sends?: boolean;
  sign: string;
};
export type Controls = { url: string; title: string; items: Control[]; more: number };
export type Deed = { action: "click" | "type" | "return"; text: string; replace: boolean };
export type Outcome = { done?: boolean; problem?: string };

const MAX_ITEMS = 300;

export const SECRET = /pass ?(word|code|phrase)|(recovery|seed|backup|private) ?(phrase|key|code|words)|mnemonic|(verify|factor|swift|sort) ?code|\b(bic|2fa)\b|bank ?account|(debit|credit) ?card|\b(national|government) ?id\b|\b(id|identity|insurance|sss) ?(number|no\b|#)|valid ?thru|\bmm ?\/ ?yy|kennwort|passwort|contrase|mot de passe|\bsenha\b|wachtwoord|пароль|密码|パスワード|비밀번호|(karten|konto)nummer|tarjeta|passwd|\bpwd\b|\b(m?pin|otp|cvv2?|cvc2?|csc|ssn|iban|tin)\b|one ?time|(verification|security|auth\w*|login|log ?in|2fa|sms|\d.?digit) ?code|(enter|type)( the| your)? code|^\W*(code\W*)+$|(card|account|routing|acct) ?(number|no|num|#)|\bcc ?(number|num|exp|csc|name)|\bexpir(y|ation)|social ?security|passport|tax ?id|licen[cs]e ?(number|no)\b|secret(?!ar)|api ?key|\btoken\b/i;

// The names of boxes and buttons that only look something up.
const SEEK = /(?<!\p{L})(search|find|filters?|suche|suchen|buscar|busca|rechercher?|cerca|zoek|zoeken|pesquisar|поиск|найти)(?!\p{L})|搜索|搜尋|検索|검색/iu;

// Runs in the chat's own world on the page: the page's scripts can't see or call any of it.
const HANDS = `(() => {
  if (globalThis.ardiaSidekickHands) return;
  const refs = new Map(), known = new WeakMap(), kept = new Set();
  let next = 0;
  const squash = (text, most) => String(text ?? "").replace(/[\\u00ad\\u200b\\u200e\\u200f\\u202a-\\u202e\\u2060-\\u2069\\ufeff]/g, "").replace(/\\s+/g, " ").trim().slice(0, most).toWellFormed();
  const PICK = "a[href],button,input,select,textarea,summary,[contenteditable=''],[contenteditable=true],[contenteditable=plaintext-only]," +
    ["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "combobox", "textbox", "searchbox"].map((role) => "[role=" + role + "]").join(",");
  const PRESSED = ["button", "submit", "reset", "image"];
  // A form can have a box called "matches", which then stands in the place of the form's own.
  const is = (el, what) => Element.prototype.matches.call(el, what);
  const walk = (root, out) => {
    for (const el of root.querySelectorAll("*")) {
      if (is(el, PICK)) out.push(el);
      if (el.shadowRoot) walk(el.shadowRoot, out);
    }
    return out;
  };
  const shown = (el) => {
    if (el.tagName === "INPUT" && /^(checkbox|radio)$/.test(el.type) && [...el.labels].some(shown)) return true;
    if (!el.isConnected || !el.checkVisibility({ checkVisibilityCSS: true })) return false;
    const box = el.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };
  const holds = (outer, inner) => { for (let at = inner; at; at = at.assignedSlot ?? at.parentNode ?? (at instanceof ShadowRoot ? at.host : null)) if (at === outer) return true; return false; };
  const slotted = (el) => [...el.querySelectorAll("slot")].flatMap((slot) => slot.assignedNodes({ flatten: true })).map((node) => node.textContent).join(" ");
  const kindOf = (el) => {
    const tag = el.tagName, role = el.getAttribute("role"), type = (el.type || "").toLowerCase();
    if (tag === "INPUT") return PRESSED.includes(type) ? "button" : type === "checkbox" || type === "radio" ? type : type === "file" ? "file picker" : "text box";
    if (tag === "SELECT") return "dropdown";
    if (tag === "TEXTAREA" || el.isContentEditable || role === "textbox" || role === "searchbox") return "text box";
    if (role && role !== "link") return role;
    return tag.toUpperCase() === "A" || role === "link" ? "link" : "button";
  };
  const labelOf = (el, kind) => {
    const by = (el.getAttribute("aria-labelledby") || "").split(/\\s+/).map((id) => id && el.getRootNode().getElementById?.(id)?.innerText).filter(Boolean).join(" ");
    const tied = el.labels && [...el.labels].map((label) => { if (!label.contains(el)) return label.innerText; const copy = label.cloneNode(true); for (const inner of copy.querySelectorAll("select,textarea,button,script,style")) inner.remove(); return copy.textContent; }).join(" ");
    const own = kind === "text box" || kind === "dropdown" ? "" : squash((el.innerText ?? el.textContent) + " " + slotted(el), 200) || (el.tagName === "INPUT" ? el.value : "");
    const image = el.querySelector?.("img[alt],svg title");
    const said = squash(by || el.getAttribute("aria-label"), 80), seen = squash(own, 40);
    if (said && /\\p{L}{2}/u.test(seen) && !said.toLowerCase().includes(seen.toLowerCase())) return squash(seen + " (" + said + ")", 80);
    return squash(by || el.getAttribute("aria-label") || tied || own || el.placeholder || el.getAttribute("aria-placeholder") || el.title || image?.alt || image?.textContent || el.name || "", 80);
  };
  const SECRET = ${SECRET};
  const secretOf = (el, kind, label) => {
    if (kind === "file picker") return true;
    if (kind !== "text box" && kind !== "dropdown") return false;
    if ((el.type || "").toLowerCase() === "password") return true;
    const auto = (el.getAttribute("autocomplete") || "").toLowerCase();
    if (/\\bcc-|password|one-time-code/.test(auto)) return true;
    const names = [label, el.name, el.id, el.placeholder, el.getAttribute("aria-label")].join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_.\\[\\]]+/g, " ");
    return SECRET.test(names);
  };
  const SEEK = ${SEEK};
  const seeksOf = (el) => is(el, "[type=search],[role=searchbox],[role=search] *,search *") || /^(q|query|s|k)$/i.test(el.name || "") || SEEK.test([labelOf(el, "text box"), el.name, el.id, el.placeholder].join(" ").replace(/[-_.\\[\\]]+/g, " "));
  // What a form is for isn't always said, so it counts as sending unless it only has a box to search with.
  const sendsOf = (el, label) => {
    if (!el.form || !["submit", "image"].includes(el.type) || SEEK.test(label)) return false;
    if (/^dialog$/i.test(el.getAttribute("formmethod") ?? Element.prototype.getAttribute.call(el.form, "method") ?? "")) return false;
    const boxes = [...Element.prototype.querySelectorAll.call(el.form, "input,textarea")].filter((box) => box.type !== "hidden" && kindOf(box) === "text box" && shown(box));
    return !(boxes.length === 1 && seeksOf(boxes[0]));
  };
  const cards = new WeakMap();
  // Buttons with the same name are told apart by what stands around them: the biggest part of the page with only this one of them in it.
  const apart = (all) => {
    const twins = new Map();
    for (const el of all) { const kind = kindOf(el), name = kind + labelOf(el, kind); twins.set(name, [...(twins.get(name) ?? []), el]); }
    for (const same of twins.values()) if (same.length > 1) for (const el of same) {
      let card = null;
      for (let at = el.parentElement; at && !same.some((other) => other !== el && at.contains(other)); at = at.parentElement) card = at;
      if (card) cards.set(el, new WeakRef(card));
    }
  };
  const describe = (el) => { const it = plain(el); it.sign = [location.origin, location.href.split("#")[0], it.kind, it.label, it.to, it.near.replace(/\\d+/g, ""), it.seeks, it.sends].join(" | "); return it; };
  const plain = (el) => {
    const kind = kindOf(el), label = labelOf(el, kind), secret = secretOf(el, kind, label);
    const send = el.form && ((kind === "button" && el.type === "submit") || el.tagName === "INPUT") ? new URL(el.getAttribute("formaction") ?? el.form.getAttribute("action") ?? "", location.href).href : "", href = el.closest("a")?.href, link = String(href?.baseVal === undefined ? href : new URL(href.baseVal, location.href));
    const to = kind === "link" && /^https?:/.test(link) ? link.slice(0, 300) : /^https?:/.test(send) && new URL(send).origin !== location.origin ? send.slice(0, 300) : "";
    const states = [];
    if (el.disabled || el.getAttribute("aria-disabled") === "true") states.push("disabled");
    if (el.checked || el.getAttribute("aria-checked") === "true") states.push("checked");
    if (el.getAttribute("aria-expanded") === "true") states.push("open");
    if (el.getAttribute("aria-selected") === "true") states.push("selected");
    if (el.hasAttribute("download")) states.push("downloads a file");
    const value = secret ? "" : kind === "dropdown" ? squash(el.selectedOptions[0]?.text, 60) : kind === "text box" ? squash(el.value ?? el.innerText, 60) : "";
    let ref = known.get(el);
    if (!ref) { ref = ++next; known.set(el, ref); refs.set(ref, new WeakRef(el)); }
    return { ref, kind, label, to, value, state: states.join(", "), secret, near: squash(cards.get(el)?.deref()?.innerText.replace(label, ""), 60), seeks: kind === "text box" && seeksOf(el), sends: kind === "button" && sendsOf(el, label), sign: "" };
  };
  const find = (ref) => { const el = refs.get(ref)?.deref(); return el && shown(el) ? el : null; };
  const far = (el) => { const box = el.getBoundingClientRect(); return box.bottom < 0 ? -box.bottom : Math.max(0, box.top - innerHeight); };
  const covered = (el) => {
    const parts = (one) => [...one.getClientRects()].find((part) => part.width > 1 && part.height > 1), box = parts(el) ?? [...(el.labels ?? [])].map(parts).find(Boolean) ?? el.getBoundingClientRect();
    const hit = el.getRootNode().elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (!hit || holds(el, hit) || holds(hit, el)) return !hit;
    return !(el.labels && [...el.labels].some((label) => label.contains(hit)));
  };
  const press = (el) => {
    const box = el.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, view: window, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, button: 0 };
    el.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1, detail: 1 }));
    el.focus?.({ preventScroll: true });
    el.dispatchEvent(new PointerEvent("pointerup", { ...at, pointerId: 1, pointerType: "mouse", isPrimary: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...at, detail: 1 }));
    el.click();
    return { done: true };
  };
  const tell = (el) => { for (const name of ["input", "change"]) el.dispatchEvent(new Event(name, { bubbles: true, composed: true })); };
  const pick = (el, text) => {
    const wanted = squash(text, 200).toLowerCase(), options = [...el.options].filter((option) => !option.disabled);
    const near = options.filter((option) => option.text.toLowerCase().includes(wanted));
    const found = options.find((option) => squash(option.text, 200).toLowerCase() === wanted) ?? (near.length === 1 ? near[0] : null);
    if (!found) return { problem: "No single choice matches that. The choices are: " + options.slice(0, 40).map((option) => squash(option.text, 60)).join("; ") };
    el.value = found.value;
    tell(el);
    return { done: true };
  };
  const write = (el, text, replace) => {
    el.focus({ preventScroll: true });
    const plain = el.tagName === "INPUT" || el.tagName === "TEXTAREA", before = plain ? el.value : el.innerText;
    if (plain && replace) el.select();
    else if (plain) { try { el.setSelectionRange(before.length, before.length); } catch {} }
    else { const range = document.createRange(); range.selectNodeContents(el); if (!replace) range.collapse(false); const picked = getSelection(); picked.removeAllRanges(); picked.addRange(range); }
    if (replace && !text) document.execCommand("delete");
    else document.execCommand("insertText", false, text);
    const wanted = replace ? text : before + text, now = () => (plain ? el.value : el.innerText);
    const same = (a, b) => a.replace(/\\s+/g, "") === b.replace(/\\s+/g, "") || !!a.replace(/[^\\p{L}\\p{N}]+/gu, "") && a.replace(/[^\\p{L}\\p{N}]+/gu, "") === b.replace(/[^\\p{L}\\p{N}]+/gu, "");
    if (plain && !same(el.value, wanted)) { el.value = wanted; tell(el); }
    else if (plain) el.dispatchEvent(new Event("change", { bubbles: true }));
    if (!same(now(), wanted)) return { problem: "The box didn't keep all of the text. It now says: " + squash(now(), 200) };
    return { done: true };
  };
  const enter = (el) => {
    el.focus({ preventScroll: true });
    const key = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true };
    const kept = el.dispatchEvent(new KeyboardEvent("keydown", key)) && el.dispatchEvent(new KeyboardEvent("keypress", { ...key, charCode: 13 }));
    if (kept && el.tagName === "INPUT" && el.form) el.form.requestSubmit();
    el.dispatchEvent(new KeyboardEvent("keyup", key));
    return { done: true };
  };
  globalThis.ardiaSidekickHands = {
    look() {
      const all = walk(document, []).filter(shown).filter((el) => !el.parentElement?.closest("a[href],button"));
      const near = all.length > ${MAX_ITEMS} ? new Set(all.map((el) => [far(el), el]).sort((a, b) => a[0] - b[0]).slice(0, ${MAX_ITEMS}).map(([, el]) => el)) : null;
      const kept = near ? all.filter((el) => near.has(el)) : all;
      apart(kept);
      return { url: location.href, title: document.title, items: kept.map(describe), more: all.length - kept.length };
    },
    hide(text) {
      const gather = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) gather(el.shadowRoot);
          if (el.tagName === "IFRAME") { try { if (el.contentDocument) gather(el.contentDocument); } catch {} }
          if (!is(el, "input,textarea,select,[contenteditable],[role=textbox]")) continue;
          const kind = kindOf(el), value = String(el.value ?? el.innerText ?? "");
          if (value && ["text box", "dropdown"].includes(kind) && (el.type === "hidden" ? value.length > 7 : secretOf(el, kind, labelOf(el, kind)))) kept.add(value);
        }
      };
      gather(document);
      let out = text;
      const forms = new Set();
      for (const value of kept) {
        for (const form of [value, squash(value, 1e6)]) for (const cut of [form, form.slice(0, 300), form.slice(0, 100)]) {
          if (cut.length > 2) forms.add(cut).add(JSON.stringify(cut).slice(1, -1));
          else if (cut) forms.add(JSON.stringify(cut));
        }
      }
      for (const form of [...forms].sort((a, b) => b.length - a.length)) out = out.split(form).join("••••");
      return out;
    },
    // A private box in view that can be read with the eyes. Password boxes only show dots.
    open() {
      const inView = (el) => { const box = el.getBoundingClientRect(); return shown(el) && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth; };
      const framed = (el) => [el.title, el.name, el.id, el.src].join(" ");
      const some = (root) => [...root.querySelectorAll("*")].some((el) => (el.shadowRoot && some(el.shadowRoot)) || (el.tagName === "IFRAME" && inView(el) && (el.contentDocument ? some(el.contentDocument) : SECRET.test(framed(el)) || /payment|checkout|stripe|braintree|adyen/i.test(framed(el)))) || (is(el, "input,textarea,[contenteditable],[role=textbox]") && el.type !== "password" && el.type !== "hidden" && String(el.value ?? el.innerText ?? "").trim() && kindOf(el) === "text box" && inView(el) && secretOf(el, "text box", labelOf(el, "text box"))));
      return some(document);
    },
    check(ref) { const el = find(ref); return el ? describe(el) : null; },
    act(ref, sign, deed) {
      const el = find(ref);
      if (!el) return { problem: "changed" };
      const now = describe(el);
      if (now.sign !== sign) return { problem: "changed" };
      if (now.secret && deed.action !== "click") return { problem: "secret" };
      if (now.kind === "file picker") return { problem: "secret" };
      if (/disabled/.test(now.state)) return { problem: "It's disabled right now." };
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      if (deed.action === "click") return covered(el) ? { problem: "Something on the page is covering it." } : press(el);
      if (now.kind === "dropdown" && deed.action === "type") return pick(el, deed.text);
      if (now.kind !== "text box") return { problem: "That isn't a text box." };
      return deed.action === "return" ? enter(el) : write(el, deed.text, deed.replace);
    },
  };
})()`;

export const lookCall = `${HANDS}, ardiaSidekickHands.look()`;
export const privateCall = `${HANDS}, ardiaSidekickHands.open()`;
export const hideCall = (text: string) => `${HANDS}, ardiaSidekickHands.hide(${JSON.stringify(text)})`;
export const checkCall = (ref: number) => `${HANDS}, ardiaSidekickHands.check(${Number(ref)})`;
export const actCall = (control: Control, deed: Deed) => `${HANDS}, ardiaSidekickHands.act(${Number(control.ref)}, ${JSON.stringify(control.sign)}, ${JSON.stringify(deed)})`;

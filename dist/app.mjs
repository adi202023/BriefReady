// The character is decoration. It loads on its own, so a missing or broken
// rig never stops the workspace, its buttons or the demo.
let rigLib = null;
const cloneRig = (name) => rigLib?.cloneRig(name) ?? null;
const setPose = (rig, name) => rigLib?.setPose(rig, name);
import {
  analyze,
  EXAMPLES,
  MAX_INPUT,
  clauses,
  formatQuestions,
  makeDraft,
} from "./engine.mjs";
import {
  proposeReply,
  approveReply,
  mergeDraft,
  linkableDecisions,
} from "./replies.mjs";
import { openDates } from "./src/reconcile.js";
import {
  junk,
  flag,
  watch,
  checkRequest,
  checkBrief,
  checkReply,
  checkQuestion,
  checkAnswer,
  checkOwner,
  checkItem,
  checkDone,
  usable,
} from "./src/field-check.js";

const $ = (id) => document.getElementById(id);
const one = (s) => document.querySelector(s);
const steps = [...document.querySelectorAll(".flow-card")];
const order = ["Unclear", "Confirmed", "Missing"];
const titles = {
  "form-destination": "Form inbox",
  delivery: "Launch date",
  "checkout-payment": "Payment method",
  "checkout-test": "Test order result",
};
const plain = (s) =>
  s
    .replace(/acceptance (?:checks?|criteria)/gi, "completion checks")
    .replace(/test order acceptance/gi, "Test order result")
    .replace(/deliverables?/gi, "items");
const title = (r) => titles[r.key] || plain(r.title);
const initial = () => ({
  step: 1,
  input: "",
  model: null,
  draft: "",
  items: [],
  edits: {},
  answers: [],
  reply: "",
  matched: false,
  skipped: [],
  dirty: false,
  filter: "All",
  all: false,
  source: null,
  shown: {},
  details: [],
  preview: null,
  far: 1,
});
let s = initial(),
  undo = null,
  pending = null,
  demo = null,
  saveTimer,
  copyVersion = 0;
const STORE = "briefready:four-steps:v1";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
function store() {
  if (!demo?.active)
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ s, undo }));
    } catch {
      /* Storage is optional. */
    }
}
function changed() {
  mood();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(store, 90);
}
window.addEventListener("pagehide", store);
function node(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function button(text, fn) {
  const b = node("button", text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function labelInput(label, value, fn, tag = "input") {
  const l = node("label", label),
    e = node(tag);
  if (tag === "input") e.type = "text";
  e.value = value || "";
  e.oninput = () => fn(e.value);
  l.append(e);
  return l;
}
// The small helper beside the step heading mirrors what the user is doing.
const MOODS = { waiting: "neutral", reading: "glass", checking: "board", pointing: "point", "thumbs-up": "thumb" };
let shownMood = "";
function mood() {
  const h = $("helper");
  if (!h || h.hidden) return;
  const m = s.preview?.status?.startsWith("Copied")
    ? "thumbs-up"
    : s.step === 1
      ? "waiting"
      : s.step === 2
        ? s.source ? "pointing" : "reading"
        : "checking";
  const rig = h.querySelector(".rig");
  if (!rig || m === shownMood) return;
  shownMood = m;
  h.dataset.mood = m;
  setPose(rig, MOODS[m]);
}
// The character and one line and one line for lists that have nothing to show.
function empty(text, pose) {
  const d = node("div", undefined, "empty");
  const rig = cloneRig(pose);
  if (rig) d.append(rig);
  d.append(node("p", text));
  return d;
}
// "Copied ✓" on the button that was used, then back to its label.
function morph(kind) {
  const b = $({ brief: "copy-brief", final: "copy-final", email: "copy-email" }[kind] || "copy-questions");
  b.dataset.label ??= b.textContent;
  // Keep the width so a shorter label never reflows the row and moves the page.
  if (!b.classList.contains("is-copied")) b.style.minWidth = b.offsetWidth + "px";
  b.textContent = "Copied ✓";
  b.classList.add("is-copied");
  clearTimeout(b.morph);
  b.morph = setTimeout(() => {
    b.textContent = b.dataset.label;
    b.classList.remove("is-copied");
    b.style.minWidth = "";
  }, 1600);
}
let toastAnim = null;
function notice(text) {
  $("feedback").textContent = text;
  $("announcement").textContent = text;
  if (!text) return;
  // A short visible confirmation near the top of the screen, for everyone.
  const t = $("toast");
  t.textContent = text;
  t.dataset.icon = /^(Copied|Accepted|Review ready|Restored|Answer|Linked|Everything is done)/.test(text)
    ? "✓"
    : /^(Cleared|Item removed|Skipped|Question reopened|Back to|Undone)/.test(text)
      ? "↺"
      : /first|Use one|could not|did not|No clear/i.test(text)
        ? "!"
        : "i";
  toastAnim?.cancel();
  toastAnim = t.animate(
    reduceMotion.matches
      ? [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
      : [
          { opacity: 0, transform: "translate(-50%,8px)" },
          { opacity: 1, transform: "translate(-50%,0)", offset: 0.12 },
          { opacity: 1, offset: 0.8 },
          { opacity: 0, transform: "translate(-50%,0)" },
        ],
    { duration: 1900, fill: "forwards" },
  );
}
// A quick sweep across the review card when fresh results arrive.
function scan(card) {
  if (!card || reduceMotion.matches || !card.animate) return;
  const bar = $("scan"),
    r = card.getBoundingClientRect();
  bar.style.cssText = `width:${r.width}px;height:${r.height}px;transform:translate(${r.left}px,${r.top}px)`;
  bar.firstChild.animate(
    [
      { transform: "translateX(-10%)", opacity: 0 },
      { opacity: 0.9, offset: 0.2 },
      { transform: `translateX(${r.width}px)`, opacity: 0 },
    ],
    { duration: 900, easing: "ease-in-out" },
  );
}
function remember() {
  undo = structuredClone(s);
  $("undo").hidden = false;
}
function edit() {
  s.dirty = true;
  s.preview = null;
  $("copy-output").hidden = true;
  changed();
}
function snapshot() {
  return structuredClone({ s, undo });
}
function restore(saved) {
  copyVersion++;
  s = structuredClone(saved.s);
  undo = structuredClone(saved.undo);
  pending = null;
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  render();
  notice("");
  changed();
}
function go(step, focus = true) {
  // Step 4 opens with the long question editor folded; the rows above already take answers.
  // The answer and wording fields open with step 4: one tap less to reach them.
  if (step === 4 && s.step !== 4) s.shown["question-editor"] = true;
  s.step = step;
  s.far = Math.max(s.far || 1, step);
  s.preview = null;
  copyVersion++;
  render();
  notice("");
  if (focus) {
    const heading = steps[step - 1].querySelector("h2");
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start", behavior: "instant" });
  }
  changed();
}
function confirmAction(message, fn) {
  if (!s.dirty && !s.answers.length) {
    fn();
    return;
  }
  pending = fn;
  $("confirm-title").textContent = "Replace this work?";
  $("confirm-message").textContent = message;
  $("discard-edits").textContent = "Confirm";
  $("confirm-dialog").showModal();
  $("keep-edits").focus();
}
// A request that isn't about a website is flagged once; pressing Review
// again with the same words goes ahead. Unreadable text is always flagged.
let warned = "";
function requestIssue(text) {
  const msg = checkRequest(text);
  if (!msg || (warned === text && !junk(text))) return "";
  warned = text;
  return msg;
}
function review(target = 2) {
  const issue = !s.input.trim()
    ? "Required details missing: paste the client’s message or choose an example."
    : s.input.length > MAX_INPUT
      ? "Incorrect details: use up to 10,000 characters."
      : target >= 4 || s.model?.source === s.input
        ? ""
        : requestIssue(s.input);
  if (issue) {
    $("request-error").textContent = issue;
    $("request").setAttribute("aria-invalid", "true");
    $("request").focus();
    return;
  }
  $("request").removeAttribute("aria-invalid");
  // Same request: nothing to re-run, so go back to the review with every
  // answer, edit and checklist item exactly as the user left it.
  if (s.model?.source === s.input) {
    go(target);
    if (s.dirty || s.answers.length)
      notice("Your answers and edits are kept.");
    return;
  }
  const input = s.input,
    before = s.model;
  if (!before || (!s.dirty && !s.answers.length)) {
    if (before) remember();
    const m = analyze(input);
    s = {
      ...initial(),
      input,
      model: m,
      draft: plain(makeDraft(m)),
      items: structuredClone(m.checklist),
    };
    go(target);
    notice("Review ready.");
    scan(steps[1]);
    return;
  }
  // Changed request with work in progress: re-read it, then carry the
  // user's answers, brief edits and checklist over instead of wiping them.
  remember();
  let model = analyze(input);
  const kept = s.answers.filter((a) => {
    const next = approveReply(model, a.raw, a.key, a.manual);
    if (next === model) return false;
    model = next;
    return true;
  });
  const lost = s.answers.length - kept.length;
  s.answers = kept;
  refreshModel(model, before);
  s.skipped = s.skipped.filter((k) => model.findings.some((f) => f.key === k));
  s.reply = "";
  s.matched = false;
  s.dirty = true;
  go(target);
  notice(
    "Review updated. Your brief edits and " +
      kept.length +
      (kept.length === 1 ? " answer were" : " answers were") +
      " kept" +
      (lost ? "; " + lost + " no longer match the new request" : "") +
      ". Undo is available.",
  );
  scan(steps[1]);
}
function openQs() {
  return (s.model?.questions || [])
    .filter((q) => !s.answers.some((a) => a.key === q.finding))
    .map((q) => ({ ...q, text: s.edits[q.finding] ?? plain(q.text) }));
}
function proposals() {
  return s.matched
    ? proposeReply(s.model, s.reply).filter(
        (m) => !s.answers.some((a) => a.key === m.key),
      )
    : [];
}
function briefText() {
  const rows = s.items
    .filter((i) => i.text.trim())
    .map((i) =>
      [
        `[${i.done ? "x" : " "}] ${i.text}`,
        // Only details that pass their check are copied; junk reads as not set.
        `  Owner: ${usable(checkOwner, i.owner) || "Unassigned"}`,
        `  How to check: ${usable(checkDone, i.acceptance) || "Not added yet"}`,
      ].join("\n"),
    );
  return [
    s.draft.trim(),
    "Checklist",
    rows.join("\n") || "No items agreed yet.",
  ].join("\n\n");
}
function questionText() {
  const qs = openQs();
  for (const m of proposals())
    if (!qs.some((q) => q.finding === m.key))
      qs.push({ finding: m.key, text: m.question });
  const pending = new Map(proposals().map((m) => [m.key, m]));
  const text = formatQuestions(
    qs.map((q) => ({
      text:
        q.text +
        (pending.has(q.finding)
          ? s.skipped.includes(q.finding)
            ? " [Skipped]"
            : " [Waiting for you]"
          : ""),
    })),
  );
  return [
    text,
    ...s.answers.map(
      (a) =>
        `Answered: ${a.question} — ${a.summary} — client said: '${a.quote}'`,
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
}
function refreshModel(after, before) {
  s.draft =
    s.draft === plain(makeDraft(before))
      ? plain(makeDraft(after))
      : mergeDraft(s.draft, before, after);
  const names = new Set(after.checklist.map((i) => i.text));
  s.items = s.items.filter((i) => !i.fromReply || names.has(i.fromReply));
  for (const i of after.checklist)
    if (
      !before.checklist.some((b) => b.text === i.text) &&
      !s.items.some((b) => b.text === i.text)
    )
      s.items.push({ ...i, fromReply: i.text });
  s.model = after;
}
function accept(raw, key, manual) {
  const before = s.model,
    m = proposeReply(before, raw).find((p) => p.key === key);
  const after = approveReply(before, raw, key, manual);
  if (after === before) return;
  remember();
  const row = after.findings.find((r) => r.key === key),
    span = row.evidence[0];
  s.answers.push({
    key,
    raw,
    manual,
    question: s.edits[key] || plain(m?.question || row.question),
    quote: span.text,
    evidence: { text: span.text, start: span.start, end: span.end },
    summary: row.summary,
  });
  refreshModel(after, before);
  edit();
  render();
  notice("Accepted: " + title(row) + ".");
}
function reopen(key) {
  remember();
  const before = s.model;
  let model = analyze(before.source);
  s.answers = s.answers.filter((a) => {
    if (a.key === key) return false;
    const next = approveReply(model, a.raw, a.key, a.manual);
    if (next === model) return false;
    model = next;
    return true;
  });
  refreshModel(model, before);
  edit();
  render();
  notice("Question reopened.");
}
function source(row, n = 0) {
  const span = row.evidence[n];
  if (!span) {
    notice("The client did not give an answer in the request.");
    return;
  }
  s.source = { key: row.key, n };
  const raw =
    span.replyIndex === undefined
      ? s.model.source
      : s.model.replies[span.replyIndex];
  $("source-label").textContent =
    span.replyIndex === undefined ? "Original message" : "Client reply";
  $("source-text").replaceChildren(
    document.createTextNode(raw.slice(0, span.start)),
    node("mark", raw.slice(span.start, span.end)),
    document.createTextNode(raw.slice(span.end)),
  );
  $("source-panel").hidden = false;
  const close = button("Close message", () => {
    s.source = null;
    $("source-panel").hidden = true;
    $("findings").focus();
    changed();
  });
  $("source-actions").replaceChildren(close);
  if (row.evidence.length > 1)
    $("source-actions").prepend(
      button("Next quote", () => source(row, (n + 1) % row.evidence.length)),
    );
  // Scroll the quote box only, so the page itself does not jump.
  const box = $("source-text"),
    mark = one("#source-text mark");
  box.scrollTop = Math.max(0, mark.offsetTop - box.offsetTop - box.clientHeight / 3);
  changed();
}
let chipKey = "";
// The coloured count chips are the filter: one tap shows that group, a second tap shows all.
function setFilter(k) {
  s.filter = s.filter === k && k !== "All" ? "All" : k;
  s.all = false;
  s.source = null;
  findings();
  changed();
}
function chips(rows) {
  const box = $("counts"),
    key = s.model.source + "|" + rows.map((r) => r.state).join();
  const fresh = key !== chipKey;
  chipKey = key;
  const all = $("filter-all");
  all.querySelector("b").textContent = String(rows.length);
  box.replaceChildren(
    ...["Confirmed", "Unclear", "Missing"].map((k) => {
      const n = rows.filter((r) => r.state === k).length,
        chip = node("span", undefined, "chip " + k),
        num = node("b", fresh && !reduceMotion.matches ? "0" : String(n));
      chip.dataset.count = n;
      // An empty group is shown as a count, not offered as a filter.
      if (n) {
        chip.dataset.filter = k;
        chip.setAttribute("role", "radio");
      }
      chip.append(num, " " + k.toLowerCase());
      if (fresh && !reduceMotion.matches) {
        const t0 = performance.now();
        const tick = (t) => {
          const f = Math.min(1, (t - t0) / 700);
          num.textContent = String(Math.round(n * (1 - (1 - f) ** 3)));
          if (f < 1 && num.isConnected) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
      return chip;
    }),
  );
  // One radio group, one tab stop: the checked chip takes focus, arrows move between chips.
  for (const r of filterRadios()) {
    const on = r.dataset.filter === s.filter;
    r.setAttribute("aria-checked", String(on));
    r.tabIndex = on ? 0 : -1;
  }
}
const filterRadios = () => [...$("filters").querySelectorAll('[role="radio"]')];
$("filters").addEventListener("click", (e) => {
  const r = e.target.closest('[role="radio"]');
  if (r) setFilter(r.dataset.filter);
});
$("filters").addEventListener("keydown", (e) => {
  const list = filterRadios(),
    i = list.indexOf(document.activeElement);
  if (i < 0) return;
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step) {
    e.preventDefault();
    const k = list[(i + step + list.length) % list.length].dataset.filter;
    s.filter = k;
    s.all = false;
    s.source = null;
    findings();
    changed();
    filterRadios().find((r) => r.dataset.filter === k)?.focus();
  } else if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    setFilter(list[i].dataset.filter);
    filterRadios().find((r) => r.dataset.filter === s.filter)?.focus();
  }
});
// Every finding confirmed: show the result, not an empty filter.
const settled = (rows) => rows.length > 0 && rows.every((r) => r.state === "Confirmed");
function doneCard(rows) {
  const d = empty(
    "All " + rows.length + " details are confirmed" +
      (s.answers.length ? ", " + s.answers.length + " of them from the client’s answers." : ".") +
      " Your brief is ready.",
    "thumb",
  );
  d.classList.add("is-done");
  const b = button("See the final brief", () => showFinal());
  b.id = "see-final";
  b.className = "main-action";
  d.append(b);
  return d;
}
function showFinal() {
  go(5);
}
function findings() {
  const rows = s.model.findings,
    counts = order
      .map((k) => [k, rows.filter((r) => r.state === k).length])
      .filter((c) => c[1]);
  // A group that has emptied (every answer accepted) is not offered; the list shows everything.
  if (s.filter !== "All" && !counts.some((c) => c[0] === s.filter)) s.filter = "All";
  chips(rows);
  const sorted = order.flatMap((k) =>
    rows.filter((r) => r.state === k && (s.filter === "All" || k === s.filter)),
  );
  const list = $("findings");
  list.replaceChildren();
  list.removeAttribute("aria-activedescendant");
  let active = 0;
  const visible = s.all ? sorted : sorted.slice(0, 5);
  function select(i, open = false) {
    active = i;
    [...list.children].forEach((el, j) =>
      el.setAttribute("aria-selected", String(i === j)),
    );
    if (visible[i]) {
      list.setAttribute("aria-activedescendant", "finding-" + i);
      if (open) source(visible[i]);
    }
  }
  visible.forEach((r, i) => {
    const el = node("div");
    el.id = "finding-" + i;
    el.dataset.key = r.key;
    el.setAttribute("role", "option");
    el.onclick = () => select(i, true);
    el.append(
      node("span", r.state, "status " + r.state),
      node("strong", title(r)),
      node("p", r.evidence[0]?.text || "No answer in the original message."),
      ...(r.approved ? [node("small", "Answered by the client", "from-reply")] : []),
    );
    list.append(el);
  });
  $("findings-empty").replaceChildren(...(settled(rows) ? [doneCard(rows)] : visible.length ? [] : [empty("Nothing to review yet.", "glass")]));
  select(0);
  list.onkeydown = (e) => {
    if (!visible.length) return;
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      if (e.key.startsWith("Arrow"))
        select(
          (active + visible.length + (e.key === "ArrowDown" ? 1 : -1)) %
            visible.length,
        );
      else select(active, true);
    }
  };
  $("show-findings").hidden = sorted.length <= 5;
  $("show-findings").textContent = s.all
    ? "Show fewer"
    : "Show all " + sorted.length;
  $("source-panel").hidden = !s.source;
  if (s.source) {
    const row = rows.find((r) => r.key === s.source.key);
    if (row) source(row, s.source.n);
  }
}
function checklist() {
  $("item-count").textContent = "· " + s.items.length + " items";
  $("checklist-empty").replaceChildren(...(s.items.length ? [] : [empty("No checklist items yet. Add one below.", "board")]));
  $("checklist").replaceChildren(
    ...s.items.map((i, n) => {
      const row = node("div", undefined, "check-item");
      row.dataset.item = i.text;
      const top = node("div", undefined, "check-top"),
        box = node("label", undefined, "tick-box"),
        check = node("input");
      box.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-9"/></svg>';
      box.prepend(check);
      check.type = "checkbox";
      check.checked = i.done;
      check.setAttribute("aria-label", "Check item " + (n + 1));
      check.onchange = () => {
        i.done = check.checked;
        edit();
      };
      const name = node("input");
      name.type = "text";
      name.value = i.text;
      name.setAttribute("aria-label", "Item " + (n + 1));
      name.oninput = () => {
        i.text = name.value;
        row.dataset.item = i.text;
        edit();
      };
      const remove = button("×", () => {
        remember();
        s.items.splice(n, 1);
        s.details = [];
        checklist();
        edit();
        const rows = $("checklist").children;
        (rows[Math.min(n, rows.length - 1)]?.querySelector(".check-top button") || $("add-item")).focus();
        notice("Item removed.");
      });
      remove.setAttribute("aria-label", "Remove item " + (n + 1));
      top.append(box, name, remove);
      const nameCheck = watch(name, checkItem, top);
      if (i.text && checkItem(i.text)) nameCheck();
      const d = node("details");
      d.open = s.details.includes(n);
      d.ontoggle = () => {
        if (!d.isConnected) return;
        s.details = s.details.filter((x) => x !== n);
        if (d.open) s.details.push(n);
        changed();
      };
      const sum = node("summary", "Add details "),
        chip = node("span", undefined, "chip");
      const ready = () => {
        // Ready only when both details pass their checks, not merely when typed in.
        const ok = !!(usable(checkOwner, i.owner) && usable(checkDone, i.acceptance)),
          wrong = !!(i.owner?.trim() && checkOwner(i.owner)) || !!(i.acceptance?.trim() && checkDone(i.acceptance));
        chip.textContent = ok ? "Ready" : wrong ? "Fix details" : "Needs details";
        chip.className = "chip " + (ok ? "Confirmed" : "Missing");
      };
      ready();
      sum.append(chip);
      const owner = labelInput("Who’s responsible?", i.owner, (v) => {
          i.owner = v;
          ready();
          edit();
        }),
        done = labelInput("How will we know it’s done?", i.acceptance, (v) => {
          i.acceptance = v;
          ready();
          edit();
        });
      d.append(sum, owner, done);
      for (const [l, c] of [[owner, checkOwner], [done, checkDone]]) {
        const run = watch(l.lastChild, c, l);
        if (c(l.lastChild.value)) run();
      }
      row.append(top, d);
      return row;
    }),
  );
}
function questions() {
  const qs = openQs(),
    list = $("question-list");
  list.replaceChildren();
  for (const [key, name] of [
    ["quote", "Before you quote"],
    ["kickoff", "Before kickoff"],
    ["booking", "Added because you included bookings"],
    ["checkout", "Added because you included checkout"],
  ]) {
    const group = qs.filter(
      (q) => (q.finding.match(/^(booking|checkout)-/)?.[1] || q.phase) === key,
    );
    if (!group.length) continue;
    const section = node("div", undefined, "question-group"),
      ol = node("ol");
    for (const q of group) {
      const li = node("li", q.text);
      li.dataset.key = q.finding;
      ol.append(li);
    }
    section.dataset.group = key;
    section.append(node("h3", name), ol);
    list.append(section);
  }
  if (!qs.length)
    list.append(empty("No open questions from the original request.", "thumb"));
  $("question-editor").hidden = !qs.length;
  $("question-fields").replaceChildren(
    ...qs.map((q) => {
      const wrap = node("div");
      wrap.dataset.key = q.finding;
      const f = labelInput("Question", q.text, (v) => {
          s.edits[q.finding] = v;
          const li = [...list.querySelectorAll("li")].find(
            (el) => el.dataset.key === q.finding,
          );
          if (li) li.textContent = v;
          edit();
        });
      const check = watch(f.lastChild, checkQuestion, f);
      if (s.edits[q.finding] !== undefined) check();
      wrap.append(f);
      if (linkableDecisions(s.model).some((r) => r.key === q.finding)) {
        const field = labelInput(
          "Client’s answer",
          s.edits["answer:" + q.finding],
          (v) => {
            s.edits["answer:" + q.finding] = v;
            edit();
          },
        );
        const save = () => {
          if (answerQuestion(q.finding, field.lastChild.value, field.lastChild, mark)) {
            delete s.edits["answer:" + q.finding];
            changed();
          }
        };
        field.lastChild.onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          }
        };
        const mark = button("Mark answered", save);
        clearOnEdit(field.lastChild);
        wrap.append(field, mark);
      }
      return wrap;
    }),
  );
  $("answered").replaceChildren();
  if (s.answers.length) {
    const d = node("details");
    d.append(node("summary", "Answered · " + s.answers.length));
    for (const a of s.answers) {
      const row = node("article");
      row.append(
        node("strong", "✓ " + a.question),
        node("blockquote", a.quote),
        button("Reopen", () => reopen(a.key)),
      );
      d.append(row);
    }
    $("answered").append(d);
  }
  $("q-count").textContent =
    qs.length + " open · " + s.answers.length + " answered";
  replyView();
  $("copy-questions").disabled = !questionText().trim();
  $("copy-questions").title = $("copy-questions").disabled
    ? "There are no questions or answers to copy."
    : "";
}
function quote(span) {
  const q = node("blockquote", span.text);
  q.dataset.start = span.start;
  q.dataset.end = span.end;
  return q;
}
function replyView() {
  const open = openQs(),
    valid = s.reply.trim() && s.reply.length <= MAX_INPUT && open.length;
  $("match-reply").disabled = !valid;
  $("reply-feedback").textContent = !s.model
    ? "Review a request first"
    : !s.reply.trim()
      ? "Paste the client's reply"
      : s.reply.length > MAX_INPUT
        ? "Use up to 10,000 characters."
        : !open.length
          ? "All questions are answered."
          : "";
  const box = $("reply-proposals"),
    still = $("still-open");
  still.hidden = false;
  box.replaceChildren();
  still.replaceChildren();
  $("manual-link").hidden = true;
  if (!s.matched) return;
  const matches = proposals(),
    accepted = s.answers.filter((a) => a.raw === s.reply);
  if (!matches.length && !accepted.length)
    $("reply-feedback").textContent =
      "No clear matches. The open questions are listed below.";
  for (const m of matches) {
    const row = node("article", undefined, "change-row");
    row.dataset.key = m.key;
    row.append(
      node("strong", plain(m.question)),
      quote(m.span),
      node("p", "Proposed update: " + plain(m.title) + " — " + m.summary),
    );
    const actions = node("div", undefined, "actions");
    actions.append(
      button("Accept", () => accept(s.reply, m.key)),
      button(s.skipped.includes(m.key) ? "Unskip" : "Skip", () => {
        remember();
        s.skipped = s.skipped.includes(m.key)
          ? s.skipped.filter((k) => k !== m.key)
          : [...s.skipped, m.key];
        edit();
        replyView();
        notice(s.skipped.includes(m.key) ? "Skipped. Undo puts it back." : "Back to waiting.");
        one(`#reply-proposals [data-key="${m.key}"] button:nth-child(2)`)?.focus();
      }),
    );
    row.append(
      actions,
      node("span", s.skipped.includes(m.key) ? "Skipped" : "Waiting for you"),
    );
    box.append(row);
  }
  for (const a of accepted) {
    const row = node("article", undefined, "change-row");
    row.dataset.key = a.key;
    row.append(
      node("strong", a.question),
      node("blockquote", a.quote),
      node("p", "✓ Accepted"),
    );
    box.append(row);
  }
  const remaining = open.filter(
    (q) =>
      !matches.some((m) => m.key === q.finding) ||
      s.skipped.includes(q.finding),
  );
  if (remaining.length) {
    still.append(node("h3", "Still open"));
    for (const q of remaining) {
      const r = s.model.findings.find((r) => r.key === q.finding);
      const el = node(
        "p",
        title(r) +
          " — " +
          (s.skipped.includes(q.finding)
            ? "suggestion skipped."
            : "no definite answer."),
      );
      el.dataset.key = q.finding;
      if (q.finding === "delivery") {
        const vague = openDates(s.reply)[0];
        if (vague) {
          const pending = node("article", undefined, "change-row");
          pending.dataset.key = q.finding;
          pending.append(
            node("strong", "Launch date"),
            quote(vague),
            node("p", "Still open — please confirm a specific date."),
          );
          box.append(pending);
        }
      }
      still.append(el);
    }
    if (still.children.length === 1) still.hidden = true;
    else still.hidden = false;
  }
  const candidates = linkableDecisions(s.model);
  if (candidates.length) {
    $("manual-link").hidden = false;
    $("manual-question").replaceChildren(
      new Option("Choose a question", ""),
      ...candidates.map((r) => new Option(title(r), r.key)),
    );
    $("manual-clause").replaceChildren(
      new Option("Choose the exact words", ""),
      ...clauses(s.reply).map((c, n) => new Option(c.text, n)),
    );
    manualReady();
  }
}
function manualReady() {
  const hasQ = !!$("manual-question").value,
    hasWords = $("manual-clause").value !== "";
  $("manual-hint").textContent = hasQ && hasWords
    ? "Ready to accept this link."
    : hasQ
      ? "Now choose the client’s exact words."
      : hasWords
        ? "Now choose the question these words answer."
        : "";
  $("approve-link").disabled = !hasQ || !hasWords;
  $("approve-link").title = $("approve-link").disabled
    ? "Choose a question and its exact words first."
    : "";
}
// "Ready to quote": the quote-changing details, read from the same findings
// and answers as the rest of the workspace. Nothing here is stored twice.
const QUOTE_ITEMS = [
  ["inbox", "Form inbox", ["form-destination"], 4],
  ["date", "Launch date", ["delivery"], 22],
  ["copy", "Page copy owner", ["copy-owner"], 31],
  ["payment", "Payment choice", ["checkout-payment", "payments"], 14],
  ["booking", "Booking rules", ["booking-availability", "booking-confirmation"], 12],
  ["signoff", "Who signs off", ["approval"], 42],
];
function quoteItems() {
  if (!s.model) return [];
  const linkable = new Set(linkableDecisions(s.model).map((r) => r.key));
  return QUOTE_ITEMS.map(([id, label, keys, rank]) => {
    const rows = s.model.findings.filter((r) => keys.includes(r.key) && !r.excluded);
    if (!rows.length) return null;
    const open = rows.filter((r) => r.state !== "Confirmed");
    const state = !open.length ? "Done" : open.some((r) => r.state === "Missing") ? "Missing" : "Needs answer";
    const target = open.find((r) => linkable.has(r.key)) || open[0] || rows[0];
    const needed = Math.min(...rows.map((r) => r.rank ?? rank)) < 40;
    return { id, label, state, key: target.key, linkable: linkable.has(target.key), needed, row: target };
  }).filter(Boolean);
}
// Each answer is checked against what its question asks for. A mismatch is
// shown under the field; pressing Save again keeps the answer as typed.
let tried = "";
function clearOnEdit(input) {
  input.addEventListener("input", () => {
    if (input.getAttribute("aria-invalid") === "true") flag(input, "");
  });
}
function answerQuestion(key, raw, input, anchor) {
  const spans = clauses(raw);
  let issue = checkAnswer(key, raw);
  if (issue.includes("Save again") && tried === key + "\n" + raw) issue = "";
  if (!issue && (spans.length !== 1 || raw.length > MAX_INPUT))
    issue = raw.length > MAX_INPUT
      ? "Incorrect details: use one answer of up to 10,000 characters, or paste the full reply below."
      : "Incorrect details: this holds more than one answer. Type one answer here, or paste the full reply below.";
  if (issue) {
    tried = key + "\n" + raw;
    if (input) {
      flag(input, issue, anchor);
      input.focus({ preventScroll: true });
    } else notice(issue);
    return false;
  }
  tried = "";
  if (input) flag(input, "");
  accept(raw, key, spans[0]);
  return true;
}
function jumpTo(item) {
  if (item.state === "Done") {
    go(2, false);
    const row = s.model.findings.find((r) => r.key === item.key);
    if (row) source(row, 0);
    $("source-panel").scrollIntoView({ block: "nearest", behavior: "instant" });
    $("source-text").focus?.();
    return;
  }
  if (s.step !== 4) go(4, false);
  s.shown["question-editor"] = true;
  s.shown["ready-4"] = true;
  render();
  changed();
  const field = one(`#question-fields [data-key="${item.key}"] input`);
  const target = field?.closest("[data-key]")?.querySelectorAll("input")[1] || field;
  target?.scrollIntoView({ block: "center", behavior: "instant" });
  target?.focus({ preventScroll: true });
}
function readiness() {
  const items = quoteItems(),
    done = items.filter((i) => i.state === "Done").length,
    box = $("ready-" + s.step);
  for (const n of [3, 4]) {
    const note = $("note-" + n),
      open = items.length - done;
    note.hidden = !open;
    // A plain status line: answers are typed under Ready to quote in step 4.
    if (open)
      note.replaceChildren(
        node("span", open + (open === 1 ? " detail" : " details") + " still open. You can still copy" + (n === 3 ? ", and answer them in step 4." : ". Answer them under Ready to quote above.")),
      );
  }
  if (!box) return;
  box.hidden = !items.length;
  if (!items.length) return;
  // Step 4 folds the answers away behind one summary, so the step keeps five controls or fewer.
  const folded = s.step === 4,
    head = node(folded ? "summary" : "div", undefined, "ready-head"),
    h = node(folded ? "strong" : "h3", "Ready to quote"),
    bar = node("span", undefined, "ready-bar"),
    fill = node("i");
  h.id = `ready-${s.step}-title`;
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", "Details ready");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(items.length));
  bar.setAttribute("aria-valuenow", String(done));
  fill.style.width = (100 * done) / items.length + "%";
  bar.append(fill);
  head.append(h, node("span", `${done} of ${items.length} ready`, "ready-count"), bar);
  const list = node("ul");
  for (const item of items) {
    const li = node("li");
    li.dataset.id = item.id;
    li.dataset.state = item.state;
    li.dataset.key = item.key;
    const top = node("div", undefined, "ready-top");
    top.append(
      node("strong", item.label),
      node("span", item.needed ? "Needed to quote" : "Nice to have", "tag"),
      node("span", item.state, "chip " + (item.state === "Done" ? "Confirmed" : item.state === "Missing" ? "Missing" : "Unclear")),
    );
    const jump = button(item.state === "Done" ? "See the quote" : "Jump to it", () => jumpTo(item));
    jump.className = "link-button";
    jump.setAttribute("aria-label", (item.state === "Done" ? "See the quote for " : "Jump to it: ") + item.label.toLowerCase());
    li.append(top);
    // Step 3 shows status only (five controls or fewer); step 4 is where answers are typed.
    if (s.step === 3) {
      list.append(li);
      continue;
    }
    top.append(jump);
    if (item.state === "Done") li.append(node("p", item.row.evidence[0]?.text || item.row.summary, "ready-quote"));
    else if (item.linkable) {
      const row = node("div", undefined, "ready-answer"),
        field = labelInput("Type the answer", s.edits["answer:" + item.key], (v) => {
          s.edits["answer:" + item.key] = v;
          changed();
        });
      const input = field.lastChild;
      field.firstChild.replaceWith(node("span", "Type the answer: " + item.label.toLowerCase(), "sr-only"));
      input.placeholder = "Type the answer";
      const save = () => {
        if (answerQuestion(item.key, input.value, input, row)) {
          delete s.edits["answer:" + item.key];
          changed();
          (one(`#ready-${s.step} li:not([data-state="Done"]) input`) || one(`#ready-${s.step} h3`))?.focus({ preventScroll: true });
        }
      };
      input.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          save();
        }
      };
      const b = button("Save", save);
      clearOnEdit(input);
      b.setAttribute("aria-label", "Save answer: " + item.label.toLowerCase());
      row.append(field, b);
      li.append(row);
    }
    list.append(li);
  }
  if (!folded) return box.replaceChildren(head, list);
  const fold = node("details", undefined, "ready-fold");
  fold.open = !!s.shown["ready-4"];
  fold.ontoggle = () => {
    s.shown["ready-4"] = fold.open;
    store();
  };
  head.append(node("span", fold.open ? "Hide answers" : "Type answers", "ready-toggle"));
  // Editing the wording sits with the answers, so step 4 keeps five controls.
  fold.append(head, list, $("question-editor"));
  box.replaceChildren(fold);
}
const STEP_NAMES = ["Paste", "Review", "Brief", "Questions & reply", "Summary"];
// After visiting later steps, one tap returns there: no repeated Back taps.
function resume() {
  const far = s.model ? Math.min(s.far || s.step, 5) : 1;
  const b = $("resume");
  b.hidden = far <= s.step;
  b.textContent = "Continue to step " + far + ": " + STEP_NAMES[far - 1];
  b.dataset.goto = far;
}
// Step 5 holds the whole result in one place: the request, every answer,
// the brief and the checklist, each editable here, so nobody has to go back.
function finalView() {
  const qs = openQs(),
    rows = s.model.findings,
    open = rows.filter((f) => f.state !== "Confirmed").length,
    items = s.items.filter((i) => i.text.trim()),
    done = items.filter((i) => i.done).length,
    ready = !qs.length && !open;
  // "Review everything" was pressed on exactly this result: say it is all done.
  const reviewed = ready && s.shown.reviewed === reviewSig();
  $("final-summary").textContent = reviewed
    ? "Final review · all done"
    : ready
      ? "Final review · ready to send"
      : "Final review · " + qs.length + (qs.length === 1 ? " question" : " questions") + " still open";
  $("final").classList.toggle("is-ready", ready);
  $("final").classList.toggle("is-reviewed", reviewed);
  doneView(reviewed, rows.length, done, items.length);
  $("final-status").hidden = reviewed;
  sendoff(qs, rows, items, done, reviewed);
  $("final-status").textContent = ready
    ? "Everything is confirmed: " + rows.length + " details, " + s.answers.length + " answered by the client, " + done + " of " + items.length + " checklist items done."
    : qs.length + " still open. You can copy now and add the answers when they arrive.";
  if (document.activeElement !== $("final-request-text")) $("final-request-text").value = s.input;
  const answers = s.answers.map((a) => {
    const li = node("li", undefined, "is-answered");
    const same = a.summary.replace(/[.\s]+$/, "") === a.quote.replace(/[.\s]+$/, "");
    li.append(node("strong", plain(a.question)), ...(same ? [] : [node("span", a.summary)]), node("q", a.quote));
    return li;
  });
  for (const q of qs) {
    const li = node("li", undefined, "is-open");
    // Says what is missing and where to fill it, not just a status word.
    li.append(node("strong", q.text), node("span", "No answer yet: add it in step 4"));
    answers.push(li);
  }
  $("final-answers").replaceChildren(...(answers.length ? answers : [node("li", "Nothing needed an answer.")]));
  if (document.activeElement !== $("final-draft")) $("final-draft").value = s.draft;
  $("final-checklist").replaceChildren(
    ...(items.length
      ? items.map((i) => {
          const li = node("li"),
            label = node("label", undefined, "tick-box"),
            box = node("input");
          label.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-9"/></svg>';
          box.type = "checkbox";
          box.setAttribute("aria-label", "Done: " + i.text);
          box.checked = i.done;
          box.onchange = () => {
            i.done = box.checked;
            edit();
            checklist();
            finalView();
          };
          label.prepend(box);
          const row = node("div", undefined, "final-item");
          row.append(label, node("span", i.text, i.done ? "is-done" : ""));
          li.append(row, node("small", "Owner: " + (usable(checkOwner, i.owner) || "Unassigned") + " · Check: " + (usable(checkDone, i.acceptance) || "Not added yet")));
          return li;
        })
      : [node("li", "No items agreed yet.")]),
  );
  // Nothing left to ask: copying questions has no use, so it goes.
  $("copy-questions").hidden = ready;
  $("see-summary").classList.toggle("main-action", ready);
  $("final-review").classList.toggle("main-action", !reviewed);
  $("copy-final").classList.toggle("main-action", reviewed);
}
// Step 5 at a glance: the real counts, then what is left before quoting.
function sendoff(qs, rows, items, done, reviewed) {
  const confirmed = rows.filter((f) => f.state === "Confirmed").length,
    stat = (label, value, of, state) => {
      const d = node("div", undefined, state);
      const dd = node("dd", String(value));
      if (of !== undefined) dd.append(" ", node("small", "of " + of));
      d.append(node("dt", label), dd);
      return d;
    };
  $("sum-stats").replaceChildren(
    stat("Details confirmed", confirmed, rows.length, confirmed === rows.length ? "is-done" : "is-open"),
    stat("Client answers", s.answers.length, undefined, s.answers.length ? "is-done" : ""),
    // Progress, not a bare "0 open": how many questions have their answer.
    stat("Questions answered", s.answers.length, s.answers.length + qs.length, qs.length ? "is-open" : "is-done"),
    stat("Checklist done", done, items.length, items.length && done === items.length ? "is-done" : ""),
  );
  quoteReadiness(rows);
  const open = rows.length - confirmed,
    step = (ok, yes, no) => node("li", ok ? yes : no, ok ? "is-done" : "");
  $("sum-next").replaceChildren(
    step(!qs.length, "Every question has an answer.", "Ask the client " + qs.length + (qs.length === 1 ? " open question" : " open questions") + ": copy them in step 4."),
    step(!open, "Every detail is confirmed.", open + (open === 1 ? " detail still needs" : " details still need") + " the client’s words."),
    step(items.length > 0 && done === items.length, "Every checklist item is ticked off.", items.length ? (items.length - done) + " of " + items.length + " checklist items still to tick off below." : "No checklist items yet: add them in step 3."),
    step(reviewed, "Signed off with Review everything.", "Press Review everything to sign the result off."),
  );
}
// What each open detail risks if you quote now, and how to head it off.
const RISKS = {
  pages: ["Scope creep: extra pages appear after the price is set.", "Agree the page list before quoting."],
  "form-destination": ["Rework: the form is built for the wrong inbox or tool.", "Confirm where form messages go."],
  "copy-owner": ["Delay: the build waits on text nobody owns.", "Name who writes the copy, and by when."],
  approval: ["Endless revisions: no one can say the job is done.", "Agree who signs off and how."],
  "booking-availability": ["Rebuild: fixed slots and live calendars are different builds.", "Get the booking days, hours or calendar."],
  "booking-confirmation": ["Unplanned work: email or SMS confirmations add setup and testing.", "Agree how bookings are confirmed."],
  payments: ["Budget hit: payments add integration, fees and testing.", "Confirm whether payments are in this release."],
  checkout: ["Budget hit: checkout adds integration and testing.", "Confirm the checkout scope."],
  "checkout-payment": ["Rework: switching payment providers late.", "Pick the payment provider before quoting."],
  "checkout-test": ["Launch risk: no agreed test order before go-live.", "Agree a test purchase as the done-check."],
  delivery: ["Missed deadline: the date may be a wish, not a deadline.", "Ask if the date is firm."],
  design: ["Revision loops: style words mean different things to each person.", "Ask for a reference site."],
};
function quoteReadiness(rows) {
  const score = rows.length ? Math.round((rows.reduce((n, f) => n + (f.state === "Confirmed" ? 1 : f.state === "Unclear" ? 0.4 : 0), 0) / rows.length) * 100) : 0,
    band = score >= 85 ? ["Ready to quote", "is-done"] : score >= 55 ? ["Almost ready", "is-mid"] : ["Not ready to quote", "is-open"],
    el = $("sum-ready");
  el.className = "sum-ready " + band[1];
  const bar = node("span", undefined, "sum-ready-bar"), fill = node("span");
  fill.style.width = score + "%"; bar.append(fill);
  el.replaceChildren(node("strong", score + "%"), node("span", "Brief readiness · " + band[0], "sum-ready-label"), bar);
  const risks = rows.filter((f) => f.state !== "Confirmed").map((f) => {
    const [risk, fix] = RISKS[f.key] || [plain(f.title) + " is still " + f.state.toLowerCase() + ", so the estimate may change.", "Get the client’s words on it."];
    const li = node("li", undefined, f.state === "Missing" ? "is-missing" : "is-unclear");
    li.append(node("strong", risk), node("span", "Fix: " + fix));
    return li;
  });
  $("sum-risks").replaceChildren(...(risks.length ? risks : [node("li", "No open risks: every detail is confirmed.", "is-done")]));
}
// A ready-to-send email for the client: the agreed scope, their answers, and
// either the questions still open or a request to confirm.
function emailText() {
  const qs = openQs(),
    items = s.items.filter((i) => i.text.trim());
  return [
    "Subject: " + (qs.length ? "A few questions before we quote" : "Scope confirmation before we quote"),
    "Hi,",
    "Thanks for the details. Here is the scope as we understand it:",
    items.map((i) => "- " + i.text).join("\n") || "- " + (s.draft.trim().split("\n")[0] || "Scope to be agreed."),
    ...(s.answers.length ? ["What you have told us:", s.answers.map((a) => `- ${plain(a.question)} ${a.summary}`).join("\n")] : []),
    qs.length
      ? "Could you answer these so we can send the quote?\n" + qs.map((q, i) => `${i + 1}. ${q.text}`).join("\n")
      : "If this matches what you expect, reply to confirm and we will send the quote.",
    "Thanks,",
  ].join("\n\n");
}
// What "Review everything" signs off: the request, the brief and the answers.
const reviewSig = () => [s.model?.source, s.draft, s.answers.map((a) => a.key).join(",")].join("\u0000");
function doneView(on, details, done, total) {
  const box = $("final-done");
  box.hidden = !on;
  if (!on) return box.replaceChildren();
  if (box.dataset.sig === reviewSig() + done) return;
  box.dataset.sig = reviewSig() + done;
  const rig = cloneRig("thumb");
  const text = node("div", undefined, "done-text");
  text.append(
    node("span", "All done · reviewed", "done-stamp"),
    node("blockquote", "Everything is done and reviewed. Every detail is confirmed, every question has its answer, and the brief is ready to send."),
    node(
      "p",
      details + " details confirmed · " + s.answers.length + (s.answers.length === 1 ? " answer" : " answers") + " from the client · " + done + " of " + total + " checklist items done",
      "done-facts",
    ),
  );
  box.replaceChildren(...(rig ? [rig] : []), text);
}
function finalText() {
  const qs = openQs();
  return [
    briefText(),
    "Client answers",
    s.answers.map((a) => `- ${plain(a.question)} ${a.summary} (client said: '${a.quote}')`).join("\n") || "- None yet.",
    ...(qs.length ? ["Still open", qs.map((q) => "- " + q.text).join("\n")] : []),
  ].join("\n\n");
}
function render() {
  const hadFocus = document.activeElement && document.activeElement !== document.body && $("workspace").contains(document.activeElement);
  steps.forEach((el, i) => (el.hidden = s.step !== i + 1));
  $("steps").style.setProperty("--p", s.step / steps.length);
  const stale = !s.model;
  [...$("steps").querySelectorAll("button")].forEach((b, i) => {
    if (i + 1 === s.step) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
    b.disabled = i > 0 && stale;
    b.title = b.disabled ? "Review a request first" : "";
  });
  $("request").value = s.input;
  count();
  $("request-error").textContent = "";
  $("request").removeAttribute("aria-invalid");
  $("draft").value = s.draft;
  for (const id of ["draft", "final-draft", "client-reply"])
    if ($(id).getAttribute("aria-invalid") === "true")
      flag($(id), (id === "client-reply" ? checkReply : checkBrief)(id === "client-reply" ? s.reply : s.draft));
  $("client-reply").value = s.reply;
  for (const id of [
    "list-editor",
    "question-editor",
    "reply-panel",
    "examples",
  ])
    $(id).open = !!s.shown[id];
  if (s.model) {
    if (s.step === 2) findings();
    if (s.step === 3) checklist();
    if (s.step === 4) questions();
  }
  resume();
  if (s.step >= 4 && s.model) finalView();
  readiness();
  // Re-rendering replaced the focused control: put focus back on this step.
  if (hadFocus && !$("workspace").contains(document.activeElement))
    steps[s.step - 1].querySelector("h2").focus({ preventScroll: true });
  $("undo").hidden = !undo;
  $("copy-output").hidden = !s.preview;
  if (s.preview) {
    $("copy-status").textContent = s.preview.status;
    $("copied-text").textContent = s.preview.text;
  }
}
async function copy(kind) {
  const text = kind === "brief" ? briefText() : kind === "final" ? finalText() : kind === "email" ? emailText() : questionText(),
    version = ++copyVersion;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    if (version !== copyVersion) return;
    if (demo?.active) {
      showPreview(kind, text, "Copied to the preview below");
      return;
    }
    const f = $("clipboard-text");
    f.value = text;
    $("clipboard-dialog").showModal();
    f.select();
    try {
      ok = document.execCommand("copy");
    } catch {}
    if (ok) $("clipboard-dialog").close();
  }
  if (version !== copyVersion) return;
  showPreview(kind, text, ok ? "Copied" : "Select and copy the text manually");
}
function showPreview(kind, text, status) {
  s.preview = { kind, text, status };
  $("copy-output").hidden = false;
  $("copy-status").textContent = status;
  $("copied-text").textContent = text;
  notice(status);
  if (status.startsWith("Copied")) morph(kind);
  changed();
}
$("clipboard-text").addEventListener("copy", (event) => {
  const field = event.currentTarget,
    preview = s.preview;
  if (
    !event.isTrusted ||
    !preview ||
    preview.text !== field.value ||
    field.selectionStart !== 0 ||
    field.selectionEnd !== field.value.length
  )
    return;
  setTimeout(() => {
    if (s.preview !== preview || event.defaultPrevented) return;
    preview.status = "Copied";
    $("copy-status").textContent = preview.status;
    $("clipboard-dialog").close();
    notice("Copied");
    changed();
  }, 0);
});
function count() {
  $("request-count").textContent =
    s.input.length.toLocaleString("en") + " / 10,000 characters";
}
$("request").oninput = () => {
  s.input = $("request").value;
  count();
  $("request-error").textContent = "";
  $("request").removeAttribute("aria-invalid");
  changed();
};
$("request").onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") review();
};
$("review-btn").onclick = () => review();
$("reset-btn").onclick = () =>
  confirmAction("Clear this request and its answers?", () => {
    remember();
    s = initial();
    go(1);
    notice("Cleared.");
  });
for (const ex of [0, 1, 3, 2].map((i) => EXAMPLES[i]))
  $("example-buttons").append(
    button(ex.label, () => {
      s.input = ex.text;
      $("request").value = ex.text;
      $("examples").open = false;
      $("request").focus();
      changed();
    }),
  );
$("steps").onclick = (e) => {
  const b = e.target.closest("[data-goto]");
  if (b && !b.disabled) go(Number(b.dataset.goto));
};
$("resume").onclick = () => go(Number($("resume").dataset.goto));
$("next-brief").onclick = () => go(3);
$("next-questions").onclick = () => go(4);
document
  .querySelectorAll("[data-back]")
  .forEach((b) => (b.onclick = () => go(s.step - 1)));
$("show-findings").onclick = () => {
  s.all = !s.all;
  findings();
  changed();
};
$("draft").oninput = () => {
  s.draft = $("draft").value;
  edit();
};
$("add-item").onclick = () => {
  s.items.push({ text: "", done: false });
  edit();
  checklist();
  $("checklist").lastElementChild.querySelector("input[type=text]").focus();
};
$("client-reply").oninput = () => {
  s.reply = $("client-reply").value;
  s.matched = false;
  s.skipped = [];
  if ($("client-reply").getAttribute("aria-invalid") === "true") flag($("client-reply"), checkReply(s.reply));
  edit();
  replyView();
};
$("match-reply").onclick = () => {
  if (!flag($("client-reply"), checkReply(s.reply))) return $("client-reply").focus();
  s.matched = true;
  replyView();
  changed();
};
$("manual-question").onchange = $("manual-clause").onchange = manualReady;
$("approve-link").onclick = () =>
  accept(
    s.reply,
    $("manual-question").value,
    clauses(s.reply)[Number($("manual-clause").value)],
  );
$("copy-brief").onclick = () => copy("brief");
$("preview-handoff").onclick = () => {
  copyVersion++;
  showPreview("handoff", briefText(), "Handoff preview");
  $("copy-output").scrollIntoView({ block: "nearest", behavior: "instant" });
};
$("copy-questions").onclick = () => copy("questions");
$("copy-final").onclick = () => copy("final");
$("copy-email").onclick = () => copy("email");
$("see-summary").onclick = () => go(5);
// The final brief as a Markdown file, for a folder or a ticket.
$("download-final").onclick = () => {
  const name = "briefready-final-brief.md",
    url = URL.createObjectURL(new Blob([finalText() + "\n"], { type: "text/markdown" })),
    a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notice("Downloaded " + name);
};
// The same final brief as a designed PDF, built in the browser (src/pdf.js).
function pdfData() {
  const qs = openQs(),
    rows = s.model?.findings || [],
    items = s.items.filter((i) => i.text.trim()),
    done = items.filter((i) => i.done).length,
    confirmed = rows.filter((f) => f.state === "Confirmed").length,
    ready = !qs.length && confirmed === rows.length;
  return {
    title: "Project brief",
    date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
    ready,
    reviewed: ready && s.shown.reviewed === reviewSig(),
    status: ready
      ? "Everything is confirmed: " + rows.length + " details, " + s.answers.length + " answered by the client, " + done + " of " + items.length + " checklist items done."
      : qs.length + (qs.length === 1 ? " question" : " questions") + " still open. Send " + (qs.length === 1 ? "it" : "them") + " to the client before quoting.",
    stats: [
      { label: "Details confirmed", value: confirmed, of: rows.length, tone: confirmed === rows.length ? "done" : "open" },
      { label: "Client answers", value: s.answers.length, tone: s.answers.length ? "done" : "plain" },
      { label: "Questions answered", value: s.answers.length, of: s.answers.length + qs.length, tone: qs.length ? "open" : "done" },
      { label: "Checklist done", value: done, of: items.length, tone: items.length && done === items.length ? "done" : "plain" },
    ],
    request: s.input,
    draft: s.draft,
    items: items.map((i) => ({
      text: i.text,
      done: !!i.done,
      owner: usable(checkOwner, i.owner) || "",
      check: usable(checkDone, i.acceptance) || "",
    })),
    answers: s.answers.map((a) => ({ question: plain(a.question), answer: a.summary, quote: a.quote })),
    open: qs.map((q) => q.text),
  };
}
$("download-pdf").onclick = async () => {
  if (!s.model) return notice("Review a request first.");
  try {
    const { briefPdf } = await import("./src/pdf.js");
    const name = "briefready-final-brief.pdf",
      url = URL.createObjectURL(new Blob([briefPdf(pdfData())], { type: "application/pdf" })),
      a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice("Downloaded " + name);
  } catch {
    notice("The PDF could not be made. Download .md still works.");
  }
};
watch($("draft"), checkBrief);
watch($("final-draft"), checkBrief);
clearOnEdit($("final-request-text"));
// One request text for steps 1 and 5: an edit here is kept through re-renders
// and reloads. It is re-read only when Review everything is pressed.
$("final-request-text").oninput = () => {
  s.input = $("final-request-text").value;
  $("request").value = s.input;
  count();
  changed();
};
$("final-draft").oninput = () => {
  s.draft = $("final-draft").value;
  $("draft").value = s.draft;
  edit();
  if (s.shown.reviewed) finalView();
};
// Review everything, here at the end: re-read the request if it changed
// (answers, brief edits and checklist are kept), then sign the result off.
$("final-review").onclick = () => {
  const field = $("final-request-text"),
    text = field.value,
    issue = !text.trim()
      ? "Required details missing: paste the client’s request first."
      : text.length > MAX_INPUT
        ? "Incorrect details: use up to 10,000 characters."
        : s.model?.source === text
          ? ""
          : requestIssue(text).replace("Press Review again", "Press Review everything again");
  if (!flag(field, issue, field.nextElementSibling)) return field.focus();
  // A changed request is re-read first; its note (what was kept) leads the
  // final message instead of being replaced by it.
  let lead = "";
  if (s.model?.source !== text) {
    s.input = text;
    review(5);
    lead = $("feedback").textContent.replace(/ Undo is available\.$/, "") + " ";
  }
  if (!s.model) return;
  s.shown.reviewed = reviewSig();
  changed();
  render();
  const left = openQs().length + s.model.findings.filter((f) => f.state !== "Confirmed").length;
  if (left) {
    s.shown.reviewed = null;
    render();
    const qs = openQs().length;
    return notice(lead + "Reviewed. " + (qs || left) + ((qs || left) === 1 ? " item is" : " items are") + " still open; the answers to ask are listed above.");
  }
  $("final-done").scrollIntoView({ block: "center", behavior: "instant" });
  $("final-done").focus({ preventScroll: true });
  notice(lead + "Everything is done and reviewed.");
  readyCard();
};
// The "Ready to quote" card: the moment the brief is signed off, with the real
// counts from this request. The demo shows its own finish card instead.
function readyCard() {
  if (demo?.active) return;
  const dlg = $("ready-dialog"),
    still = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("lite"),
    nums = [
      [s.model.findings.length, "findings"],
      [s.items.length, "checklist items"],
      [s.answers.length, s.answers.length === 1 ? "client answer" : "client answers"],
    ].map(([n, label]) => {
      const li = node("li"),
        b = node("b", String(still ? n : 0));
      li.append(b, node("span", label));
      return [li, b, n];
    });
  $("ready-stats").replaceChildren(...nums.map((x) => x[0]));
  dlg.showModal();
  if (still) return;
  const t0 = performance.now();
  requestAnimationFrame(function tick(t) {
    const f = Math.min(1, (t - t0) / 900);
    for (const [, b, n] of nums) b.textContent = String(Math.round(n * (1 - (1 - f) ** 3)));
    if (f < 1 && dlg.open) requestAnimationFrame(tick);
    else for (const [, b, n] of nums) b.textContent = String(n);
  });
}
$("ready-copy").onclick = () => ($("ready-dialog").close(), copy("final"));
$("ready-email").onclick = () => ($("ready-dialog").close(), copy("email"));
$("close-preview").onclick = () => {
  s.preview = null;
  $("copy-output").hidden = true;
  changed();
};
$("undo").onclick = () => {
  if (undo) {
    const previous = undo;
    restore({ s: previous, undo: null });
    notice("Restored.");
  }
};
$("keep-edits").onclick = () => $("confirm-dialog").close();
$("discard-edits").onclick = () => {
  const fn = pending;
  pending = null;
  $("confirm-dialog").close();
  fn?.();
};
$("help-btn").onclick = () => $("help-dialog").showModal();
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
for (const id of [
  "examples",
  "list-editor",
  "question-editor",
  "reply-panel",
])
  $(id).ontoggle = () => {
    s.shown[id] = $(id).open;
    changed();
  };
document.querySelectorAll("[data-example-start]").forEach((a) =>
  a.addEventListener("click", () => {
    // One click: load the sample and review it. Existing work is never replaced.
    if (!s.model && !s.input.trim()) {
      s.input = EXAMPLES[0].text;
      review();
    }
  }),
);
// The landing preview hands over the example it is showing. Existing work
// is kept for Undo instead of being merged into a different request.
document.addEventListener("briefready:open", (e) => {
  const text = String(e.detail?.text ?? "");
  if (!text) return;
  if (s.model?.source === text || (!s.model && s.input === text)) {
    if (!s.model) review();
    else go(Math.max(2, s.step));
  } else {
    if (s.model || s.input.trim()) remember();
    s = { ...initial(), input: text };
    review();
  }
  $("workspace").scrollIntoView({ block: "start", behavior: "instant" });
});
try {
  const saved = JSON.parse(sessionStorage.getItem(STORE));
  if (
    saved?.s?.step >= 1 &&
    saved.s.step <= 5 &&
    (saved.s.step === 1 || saved.s.model)
  ) {
    s = saved.s;
    undo = saved.undo;
    // A reload that lands on step 4 shows the answer fields too.
    if (s.step === 4) s.shown["question-editor"] = true;
  }
} catch {}
render();
// Worked example for judges: ?demo=final opens the workspace with the
// booking-and-checkout example already reviewed. Existing work is kept.
if (!s.model && !s.input && new URLSearchParams(location.search).get("demo") === "final") {
  s.input = EXAMPLES[3].text;
  review();
}
// The demo drives the same buttons and fields; these helpers only set a
// known state instantly when a chapter is seeked or has to recover.
export const api = {
  snapshot,
  restore,
  blank: () => restore({ s: initial(), undo: null }),
  state: () => s,
  save: store,
  notice,
  EXAMPLES,
  load(text, step = 2) {
    const m = analyze(text);
    s = {
      ...initial(),
      input: text,
      model: m,
      draft: plain(makeDraft(m)),
      items: structuredClone(m.checklist),
    };
    go(step, false);
  },
  mutate(fn) {
    fn(s);
    render();
    changed();
  },
  go: (n) => go(n, false),
  accept: (key) => accept(s.reply, key),
  answer(key, text) {
    const span = clauses(text)[0];
    if (span) accept(text, key, span);
  },
  briefText,
  questionText,
  preview: (kind) =>
    showPreview(kind, kind === "questions" ? questionText() : kind === "final" ? finalText() : briefText(), "Copied"),
  // The end state of "Review everything" with nothing left open.
  signOff() {
    s.shown.final = true;
    s.shown.reviewed = reviewSig();
    render();
    changed();
  },
  attach(d) {
    demo = d;
  },
};
import("./src/rig.js")
  .then((m) => {
    rigLib = m;
    const rig = cloneRig("neutral");
    if (rig) $("helper").prepend(rig);
    shownMood = null;
    $("final-done").dataset.sig = "";
    render();
  })
  .catch((e) => console.warn("BriefReady: character unavailable", e));
$("helper").hidden = localStorage.getItem("briefready:helper") === "off";
$("helper-close").onclick = () => {
  $("helper").hidden = true;
  localStorage.setItem("briefready:helper", "off");
  steps[s.step - 1].querySelector("h2").focus({ preventScroll: true });
  notice("Helper hidden.");
};
mood();
window.dispatchEvent(new CustomEvent("briefready:ready"));

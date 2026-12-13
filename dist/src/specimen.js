import { analyze, EXAMPLES } from "../engine.mjs";
import { proposeReply } from "../replies.mjs";

// The landing walk shows real output, not placeholders: every stop card is
// filled from the same rules the workspace runs, on the sample request.

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const MARK = { Confirmed: "✓", Unclear: "?", Missing: "!" };
const SAMPLE = EXAMPLES[0].text;
const REPLY = "Send enquiries to hello@studio.com.";

function fillStops() {
  const m = analyze(SAMPLE);
  const count = (k) => m.findings.filter((f) => f.state === k).length;

  // 1 · the client's own words, with the vague ones marked.
  const chat = $("#stop-1 .stop-visual");
  if (chat) {
    const bubble = el("span", "bubble");
    let at = 0;
    const vague = m.findings
      .filter((f) => f.state === "Unclear" && f.evidence[0])
      .map((f) => f.evidence[0])
      .sort((a, b) => a.start - b.start);
    for (const e of vague) {
      if (e.start < at) continue;
      bubble.append(SAMPLE.slice(at, e.start), el("mark", "", SAMPLE.slice(e.start, e.end)));
      at = e.end;
    }
    bubble.append(SAMPLE.slice(at));
    chat.className = "stop-visual v-chat is-real";
    chat.replaceChildren(el("span", "spec-label", "A real client message"), bubble);
  }

  // 2 · the real counts, and one unclear phrase.
  const chips = $("#stop-2 .stop-visual");
  if (chips) {
    chips.className = "stop-visual v-chips is-real";
    const row = el("span", "chip-row");
    for (const k of ["Confirmed", "Unclear", "Missing"]) row.append(el("span", "vchip " + k, `${MARK[k]} ${count(k)} ${k.toLowerCase()}`));
    const first = m.findings.find((f) => f.state === "Unclear" && f.key !== "design") || m.findings.find((f) => f.state === "Unclear");
    const line = el("span", "spec-line");
    if (first) line.append(el("q", "", first.evidence[0]?.text || ""), " → ", el("b", "", first.question || first.title));
    chips.replaceChildren(row, line);
  }

  // 3 · the checklist the workspace builds from it.
  const check = $("#stop-3 .stop-visual");
  if (check) {
    check.className = "stop-visual v-check is-real";
    check.replaceChildren(
      ...m.checklist.slice(0, 3).map((item) => {
        const s = el("span");
        s.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-9"/></svg>';
        s.append(el("span", "", item.text));
        return s;
      }),
    );
  }

  // 4 · the first question, and the reply that answers it.
  const send = $("#stop-4 .stop-visual");
  if (send) {
    send.className = "stop-visual v-ask is-real";
    const q = m.questions[0];
    const match = proposeReply(m, REPLY).find((p) => p.key === q?.finding);
    send.replaceChildren(
      el("span", "ask", "Ask: " + (q?.text || "")),
      Object.assign(el("span", "answer"), { textContent: "Client: “" + (match?.span.text || REPLY) + "”" }),
      el("span", "matched", match ? "✓ Matched to the question" : ""),
    );
  }
}

// Notes along the trail: what the product does at each stage, in one line each.
const NOTES = [
  ["Private by design", "The message is read in this tab. Nothing is uploaded, and no account is needed."],
  ["Every finding has a source", "Select one and the client’s exact words are highlighted."],
  ["Owners and checks", "Each checklist item gets who is responsible and how it will be checked."],
  ["Replies, one answer at a time", "Paste the client’s reply, then accept or skip each match. Undo is always there."],
];
// Tallies: the sample's own numbers after each stage.
function tallies() {
  const m = analyze(SAMPLE);
  const n = (k) => m.findings.filter((f) => f.state === k).length;
  const words = SAMPLE.trim().split(/\s+/).length;
  const quote = m.questions.filter((q) => q.phase === "quote").length;
  const reply = proposeReply(m, REPLY).length;
  return [
    ["After paste", [[words, "words"], [SAMPLE.length, "characters"]]],
    ["After review", [[m.findings.length, "details found"], [n("Unclear") + n("Missing"), "need an answer"]]],
    ["After the brief", [[m.checklist.length, "checklist items"], [quote, "to ask before quoting"]]],
    ["After the reply", [[reply, "answer matched"], [m.questions.length - reply, "still open"]]],
  ];
}
function fillNotes() {
  const box = $(".walk-notes");
  if (!box) return;
  const tally = tallies().map(([title, rows], i) => {
    const d = el("div", "tally");
    d.dataset.tally = i;
    d.setAttribute("aria-hidden", "true");
    d.append(el("span", "tally-title", "Sample · " + title));
    for (const [num, label] of rows) {
      const r = el("span", "tally-row");
      r.append(el("b", "", String(num)), el("span", "", label));
      d.append(r);
    }
    return d;
  });
  box.replaceChildren(...tally,
    ...NOTES.map(([title, text], i) => {
      const a = el("aside", "note");
      a.dataset.note = i;
      a.append(el("strong", "", title), el("span", "", text));
      return a;
    }),
  );
}

// Scenery around each stop, from the same sample: the vague phrases, the
// missing details, what is confirmed, and the questions that fly to the client.
export function scenery() {
  const m = analyze(SAMPLE);
  const pick = (k) => m.findings.filter((f) => f.state === k);
  const said = (f) => "“" + f.evidence[0].text.replace(/[.\s]+$/, "") + "”";
  return [
    { mark: "?", tags: pick("Unclear").filter((f) => f.evidence[0]).slice(0, 2).map((f) => ["?", said(f)]) },
    { mark: "!", tags: pick("Missing").slice(0, 2).map((f) => ["!", f.title]), plane: m.questions[0]?.text },
    { mark: "✓", tags: pick("Confirmed").slice(1, 3).map((f) => ["✓", f.title]) },
    { mark: "✉", tags: m.questions.slice(2, 4).map((q) => ["?", q.text]), plane: m.questions[1]?.text },
  ];
}

try {
  fillStops();
  fillNotes();
} catch (e) {
  // The cards keep their drawn placeholders if the rules ever fail to load.
  console.warn(e);
}
// index.html runs this module just before motion.js, so the walk's first
// layout already has the filled cards and can build the scenery from here.
window.__specimen = { scenery };

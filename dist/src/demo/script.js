// The demo's chapters. Every action uses the controls a person would use.
// outcome() sets each chapter's end state through the app's own functions so
// any chapter can be seeked to, and a chapter that cannot finish still leaves
// the workspace where the next chapter expects it.

export const REQUEST =
  "Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.";
export const REPLY = "Send enquiries to hello@studio.com. Launch on 19 December 2026.";
export const OWNER = "Aditya";
export const CHECK = "A test enquiry reaches the agreed inbox";
const DRAFT_EDIT = "\nBudget agreed on our call.";
const SIGNOFF = "Priya signs off after a call at launch.";

const q = (sel) => document.querySelector(sel);
const qa = (sel) => [...document.querySelectorAll(sel)];
const item = (name) => `#checklist [data-item="${name}"]`;
const row = (key) => `#reply-proposals [data-key="${key}"]`;

const type = (el, text, cps = 36) => ({ op: "type", el, text, cps });
const paste = (el, text) => ({ op: "paste", el, text });
const caption = (text) => ({ op: "caption", text });
const click = (el, after) => ({ op: "click", el, after });
// Clicks Confirm with the cursor only when the replace dialog is actually open.
const wait = (ms) => ({ op: "wait", ms });
const HOLD = 800;
const waitFor = (cond, label, timeout = 3000) => ({ op: "waitFor", cond, label, timeout });
const highlight = (el) => ({ op: "highlight", el });
const scrollTo = (el) => ({ op: "scrollTo", el });
const assert = (cond, label) => ({ op: "assert", cond, label });
const call = (fn) => ({ op: "call", fn });

export function buildChapters({ api, ui, stats }) {
  const s = () => api.state();
  const step = (n) => waitFor(() => s().step === n, "step " + n);
  const open = (sel) => call(() => {
    const d = q(sel);
    if (d && !d.open) q(sel + " > summary").click();
  });

  // Absolute end states, each built from the previous one.
  const after = [];
  after[0] = () => {
    api.blank();
    api.mutate((x) => (x.input = REQUEST));
  };
  after[1] = () => api.load(REQUEST, 2);
  after[2] = () => {
    after[1]();
    api.mutate((x) => (x.source = { key: "delivery", n: 0 }));
  };
  after[3] = () => {
    after[2]();
    api.go(3);
    api.mutate((x) => {
      x.source = null;
      x.draft += DRAFT_EDIT;
      x.dirty = true;
      x.shown["list-editor"] = true;
      for (const i of x.items) i.done = true;
      const i = x.items.find((i) => i.text === "Contact form");
      i.owner = OWNER;
      i.acceptance = CHECK;
      x.details = [x.items.indexOf(i)];
    });
  };
  after[4] = () => {
    after[3]();
    api.go(4);
  };
  after[5] = () => {
    after[4]();
    api.mutate((x) => {
      x.reply = REPLY;
      x.matched = true;
      x.shown["reply-panel"] = true;
    });
    api.accept("form-destination");
    api.accept("delivery");
  };
  after[6] = () => {
    after[5]();
    api.answer("approval", SIGNOFF);
  };
  after[7] = () => {
    after[6]();
    api.go(5);
    api.signOff();
    api.preview("final");
  };
  after[8] = () => after[7]();
  const chapters = [
    {
      title: "Paste",
      caption: "Start from the client’s own words.",
      pose: 0,
      est: 5600,
      actions: () => [
        highlight("#request"),
        wait(300),
        type("#request", REQUEST),
        highlight("#request-count"),
        assert(() => s().input === REQUEST, "request typed"),
        wait(500),
      ],
    },
    {
      title: "Review",
      caption: "Every detail sorted: confirmed, unclear or missing.",
      pose: 2,
      est: 3700,
      actions: () => [
        click("#review-btn", 100),
        step(2),
        waitFor(() => qa("#counts .chip").length === 3, "chips"),
        highlight("#counts"),
        call(() => (stats.findings = s().model.findings.length)),
        wait(2200),
      ],
    },
    {
      title: "Evidence",
      caption: "Proof for each one: the exact words from the message.",
      pose: 2,
      est: 3500,
      actions: () => [
        click('#findings [data-key="delivery"]', 200),
        waitFor(() => q("#source-text mark")?.textContent === "Aim for next Friday.", "evidence span"),
        highlight("#source-text mark"),
        wait(1800),
      ],
      outcome: after[2],
    },
    {
      title: "Brief & checklist",
      short: "Brief",
      caption: "An editable brief, and a checklist with who does each item.",
      pose: 3,
      est: 9200,
      actions: () => [
        click("#next-brief"),
        step(3),
        type("#draft", s().draft + DRAFT_EDIT, 48),
        open("#list-editor"),
        wait(200),
        call(() => qa("#checklist .check-top input[type=checkbox]:not(:checked)").forEach((c) => c.click())),
        assert(() => s().items.every((i) => i.done), "all ticked"),
        click(item("Contact form") + " details > summary", 200),
        type(item("Contact form") + " details label:nth-of-type(1) input", OWNER),
        type(item("Contact form") + " details label:nth-of-type(2) input", CHECK, 60),
        waitFor(() => q(item("Contact form") + " .chip")?.textContent === "Ready", "ready chip"),
        highlight(item("Contact form") + " .chip"),
        call(() => (stats.items = s().items.length)),
        wait(700),
      ],
      outcome: after[3],
    },
    {
      title: "Questions",
      caption: "The questions to ask, ranked by what changes the quote.",
      pose: 1,
      est: 3200,
      actions: () => [
        click("#next-questions"),
        step(4),
        highlight("#question-list li"),
        assert(() => q("#question-list li").dataset.key === "form-destination", "inbox first"),
        call(() => (stats.questions = s().model.questions.length)),
        wait(1600),
      ],
      outcome: after[4],
    },
    {
      title: "Client reply",
      short: "Reply",
      caption: "Paste the reply. Each answer is matched to its question.",
      pose: 3,
      est: 6800,
      actions: () => [
        open("#reply-panel"),
        wait(150),
        paste("#client-reply", REPLY),
        click("#match-reply", 300),
        waitFor(() => q("#reply-proposals").children.length === 2, "two rows"),
        highlight("#reply-proposals"),
        wait(900),
        click(row("form-destination") + " button", 300),
        waitFor(() => s().answers.some((a) => a.key === "form-destination"), "inbox accepted"),
        click(row("delivery") + " button", 300),
        waitFor(() => s().answers.length === 2, "date accepted"),
        highlight("#reply-proposals"),
        wait(700),
      ],
      outcome: after[5],
    },
    {
      title: "Last answer",
      short: "Answer",
      caption: "Anything the reply missed, type in yourself.",
      pose: 1,
      est: 5200,
      actions: () => [
        click("#ready-4 summary", 200),
        waitFor(() => q("#ready-4 details")?.open, "answers shown"),
        type('#ready-4 li[data-id="signoff"] input', SIGNOFF, 48),
        click('#ready-4 li[data-id="signoff"] .ready-answer button', 300),
        waitFor(() => s().answers.some((a) => a.key === "approval"), "answered"),
        assert(() => s().model.findings.every((f) => f.state === "Confirmed"), "everything confirmed"),
        wait(600),
      ],
      outcome: after[6],
    },
    {
      title: "Final review",
      short: "Final",
      caption: "Open the summary: review everything in one place, then copy the final brief.",
      pose: 4,
      est: 8000,
      actions: () => [
        click("#see-summary", 300),
        waitFor(() => s().step === 5, "summary step"),
        highlight("#sum-stats"),
        wait(900),
        highlight("#final-summary"),
        wait(300),
        click("#final-review", 300),
        waitFor(() => !q("#final-done").hidden, "all done"),
        highlight("#final-done"),
        wait(1900),
        click("#copy-final", 200),
        waitFor(() => s().preview?.kind === "final", "final copied"),
        assert(() => s().preview.text.includes("client said: 'Send enquiries to hello@studio.com.'"), "client quote"),
        assert(() => s().preview.text.includes("Owner: " + OWNER) && s().preview.text.includes(CHECK), "owner and check copied"),
        highlight("#copy-output"),
        // Undo is the last control on the page: keep it above the player
        // so nothing clickable is left hidden behind it at the end.
        scrollTo(() => (q("#undo").hidden ? q("#copy-output") : q("#undo"))),
        wait(1000),
      ],
      outcome: after[7],
    },
    {
      title: "Finish",
      caption: "A brief, a checklist and the answers, ready to quote.",
      pose: 4,
      est: 2000,
      actions: () => [call(() => ui.finish()), wait(1600)],
      outcome: after[8],
    },
  ];
  // A short reading pause at the end of every chapter so the caption lands.
  for (const chapter of chapters.slice(0, -1)) {
    const actions = chapter.actions;
    chapter.actions = (ctx) => [...actions(ctx), wait(HOLD)];
  }
  chapters[0].outcome = after[0];
  chapters[1].outcome = after[1];
  return { chapters, after };
}

import { analyze, clauses, MAX_INPUT } from "../engine.mjs";
import { decisionAnswer, isTentative } from "../decisions.mjs";

const email = /^(?:e-?mail:?\s*)?[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i;
const anyEmail = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
const routing = /\b(?:form|enquiries|inquiries|submissions?|form entries|messages|leads)\b/i;
const routeVerb =
  /\b(?:send|sent|go|goes|forward(?:ed)?|route[sd]?|deliver(?:ed)?)\b[^@]*\bto\b|\bemails?\s+[\w.+-]+@/i;
const unrelatedAddress =
  /\b(?:invoices?|bill(?:ing)?|receipts?|my (?:e-?mail|address)|call me|reach me|cc|signature)\b/i;
const uncertain = (text) =>
  isTentative(text) ||
  /\b(?:not|never|avoid|wrong|ignore|old|previously|used to|for example|decided|tbd|tbc)\b/i.test(
    text,
  );

// Typed replies often skip full stops ("send to a@b.com we'll take cards launch
// date later"). Split each sentence again where a new topic starts so one vague
// word cannot veto an unrelated answer. Offsets always point into the raw reply.
const topicBreak =
  /,\s*(?:and\s+|but\s+|also\s+)?(?=(?:we|we['’]ll|we will|i['’]ll|i will|launch|go[- ]live|deadline|payments?|please|send|enquiries|inquiries|messages|bookings?|the form)\b)|(?<!\b(?:the|our|your|a|of|for|on|to|and|we['’]ll|we will|will))\s+(?:and\s+|but\s+|also\s+)?(?=(?:we['’]ll|we will|launch|go[- ]live)\b)/gi;
export function segments(raw) {
  const out = [];
  for (const clause of clauses(raw)) {
    let from = 0;
    const push = (to) => {
      const piece = clause.text.slice(from, to);
      const lead = piece.length - piece.trimStart().length;
      const text = piece.trim().replace(/[,;:]+$/, "");
      if (text) {
        const start = clause.start + from + lead;
        out.push({ start, end: start + text.length, text });
      }
    };
    for (const m of clause.text.matchAll(topicBreak)) {
      if (m.index === 0) continue;
      push(m.index);
      from = m.index + m[0].length;
    }
    push(clause.text.length);
  }
  return out;
}

// A bare inbox may answer an open routing question. An address in a signature,
// billing instruction or unrelated sentence cannot bind to that decision.
function routeAnswer(span) {
  if (uncertain(span.text)) return false;
  const text = span.text.trim().replace(/[.!]$/, "");
  if (email.test(text)) return true;
  if (unrelatedAddress.test(text)) return false;
  return (
    (anyEmail.test(text) || /\b(?:hubspot|salesforce|zendesk|pipedrive)\b/i.test(text)) &&
    (routing.test(text) || routeVerb.test(text))
  );
}

const paymentChoice =
  /\b(?:cards?|stripe|paypal|bank transfer|cash on delivery|razorpay|upi)\b/i;
function paymentAnswer(text) {
  if (/^no (?:online )?payments?[.!]?$/i.test(text)) return true;
  if (
    isTentative(text) ||
    uncertain(text) ||
    /\b(?:invoices?|payroll|salar(?:y|ies)|or|maybe|instead|deposit|upfront|terms|fees?|quote|budget)\b|%|₹|\$|£|€/i.test(
      text,
    )
  )
    return false;
  if (paymentChoice.test(text))
    return (
      /\b(?:pay(?:ment)?s?|checkout|take|accept|use|with|via|by)\b/i.test(text) ||
      /^(?:by |via |with |use )?(?:cards?|stripe|paypal|bank transfer)\b/i.test(text)
    );
  return (
    /\b(?:payments?|pay)\b/i.test(text) &&
    /\b(?:take|accept|collect|receive|online|checkout|customers?)\b/i.test(text)
  );
}

// Launch wording that names no firm date ("will confirm later", "next Friday",
// "soon"). These keep the launch question open and show the client's words.
const dateTopic = /\b(?:launch|go[- ]live|deadline|delivery|due|date)\b/i;
const vagueDate =
  /\b(?:later|soon|tbc|tbd|confirm|not sure|unsure|asap|maybe|next (?:week|month|mon|tue|wed|thu|fri|sat|sun)\w*)\b/i;
export function openDates(raw) {
  if (!raw?.trim() || raw.length > MAX_INPUT) return [];
  const seen = new Set();
  return segments(raw).filter((span) => {
    const key = span.text.toLowerCase().replace(/[.!]$/, "");
    if (!dateTopic.test(span.text) || !vagueDate.test(span.text) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function reconcile(model, raw) {
  if (!raw?.trim() || raw.length > MAX_INPUT) return [];
  const spans = segments(raw);
  const analysis = analyze(raw);
  const payment = {
    key: "checkout-payment",
    title: "Payment method",
    question: "How should customers pay?",
    state: "Missing",
    items: [],
    evidence: [],
    phase: "quote",
    rank: 14,
  };
  const rows = [...model.findings];
  const existingMethod = rows.some((r) => r.key === payment.key);
  const paymentScope = rows.find((r) => r.key === "payments");
  if (
    !existingMethod &&
    !rows.some((r) => ["checkout", "payments"].includes(r.key) && r.excluded) &&
    (!paymentScope || paymentScope.state === "Confirmed")
  )
    rows.push(payment);
  const proposals = [];
  for (const row of rows.filter((row) => row.state !== "Confirmed")) {
    let evidence = [];
    let candidate;
    if (row.key === "form-destination") {
      evidence = spans.filter(routeAnswer);
    } else if (["checkout-payment", "payments"].includes(row.key)) {
      evidence = spans.filter((s) => paymentAnswer(s.text));
      if (row.key === "payments" && existingMethod) continue;
    } else if (row.key === "delivery") {
      evidence = spans.filter((s) => {
        if (
          uncertain(s.text) ||
          /\b(?:kickoff|invoice|booking|meeting|draft|review)\b/i.test(s.text)
        )
          return false;
        const bare =
          /^\d{1,2} (?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?: \d{4})?[.!]?$/i.test(
            s.text,
          );
        if (!bare && !/\b(?:launch|go live|delivery|deadline)\b/i.test(s.text))
          return false;
        return analyze(bare ? "Launch on " + s.text : s.text).findings.some(
          (r) => r.key === "delivery" && r.state === "Confirmed",
        );
      });
    } else if (
      row.key.startsWith("booking-") ||
      row.key.startsWith("checkout-")
    ) {
      const bookingOnly = !model.findings.some(
        (item) => item.key === "checkout" && !item.excluded,
      );
      evidence = spans.filter(
        (span) =>
          decisionAnswer(row.key, span, { bookingOnly }) ||
          (!uncertain(span.text) &&
            ((row.key === "booking-availability" &&
              /\b(?:hours|available|availability|slots)\b/i.test(span.text) &&
              /\b\d{1,2}(?::\d{2}|\s*(?:am|pm))\b/i.test(span.text)) ||
              (row.key === "booking-confirmation" &&
                /\bconfirmation emails?\b/i.test(span.text) &&
                !/\b(?:order|checkout)\b/i.test(span.text)))),
      );
    } else {
      candidate = analysis.findings.find(
        (item) => item.key === row.key && item.state === "Confirmed",
      );
      if (
        candidate &&
        row.key === "approval" &&
        !candidate.evidence.every((span) =>
          /\b(?:sign[- ]?off|acceptance criteria|approved by|definition of done)\b/i.test(
            span.text,
          ),
        )
      )
        continue;
      if (
        candidate &&
        row.key === "delivery" &&
        !candidate.evidence.every((span) =>
          /\b(?:launch|go live|deliver(?:y)?|deadline|no fixed deadline)\b/i.test(
            span.text,
          ),
        )
      )
        continue;
      if (candidate)
        evidence = candidate.evidence.filter(
          (span) =>
            !isTentative(span.text) &&
            (candidate.excluded || !uncertain(span.text)),
        );
    }
    // Competing answers or tentative alternatives need another client decision.
    const seen = new Set();
    evidence = evidence.filter((span) => {
      const wording = span.text.toLowerCase().trim().replace(/[.!]$/, "");
      if (seen.has(wording)) return false;
      seen.add(wording);
      return true;
    });
    if (evidence.length !== 1) continue;
    if (
      spans.some(
        (span) =>
          span !== evidence[0] &&
          /^(?:actually[, ]+(?:wait|hold)|scratch that|ignore (?:that|my last)|hold off|on second thought)/i.test(
            span.text,
          ),
      )
    )
      continue;
    if (
      row.key === "form-destination" &&
      spans.some(
        (span) =>
          span.start !== evidence[0].start &&
          routing.test(span.text) &&
          (uncertain(span.text) || /\bor\b/i.test(span.text)),
      )
    )
      continue;
    if (
      row.key === "form-destination" &&
      new Set(
        (evidence[0].text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || []).map((e) =>
          e.toLowerCase(),
        ),
      ).size > 1
    )
      continue;
    proposals.push({
      key: row.key,
      title: row.title,
      question: row.question,
      span: evidence[0],
      evidence: evidence[0],
      introduced: row === payment,
      summary: candidate?.summary || evidence[0].text,
      items: candidate?.items || [],
      excluded:
        !!candidate?.excluded ||
        /^no (?:online )?payments?[.!]?$/i.test(evidence[0].text),
    });
  }
  return proposals;
}

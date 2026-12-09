import {analyze, assemble, clauses, makeDraft, MAX_INPUT} from "./engine.mjs";
import {decisionAnswer, featureDecisions, isTentative} from "./decisions.mjs";

const email = /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i;
const routing = /\b(?:form|enquiries|inquiries|submissions?|form entries)\b/i;
const directed = /\b(?:to|into|via|inbox|destination|routes?)\b/i;
const uncertain = text => isTentative(text) || /\b(?:not|never|avoid|wrong|ignore|old|previously|used to|for example)\b/i.test(text);

// A bare inbox may answer an open routing question. An address in a signature,
// billing instruction or unrelated sentence cannot bind to that decision.
function routeAnswer(span) {
  if (uncertain(span.text)) return false;
  const text = span.text.trim().replace(/[.!]$/, "");
  if (email.test(text)) return true;
  return routing.test(text) && directed.test(text) &&
    /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:hubspot|salesforce|zendesk|pipedrive)\b/i.test(text);
}

export function proposeReply(model, raw) {
  if (!raw?.trim() || raw.length > MAX_INPUT) return [];
  const spans = clauses(raw);
  const analysis = analyze(raw);
  const proposals = [];
  for (const row of model.findings.filter(row => row.state !== "Confirmed")) {
    let evidence = [];
    let candidate;
    if (row.key === "form-destination") {
      evidence = spans.filter(routeAnswer);
    } else if (row.key.startsWith("booking-") || row.key.startsWith("checkout-")) {
      const bookingOnly = !model.findings.some(item=>item.key === "checkout" && !item.excluded);
      evidence = spans.filter(span => decisionAnswer(row.key, span, {bookingOnly}));
    } else {
      candidate = analysis.findings.find(item => item.key === row.key && item.state === "Confirmed");
      if (candidate && row.key === "approval" &&
          !candidate.evidence.every(span=>/\b(?:sign[- ]?off|acceptance criteria|approved by|definition of done)\b/i.test(span.text))) continue;
      if (candidate && row.key === "delivery" &&
          !candidate.evidence.every(span=>/\b(?:launch|go live|deliver(?:y)?|deadline|no fixed deadline)\b/i.test(span.text))) continue;
      if (candidate) evidence = candidate.evidence.filter(span => !isTentative(span.text) &&
        (candidate.excluded || !uncertain(span.text)));
    }
    // Competing answers or tentative alternatives need another client decision.
    if (evidence.length !== 1) continue;
    if (spans.some(span => span !== evidence[0] && /^(?:actually[, ]+(?:wait|hold)|scratch that|ignore (?:that|my last)|hold off|on second thought)/i.test(span.text))) continue;
    if (row.key === "form-destination" && spans.some(span=>span.start !== evidence[0].start &&
        routing.test(span.text) && (uncertain(span.text) || /\bor\b/i.test(span.text)))) continue;
    if (row.key === "form-destination" && (evidence[0].text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || []).length > 1) continue;
    proposals.push({key:row.key, title:row.title, question:row.question, span:evidence[0],
      summary:candidate?.summary || evidence[0].text, items:candidate?.items || [], excluded:!!candidate?.excluded});
  }
  return proposals;
}

const manualKeys = new Set(["form-destination","delivery","draft","kickoff","review","copy-owner","approval","design","budget",
  "booking-availability","booking-confirmation","checkout-payment","checkout-test"]);
export function linkableDecisions(model) {
  return model.findings.filter(row => row.state !== "Confirmed" && manualKeys.has(row.key));
}

export function approveReply(model, raw, key, selectedSpan) {
  // Recheck against the current review so an old preview or double-click is harmless.
  let proposal;
  if (selectedSpan) {
    if (!raw?.trim() || raw.length > MAX_INPUT || !linkableDecisions(model).some(row=>row.key===key)) return model;
    const span=clauses(raw).find(s=>s.start===selectedSpan.start && s.end===selectedSpan.end);
    if (span) proposal={span,summary:span.text,items:[],excluded:false};
  } else proposal = proposeReply(model, raw).find(p => p.key === key);
  if (!proposal) return model;
  const replies = [...(model.replies || [])];
  let replyIndex = replies.indexOf(raw);
  if (replyIndex < 0) { replyIndex = replies.length; replies.push(raw); }
  const findings = model.findings.map(row => row.key !== key ? row : {...row, state:"Confirmed",
    summary:proposal.summary, items:proposal.items, excluded:proposal.excluded,
    evidence:[{...proposal.span,replyIndex}, ...row.evidence], approved:true, manuallyLinked:!!selectedSpan});
  // A newly included feature unlocks its own questions. Only original-source
  // answers can prefill these; every new answer in a reply needs approval.
  const applicable = featureDecisions(findings, clauses(model.source));
  const conditionalKeys = new Set(applicable.map(row => row.key));
  const retained = findings.filter(row => !/^(?:booking|checkout)-/.test(row.key) || conditionalKeys.has(row.key));
  for (const row of applicable) if (!retained.some(existing => existing.key === row.key)) retained.push(row);
  if (key === "form" && !proposal.excluded && !retained.some(row=>row.key==="form-destination")) {
    retained.push({key:"form-destination",title:"Form submission destination",state:"Missing",evidence:[],
      summary:"To be confirmed",items:[],question:"Where should form submissions go?",
      why:"Routing affects how the form is built and tested.",rank:4,phase:"quote"});
  }
  return assemble(model.source, retained, replies);
}

export function mergeDraft(text, before, after) {
  if (text === makeDraft(before)) return makeDraft(after);
  // Preserve user-authored prose, updating only untouched generated pending lines.
  const removed = before.pending.filter(title => !after.pending.includes(title));
  const lines = text.split("\n");
  const pending = lines.indexOf("To be confirmed");
  const kept = lines.filter((line, i) => !(pending >= 0 && i > pending && removed.some(title => line === "- " + title)));
  const additions = after.notes.filter(note => !before.notes.includes(note));
  const opened = after.pending.filter(title => !before.pending.includes(title));
  if (additions.length) kept.push("", "Approved client answers", ...additions.map(note => "- " + note));
  if (opened.length) kept.push("", "New open decisions", ...opened.map(title => "- " + title));
  return kept.join("\n");
}

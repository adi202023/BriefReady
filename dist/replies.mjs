import {assemble, clauses, makeDraft, MAX_INPUT} from "./engine.mjs";
import {featureDecisions} from "./decisions.mjs";

import {reconcile as proposeReply} from "./src/reconcile.js";
export {proposeReply};

const manualKeys = new Set(["form-destination","delivery","payments","draft","kickoff","review","copy-owner","approval","design","budget",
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
  const base=proposal.introduced ? [...model.findings,{key,title:proposal.title,question:proposal.question,items:[],evidence:[],phase:"quote",rank:14,fromReply:true}] : model.findings;
  const findings = base.map(row => row.key !== key ? row : {...row, state:"Confirmed",
    summary:proposal.summary, items:proposal.items, excluded:proposal.excluded,
    evidence:[{...proposal.span,replyIndex}, ...row.evidence], approved:true, manuallyLinked:!!selectedSpan});
  // A newly included feature unlocks its own questions. Only original-source
  // answers can prefill these; every new answer in a reply needs approval.
  const applicable = featureDecisions(findings, clauses(model.source));
  const conditionalKeys = new Set(applicable.map(row => row.key));
  const retained = findings.filter(row => row.fromReply || !/^(?:booking|checkout)-/.test(row.key) || conditionalKeys.has(row.key));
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

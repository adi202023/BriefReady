import test from "node:test";
import assert from "node:assert/strict";
import {analyze, EXAMPLES, formatBrief, makeDraft} from "../dist/engine.mjs";
import {approveReply, proposeReply, mergeDraft} from "../dist/replies.mjs";

const studio = analyze(EXAMPLES[0].text);
const commerce = analyze(EXAMPLES[3].text);
const keys = (m, reply) => proposeReply(m, reply).map(x=>x.key);
const hasQuestion = (m,key) => m.questions.some(q=>q.finding===key);
test("a bare inbox and an explicit routing clause each identify only routing",()=>{
  for (const reply of ["hello@studio.com", "Send form enquiries to hello@studio.com."])
    assert.deepEqual(keys(studio,reply),["form-destination"]);
});
test("partial approval retains other suggestions, all original evidence and exact reply offsets",()=>{
  const raw="🚀 Thanks.\r\n  Send form enquiries to hello@studio.com. Launch on 19 December 2026.";
  assert.deepEqual(keys(studio,raw).sort(),["delivery","form-destination"]);
  const m=approveReply(studio,raw,"form-destination");
  assert.ok(hasQuestion(studio,"form-destination")); assert.ok(hasQuestion(m,"delivery"));
  assert.equal(m.source,studio.source);assert.deepEqual(keys(m,raw),["delivery"]);
  const span=m.findings.find(r=>r.key==="form-destination").evidence[0];
  assert.equal(m.replies[span.replyIndex].slice(span.start,span.end),span.text);
  assert.equal(approveReply(m,raw,"form-destination"),m);
});
test("unrelated, alternative, tentative, negative and oversized replies leave decisions open",()=>{
  for (const s of ["Invoice me at hello@studio.com.", "Kickoff on 19 December 2026.", "The invoice is due on 19 December 2026.",
    "Maybe send enquiries to hi@example.com.", "Do not send form enquiries to hi@example.com.",
    "Send form enquiries to a@b.com or c@d.com.", "Send form enquiries to a@b.com. Send form enquiries to b@c.com.",
    "Launch on 12 Dec 2026. Launch on 19 Dec 2026.", " ".repeat(10001)]) assert.deepEqual(keys(studio,s),[],s);
});
test("approving a date conflict keeps the old source and identifies the new reply",()=>{
  const m=approveReply(analyze(EXAMPLES[1].text),"Launch on 19 December 2026.","delivery");
  const row=m.findings.find(r=>r.key==="delivery");
  assert.equal(row.state,"Confirmed");assert.equal(row.evidence.length,3);
  assert.equal(row.evidence[0].replyIndex,0); assert.equal(row.evidence[1].replyIndex,undefined);
});
test("feature depth is conditional and already supplied details suppress individual questions",()=>{
  const text="Include online bookings and checkout. Booking slots are available on weekdays. Send booking confirmations by email. Use Stripe at checkout. A test order must produce a receipt.";
  const m=analyze(text);
  for(const key of ["booking-availability","booking-confirmation","checkout-payment","checkout-test"]){
    assert.ok(hasQuestion(commerce,key)); assert.equal(hasQuestion(m,key),false);
    assert.equal(m.findings.find(r=>r.key===key)?.state,"Confirmed");
  }
  for(const request of ["Maybe add bookings and checkout.","No bookings and no checkout."])
    assert.equal(analyze(request).findings.some(r=>/^(booking|checkout)-/.test(r.key)),false);
  assert.equal(hasQuestion(analyze("Include checkout. No online payments."),"checkout-payment"),false);
});
test("approving feature scope opens its follow-ups and requires separate approval for reply details",()=>{
  const m=analyze("Maybe add bookings.");
  const reply="Include online bookings. Booking slots are available on weekdays.";
  const approved=approveReply(m,reply,"booking");
  assert.ok(approved.checklist.some(i=>i.text==="Online booking"));
  assert.equal(hasQuestion(approved,"booking-availability"),true);
  assert.deepEqual(keys(approved,reply),["booking-availability"]);
});
test("payment and booking confirmation stay separate even when both features are active",()=>{
  assert.deepEqual(keys(commerce,"A test order must generate a confirmation email."),["checkout-test"]);
  assert.deepEqual(keys(commerce,"Send booking confirmations by email."),["booking-confirmation"]);
  assert.deepEqual(keys(commerce,"Maybe use Stripe at checkout."),[]);
});
test("custom draft and completed handoff carry through approval and plain-text export",()=>{
  const m=approveReply(studio,"hi@studio.com","form-destination");
  const text=mergeDraft("Fixed fee agreed separately.",studio,m);
  assert.match(text,/Fixed fee agreed separately/);assert.match(text,/hi@studio.com/);
  assert.equal(mergeDraft(makeDraft(studio),studio,m),makeDraft(m));
  const copy=formatBrief(text,[{text:"Contact form",done:true,owner:"Aditya",acceptance:"Send a test enquiry."}]);
  assert.match(copy,/\[x\] Contact form\n    Owner: Aditya\n    Acceptance check: Send a test enquiry\./);
  assert.match(formatBrief("",[{text:"Form",owner:"Aditya"}]),/Acceptance check: Not specified/);
});
test("a reviewer can link an exact clause without promoting any neighbouring sentence",()=>{
  const raw="Accounting is on holiday. Please use the shared reception inbox.";
  assert.deepEqual(keys(studio,raw),[]);
  const start=raw.indexOf("Please");
  const model=approveReply(studio,raw,"form-destination",{start,end:raw.length});
  const row=model.findings.find(r=>r.key==="form-destination");
  assert.ok(row.manuallyLinked);assert.equal(row.summary,raw.slice(start));
  assert.ok(hasQuestion(model,"delivery"));
  assert.equal(approveReply(studio,raw,"form-destination",{start:0,end:4}),studio);
});
test("confirming a previously tentative form opens the routing question",()=>{
  const m=analyze("Maybe add a contact form.");
  const after=approveReply(m,"Include a contact form.","form");
  assert.ok(hasQuestion(after,"form-destination"));assert.equal(after.questions[0].finding,"form-destination");
});
test("checkout ignores invoice-only tooling and a retracted routing instruction stays open",()=>{
  assert.deepEqual(keys(commerce,"Our accountant uses Stripe for invoices."),[]);
  assert.deepEqual(keys(studio,"Send form enquiries to hi@example.com. Scratch that."),[]);
  assert.deepEqual(keys(studio,"Send form enquiries to hi@example.com. Do not send form enquiries there."),[]);
});

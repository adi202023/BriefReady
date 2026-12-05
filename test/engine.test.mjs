import test from "node:test";
import assert from "node:assert/strict";
import { analyze, EXAMPLES, formatBrief, formatQuestions, makeDraft, MAX_INPUT } from "../dist/engine.mjs";

const find=(model,key)=>model.findings.find(x=>x.key===key);
const names=(model)=>model.checklist.map(x=>x.text);
const studio=()=>analyze(EXAMPLES[0].text);

test("rejects blank and oversized requests",()=>{
  assert.throws(()=>analyze(" \n "),RangeError);
  assert.throws(()=>analyze("a".repeat(MAX_INPUT+1)),RangeError);
});
test("extracts exact project, owner, pages and form on the Round 1 example",()=>{
  const model=studio();
  assert.equal(find(model,"project").summary,"Website");
  assert.equal(find(model,"assets-logo").state,"Confirmed");
  assert.deepEqual(names(model),["Home page","Contact page","Contact form"]);
});
test("keeps unclear wording and missing decisions out of the checklist",()=>{
  const model=studio();
  assert.equal(find(model,"design").state,"Unclear");
  assert.equal(find(model,"delivery").state,"Unclear");
  assert.equal(find(model,"copy-owner").state,"Missing");
  assert.deepEqual(find(model,"copy-owner").evidence,[]);
  assert.match(makeDraft(model),/To be confirmed\n- Design direction/);
});
test("ranks routing, dates and copy ownership ahead of sign-off and style",()=>{
  const model=studio();
  assert.deepEqual(model.questions.slice(0,4).map(x=>x.finding),["form-destination","delivery","copy-owner","approval"]);
  assert.deepEqual(model.questions.slice(0,4).map(x=>x.phase),["quote","quote","quote","kickoff"]);
});
test("keeps evidence offsets exact even with indentation, emoji and CRLF",()=>{
  const source="  🟢 Build a website with Home and Contact pages.\r\n  Client will supply the copy.";
  const model=analyze(source);
  assert.equal(model.source,source);
  for(const row of model.findings) for(const span of row.evidence) assert.equal(source.slice(span.start,span.end),span.text);
});
test("preserves both sides of the same launch date conflict",()=>{
  const model=analyze(EXAMPLES[1].text);
  const date=find(model,"delivery");
  assert.equal(date.state,"Unclear");
  assert.equal(date.evidence.length,2);
  assert.match(date.question,/Which date/);
  assert.doesNotMatch(makeDraft(model),/12 December|19 December/);
});
test("does not conflate different milestone dates",()=>{
  const model=analyze("Kickoff on 10 December 2026 and launch on 19 December 2026.");
  assert.equal(find(model,"kickoff").summary,"10 December 2026");
  assert.equal(find(model,"delivery").summary,"19 December 2026");
});
test("identical dates in two formats are not a conflict",()=>{
  const model=analyze("Launch on 12 Dec 2026. Launch on 2026-12-12.");
  assert.equal(find(model,"delivery").state,"Confirmed");
});
test("marks numeric or impossible dates for clarification",()=>{
  for(const request of ["Launch by 04/05/26.","Launch by 31 February 2026.","Launch on 2026-02-30."]){
    assert.equal(find(analyze(request),"delivery").state,"Unclear");
  }
});
test("keeps historical dates outside the delivery commitment",()=>{
  const model=analyze("We discussed this on 10 December 2025. Build a website.");
  assert.equal(find(model,"delivery").state,"Missing");
});
test("recognises no fixed deadline as an explicit schedule constraint",()=>{
  assert.equal(find(analyze("No fixed deadline."),"delivery").state,"Confirmed");
});
test("does not promote optional and question-form features",()=>{
  for(const request of ["Maybe add online payments.","Could we add payments?","Include payments or online bookings."]){
    const model=analyze(request);
    assert.equal(find(model,"payments").state,"Unclear");
    assert.ok(!names(model).includes("Online payments"));
  }
});
test("preserves positive and negative feature scope without adding excluded work",()=>{
  const model=analyze("Build a website. Include a contact form. No payments. Live chat is not required.");
  assert.equal(find(model,"payments").excluded,true);
  assert.equal(find(model,"chat").excluded,true);
  assert.deepEqual(names(model),["Contact form"]);
});
test("handles a contradiction between an included and excluded feature",()=>{
  const model=analyze("Include checkout. No checkout.");
  assert.equal(find(model,"checkout").state,"Unclear");
  assert.equal(find(model,"checkout").evidence.length,2);
  assert.ok(!names(model).includes("Checkout"));
});
test("keeps explicitly excluded platforms outside the positive scope",()=>{
  const model=analyze("Build a website. Do not use Shopify.");
  assert.equal(find(model,"platform"),undefined);
  assert.equal(find(model,"platform-exclusion").state,"Confirmed");
});
test("avoids converting existing functionality into a requested deliverable",()=>{
  const model=analyze("We already have a website with a contact form. Build a new website.");
  assert.ok(!names(model).includes("Contact form"));
});
test("asks about form routing only for a confirmed contact form",()=>{
  assert.equal(find(studio(),"form-destination").state,"Missing");
  assert.equal(find(analyze("Build a website. No contact form."),"form-destination"),undefined);
  assert.equal(find(analyze("Build a website. Maybe add a contact form."),"form-destination"),undefined);
});
test("accepts an explicit form routing answer",()=>{
  const model=analyze("Include a contact form. Send form submissions to hello@example.com.");
  assert.equal(find(model,"form-destination").state,"Confirmed");
  assert.equal(model.questions.some(x=>x.finding==="form-destination"),false);
});
test("does not invent sign-off questions for the fully specified example",()=>{
  const model=analyze(EXAMPLES[2].text);
  assert.equal(find(model,"approval").state,"Confirmed");
  assert.equal(model.questions.length,0);
});
test("flags conflicting page counts and retains evidence",()=>{
  const model=analyze("Build a two-page website. Include Home, About and Contact pages.");
  assert.equal(find(model,"page-count").state,"Unclear");
  assert.equal(find(model,"page-count").evidence.length,2);
});
test("copies edits and checklist status without empty rows",()=>{
  assert.equal(formatBrief(" My draft ",[{text:" New page ",done:true},{text:"",done:false}]),"My draft\n\nDeliverables checklist\n\n[x] New page");
  assert.equal(formatQuestions([{text:"  A question? "},{text:""},{text:"Another?"}]),"1. A question?\n2. Another?");
});
test("safely handles maximum-length sparse input",()=>{
  const model=analyze("x".repeat(MAX_INPUT));
  assert.equal(model.source.length,MAX_INPUT);
  assert.equal(names(model).length,0);
});

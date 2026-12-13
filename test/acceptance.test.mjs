// The acceptance cases promised to the judges, one test each:
// Round 2 "judge acceptance cases" and the Round 3 acceptance checks.
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, EXAMPLES, MAX_INPUT } from "../dist/engine.mjs";
import { approveReply, proposeReply } from "../dist/replies.mjs";

const byKey = (m, k) => m.findings.find((f) => f.key === k);
const state = (m, k) => byKey(m, k)?.state;

test("R2 case 1: pages and form confirmed, logo owner kept, style and date unclear, inbox and copy owner asked", () => {
  const m = analyze(EXAMPLES[0].text);
  assert.equal(state(m, "pages"), "Confirmed");
  assert.equal(state(m, "form"), "Confirmed");
  assert.equal(byKey(m, "assets-logo").evidence[0].text, "We’ll supply the logo.");
  assert.equal(state(m, "design"), "Unclear");
  assert.equal(state(m, "delivery"), "Unclear");
  const qs = m.questions.map((q) => q.text);
  assert.ok(qs.includes("Where should form submissions go?"));
  assert.ok(qs.includes("Who will write and supply the page copy?"));
});

test("R2 case 2: 'Maybe add payments.' stays open, 'No payments.' is an exclusion, neither adds a deliverable", () => {
  const maybe = analyze("Maybe add payments.");
  const no = analyze("No payments.");
  assert.equal(state(maybe, "payments"), "Unclear");
  assert.equal(state(no, "payments"), "Confirmed");
  assert.equal(byKey(no, "payments").excluded, true);
  for (const m of [maybe, no]) assert.ok(!m.checklist.some((c) => /payment/i.test(c.text)));
});

test("R2 case 3: two launch dates keep both sources and stay unresolved; distinct milestones are not a conflict", () => {
  const m = analyze("Launch on 12 December 2026. Launch on 19 December 2026.");
  assert.equal(state(m, "delivery"), "Unclear");
  assert.deepEqual(byKey(m, "delivery").evidence.map((e) => e.text), ["Launch on 12 December 2026.", "Launch on 19 December 2026."]);
  const two = analyze("Design approval by 1 December 2026. Launch on 19 December 2026.");
  assert.equal(state(two, "delivery"), "Confirmed");
});

test("R2 case 4: empty input is refused, sparse input abstains, long input is capped", () => {
  assert.throws(() => analyze(""));
  const sparse = analyze("Website.");
  assert.equal(sparse.checklist.length, 0);
  assert.ok(sparse.findings.every((f) => f.state === "Missing"));
  assert.equal(MAX_INPUT, 10000);
});

test("R2 case 3 (evidence): every quote is the exact text at its offsets", () => {
  for (const ex of EXAMPLES) {
    const m = analyze(ex.text);
    for (const f of m.findings) for (const e of f.evidence) assert.equal(ex.text.slice(e.start, e.end), e.text);
  }
});

test("R3 check 1: a reply naming the inbox resolves routing after approval; the launch date stays open", () => {
  let m = analyze("Build a website with Home and Contact pages and a contact form. Aim for next Friday.");
  const reply = "Send enquiries to hello@studio.com. Launch date, will confirm later.";
  assert.deepEqual(proposeReply(m, reply).map((p) => p.key), ["form-destination"]);
  assert.equal(state(m, "form-destination"), "Missing", "nothing changes before approval");
  m = approveReply(m, reply, "form-destination");
  assert.equal(state(m, "form-destination"), "Confirmed");
  assert.equal(byKey(m, "form-destination").evidence[0].text, "Send enquiries to hello@studio.com.");
  assert.notEqual(state(m, "delivery"), "Confirmed");
});

test("R3 check 3: confirmed bookings without rules prompt follow-ups; excluded bookings do not", () => {
  const yes = analyze("Build a website with Home and Contact pages. Include online bookings.");
  assert.equal(state(yes, "booking-availability"), "Missing");
  assert.equal(state(yes, "booking-confirmation"), "Missing");
  const no = analyze("Build a website with Home and Contact pages. No bookings.");
  assert.ok(!no.findings.some((f) => f.key.startsWith("booking-")));
});

test("worked example (?demo=final) is the booking and checkout request with their follow-ups", () => {
  const m = analyze(EXAMPLES[3].text);
  for (const k of ["booking-availability", "booking-confirmation", "checkout-payment", "checkout-test"]) assert.equal(state(m, k), "Missing", k);
});

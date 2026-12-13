import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../dist/engine.mjs";
import { proposeReply, approveReply } from "../dist/replies.mjs";
const request =
  "Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.";
const reply =
  "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
test("typed reply introduces a proposed payment choice and leaves a vague launch open", () => {
  const model = analyze(request);
  assert.deepEqual(
    proposeReply(model, reply).map((x) => x.key),
    ["form-destination", "checkout-payment"],
  );
  const changed = approveReply(model, reply, "form-destination");
  assert.equal(
    changed.findings.find((r) => r.key === "delivery").state,
    "Unclear",
  );
  assert.deepEqual(
    proposeReply(changed, reply).map((x) => x.key),
    ["checkout-payment"],
  );
});
const model = analyze(request);
test("empty, whitespace, unrelated and oversized replies have no proposals", () => {
  for (const raw of ["", "  ", "Thank you for your time.", "x".repeat(10001)])
    assert.deepEqual(proposeReply(model, raw), []);
});
test("two different inboxes require clarification", () => {
  for (const raw of [
    "Send to A@STUDIO.COM and b@example.com.",
    "Send to a@example.com. Send to b@example.com.",
  ])
    assert.deepEqual(proposeReply(model, raw), []);
});
test("uppercase addresses, emoji and repeated pasted replies retain the original UTF-16 offsets", () => {
  const raw =
    "🚀 Thanks.\r\nSend to SALES@STUDIO.COM. We'll take card payments. Send to SALES@STUDIO.COM. We'll take card payments.";
  const matches = proposeReply(model, raw);
  assert.equal(matches.length, 2);
  for (const { evidence } of matches) {
    assert.equal(raw.slice(evidence.start, evidence.end), evidence.text);
    assert.equal(evidence.start, raw.indexOf(evidence.text));
  }
  assert.deepEqual(proposeReply(model, raw), matches);
});
test("HTML is literal evidence and a 10,000-character message is supported", () => {
  const clause = "Send enquiries to sales@studio.com <b>today</b>.";
  const raw = " ".repeat(10000 - clause.length) + clause;
  assert.equal(proposeReply(model, raw)[0].evidence.text, clause);
});
test("standalone concrete launch dates resolve only the launch date", () => {
  for (const raw of ["12 December 2026", "19 December"])
    assert.deepEqual(
      proposeReply(model, raw).map((x) => x.key),
      ["delivery"],
    );
  for (const raw of [
    "next Friday",
    "soon",
    "Launch date, will confirm later.",
    "31 February 2026",
  ])
    assert.deepEqual(proposeReply(model, raw), []);
});
test("payment choices stay separate and persist through subsequent approvals", () => {
  for (const raw of [
    "Card",
    "Use Stripe",
    "PayPal",
    "bank transfer",
    "no payments",
  ]) {
    const a = approveReply(model, raw, "checkout-payment");
    assert.notEqual(a, model);
    assert.ok(a.questions.some((q) => q.finding === "form-destination"));
    const b = approveReply(a, "hello@studio.com", "form-destination");
    assert.equal(
      b.findings.find((r) => r.key === "checkout-payment").summary,
      raw,
    );
  }
  assert.deepEqual(proposeReply(model, "Payment to be decided."), []);
});
test("booking hours and confirmation email bind to distinct active questions", () => {
  const m = analyze("Include online bookings.");
  const raw = "Booking hours are 9am to 5pm. Send a confirmation email.";
  assert.deepEqual(
    proposeReply(m, raw).map((x) => x.key),
    ["booking-availability", "booking-confirmation"],
  );
});
test("accept is immutable, repeat-safe and reversible from the prior review", () => {
  const before = structuredClone(model),
    after = approveReply(model, reply, "form-destination");
  assert.deepEqual(model, before);
  assert.equal(approveReply(after, reply, "form-destination"), after);
  assert.deepEqual(
    proposeReply(before, reply).map((x) => x.key),
    ["form-destination", "checkout-payment"],
  );
});

// Real typed replies: commas, line breaks and no full stops.
import { openDates } from "../dist/src/reconcile.js";
test("typed replies without full stops still split into inbox, payment and an open date", () => {
  for (const raw of [
    "send enquiries to hello@studio.com we'll take card payments launch date will confirm later",
    "Send enquiries to hello@studio.com, we'll take card payments, launch date will confirm later",
    "Send enquiries to hello@studio.com, we’ll take card payments, launch date will confirm later",
  ]) {
    const found = proposeReply(model, raw);
    assert.deepEqual(found.map((x) => x.key), ["form-destination", "checkout-payment"], raw);
    for (const { evidence } of found)
      assert.equal(raw.slice(evidence.start, evidence.end), evidence.text);
    assert.match(found[0].evidence.text, /hello@studio\.com$/);
    assert.match(found[1].evidence.text, /card payments/);
    assert.equal(openDates(raw).length, 1, raw);
  }
});
test("common inbox wording answers the form question", () => {
  for (const raw of [
    "Send them to hello@studio.com.",
    "Messages go to hello@studio.com.",
    "The form should email hello@studio.com.",
    "Enquiries to HELLO@STUDIO.COM",
  ])
    assert.deepEqual(proposeReply(model, raw).map((x) => x.key), ["form-destination"], raw);
  for (const raw of ["Invoice me at hello@studio.com.", "My email is hello@studio.com, call me later."])
    assert.deepEqual(proposeReply(model, raw), [], raw);
});
test("customer payment wording proposes a separate payment change", () => {
  for (const raw of ["We'll take payments online.", "Stripe please.", "We accept card payments"])
    assert.deepEqual(proposeReply(model, raw).map((x) => x.key), ["checkout-payment"], raw);
  for (const raw of ["Payment terms are 50% upfront.", "We'll pay the deposit next week.", "Payment to be decided."])
    assert.deepEqual(proposeReply(model, raw), [], raw);
});
test("vague launch wording is reported as open with exact evidence; specific dates are not", () => {
  const raw = "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
  const [note] = openDates(raw);
  assert.equal(note.text, "Launch date, will confirm later.");
  assert.equal(raw.slice(note.start, note.end), note.text);
  for (const vague of ["Launch next Friday.", "Go live soon.", "We'll confirm the launch date later."])
    assert.equal(openDates(vague).length, 1, vague);
  for (const fixed of ["Launch on 19 December 2026.", "Thanks!", ""])
    assert.equal(openDates(fixed).length, 0, fixed);
});
test("a reply pasted twice in one box still gives one inbox and one payment", () => {
  const raw = "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
  assert.deepEqual(proposeReply(model, raw + "\n" + raw).map((x) => x.key), ["form-destination", "checkout-payment"]);
});
test("booking words answer booking questions", () => {
  const m = analyze("Build a website with Home and Contact pages. Include online bookings.");
  assert.deepEqual(
    proposeReply(m, "Bookings are available weekdays 9am to 5pm, send a confirmation email to visitors").map((x) => x.key),
    ["booking-availability", "booking-confirmation"],
  );
});

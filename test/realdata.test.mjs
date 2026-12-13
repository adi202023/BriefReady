// Real-data proof: requests and replies that appear nowhere else in the repo.
// Every expectation below comes from the engine reading the text, and each
// mutation shows the output follows the input rather than a stored answer.
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, formatQuestions } from "../dist/engine.mjs";
import { proposeReply, approveReply } from "../dist/replies.mjs";
import { openDates } from "../dist/src/reconcile.js";

const row = (m, key) => m.findings.find((f) => f.key === key);
const state = (m, key) => row(m, key)?.state;
const list = (m) => m.checklist.map((x) => x.text);
const exact = (raw, e) => assert.equal(raw.slice(e.start, e.end), e.text);

const POTTERY =
  "Hi! We run a small pottery studio. We need a website with Home, Classes and Contact pages, plus a contact form. No payments online. Launch by 14 March.";
const BAKERY = "Our bakery wants a new site: Home, Menu and Visit Us pages. Maybe online ordering later? We'll send photos next week.";
const PHOTO = "Can you build a portfolio site for my photography? Gallery and About pages. I'd like it live sometime in spring. Not sure about a blog.";
const YOGA = "We need a booking website for our yoga classes: Home, Timetable and Contact pages, with a booking system. Launch 2 June.";
const CANDLES =
  "Please quote for an online shop for our candles: Home, Shop and Contact pages with checkout. Card payments only. We will provide product copy.";
const LAW = "Small law firm here. Website with Home, Team, Services and Contact pages and a contact form. Deadline is flexible.";

test("pottery: custom page names, form, exclusion and date are read from the text", () => {
  const m = analyze(POTTERY);
  assert.deepEqual(list(m), ["Home page", "Classes page", "Contact page", "Contact form"]);
  assert.equal(row(m, "payments").summary, "Excluded: online payments");
  assert.equal(row(m, "delivery").summary, "14 March");
  assert.equal(state(m, "form-destination"), "Missing");
  const pages = row(m, "pages").evidence[0];
  exact(POTTERY, pages);
  assert.equal(pages.text, "Home, Classes and Contact pages");
});
test("pottery mutations: rename a page, drop the exclusion, hedge the form, move the date", () => {
  const renamed = analyze(POTTERY.replace("Classes", "Workshops"));
  assert.deepEqual(list(renamed).slice(0, 3), ["Home page", "Workshops page", "Contact page"]);
  const noExclusion = analyze(POTTERY.replace(" No payments online.", ""));
  assert.equal(row(noExclusion, "payments"), undefined);
  const hedged = analyze(POTTERY.replace(", plus a contact form.", ". Maybe a contact form."));
  assert.equal(state(hedged, "form"), "Unclear");
  assert.ok(!list(hedged).includes("Contact form"));
  assert.equal(state(hedged, "form-destination"), undefined, "no inbox question for an unconfirmed form");
  const moved = analyze(POTTERY.replace("14 March", "21 March"));
  assert.equal(row(moved, "delivery").summary, "21 March");
});
test("bakery: a 'new site' with a two-word page name; hedged ordering stays unclear", () => {
  const m = analyze(BAKERY);
  assert.equal(row(m, "project").summary, "New site");
  assert.deepEqual(list(m), ["Home page", "Menu page", "Visit Us page"]);
  assert.ok(m.findings.some((f) => f.state === "Unclear" && /ordering/.test(f.evidence[0]?.text)));
  assert.equal(state(m, "copy-owner"), "Missing");
  const firm = analyze(BAKERY.replace("Maybe online ordering later?", "Include online ordering."));
  const ordering = firm.findings.find((f) => /ordering/.test(f.evidence[0]?.text || ""));
  assert.equal(ordering.evidence[0].text, "Include online ordering.", "evidence follows the edited wording");
  exact(BAKERY.replace("Maybe online ordering later?", "Include online ordering."), ordering.evidence[0]);
});
test("photography: a question-form project stays unclear; a bare page list is confirmed", () => {
  const m = analyze(PHOTO);
  assert.equal(state(m, "project"), "Unclear");
  assert.deepEqual(list(m), ["Gallery page", "About page"]);
  assert.equal(state(m, "delivery"), "Missing");
  const asked = analyze(PHOTO.replace("Gallery and About pages.", "Gallery and About pages?"));
  assert.notEqual(state(asked, "pages"), "Confirmed");
});
test("yoga: booking scope adds booking questions; removing it removes them", () => {
  const m = analyze(YOGA);
  assert.deepEqual(list(m), ["Home page", "Timetable page", "Contact page", "Online booking"]);
  for (const k of ["booking-availability", "booking-confirmation"]) assert.equal(state(m, k), "Missing");
  assert.equal(row(m, "delivery").summary, "2 June");
  const plain = analyze(YOGA.replace("booking website", "website").replace(", with a booking system", ""));
  assert.equal(state(plain, "booking-availability"), undefined);
  assert.ok(!list(plain).includes("Online booking"));
});
test("candles: shop pages and checkout confirmed; checkout questions follow checkout", () => {
  const m = analyze(CANDLES);
  assert.equal(row(m, "project").summary, "Online shop");
  assert.deepEqual(list(m), ["Home page", "Shop page", "Contact page", "Checkout"]);
  assert.equal(state(m, "copy-owner"), "Confirmed");
  assert.equal(state(m, "checkout-payment"), "Missing");
  const noCheckout = analyze(CANDLES.replace(" with checkout", ""));
  assert.equal(state(noCheckout, "checkout-payment"), undefined);
});
test("law firm: a noun-phrase requirement counts; offsets are exact", () => {
  const m = analyze(LAW);
  assert.deepEqual(list(m), ["Home page", "Team page", "Services page", "Contact page", "Contact form"]);
  assert.equal(row(m, "delivery").summary, "Deadline is flexible");
  for (const f of m.findings) for (const e of f.evidence) exact(LAW, e);
  const shifted = "\u{1F44B} " + LAW;
  for (const f of analyze(shifted).findings) for (const e of f.evidence) exact(shifted, e);
});

const BASE = "Build a website with Home and Contact pages and a contact form. We take payments by card. Launch date to be agreed. Client will provide the page copy.";
test("reply 1: shouted email casing still answers the form inbox, exact offsets", () => {
  const raw = "Please route form messages to INFO@Pottery.co.uk.";
  const [p, ...rest] = proposeReply(analyze(BASE), raw);
  assert.equal(rest.length, 0);
  assert.equal(p.key, "form-destination");
  assert.deepEqual([p.evidence.start, p.evidence.end], [0, 49]);
  exact(raw, p.evidence);
});
test("reply 2: a payment provider word proposes the payment change only", () => {
  const raw = "Payments: we'd like PayPal at checkout.";
  const found = proposeReply(analyze(BASE), raw);
  assert.deepEqual(found.map((x) => x.key), ["payments"]);
  assert.deepEqual([found[0].evidence.start, found[0].evidence.end], [0, 39]);
});
test("reply 3: a specific date resolves the launch date, not left open", () => {
  const raw = "Let's launch on 21 April 2027.";
  const found = proposeReply(analyze(BASE), raw);
  assert.deepEqual(found.map((x) => x.key), ["delivery"]);
  assert.deepEqual([found[0].evidence.start, found[0].evidence.end], [6, 30]);
  assert.equal(openDates(raw).length, 0);
});
test("reply 4: a booking answer binds to the booking confirmation question", () => {
  const raw = "Bookings: people book a class online and we confirm by email.";
  const found = proposeReply(analyze(YOGA), raw);
  assert.deepEqual(found.map((x) => x.key), ["booking-confirmation"]);
  assert.deepEqual([found[0].evidence.start, found[0].evidence.end], [0, 61]);
  assert.deepEqual(proposeReply(analyze(BASE), raw), [], "no booking question, no proposal");
});

test("required case: 3 rows; accepting only the inbox answers only that question", () => {
  const request = "Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.";
  const reply = "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
  const model = analyze(request);
  const proposals = proposeReply(model, reply);
  const open = openDates(reply);
  assert.equal(proposals.length + open.length, 3);
  assert.deepEqual(proposals.map((x) => x.key), ["form-destination", "checkout-payment"]);
  assert.deepEqual(open.map((x) => [x.start, x.end]), [[62, 94]]);
  const before = formatQuestions(model.questions);
  assert.match(before, /enquiries|form/i);
  const after = approveReply(model, reply, "form-destination");
  assert.equal(state(after, "form-destination"), "Confirmed");
  assert.deepEqual(proposeReply(after, reply).map((x) => x.key), ["checkout-payment"], "payment still waiting");
  assert.equal(state(after, "delivery"), "Unclear", "launch date stays open");
  const copied = formatQuestions(after.questions);
  assert.doesNotMatch(copied, /send (?:form )?enquiries|form send/i);
  assert.match(copied, /date/i);
  assert.ok(after.replies.some((r) => /hello@studio\.com/.test(r.text ?? JSON.stringify(r))));
});

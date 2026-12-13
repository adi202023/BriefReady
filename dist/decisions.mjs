// Each decision has its own activation condition and evidence requirements.
const rules = [
  {
    key: "booking-availability", parent: "booking", title: "Bookable availability", rank: 12,
    question: "Which days, hours or calendar determine when visitors can book?",
    why: "Fixed weekly slots and live calendar availability require different implementations.",
    topic: /\b(?:slots?|availability|bookable|appointments?|bookings?|calendar)\b/i,
    answer: /\b(?:mon(?:day)?s?|tue(?:sday)?s?|wed(?:nesday)?s?|thu(?:rsday)?s?|fri(?:day)?s?|sat(?:urday)?s?|sun(?:day)?s?|weekdays?|weekends?|daily|24\/7|google calendar|outlook calendar|calendly|\d{1,2}\s*(?:am|pm))\b/i,
  },
  {
    key: "booking-confirmation", parent: "booking", title: "Booking confirmation", rank: 13,
    question: "How should visitors receive their booking confirmation?",
    why: "Email, SMS and an on-screen receipt need different delivery and test steps.",
    topic: /\b(?:confirm(?:ation)?s?|reminders?)\b/i,
    answer: /\b(?:emails?|e-mails?|sms|text messages?|on[- ]screen|whatsapp)\b/i,
  },
  {
    key: "checkout-payment", parent: "checkout", title: "Checkout payment method", rank: 14,
    question: "How should customers pay at checkout?",
    why: "The payment method determines the integration and the order flow.",
    topic: /\b(?:payments?|pay|checkout|stripe|paypal|razorpay|cash on delivery|shop pay)\b/i,
    answer: /\b(?:stripe|paypal|razorpay|cash on delivery|bank transfer|credit card|debit card|upi|shop pay|shopify payments|pay on collection)\b/i,
  },
  {
    key: "checkout-test", parent: "checkout", title: "Test order acceptance", rank: 25,
    question: "What observable result should a successful checkout test order produce?",
    why: "An observable outcome gives the store owner a way to accept the checkout.",
    topic: /\b(?:test order|test checkout|checkout test)\b/i,
    answer: /\b(?:receipt|confirmation (?:email|number)|order (?:id|number)|recorded|inventory|stock|dashboard|paid status|marked (?:as )?paid|transaction id)\b/i,
  },
];

// What a typed answer to each decision should contain (used by the field checks).
export const ANSWER_PATTERNS = Object.fromEntries(rules.map(r => [r.key, r.answer]));
export const isTentative = text => /\?|\b(?:maybe|might|could|possibly|perhaps|tentative|probably|instead of|tbd|tbc|not sure|unsure|undecided|either|or|later|unknown|don't know)\b/i.test(text);
const negative = /\b(?:no|not|never|without|exclude|skip|avoid|don['’]t|won['’]t)\b/i;
const specificContext = {
  "booking-confirmation": /\b(?:bookings?|appointments?|visitors?|attendees?|slots?)\b/i,
};

export function decisionAnswer(key, span, {bookingOnly = false} = {}) {
  const rule = rules.find(rule => rule.key === key);
  if (!rule || isTentative(span.text) || negative.test(span.text)) return false;
  if (key === "booking-confirmation" && /\b(?:checkout|orders?|payment)\b/i.test(span.text)) return false;
  if (key === "checkout-payment" && /\b(?:subscriptions?|employees?|payroll|invoices?|salaries|salary)\b/i.test(span.text)) return false;
  if (key === "booking-availability" && /\b(?:next|maybe|tentative)\b/i.test(span.text)) return false;
  return rule.answer.test(span.text) && rule.topic.test(span.text) &&
    (!specificContext[key] || specificContext[key].test(span.text) || (bookingOnly && /\bconfirmations?\b/i.test(span.text)));
}

export function featureDecisions(findings, spans) {
  const rows = [];
  for (const rule of rules) {
    const parent = findings.find(row => row.key === rule.parent);
    if (parent?.state !== "Confirmed" || parent.excluded) continue;
    if (rule.key === "checkout-payment" && findings.some(row => row.key === "payments" && row.excluded && row.state === "Confirmed")) continue;
    const bookingOnly = !findings.some(row => row.key === "checkout" && !row.excluded);
    const evidence = spans.filter(span => decisionAnswer(rule.key, span, {bookingOnly}));
    const values = new Set(evidence.map(span => span.text.trim().replace(/[.!]$/, "").toLowerCase()));
    const state = values.size === 1 ? "Confirmed" : values.size > 1 ? "Unclear" : "Missing";
    rows.push({key:rule.key, title:rule.title, question:rule.question, why:rule.why, rank:rule.rank,
      phase:"quote", items:[], state, evidence, summary:state === "Confirmed" ? evidence[0].text : "To be confirmed"});
  }
  return rows;
}

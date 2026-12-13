// Field checks: each workspace field says, right under it, when what was
// typed is not what the field asks for. Messages are plain text and name
// what is required, with an example.
import { ANSWER_PATTERNS } from "../decisions.mjs";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const MASH = new Set(["qwer", "uiop", "asdf", "zxcv"]);
for (const row of ROWS)
  for (let i = 0; i + 5 <= row.length; i++) MASH.add(row.slice(i, i + 5));
for (const row of ROWS.slice(1))
  for (let i = 0; i + 4 <= row.length; i++) MASH.add(row.slice(i, i + 4));
const mashed = (w) => [...MASH].some((m) => w.includes(m));

const tokens = (text) => text.toLowerCase().match(/[\p{L}\p{N}@._'’/:-]+/gu) || [];
const OTHER_SCRIPT = /[^\p{Script=Latin}\P{L}]/u;

function realWord(w) {
  if (/\d/.test(w) || /[@/.]/.test(w.replace(/[.]$/, ""))) return true; // numbers, dates, emails, links
  const letters = w.replace(/[^a-z]/g, "");
  if (!letters) return true;
  if (letters.length === 1) return /^[aiou]$/.test(letters) || w.length > 1;
  return /[aeiouy]/.test(letters) && !/[^aeiouy]{6,}/.test(letters) && !/(.)\1\1/.test(letters) && !mashed(letters);
}

// True when the text cannot be read as words: key-mashing, repeated letters,
// symbols only. Other scripts than Latin are trusted.
export function junk(text) {
  const t = text.trim();
  if (!t) return false;
  if (!/\p{L}/u.test(t)) return true;
  if (OTHER_SCRIPT.test(t)) return false;
  const words = tokens(t);
  const real = words.filter(realWord).length;
  return real * 2 < words.length || (words.length <= 2 && real < words.length);
}

const PROJECT =
  /\b(?:web|sites?|websites?|pages?|landing|portfolio|stores?|shops?|apps?|blogs?|forms?|booking|bookings|book|checkout|home|homepage|contact|menu|gallery|domain|seo|design|redesign|launch|build|online|e-?commerce|wordpress|shopify|squarespace|wix|webflow|logo|products?|services?|sections?|newsletter|login|portal|project|features?|pricing|payments?|pay|cart|orders?|events?|members?|dashboard|about|faq|enquir(?:y|ies)|inquir(?:y|ies)|mobile|responsive|hosting|cms|copy|content|brand|layout|mockup|wireframe|template|theme|signup|sign-up|subscribe|search|map|video|photos?|images?|reviews?|testimonials?|careers|jobs|calendar|appointments?|reservations?|tickets?|donat(?:e|ions?)|courses?|lessons?|classes)\b/i;

const EXAMPLE_REQUEST = "e.g. “Build a site with Home and Contact pages by 14 March.”";

// The request should read as a client's message about a website.
export function checkRequest(text) {
  const t = text.trim();
  if (!t) return "";
  if (junk(t))
    return "Incorrect details: this doesn’t read as a client message. Required: the client’s words about the website, " + EXAMPLE_REQUEST;
  if (!OTHER_SCRIPT.test(t) && !PROJECT.test(t))
    return "Incorrect details: this doesn’t mention a website or what to build. Required: what the client wants made, " + EXAMPLE_REQUEST + " Press Review again to use it as written.";
  return "";
}

export function checkBrief(text) {
  if (!text.trim()) return "Required details missing: the brief is empty. Write the scope, e.g. “Home and Contact pages, a contact form, launch 14 March.”";
  if (junk(text)) return "Incorrect details: the brief doesn’t read as a scope. Required: what will be built, e.g. “Home and Contact pages with a contact form.”";
  return "";
}

export function checkReply(text) {
  return text.trim() && junk(text)
    ? "Incorrect details: this doesn’t read as the client’s reply. Required: their answer in words, e.g. “Send form messages to hello@studio.com.”"
    : "";
}

const ASKS = /^\s*(?:who|what|when|where|which|why|how|is|are|do|does|did|can|could|should|would|will|shall|may|have|has|please|confirm|tell|let)\b/i;
export function checkQuestion(text) {
  if (!text.trim()) return "Required details missing: the question is empty. Write what to ask the client, e.g. “Who will write the page copy?”";
  if (junk(text)) return "Incorrect details: this doesn’t read as a question. Required: a question for the client, e.g. “Who will write the page copy?”";
  if (!text.includes("?") && !ASKS.test(text))
    return "Incorrect format: write it as a question for the client, e.g. “Who will write the page copy?”";
  return "";
}

const PERSON = /\b(?:i|we|us|our|me|my|you|your|client|owner|team|staff|developer|designer|writer|copywriter|agency|studio|manager|director|founder|ceo|marketing|admin|someone|they|them|he|she|partner|boss|editor|freelancer)\b/i;
const NAMED = /\b[A-Z][a-z]+\b/;
const DATE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|today|tomorrow|tonight|week|weeks|month|months|day|days|quarter|q[1-4]|year|asap|soon|end of|next|this|deadline|launch|tbc|tbd|later|flexible|no rush|firm)\b|\d/i;
const TYPES = {
  delivery: [DATE, "a date", "“Launch on 14 March 2027.”"],
  kickoff: [DATE, "a date", "“Start on 6 January.”"],
  "form-destination": [/@|\b(?:inbox|email|e-mail|crm|hubspot|salesforce|mailchimp|sheet|spreadsheet|slack|team|sales|office|reception|desk|whatsapp|zapier|notion)\b|\b[A-Z][a-z]+\b/, "where form messages go", "“Send them to hello@studio.com.”"],
  form: [/@|\b(?:inbox|email|e-mail|crm|sheet|spreadsheet|team|office|desk)\b/i, "where form messages go", "“Send them to hello@studio.com.”"],
  "copy-owner": [PERSON, "who writes the copy", "“The client writes it; Sam edits.”"],
  approval: [new RegExp(PERSON.source + "|\\b(?:approv\\w*|sign(?:s|ed)?[- ]?off|signs|review\\w*|test\\w*|call|meeting|check\\w*)\\b", "i"), "who signs off and how", "“Priya signs off after a test enquiry.”"],
  design: [/\.[a-z]{2,}\b|https?:|\b(?:like|style|look|feel|clean|minimal|modern|bold|simple|dark|light|colou?rs?|fonts?|brand|reference|similar|playful|elegant|classic)\b/i, "a reference site or style", "“Like stripe.com: clean and light.”"],
  budget: [/\d|[$€£₹¥]|\b(?:flexible|tbd|tbc|open|fixed|hourly|day rate|quote)\b/i, "a budget or range", "“$3,000–4,000.”"],
  payments: [/\b(?:stripe|paypal|razorpay|card|cards|cash|bank|transfer|upi|invoice|apple pay|google pay|shop pay|klarna)\b/i, "a payment method", "“Card payments through Stripe.”"],
};
for (const [key, re] of Object.entries(ANSWER_PATTERNS))
  TYPES[key] ||= [
    re,
    {
      "booking-availability": "days, hours or a calendar",
      "booking-confirmation": "how the confirmation is sent",
      "checkout-payment": "a payment method",
      "checkout-test": "what a test order should show",
    }[key] || "the answer asked for",
    {
      "booking-availability": "“Weekdays 9am to 5pm.”",
      "booking-confirmation": "“By email.”",
      "checkout-payment": "“Cards through Stripe.”",
      "checkout-test": "“A receipt email with an order number.”",
    }[key] || "",
  ];

// Answers are checked against what each question asks for. A mismatch is a
// prompt, not a wall: pressing Save again keeps the answer as typed.
export function checkAnswer(key, text) {
  if (!text.trim()) return "Required details missing: type the client’s answer first.";
  if (junk(text)) return "Incorrect details: this doesn’t read as an answer. Type the client’s words" + (TYPES[key]?.[2] ? ", e.g. " + TYPES[key][2] : ".");
  const type = TYPES[key];
  if (type && !OTHER_SCRIPT.test(text) && !type[0].test(text))
    return "Incorrect details: this question needs " + type[1] + ", e.g. " + type[2] + " Press Save again to keep it as typed.";
  return "";
}

// Placeholder words people type to see what happens: they fill a field
// without saying anything, so they never count as an answer.
const FILLER = new Set(["hello","world","hi","hey","test","testing","tester","tests","ok","okay","k","yes","yeah","yep","no","nope","nah","idk","dunno","whatever","nothing","none","nil","null","undefined","na","n/a","tbd","tbc","todo","something","anything","stuff","thing","things","lorem","ipsum","dolor","bla","blah","blabla","abc","abcd","xyz","xxx","foo","bar","baz","qwe","asd","zxc","random","sample","example","demo","dummy","fake","hmm","lol","haha","sure","fine","good","done","maybe","etc","wtf","aaa","a","b","c","x","y","z"]);
const words = (text) => tokens(text).map((w) => w.replace(/^['’]+|['’.:-]+$/g, "")).filter(Boolean);
// Words that carry meaning: readable, not placeholder words, at least two letters.
const meaningful = (text) => words(text).filter((w) => !FILLER.has(w) && realWord(w) && w.replace(/[^\p{L}\p{N}]/gu, "").length >= 2);
const empty = (text) => !OTHER_SCRIPT.test(text) && !meaningful(text).length;

export function checkOwner(text) {
  if (!text.trim()) return "";
  if (junk(text) || !/\p{L}/u.test(text) || empty(text)) return "Incorrect details: name a person or role, e.g. “Sam (developer)”.";
  return "";
}
export function checkItem(text) {
  if (!text.trim()) return "Required details missing: name the checklist item, e.g. “Contact form sends to the inbox”.";
  if (junk(text) || empty(text)) return "Incorrect details: this doesn’t read as a checklist item, e.g. “Contact form sends to the inbox”.";
  return "";
}
// A done-check describes something you can see happen, so it needs a few real words.
export function checkDone(text) {
  if (!text.trim()) return "";
  if (junk(text) || empty(text) || (!OTHER_SCRIPT.test(text) && meaningful(text).length < 2))
    return "Incorrect details: say how you’ll know it’s done in a few words, e.g. “A test enquiry reaches the inbox”.";
  return "";
}
// The value to show and copy: what was typed when it passes its check, or nothing.
export function usable(check, text) {
  const t = (text || "").trim();
  return t && !check(t) ? t : "";
}

let ids = 0;
// Show (or clear, with an empty message) the message under a field's block.
export function flag(input, msg, anchor = input.closest("label") || input) {
  if (!input) return !msg;
  if (!input.id) input.id = "field-" + ++ids;
  const id = input.id + "-msg";
  let p = document.getElementById(id);
  if (!msg) {
    p?.remove();
    input.removeAttribute("aria-invalid");
    const rest = (input.getAttribute("aria-describedby") || "").split(" ").filter((x) => x && x !== id);
    if (rest.length) input.setAttribute("aria-describedby", rest.join(" "));
    else input.removeAttribute("aria-describedby");
    return true;
  }
  if (!p) {
    p = document.createElement("p");
    p.id = id;
    p.className = "field-msg";
    p.setAttribute("aria-live", "polite");
    anchor.after(p);
  }
  if (p.textContent !== msg) p.textContent = msg;
  input.setAttribute("aria-invalid", "true");
  const by = (input.getAttribute("aria-describedby") || "").split(" ").filter(Boolean);
  if (!by.includes(id)) input.setAttribute("aria-describedby", [...by, id].join(" "));
  return false;
}

// Re-check a field as it is edited, but only once it has been flagged, so a
// message never appears mid-word; the first check runs on change.
export function watch(input, check, anchor) {
  const run = () => flag(input, check(input.value), anchor);
  input.addEventListener("change", run);
  input.addEventListener("input", () => {
    if (input.getAttribute("aria-invalid") === "true") run();
  });
  return run;
}

import {decisionAnswer, featureDecisions} from "./decisions.mjs";

export const MAX_INPUT = 10000;

export const EXAMPLES = [
  {label: "Studio website", text: "Build a modern website with Home and Contact pages and a contact form. We’ll supply the logo. Aim for next Friday."},
  {label: "Conflicting dates + bookings", text: "Build a website with Home, Services and Contact pages. Launch on 12 December 2026. Launch on 19 December 2026. Include online bookings. No payments. Client will provide the page copy."},
  {label: "Clear e-commerce scope", text: "Build an online store with Home, Shop and Contact pages. Use Shopify. Include checkout and product search. No subscriptions. Launch by 20 December 2026. Client will provide all product photos and page copy. Use Stripe at checkout. Sign-off requires a test order that produces a receipt."},
  {label: "Booking & checkout", text: "Build a website with Home and Contact pages. Include a contact form, online bookings and checkout. Aim for next Friday. Client will supply the copy."},
];

const FEATURES = [
  ["form", "Contact form", /\b(?:contact|enquir(?:y|ies)|inquir(?:y|ies)|lead capture) form\b/i, "Should the form be included, and where should its submissions go?", "Form routing can change implementation and testing."],
  ["booking", "Online booking", /\b(?:online\s+)?(?:appointment(?:s)?\s+)?(?:bookings?|booking system|reservations?)\b/i, "Should online bookings be included? What should a visitor be able to book?", "Booking rules can change the scope and estimate."],
  ["payments", "Online payments", /\b(?:online\s+)?payment(?:s| gateway)?\b/i, "Are online payments part of this release? If so, which payment method is required?", "Payment processing changes integration and testing work."],
  ["checkout", "Checkout", /\bcheckout\b/i, "Should checkout be included, and what should a test order demonstrate?", "Checkout changes the implementation and acceptance checks."],
  ["search", "Search", /\b(?:product|site) search\b|\bsearch (?:bar|feature|functionality)\b/i, "What should visitors be able to search?", "Search can change how content and data are organised."],
  ["signin", "Sign-in", /\b(?:log[ -]?in|sign[ -]?in|user accounts?|authentication)\b/i, "Who should sign in, and what should signed-in users be able to do?", "Accounts affect implementation and access rules."],
  ["newsletter", "Newsletter signup", /\b(?:newsletter|mailing list)\b/i, "Should newsletter signup be included, and where should subscribers be sent?", "Subscription routing can require an integration."],
  ["subscriptions", "Subscriptions", /\bsubscriptions?\b/i, "Are recurring subscriptions in scope?", "Recurring billing changes implementation and ongoing operations."],
  ["chat", "Live chat", /\b(?:live chat|chatbot)\b/i, "Should live chat be included, and who will respond?", "The answer affects integration and ownership."],
  ["cms", "Content management", /\b(?:cms|content management(?: system)?)\b/i, "Who needs to edit the site after launch, and what should they edit?", "Editor access changes how the site needs to be built."],
  ["catalogue", "Product catalogue", /\b(?:product (?:catalog(?:ue)?|listings?)|inventory)\b/i, "How many products need to be listed, and who supplies the catalog data?", "Catalogue size and data ownership affect the estimate."],
  ["analytics", "Analytics", /\b(?:analytics|tracking)\b/i, "Which actions need to be measured, and which analytics tool should be used?", "Tracking requirements affect setup and testing."],
  ["gallery", "Gallery", /\b(?:photo |image |project )?galler(?:y|ies)\b/i, "What should the gallery display, and who provides its content?", "Content and behaviour affect the scope."],
  ["filter", "Filters", /\b(?:product |search )?filters?\b/i, "Which filters should visitors be able to use?", "Filter options change the scope and data requirements."],
  ["mobile", "Responsive layout", /\b(?:mobile[- ]friendly|responsive (?:design|layout|website)|works on mobile)\b/i, "Which devices or viewport sizes need to be supported?", "Device requirements change design and testing effort."],
  ["multilingual", "Multiple languages", /\b(?:multilingual|multi-language|language switcher)\b/i, "Which languages must launch, and who provides translations?", "The answer affects content work and testing."],
  ["seo", "Search optimisation", /\b(?:seo|search engine optimi[sz]ation)\b/i, "Which SEO tasks belong in this project?", "The answer defines the SEO scope."],
];

const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
const DATE = new RegExp(`\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:[ ,]+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:[ ,]+\\d{4})?|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?)\\b`, "gi");
const RELATIVE = /\b(?:asap|urgent(?:ly)?|quickly|soon|(?:by )?next\s+(?:week|month|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)|tomorrow|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|(?:this|by)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|end of (?:the |this )?(?:week|month))\b/i;
const HEDGE = /\b(?:maybe|perhaps|possibly|optional|consider(?:ing)?|might|could|ideally|if (?:possible|needed|the budget|we can|there is)|would be nice|nice.to.have|prefer(?:red|ably)?|thinking about|should we|not sure|aim for|tentative|to be confirmed|tbd|tbc|either)\b/i;
const VAGUE = /\b(?:modern|simple|clean|premium|professional|beautiful|minimal(?:ist)?|nice|sleek|user.friendly|fast|scalable|affordable|some|basic|quick)\b/i;
const OUT_OF_SCOPE = /\b(?:no\s+(?!need\b)|no need (?:for|to (?:add|build|include))\s+|(?:do|does|must|should)\s+not\s+(?:need|include|add|want|use|build|integrate)\s+|(?:don['’]t|doesn['’]t)\s+(?:need|include|add|want|use|build|integrate)\s+|without\s+(?:an?\s+)?|exclude\s+|skip\s+|out of scope\s*:?\s*)/ig;
const INTENT = /\b(?:build|create|make|design|redesign|develop|launch|include|add|implement|needs?|wants?|must|should|require(?:s|d)?|will|use|deliver|integrate|allow|support|provide|quote for|looking for)\b/i;
const SITE = /\b(?:website|web site|landing page|web app(?:lication)?|online (?:store|shop)|e-commerce (?:website|site|store)|portfolio site|new site)\b/i;
// A requirement written as a noun phrase ("Website with Home and Contact pages.").
const SITE_FRAGMENT = /^\s*(?:[-•*]\s*)?(?:an? )?(?:new )?(?:website|web site|online (?:store|shop)|portfolio site)\s+(?:with|for|including)\b/i;
const PAGE_NAME = "(?:home(?:page)?|about(?: us)?|contact(?: us)?|services?|pricing|portfolio|projects?|shop|store|products?|blog|faq|careers?|testimonials?|team|menu|gallery|booking|checkout|privacy policy|terms and conditions)";
const NAMED_PAGE = new RegExp(`\\b(?:${PAGE_NAME})(?:\\s*(?:,|&|and|\\+)\\s*(?:${PAGE_NAME}))*\\s+(?:pages?|sections?)\\b|\\bhomepage\\b`, "ig");
// Custom page names are written capitalised in a list that ends in "pages".
const CAP_PAGE = "(?!(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Single|The|A|An|More|Extra|Static|Web|Landing|Our|My|Your|All|Main|Key|Some|Several|Many|Few|Other|New|Additional|Website|Build|Include|Add|We|I|Please|Need|Its|Their)\\b)[A-Z][a-z'’-]+(?: Us)?";
const LISTED_PAGE = new RegExp(`\\b${CAP_PAGE}(?:\\s*(?:,|&|and|\\+)\\s*${CAP_PAGE})*\\s+(?:pages?|sections?)\\b`, "g");
const PAGES_AFTER = new RegExp(`\\b(?:pages?|sections?)\\s*:\\s*((?:${PAGE_NAME})(?:\\s*(?:,|&|and|\\+)\\s*(?:${PAGE_NAME}))*)`, "ig");
const COUNT = /\b(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|single)[ -](?:website\s+)?(?:pages?|sections?)(?!\s+copy)\b/ig;
const PLATFORM = /\b(?:wordpress|shopify|webflow|squarespace|wix|framer|woocommerce)\b/i;
const ASSET = /\b(?:page copy|web(?:site)? copy|copywriting|text content|copy|content|logo|(?:product )?photos?|images?|brand (?:assets|guidelines))\b/i;
const OWNER_ACTION = /\b(?:(?:we|i|you)(?:['’]ll| will| must| should| can)\s+(?:supply|provide|write|send|create|handle|deliver)|(?:client|agency|developer|designer|team|freelancer)(?:\s+will|\s+must|\s+should|\s+can)?\s+(?:supp(?:ly|lies)|provid(?:e|es)|writ(?:e|es)|send(?:s)?|creat(?:e|es)|handl(?:e|es)|deliver(?:s)?)|(?:supplied|provided|written|handled|created)\s+by)\b/i;
const ACCEPTANCE = /\b(?:sign[- ]?off|approval|acceptance criteria|definition of done|approved by|considered complete|test order)\b/i;
const CONTENT_WORD = /\b(?:page copy|web(?:site)? copy|copywriting|text content|copy|content)\b/i;
const BUDGET = /\b(?:budget|fixed price|fixed fee|maximum spend|price cap)\b|(?:₹|\$|£|€)\s*\d/i;
const ROUTING = /\b(?:submissions?|form entries|enquiries|inquiries|messages)\s+(?:(?:should|will|must|can|need to)\s+)?(?:be\s+)?(?:go|send|sent|forward(?:ed)?|rout(?:e|ed)|deliver(?:ed)?)(?:\s+directly)?\s+to\b|\b(?:send|route|forward)\s+(?:the\s+)?(?:form\s+)?(?:submissions?|form entries|enquiries|inquiries|messages)\s+to\b/i;
const LEXICAL_CONSTRAINT = /\b(?:must not|cannot|can't|can’t|out of scope|only|at most|at least)\b/i;
const wordedCount = new Map(["zero","one","two","three","four","five","six","seven","eight","nine","ten"].map((x, i)=>[x,i]));

const CLEAN = (s) => s.trim().replace(/^[•*\-\s]+|[.!?,;\s]+$/g, "");
const occurs = (pattern, s) => { pattern.lastIndex = 0; return pattern.test(s); };
const all = (pattern, s) => [...s.matchAll(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags+"g"))];

export function clauses(source) {
  const separators = /[;\n]+|[.!?](?=\s|$)|,\s+(?=(?:but|however|except)\b)|\s+(?:but|however)\s+(?=(?:no|do not|don['’]t|we|you|client|exclude|include|add)\b)|,?\s+and\s+(?=(?:launch|kickoff|kick off|deliver|review|go live|draft)\s+(?:by|on|is due)\b)/gi;
  const pieces = [];
  let start = 0;
  const append = (end) => {
    const raw = source.slice(start, end);
    const lead = raw.match(/^\s*/)[0].length;
    const text = raw.trim();
    if (text) pieces.push({start: start+lead, end: start+lead+text.length, text});
  };
  for (const match of source.matchAll(separators)) {
    const includeMark = /^[.!?]$/.test(match[0]);
    append(match.index + Number(includeMark));
    start = match.index + match[0].length;
  }
  append(source.length);
  return pieces;
}

function typeOfDate(text) {
  if (/\b(?:kickoff|kick.off|start(?:s|ing)?)\b/i.test(text)) return ["kickoff", "Kickoff date"];
  if (/\b(?:feedback|review|revisions?|approved?|sign[- ]?off)\b/i.test(text)) return ["review", "Review date"];
  if (/\b(?:draft|mockup|prototype)\b/i.test(text)) return ["draft", "Draft due date"];
  return ["delivery", "Delivery or launch date"];
}

function normalizeDate(date) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [year, month, day] = date.split("-").map(Number);
    const checked = new Date(Date.UTC(year, month-1, day));
    return year === checked.getUTCFullYear() && month === checked.getUTCMonth()+1 && day === checked.getUTCDate()
      ? {year, month, day} : null;
  }
  const month = date.match(new RegExp(MONTH, "i"))?.[0].slice(0,3).toLowerCase();
  if (!month) return null;
  const digits = date.match(/\d+/g).map(Number);
  const year = digits[1] || null;
  const monthNumber = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(month)+1;
  const checked = new Date(Date.UTC(year || 2000, monthNumber-1, digits[0]));
  return monthNumber && monthNumber === checked.getUTCMonth()+1 && digits[0] === checked.getUTCDate()
    ? {year, month:monthNumber, day:digits[0]} : null;
}

function datesDisagree(a, b) {
  return a.day !== b.day || a.month !== b.month || (a.year && b.year && a.year !== b.year);
}

function commitment(text) {
  if (text.trimEnd().endsWith("?") || /\b(?:we|client|our site) (?:already|currently) (?:have|has|use|uses|include|includes)\b/i.test(text)) return false;
  if (/\b(?:we|client|our site) (?:have|has|use|uses)\b/i.test(text) && !/\b(?:need|want|must|should|will|require|add|build)\b/i.test(text)) return false;
  return INTENT.test(text) || /^(?:[•*-]|\d+[.)])\s/.test(text);
}

function featureExclusion(text, index, length=0) {
  const after=text.slice(index+length);
  if (length && /^\s+(?:(?:is|are)\s+)?(?:out of scope|not (?:needed|required|included)|won['’]t be included)\b/i.test(after)) return true;
  const lead = text.slice(Math.max(0,index-68),index);
  return all(OUT_OF_SCOPE, lead).some(m => {
    const tail = lead.slice(m.index+m[0].length);
    return !/\b(?:but|however|with|add|include|need|want|requires?)\b/i.test(tail) && tail.split(/\s+/).filter(Boolean).length <= 8;
  });
}

function pageLabels(matches) {
  const text = matches.replace(/\b(?:pages?|sections?)\s*:\s*/i,"").replace(/\s+(?:pages?|sections?)\b/i,"");
  const suffix = /\bsections?\b/i.test(matches) ? " section" : " page";
  return text.split(/\s*(?:,|&|\band\b|\+)\s*/i).filter(Boolean).map(x=>{
    const clean = x.trim().replace(/^homepage$/i,"home");
    return clean[0].toUpperCase()+clean.slice(1)+suffix;
  });
}

function finding(key, title, state, evidence, summary, extra={}) {
  return {key,title,state,evidence:evidence ? [evidence] : [],summary,items:[],...extra};
}

function excerpt(span, match) {
  const start=span.start+match.index;
  return {start,end:start+match[0].length,text:match[0]};
}

function openDecision(key, title, question, why, rank, evidence=null, extra={}) {
  return finding(key,title,evidence ? "Unclear" : "Missing",evidence,"To be confirmed",
    {question,why,rank,phase:rank < 40 ? "quote" : "kickoff",...extra});
}

function commonQuestions() {
  return {
    scope: ["What should this website or project deliver?", "Scope determines what is included in the estimate.", 5],
    pages: ["Which pages or sections should be included?", "The page list affects design and build effort.", 6],
    deadline: ["What date should we aim for, and is it firm?", "The answer changes the schedule and availability.", 22],
    copy: ["Who will write and supply the page copy?", "Copywriting changes the work included in the quote.", 31],
    approval: ["What will count as sign-off, and who approves it?", "The team needs a shared definition of done.", 42],
    direction: ["Which reference site best matches the style you want?", "A concrete reference guides design review.", 45],
  };
}

export function analyze(raw) {
  if (typeof raw !== "string" || !raw.trim()) throw new RangeError("Paste a client request or load an example to start.");
  if (raw.length > MAX_INPUT) throw new RangeError("Keep the request to 10,000 characters or fewer.");
  const q = commonQuestions();
  const findings = [];
  const seen = new Map();
  const dateValues = new Map();
  const timelineKnown = new Set();
  const pageCounts = [];
  const add = row => {
    const prior = seen.get(row.key);
    if (!prior) {
      findings.push(row);
      seen.set(row.key,row);
      return;
    }
    if (prior.state !== row.state || prior.excluded !== row.excluded) {
      prior.state = "Unclear";
      prior.summary = "To be confirmed";
      prior.excluded = false;
      prior.items = [];
      prior.question ||= row.question || `What is the agreed requirement for ${row.title.toLowerCase()}?`;
      prior.why ||= row.why || "The wording gives different expectations for the same decision.";
      prior.phase ||= row.phase || "quote";
      prior.rank ??= row.rank ?? 10;
    } else if (prior.state === "Confirmed") {
      prior.items = [...new Set([...prior.items,...row.items])];
      if (prior.summary !== row.summary && row.key !== "project") prior.summary += ` / ${row.summary}`;
    }
    for (const span of row.evidence) if (!prior.evidence.some(x=>x.start===span.start && x.end===span.end)) prior.evidence.push(span);
  };

  const spans = clauses(raw);
  for (const span of spans) {
    const text=span.text;
    const clean=CLEAN(text);
    const tentative=HEDGE.test(text) || text.trimEnd().endsWith("?") || /\b(?:we|i|you) can\b/i.test(text);
    const explicit=(commitment(text) || SITE_FRAGMENT.test(text)) && !tentative;
    let recognized=false;
    const site = text.match(SITE);
    if (site) {
      recognized=true;
      if (explicit && !featureExclusion(text,site.index)) {
        const name=site[0][0].toUpperCase()+site[0].slice(1).toLowerCase();
        add(finding("project","Project type","Confirmed",span,name));
      } else if (tentative) add(openDecision("project","Project type",...q.scope,span));
    }

    const lists=[...all(NAMED_PAGE,text),...all(LISTED_PAGE,text),...all(PAGES_AFTER,text)];
    const widest=lists.filter((m,i)=>!lists.some((n,j)=>j!==i && n.index<=m.index && n.index+n[0].length>=m.index+m[0].length && (n[0].length>m[0].length || j<i)));
    for (const pages of widest) {
      recognized=true;
      const items=pageLabels(pages[0]);
      const listedWithHeader=/\b(?:pages?|sections?)\s*:/i.test(text) || text.trim().replace(/[.!]+$/,"")===pages[0];
      const excluded=featureExclusion(text,pages.index);
      const record = (explicit || (listedWithHeader && !tentative)) && !excluded;
      if (record) add(finding("pages","Pages and sections","Confirmed",excerpt(span,pages),items.join(", "),{items}));
      else add(openDecision("pages","Pages and sections",...q.pages,span));
    }
    for (const count of all(COUNT,text)) {
      recognized=true;
      if (explicit && !featureExclusion(text,count.index)) {
        const number = count[0].toLowerCase().split(/[ -]/)[0];
        pageCounts.push({num:wordedCount.get(number)??Number(number),span});
        add(finding("page-count","Page count","Confirmed",span,count[0]));
      } else add(openDecision("page-count","Page count",...q.pages,span));
    }

    const approval=ACCEPTANCE.test(text);
    if (approval) {
      recognized=true;
      if (!tentative && !VAGUE.test(text) && /\b(?:requires?|if|when|must|after|approved by|includes?|criteria\s*:)\b/i.test(text)) {
        add(finding("approval","Sign-off criteria","Confirmed",span,clean));
      } else add(openDecision("approval","Sign-off criteria",...q.approval,span));
    }

    for (const [key,title,pattern,question,why] of FEATURES) {
      const hit=text.match(pattern);
      if (!hit) continue;
      recognized=true;
      // Approval text can mention a feature without creating a second deliverable.
      const excluded=featureExclusion(text,hit.index,hit[0].length);
      // Implementation details mention the feature without reopening its agreed scope.
      const detailKeys = key === "booking" ? ["booking-availability","booking-confirmation"] :
        key === "checkout" ? ["checkout-payment","checkout-test"] : [];
      if (!excluded && !tentative && !explicit && detailKeys.some(k=>decisionAnswer(k,span))) continue;
      if (approval && !/\b(?:include|add|build|implement|with)\b/i.test(text) && !excluded) continue;
      if (excluded && !tentative) {
        add(finding(key,title,"Confirmed",span,`Excluded: ${title.toLowerCase()}`,{excluded:true,question,why,rank:9,phase:"quote"}));
      } else if (explicit && !/\b(?:or|alternatively)\b/i.test(text)) {
        add(finding(key,title,"Confirmed",excerpt(span,hit),title,{items:[title],question,why,rank:9,phase:"quote"}));
      } else {
        add(openDecision(key,title,question,why,9,span));
      }
    }

    const route=ROUTING.test(text);
    if (route) {
      recognized=true;
      if (!tentative && !/\b(?:where|tbd|tbc|someone|decide|to be decided)\b/i.test(text) && !occurs(OUT_OF_SCOPE,text)) {
        add(finding("form-destination","Form submission destination","Confirmed",span,clean));
      } else add(openDecision("form-destination","Form submission destination","Where should form submissions go?","Routing affects how the form is built.",4,span));
    }

    const fixed=all(DATE,text);
    const relative=RELATIVE.test(text);
    const timing=/\b(?:launch|due|deadline|deliver(?:y)?|go live|kickoff|kick off|review date|(?:review|draft|sign[- ]?off|ready) (?:by|on)|aim for)\b/i.test(text)
      || /^(?:by|due)\s/i.test(clean);
    const noFixed=/\bno (?:fixed|firm|set) deadline\b|\bdeadline (?:is )?flexible\b/i.test(text);
    if (noFixed && !tentative) {
      recognized=true;
      add(finding("delivery","Delivery window","Confirmed",span,clean));
    } else if ((fixed.length || relative) && (timing || (relative && !/\b(?:asked|said|discussed|happened|spoke)\b/i.test(text)))) {
      recognized=true;
      const [key,title]=typeOfDate(text);
      const normalized=fixed.map(m=>normalizeDate(m[0]));
      const exact=fixed.length===1 && normalized[0] && !tentative && !relative
        && !/\b(?:between|by around|around|or|approximately|approx|about)\b/i.test(text);
      if (exact) {
        const prior=dateValues.get(key);
        if (prior && datesDisagree(prior,normalized[0])) {
          add(openDecision(key,title,"Which date should we use for this milestone?","The request gives competing dates for the same milestone.",20,span));
          const record=seen.get(key);
          record.question="Which date should we use for this milestone?";
          record.why="The request gives competing dates for the same milestone.";
          record.rank=20;
        } else {
          dateValues.set(key,normalized[0]);
          add(finding(key,title,"Confirmed",span,fixed[0][0]));
        }
        timelineKnown.add(key);
      } else {
        add(openDecision(key,title,...q.deadline,span));
        timelineKnown.add(key);
      }
    } else if (timing && /\b(?:deadline|delivery date|launch date)\b/i.test(text) && /\b(?:tbd|tbc|flexible|soon|decide|unknown)\b/i.test(text)) {
      recognized=true;
      add(openDecision("delivery","Delivery or launch date",...q.deadline,span));
    }

    if (ASSET.test(text) && OWNER_ACTION.test(text)) {
      recognized=true;
      const content=CONTENT_WORD.test(text);
      const key=content ? "copy-owner" : `assets-${text.match(ASSET)[0].toLowerCase()}`;
      if (!tentative && !occurs(OUT_OF_SCOPE,text) && !/\bnot\b/i.test(text)) {
        add(finding(key,content ? "Copy and content ownership" : "Asset ownership","Confirmed",span,clean));
      } else {
        add(openDecision(key,content ? "Copy and content ownership" : "Asset ownership",
          content ? q.copy[0] : "Who will provide these assets, and when?",q.copy[1],q.copy[2],span));
      }
    }

    if (PLATFORM.test(text)) {
      recognized=true;
      const flag=/\b(?:or|either)\b/i.test(text);
      const platform=text.match(PLATFORM);
      const excluded=featureExclusion(text,platform.index,platform[0].length);
      add(explicit && !flag && !excluded ? finding("platform","Platform","Confirmed",span,platform[0]) :
        excluded && !tentative ? finding("platform-exclusion","Platform restriction","Confirmed",span,clean,{excluded:true}) :
        openDecision("platform","Platform","Which platform, if any, is required?","A platform choice affects setup and ongoing handoff.",11,span));
    }

    if (BUDGET.test(text)) {
      recognized=true;
      add(!tentative && /(?:₹|\$|£|€)\s*\d|\b\d[\d,.]*\s?(?:k\b|usd|inr|eur|gbp|rupees?|dollars?)\b/i.test(text) && !VAGUE.test(text)
        ? finding("budget","Budget constraint","Confirmed",span,clean)
        : openDecision("budget","Budget","What budget range should the quote work within?","Budget affects which options are practical.",23,span));
    }
    const vague=text.match(VAGUE);
    if (vague && !BUDGET.test(text) && !approval && !OWNER_ACTION.test(text)) {
      recognized=true;
      add(openDecision("design","Design direction",...q.direction,excerpt(span,vague)));
    }
    if (LEXICAL_CONSTRAINT.test(text) && !recognized && !tentative) {
      recognized=true;
      add(finding(`constraint-${span.start}`,"Stated constraint","Confirmed",span,clean));
    }
    if (!recognized && /[\p{L}\p{N}]/u.test(text) && !/^(?:hi|hello|hey|thanks|thank you|regards|kind regards|best)[!.]?$/i.test(clean)) {
      add(openDecision(`review-${span.start}`,"Wording to review","Is this part of the agreed scope? If so, how should it appear in the brief?","A decision needs the client’s confirmation.",39,span));
    }
  }

  const uniqueCounts=[...new Set(pageCounts.map(x=>x.num))];
  const listed=seen.get("pages");
  if (uniqueCounts.length>1 || (listed?.state==="Confirmed" && uniqueCounts.length===1 && listed.items.length>uniqueCounts[0])) {
    const row=openDecision("page-count","Page count","How many pages should the quote include, and what are their names?","The stated page counts or page list disagree.",6,pageCounts[0].span);
    row.evidence=[...pageCounts.map(x=>x.span),...(listed?.evidence||[])];
    add(row);
    const count=seen.get("page-count");
    count.question=row.question;
    count.why=row.why;
  }

  if (!seen.has("project") && !seen.has("pages") && !seen.has("page-count") && !findings.some(x=>x.items.length)) add(openDecision("project","Project scope",...q.scope));
  if ((SITE.test(raw) || seen.has("page-count")) && !seen.has("pages")) add(openDecision("pages","Page list",...q.pages));
  if (seen.get("form")?.state==="Confirmed" && !seen.get("form").excluded && !seen.has("form-destination")) {
    add(openDecision("form-destination","Form submission destination","Where should form submissions go?","Routing affects how the form is built and tested.",4));
  }
  if (!timelineKnown.has("delivery") && !seen.has("delivery")) add(openDecision("delivery","Delivery or launch date",...q.deadline));
  if (!seen.has("copy-owner")) add(openDecision("copy-owner","Page copy ownership",...q.copy));
  if (!seen.has("approval")) add(openDecision("approval","Sign-off criteria",...q.approval));

  const conditional = featureDecisions(findings, spans);
  const covered = new Set(conditional.flatMap(row => row.evidence.map(span => span.start)));
  const meaningful = findings.filter(row => !(row.key.startsWith("review-") && covered.has(row.evidence[0]?.start)));
  return assemble(raw, [...meaningful, ...conditional]);
}

export function assemble(raw, findings, replies = []) {
  const canonical=(s)=>s.toLowerCase().trim();
  const checkKeys=new Set();
  const checklist=[];
  for (const row of findings.filter(x=>x.state==="Confirmed" && !x.excluded)){
    for (const item of row.items) if (!checkKeys.has(canonical(item))){
      checkKeys.add(canonical(item));
      checklist.push({text:item, done:false});
    }
  }
  const activeQuestions=new Map();
  for (const row of findings.filter(x=>x.state!=="Confirmed" && x.question).sort((a,b)=>a.rank-b.rank)) {
    const key=canonical(row.question);
    if (!activeQuestions.has(key)) activeQuestions.set(key,{text:row.question,why:row.why,phase:row.phase,finding:row.key});
  }
  const notes=findings.filter(x=>x.state==="Confirmed" && !x.items.length)
    .map(x=>`${x.title}: ${x.summary}`);
  const pending=[...new Set(findings.filter(x=>x.state!=="Confirmed").map(x=>x.title))];
  return {source:raw,replies,findings,checklist,questions:[...activeQuestions.values()],notes,pending};
}

export function makeDraft(model) {
  return [
    "Project brief",
    "",
    "Confirmed details",
    ...(model.notes.length ? model.notes.map(x=>`- ${x}`) : ["- No additional confirmed details."]),
    "",
    "To be confirmed",
    ...(model.pending.length ? model.pending.map(x=>`- ${x}`) : ["- No additional decision identified."]),
  ].join("\n");
}

export function formatBrief(draft, checklist) {
  const items=checklist.filter(x=>x.text.trim());
  return [draft.trim(),"Deliverables checklist",items.length ? items.map(x=>[
    `[${x.done?"x":" "}] ${x.text.trim()}`,
    ...(x.owner?.trim() || x.acceptance?.trim() ? [
      `    Owner: ${x.owner?.trim() || "Unassigned"}`,
      `    Acceptance check: ${x.acceptance?.trim() || "Not specified"}`,
    ] : []),
  ].join("\n")).join("\n") : "No deliverables entered."].filter(Boolean).join("\n\n");
}

export function formatQuestions(questions) {
  return questions.map(q=>q.text.trim()).filter(Boolean).map((q, i)=>`${i+1}. ${q}`).join("\n");
}

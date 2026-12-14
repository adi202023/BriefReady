<div align="center">

# BriefReady

### Know what to ask *before* you quote.

Paste a messy client message. Get a brief, a checklist and the exact questions to send.<br>
Every suggestion keeps the client's own words.

**[▶ Try it live](https://briefready-novarise.vercel.app/)** &nbsp;·&nbsp; **[Worked example for judges](https://briefready-novarise.vercel.app/?demo=final#workspace)** &nbsp;·&nbsp; **[Run it locally](#run)**

`85/85 unit tests` &nbsp; `65/65 browser checks` &nbsp; `Lighthouse 100 · 100 · 100` &nbsp; `0 libraries` &nbsp; `0 network calls`

Team **NovaRise** · Aditya S Sheregar · CodeAstra India 2026

<img src="docs/readme/landing.png" alt="BriefReady landing page: a sample client message split into confirmed, unclear and missing details, with the first question to ask" width="900">

</div>

---

## 📋 For judges: the Round 3 submission at a glance

| Asked for | Where to find it |
|---|---|
| Final working project | **https://briefready-novarise.vercel.app/** ([worked example](https://briefready-novarise.vercel.app/?demo=final#workspace)) |
| Source-code repository | You're in it: [run it in 30 seconds](#run) |
| Complete feature list | [Complete feature list](#features) |
| Technical architecture and implementation | [Under the hood](#architecture) |
| Improvements after Round 2, including the three named | [Round 2 promises: all three delivered](#improvements) |
| Testing details | [Proof it works](#testing) |
| Product roadmap and future plan | [Roadmap](#roadmap) |

---

## 💸 The problem

A client writes: *"A website with a contact form and bookings. Aim for next Friday."*

It sounds clear. It isn't.

| The client said | What is actually still open |
|---|---|
| "a contact form" | **Where do the messages go?** Nobody said. |
| "bookings" | **Which days and hours? How is a booking confirmed?** |
| "Aim for next Friday" | **Is that a deadline or a wish?** |
| *(nothing)* | **Who signs the work off?** |

Quote now and every one of those becomes unpaid rework later. **BriefReady finds them in seconds, before you send a price.**

---

## ⚡ How it works: five steps

| | Step | What you get |
|:-:|---|---|
| **1** | **Paste** | The client's message, or one of four examples. |
| **2** | **Review** | Every detail sorted into ✅ confirmed, 🟠 unclear or ⬜ missing. Tap one and the client's exact words light up. |
| **3** | **Brief** | An editable brief and checklist. Each item gets an owner and a "how we'll know it's done" check. |
| **4** | **Questions & reply** | Ranked questions to send. When the client answers, paste the reply and each answer is matched to its question, waiting for your **Accept** or **Skip**. |
| **5** | **Summary** | A **readiness score**, live counts, a **Before you quote** list, **Risks if you quote now** with a fix for each, then copy the final brief, copy a ready-to-send client email, or download it as a designed PDF or as Markdown. |

<table>
<tr>
<td width="50%"><img src="docs/readme/step2-review.png" alt="Step 2: 6 confirmed, 1 unclear, 6 missing, with 'Aim for next Friday' highlighted in the original message"></td>
<td width="50%"><img src="docs/readme/step5-summary.png" alt="Step 5: 8 of 13 details confirmed, 2 client answers, and a Before you quote list"><br><br><img src="docs/readme/mobile-review.png" alt="The review step on a phone" width="48%"></td>
</tr>
<tr>
<td align="center"><sub>Step 2: every finding points to the client's own words</sub></td>
<td align="center"><sub>Step 5 at a glance, and the same workspace on a phone</sub></td>
</tr>
</table>

---

## 🎯 See it in 2 minutes

Open the **[worked example](https://briefready-novarise.vercel.app/?demo=final#workspace)**. It loads a real booking-and-checkout request, already reviewed.

| Do this | You'll see |
|---|---|
| Look at step 2 | **6 confirmed · 1 unclear · 6 missing**. "Next Friday" is flagged as unclear. |
| In step 4, open **Client replied? Paste it here** and paste<br>`Send form enquiries to hello@studio.com. Use Stripe at checkout.`<br>then press **Match reply to questions** | **Two separate suggestions**, the inbox and the payment method, each with the exact quote. Nothing changes until you accept. |
| Accept both | **8 confirmed · 1 unclear · 4 missing.** The launch date, booking rules, the checkout test and sign-off stay open, because the reply didn't answer them. |
| Step 3: open **Checklist** → **Add details** | Type "test" as the owner and it's flagged. A real name and check turn the item **Ready**. |
| Step 5: **Review everything** | Exactly what's still open, and an email that asks only those questions. |

Prefer to watch? Press **Watch demo** for a narrated 9-chapter tour (about a minute) that drives the real app. Pause it, skip chapters, or exit anytime, and your own work comes back exactly as you left it.

---

## ✨ What makes it different

- 🔍 **Evidence, not guesses.** Every finding links to the exact characters the client wrote.
- ✋ **You stay in charge.** Reply answers are *proposed*, one at a time. Nothing enters the brief until you accept it.
- 🧠 **It knows what features imply.** Bookings bring availability and confirmation questions; checkout brings payment and a test order. Write "No bookings" and the booking questions disappear.
- 🛡️ **Hard to break.** Empty, junk or 10,000-character input, a refresh mid-task, the same button twice, going back and forth: nothing is lost or duplicated, and Undo is always there.
- 🔒 **Private by design.** Everything runs in your browser. No account, no server, no AI calls. The same input always gives the same result.
- ♿ **Works for everyone.** Keyboard-only use, screen-reader labels, AA contrast, reduced motion, a lite mode for slower devices, and layouts checked from 320 px to 1700 px.

---

<a id="features"></a>
## 📦 Complete feature list

| Area | What BriefReady does |
|---|---|
| **Analysis** | Sorts pages, forms, bookings, checkout, payments, content, branding, dates and sign-off into confirmed, unclear or missing. Flags vague words ("soon", "modern", "maybe"). Respects exclusions ("No payments."). Keeps both sources when dates conflict. Links every finding to exact character offsets. Rejects empty input, stays cautious on sparse input, caps input at 10,000 characters. |
| **Brief and checklist** | Editable draft brief and deliverables checklist. An owner and a done-check per item, with placeholder and junk text rejected. A status per item: Ready, Fix details or Needs details. |
| **Questions and replies** | Questions ranked by when they need an answer, plus booking and checkout follow-ups. Reply matching with per-answer Accept or Skip and the client's exact quote. Manual linking for wording the rules miss. Undo for every approval. |
| **Summary and export** | Step 5 with a readiness score (Not ready · Almost ready · Ready to quote), real counts, a live **Before you quote** list, a **Risks if you quote now** list with a fix for each open detail and an editable final review. **Review everything**, an "All done" state and a **Ready to quote** card. Copy the final brief, copy a client email, download a designed PDF or `.md`. A manual copy dialog if the browser blocks the clipboard. |
| **Reliability** | A refresh restores your work. Going back never loses edits. A changed request keeps your answers, with undo. Steps 1 and 5 share one request text. Repeated actions create no duplicates. No dead buttons (94 controls audited). |
| **Experience and access** | A landing page showing the engine's real output. A narrated, seekable 9-chapter demo. Keyboard path, screen-reader labels, AA contrast, reduced-motion and lite modes. Layouts checked at 320, 390, 768, 1024, 1440 and 1700 px. Nothing leaves the browser. |

---

<a id="improvements"></a>
## ✅ Round 2 promises: all three delivered

| Promised in Round 2 | Delivered | Proof |
|---|:-:|---|
| **Reconcile a client reply.** Match each answer to its open question. | ✅ | A reply naming the form inbox closes that question only after approval; the launch date stays open. |
| **Ownership and acceptance.** Every checklist item gets an owner and a done-check. | ✅ | The contact form carries an owner and "A test enquiry reaches the agreed inbox", and both appear in the copied brief. |
| **Booking and checkout checks.** | ✅ | Confirmed bookings without rules prompt a follow-up; excluded bookings prompt none. |

Each proof is an automated test in [`test/acceptance.test.mjs`](test/acceptance.test.mjs) that runs on every `npm test`.

**Also built after Round 2:** manual answer linking, the step 5 summary with a readiness score and quote risks, **Review everything** with a **Ready to quote** card, copy as client email, PDF and Markdown download, the guided demo, validation on every field, one-tap filters, a six-width layout sweep and a control audit. Full history in [CHANGELOG.md](CHANGELOG.md).

**Honestly declared, not done:** the five-person usability comparison promised in Round 2. As a solo team, there wasn't time to recruit and run matched sessions inside the event window. It's first on the roadmap.

---

<a id="testing"></a>
## 🧪 Proof it works

| Suite | Covers | Result |
|---|---|:-:|
| **Unit & acceptance** · `npm test` | Rules engine, reply matching, field checks, demo timeline, every Round 2 and Round 3 acceptance case | **85 / 85** |
| **Browser** · `npm run test:e2e` | Typing, editing, copy (and a blocked clipboard), undo, refresh, empty, sparse and long input, keyboard, reduced motion, lite mode, axe accessibility, smoothness under 4× CPU slowdown | **65 / 65** |
| **Lighthouse** | Performance · accessibility · best practices, mobile and desktop | **100 · 100 · 100** |
| **Control audit** · `audit.spec.js` | 94 controls, 459 reachability checks, six screen widths | **0 failed** |
| **Promises** · `promises.spec.js` | The product promises in this README, in Chromium, Firefox and WebKit | **All pass** |

---

<a id="architecture"></a>
## 🏗️ Under the hood

No framework, no build step, no runtime libraries: HTML, CSS, inline SVG and native JavaScript modules served straight from `dist/`.

```mermaid
flowchart LR
  A[Client message] --> B[Clauses with<br>character offsets]
  B --> C[Findings<br>confirmed · unclear · missing]
  C --> D[Brief · checklist<br>ranked questions]
  E[Client reply] --> F[Proposed answers]
  F -->|you accept| C
  D --> G[Final brief · email · PDF · .md]
```

| Module | Job |
|---|---|
| `dist/engine.mjs` | Reads the request, classifies every decision, handles exclusions, vague wording and date conflicts, and builds the brief, checklist and ranked questions. |
| `dist/src/reconcile.js` | Matches reply clauses to open questions with exact offsets. Competing inboxes and vague dates stay open. |
| `dist/replies.mjs` | Applies one approval at a time and merges it into your edited brief without overwriting your edits. |
| `dist/src/field-check.js` | Validates every input and rejects placeholder or mashed text. |
| `dist/app.mjs` | The five steps, editing, undo, clipboard with a manual fallback, and session recovery. |
| `dist/src/demo/` | A deterministic, seekable demo that drives the real UI and recovers if a step fails. |
| `dist/src/motion.js` | The landing walk. Animates only transform and opacity, with reduced-motion, lite and mobile fallbacks. |

---

<a id="run"></a>
## 🚀 Run it in 30 seconds

You need Git and Python 3. That's it: no install, no account, no API key.

```sh
git clone https://github.com/adi202023/BriefReady.git
cd BriefReady
python3 -m http.server 8847 --bind 127.0.0.1 --directory dist
```

Open **http://localhost:8847/#workspace**. Any free port works.

<details>
<summary><b>Run the tests</b> (Node.js 22.19 or newer)</summary>

```sh
npm test                      # 85 unit and acceptance tests
npm ci
npx playwright install chromium
npm run test:e2e              # browser suite; starts its own local server
npx playwright test test/e2e/audit.spec.js --reporter=line --workers=1   # control audit
```

Run one browser group with `BR_GROUP` (`functional`, `finalist`, `walkthrough`, `demo`, `experience` or `lighthouse`). Set `CHROME_PATH` to use an existing Chromium. Save a screenshot of each step on desktop and mobile with:

```sh
BR_GROUP=walkthrough BR_SCREENSHOTS="$PWD/screenshots" npm run test:e2e
BR_GROUP=demo BR_SCREENSHOTS="$PWD/screenshots" npm run test:e2e
```

Record the demo as a video (1440×900, saved to `demo/briefready-demo.webm`) with `npm run demo:video`.
</details>

<details>
<summary><b>The guided demo</b>: controls and keys</summary>

- **Controls:** play/pause, previous and next chapter, a seekable chapter bar, speed (1×, 1.5×, 2×), restart and **Exit demo**.
- **Keys:** Space pauses, the arrow keys change chapter, Escape exits.
- **Your work is safe:** clicking, typing or scrolling in the workspace pauses the demo and offers **Resume** or **Exit**. Exiting restores your own work exactly.
- **Reduced motion:** the cursor, glides and per-letter typing are skipped; chapters still play on timers.
</details>

<details>
<summary><b>The landing page</b>: a walk through the product</summary>

A small figure walks down a dashed trail as you scroll and stops at four cards: Paste, Review, Brief, and Ask then match. Each card shows the **real output** of the rules on the sample request: the vague phrases marked, the actual counts, the checklist and the first question with the reply that answers it. He walks back when you scroll up, then points you to the workspace door. Phones, reduced motion and slower devices get a simpler zigzag. A device counts as slower with four cores or fewer, or when one frame in ten takes longer than 40 ms. Tune the pacing with `STOP_SPACING_VH` and `WALK_SPEED_PX` in `dist/src/motion.js`.
</details>

---

<a id="roadmap"></a>
## 🗺️ Roadmap

| When | What | Why |
|---|---|---|
| **Next month** | Run the five-person usability comparison against manual drafting. Save projects across sessions. | Prove the time saving with real freelancers. |
| **3 months** | Optional AI-assisted analysis: off by default, API key kept on a small server, same evidence-and-approval flow. | Catch unusual phrasing without giving up privacy or control. |
| **6 months** | A client link where the client answers open questions directly. Quote templates built from the checklist. | Close the loop and go from brief to quote faster. |
| **Later** | Apps, branding and content projects. Languages beyond English. Team workspaces. | Reach more studios and markets. |

**Known limits:** the rules are tuned for English website requests. Each input is capped at 10,000 characters. Work is kept in the current browser tab. An unusual answer may need a manual link or a follow-up question.

---

## 👤 Team and credits

**NovaRise** is a solo team. **Aditya S Sheregar** built the product, the tests, the deployment and the documentation. Development used AI-assisted tools; the product itself runs deterministic rules, with no AI at runtime.

- Character illustration: Freepik. The landing walker, the workspace helper and the demo narrator are cut from one stock image (`dist/assets/character/source.avif`) into layers by `tools/character/`.

[Change history](CHANGELOG.md)

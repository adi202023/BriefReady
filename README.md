# BriefReady

BriefReady helps freelancers turn a rough website request into an editable brief, a checklist, and questions to send the client. Each suggested answer carries the client's original wording. Team NovaRise · Aditya S Sheregar · CodeAstra India 2026.

## Quick start (clone and run)

You need Git and Python 3. Node.js 22.19 or newer is needed only to run the tests. The app has no build step, no account, no database and no API key.

```sh
git clone https://github.com/adi202023/BriefReady.git
cd BriefReady
python3 -m http.server 8847 --bind 127.0.0.1 --directory dist
```

Then open http://localhost:8847/#workspace. Live version: https://briefready-novarise.vercel.app/ · worked example: https://briefready-novarise.vercel.app/?demo=final#workspace

## Open the local workspace

Serve the static files from the checkout using Python 3. Any free port works; 8847 is only an example.

```sh
python3 -m http.server 8847 --bind 127.0.0.1 --directory dist
```

[Open the workspace](http://localhost:8847/#workspace). The worked example for judges, `?demo=final#workspace`, opens the workspace with the booking-and-checkout example already reviewed. First-time visitors see **New here? Watch a 1-minute demo**. **Watch demo** (in the header or above the workspace) plays a narrated, 9-chapter tour by itself, under a minute at 1× (about 25 seconds at 2×). It drives the real workspace: typing, reviewing, editing the brief, matching a client reply and copying the results.

- **Controls:** pause/play, previous and next chapter, a seekable chapter bar, speed (1×, 1.5×, 2×), restart and **Exit demo**.
- **Keys:** Space pauses, the arrow keys change chapter, Escape exits.
- **Your work is safe:** clicking, typing or scrolling in the workspace pauses the demo and offers **Resume** or **Exit**. Exiting restores your own work exactly as you left it.
- **Reduced motion:** the cursor, glides and per-letter typing are skipped. Chapters still play on timers.

To record the demo as a video (1440×900, saved to `demo/briefready-demo.webm` with a poster image), run `npm run demo:video`.

## The landing page

The landing page is one walk. A small figure walks down a dashed trail as you scroll, and the trail is drawn in behind him. He stops at four cards (Paste, Review, Brief, Ask then match), each with its own pose, and walks back when you scroll up. Each card shows the real output of the rules on the sample request: the message with its vague phrases marked, the actual counts, the checklist it produces, and the first question with the reply that answers it. Between the stops, a note explains what that stage gives you and a tally shows the sample's own numbers. Below the walk, a black SCOPE · DATES · CONTENT · SIGN-OFF · QUESTIONS band leads into the workspace. At the end he points to the workspace door, and the workspace starts right below. The page scrolls normally, with no pinning or scroll snapping. Phones, reduced motion and slower devices get a simpler zigzag with pose changes. A device counts as slower when it has four cores or fewer, or when one frame in ten takes longer than 40 ms. Change the pacing with `STOP_SPACING_VH` and `WALK_SPEED_PX` at the top of `dist/src/motion.js`.

## Use your own request

1. **Paste.** Enter the client message or pick one of the four examples, then select **Review request**.
2. **Review.** Inspect unclear wording first, tap a coloured count chip (confirmed, unclear, missing) to show only that group (tap it again for all), or select a finding to see its exact source highlighted.
3. **Brief.** Edit the draft and expand the checklist. **Add details** records who is responsible and how to check the work. **Copy brief** includes the checklist and its details.
4. **Questions & reply.** Copy the ranked questions. When the client responds, open **Client replied? Paste it here**, paste their words and select **Match reply to questions**. Accept or skip each proposed change separately. The copied record includes the exact evidence for accepted answers. **See final summary** moves on to step 5.
5. **Summary.** Step 5 has the whole result in one place. At the top, four tiles give the real counts (details confirmed, client answers, questions answered out of all asked, checklist done) and **Before you quote** lists what is left: open questions, unconfirmed details, checklist items not yet ticked off (it updates as you tick them below), and the sign-off. Below it is the final review: the request (which you can change right there), every answer with the client's words, the brief (editable) and the checklist (tick items off). When every question is answered, **See final summary** in step 4 becomes the main button and the review says **ready to send**. **Review everything** rereads the request if you changed it (keeping your work) and, when nothing is left open, shows **All done · reviewed** with a closing message, then opens a **Ready to quote** card with the real counts (findings, checklist items, client answers) and buttons to copy the final brief or the client email. Esc or Close returns you to the summary. The card counts up only when motion is allowed and skips the animation in lite mode. **Copy final brief** copies the brief, the checklist and the answers together; **Copy client email** copies a ready-to-send email with the scope, the client's answers and either the open questions or a request to confirm; **Download .md** saves the final brief as `briefready-final-brief.md`. Step 2 then shows "All N details are confirmed" with a link to this summary instead of an empty filter.

Going back never loses work: Review on an unchanged request returns with everything in place, a changed request keeps your answers and edits (with Undo), and **Continue to step N** returns you to the furthest step in one tap.

For example, reviewing a request for a contact form and then matching “Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.” produces an inbox suggestion, a separate payment suggestion and an open date. Accepting the inbox updates that answer alone. Undo is available after approval.

## Complete feature list

- **Paste and review:** paste a client message (up to 10,000 characters) or pick one of four examples. Every requirement is classified as confirmed, unclear or missing. Vague wording ("soon", "modern", "maybe") is marked and excluded scope ("no payments") is respected.
- **Evidence:** every finding links to the client's exact words, highlighted in the original message. One-tap count chips filter by group.
- **Brief and checklist:** an editable draft brief and a deliverables checklist. Each item takes an owner and an acceptance check ("how will we know it's done?"). Placeholder or junk text is flagged and never counted as done.
- **Feature-aware questions:** ranked client questions. Confirmed booking scope asks about availability and confirmations, confirmed checkout asks about payment and a test order, and excluded features ask nothing.
- **Reply matching:** paste the client's reply and each answer is proposed against an open question with the exact quote. You accept or skip each one separately. Unrelated questions stay open, and wording the rules miss can be linked manually.
- **Summary (step 5):** real counts, a live "Before you quote" list, a final review of every answer, the brief and the checklist, and **Review everything** with a **Ready to quote** card.
- **Export:** copy the final brief, copy a ready-to-send client email, or download `briefready-final-brief.md`. A manual copy dialog is shown when the browser blocks the clipboard.
- **Work is never lost:** undo, same-tab refresh recovery, and going back keeps edits and answers. Repeating an action, such as Review again or pasting a reply twice, creates no duplicates.
- **Guided demo:** a narrated 9-chapter tour driving the real workspace, with pause, seek, speed, keyboard controls and exit that restores your own work.
- **Accessible everywhere:** keyboard path, screen-reader labels, AA contrast, reduced motion, lite mode for slower devices, and layouts checked from 320 px to 1700 px.
- **Private by design:** all processing runs in the browser with deterministic rules. Nothing is sent to a server.

## Improvements completed after Round 2

The three improvements named in Round 2, each with an automated acceptance test in `test/acceptance.test.mjs`:

1. **Reconcile a client reply.** A reply naming the form inbox resolves that question only after approval, and the launch-date question stays open.
2. **Record ownership and acceptance.** The contact form carries an owner and the check "A test enquiry reaches the agreed inbox", and both appear in the copied brief.
3. **Booking and checkout checks.** Confirmed bookings without availability rules prompt a follow-up, and excluded bookings prompt none.

Also completed after Round 2: manual evidence linking, the four-step workspace with a fifth summary step, the guided demo, Review everything and the Ready to quote card, the copy-as-email and Markdown download, field validation on every input, a "Before you quote" list, one-tap filters, a full layout sweep at six widths, and a control audit to make sure no button is ever dead. See [CHANGELOG.md](CHANGELOG.md) for each change.

Not done: the five-person usability comparison promised in Round 2. As a solo team there was no time to recruit and run matched sessions inside the event window. It is the first item on the roadmap.

## Implementation

HTML, CSS, inline SVG and native JavaScript modules run directly in the browser, with no libraries and no network calls. `dist/src/motion.js` drives the landing walk. It moves the figure along the SVG path with `getPointAtLength` and only animates transform and opacity.

- `dist/engine.mjs` classifies and ranks requirements in English website requests.
- `dist/src/reconcile.js` compares reply clauses with decisions, retaining exact character offsets. Ambiguous competing inboxes and vague dates remain open. `dist/replies.mjs` checks and applies individual approvals.
- `dist/app.mjs` manages edits, clipboard output, undo and same-tab session recovery. `dist/src/demo/` holds the automatic demo: `engine.js` (a deterministic, seekable timeline that recovers from a failed step by setting that chapter's result through the app), `script.js` (the 9 chapters), `ui.js` (player, spotlight, cursor and finish card) and `narrator.js`.
- Request and reply processing stays on the device. Each input supports up to 10,000 characters. A manually selectable copy dialog is available when the browser prevents automatic copying.

## Run the checks

Run the rule and matching tests with `npm test`. `test/acceptance.test.mjs` holds one test for each judge acceptance case promised in Round 2 and each Round 3 acceptance check. For browser checks, use Node.js 22.19 or newer, then run the following from the project root.

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

The browser suite starts its own local server. It checks typed replies, every demo chapter's real result, pausing on user input, seeking, recovery from a broken step, reduced motion, low-power (lite) mode, viewport density, keyboard controls, axe accessibility, frame timing under 4× CPU throttling and Lighthouse. The landing walk, every control and the layout at six widths are checked by `npx playwright test test/e2e/audit.spec.js --reporter=line --workers=1`. Run one group with `BR_GROUP` (`functional`, `finalist`, `walkthrough`, `demo`, `experience` or `lighthouse`). Set `CHROME_PATH` to use an existing Chromium executable. To save one screenshot at each workspace step on desktop and mobile, run:

```sh
BR_GROUP=walkthrough BR_SCREENSHOTS="$PWD/screenshots" npm run test:e2e
BR_GROUP=demo BR_SCREENSHOTS="$PWD/screenshots" npm run test:e2e   # four demo chapters at 1440 and 390
```

## Testing summary

- **Unit and acceptance (`npm test`):** 79 Node tests cover the rules engine, reply matching, field validation, demo timeline, real-data checks and every Round 2 and Round 3 acceptance case.
- **Browser suite (`npm run test:e2e`):** 65 checks at desktop and mobile widths: typed replies, editing, copy and clipboard denial, undo, refresh, empty, sparse and long input, keyboard use, reduced motion, lite mode, axe accessibility, frame timing under 4× CPU throttling, and Lighthouse (100/100/100 for performance, accessibility and best practices on mobile and desktop, CLS 0).
- **Audit (`audit.spec.js`):** 10 tests that exercise 94 controls and 459 reachability checks across six screen widths.
- **Promises (`promises.spec.js`):** the product promises made in this README, checked in Chromium, Firefox and WebKit.

## Roadmap

- **Next (after the event):** run the five-person usability comparison against manual drafting (time to a shareable brief, decisions covered, unsupported commitments). Then save projects locally across sessions and export to PDF.
- **Soon:** an optional AI-assisted analysis behind a small server that keeps the API key private. It would be off by default, with the same evidence-and-approval flow, so nothing enters the brief without the client's words and your approval.
- **Later:** project types beyond websites (apps, branding), languages beyond English, shareable client links where the client answers questions directly, and quote templates built from the checklist.

## Known limits

The rules are tuned for English website requests. Each input is limited to 10,000 characters. Work is kept in the current browser tab only. An unusual answer may need a manual link or a follow-up question.

[Change history](CHANGELOG.md) · [Submission checklist](SUBMISSION.md)

## Credits

- Character illustration: Freepik. The landing walker, the workspace helper and the demo narrator are cut from one stock image (`dist/assets/character/source.avif`) into layers by `tools/character/`.

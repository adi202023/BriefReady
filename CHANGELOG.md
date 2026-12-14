# BriefReady changelog

## Readiness score and quote risks in step 5

- Step 5 opens with a **brief readiness** score: a percentage and a bar, labelled Not ready to quote, Almost ready or Ready to quote. Confirmed details count in full and unclear ones in part. It updates as client answers are accepted.
- A new **Risks if you quote now** list gives each open detail its risk and a fix, for example "Rebuild: fixed slots and live calendars are different builds. Fix: Get the booking days, hours or calendar." When every detail is confirmed it shows a single "No open risks" line.
- Both are worked out in the browser from the existing findings, with no network call.

## Download the final brief as a PDF

- Step 5 has a new **Download PDF** button next to **Download .md**. It saves `briefready-final-brief.pdf`, a designed A4 document: a masthead with the date, a status badge ("Ready to quote" or how many questions are still open), the four summary counts, the client's request, the scope (confirmed details in green, details still to confirm in amber), the checklist with owner, done-check and status for every item, the client answers with their exact quotes, and the questions still open, numbered. Every page has a footer with the page number.
- The PDF is written in the browser by a new module, `src/pdf.js`, with no library and no network call. It uses the standard Helvetica fonts and their real character widths, so text wraps exactly. A checklist item never splits across pages, long words such as URLs are broken onto the next line, and characters the standard fonts cannot draw fall back to a plain form ("→" becomes "->", "₹" becomes "Rs"). The module loads only when the button is pressed.
- Tests: `test/pdf.test.mjs` (6 tests) checks that the file is well formed (every object at its xref offset, every stream length exact), that it carries the request, checklist, answers and open questions, the ready state, special characters and brackets, multi-page flow with a footer on each page, and wrapping. The promise checks download the PDF from the real app and confirm every checklist item is in it.

## README rewrite and a solid header bar

- The README is rewritten to be quick to scan. It now covers the problem, the five steps, the worked case, the three Round 2 promises, a testing table, an architecture diagram, how to run it, and the roadmap. Screenshots are in `docs/readme/`.
- The fixed site header now has a fully opaque background (`#ece7db`, previously 95% opaque). Before this change, page content scrolling underneath showed through the header, which was most visible on mobile.

## Step 5: request edits are no longer lost

- The "Client request" box in step 5 used to be refilled with the saved request whenever step 5 redrew, for example after ticking a checklist item there. Anything typed in the box was lost, and it was also lost on reload.
- The box now writes to the same request as step 1, so both always show the same words, and the edit survives a redraw and a reload. As before, the request is re-read only when Review everything is pressed.
- Found in a full end-to-end sync check, which also confirmed these stay in step: brief edits (steps 3 and 5), checklist ticks (both ways), reply matching, the counts in steps 2, 4 and 5, undo, copy and reload.
- Test: the step 5 browser test now edits the request, ticks a checklist item and checks that the edit is kept and shown in step 1.

## README: clone-and-run steps, feature list, testing summary and roadmap

- New sections: Quick start (clone and run), Complete feature list, Improvements completed after Round 2 (including the declared, unrun usability comparison), Testing summary, Roadmap and Known limits.
- A new final-round PDF covering all eight items the organisers asked for is at `../outputs/BriefReady_Round_3_Final_Submission.pdf`. It uses the current button names and the worked example's real counts, and no longer mentions GSAP or Lenis, which the app has not used for a while.

## Footer: credit line removed from the site

- The footer no longer shows "Character illustration: Freepik (check license)". The credit stays in the README. The README credit now reads "Character illustration: Freepik".
- Test: the promise check now confirms the credit is in the README and no longer appears in the site footer.

## Checklist details: placeholder text no longer counts

- "Who’s responsible?", "How will we know it’s done?" and the item name used to accept any readable word. That included placeholder text such as "hello", "test", "ok", "yes", "idk", "lorem ipsum", "bla bla" or a single letter. Keyboard mashes were already flagged, but the item still turned "Ready" and the text was copied into the brief.
- These are now flagged under the field with an example of what to write. A done-check needs a few real words, e.g. "A test enquiry reaches the inbox". Names and roles such as "Aditya", "QA", "The client" and names in other scripts still pass.
- The chip says "Ready" only when both details pass their checks, and "Fix details" when one needs fixing. What you typed stays in the field so you can correct it.
- The step 5 checklist and the copied brief only use details that pass. Anything else reads "Owner: Unassigned" or "Check: Not added yet" (previously "Still open").
- Tests: new unit tests (test/field-check.test.mjs) check that placeholder and mashed text is rejected and that real names, roles and checks are accepted.

## Step 5: clearer label for unanswered questions

- In the final review's Answers list, a question without an answer used to say "Still open", which read like a status rather than a gap to fill. It now says "No answer yet: add it in step 4", so it is clear the answer is missing and where to type it. Same colour and layout; only the words changed.

## Step 4: answer fields open straight away

- **"Edit questions and answers" now opens with step 4.** Reaching the answer fields used to take two taps: open "Type answers", then this fold. Now the fold is already open whenever you arrive at step 4, including after a reload, so opening "Type answers" shows the fields directly. You can still fold it away. This reverses the "starts folded" change below, at the user's request. Step 4 still opens with five controls or fewer, because the fold sits inside "Type answers", which starts closed.
- Tests: the editor checks now assert the fold is open on arrival at step 4, with the Question field visible, and no longer tap to open it.

## Hero preview: hover glides instead of snapping

- **Hover:** pointing at the sample-message preview made every phrase jump straight into its column in a single frame. Now the phrases still on their way keep moving and glide into place slowly, all arriving together, never faster than 0.9× their normal pace. The glide lasts 1.4 to about 2.4 seconds depending on how far the furthest phrase has to go. A phrase still waiting for its turn (invisible until then) starts its flight at once rather than fast-forwarding through the wait. Earlier versions of this fix took 0.65 s (late phrases at up to 9× speed, which looked like a snap) and then 1.1 s (up to 2×, still too quick). A phrase that had started to fade glides back in, and so does the message. Phrases already in place stop where they are during the glide. Before this fix, two of them could slip into their fade-out while the others were still arriving, when the hover came late in the cycle. Only then does everything hold still. Moving away mid-glide carries on normally from wherever each phrase has got to. Off screen, in a hidden tab, and in reduced-motion or lite mode nothing changes.
- Test: the hover check now records every frame from the moment of the hover. It fails if any moving phrase covers half its distance or more in one frame. It also fails if any phrase plays faster than 0.9× its normal pace during the glide. It now also hovers at 6.9 s, when the first phrases are fading. It then waits for the glide to end and asserts the same things as before (in its column, no overlaps, clear of "Ask first", message visible, held still).

## Hero preview: hover shows the sorted result, no overlaps, no late jump

- **Hover:** pointing at the sample-message preview used to freeze the phrases wherever they were mid-flight, so they sat on top of each other. Now every phrase jumps to its place in its column first, the message stays visible, and it all holds still while you read. Moving away carries on from there.
- **"Ask first" overlap:** when the Missing row wrapped onto a second line, those phrases ran 10px into the "Ask first" line at most widths (two of the four samples). The rows now end above it. The same phrases are shown as before.
- **Late layout jump:** when the walk's script started late (a slow device, or about 1 load in 4 here), the notes layer between the stops switched from normal flow to an overlay and Chrome counted a 0.54 layout shift. The layer no longer has a box of its own, so the switch moves nothing. Eight cold loads at 4× CPU now measure 0.001 to 0.022.
- Test: a new hero check hovers every sample at two moments mid-flight and asserts each phrase is exactly in its column, none overlap, none cover "Ask first", the message is visible and nothing moves while held.

## One-tap filters and a live "Before you quote" list

- **Demo length:** the hero link said "Watch demo (90 sec)" but the demo runs just under a minute (about 47 s in the test runner, up to about 57 s on a slower machine). It now says "Watch demo (1 min)", matching the "Watch a 1-minute demo" prompt. The README's "13-chapter tour, about 87 seconds" is corrected to 9 chapters, under a minute.
- **Step 5 tiles:** "0 Questions open" read like nothing had happened. The tile is now **Questions answered** with progress, for example "5 of 5".
- **Step 4:** "Edit questions and answers" now starts folded every time you open step 4, because the rows above already take answers. Before, once "Jump to it" opened it, it stayed open for good. "Jump to it" still opens it on the right field.
- **Step 2 filters:** the coloured count chips (5 confirmed, 1 unclear, 3 missing) are now the filter buttons. One tap shows that group, a second tap or **All** shows everything. The extra dropdown with a second row of buttons is gone. Groups with no findings stay as plain counts and are not offered as filters. The pressed chip gets an ink ring, and every chip is at least 44px tall.
- **Step 5, Before you quote:** the checklist line now follows the ticks. It reads "N of M checklist items still to tick off below" and turns into "Every checklist item is ticked off." as soon as the last box is ticked. Before, it checked owners, so ticking items never changed it.
- Tests: the filter checks now tap the chips directly and assert each chip's exact count, its pressed state and that a second tap shows all. The summary check now ticks every item, asserts the line flips live, unticks one and asserts it flips back.

## Layout glitches fixed (full sweep at 320, 390, 768, 1024, 1440 and 1700)

- **Header at 320px:** "Open workspace" was cut off at the right edge. On very small phones the header buttons are now slightly smaller, and the arrow is hidden.
- **Status toast:** it appeared just below the header, exactly where each step heading scrolls to, so on phones it covered "Review", "Questions & reply" and "Summary". It now shows at the bottom of the screen, and above the player while the demo runs.
- **Helper character:** on phones it covered the end of each step's subtitle and touched the Summary tiles. The subtitle now keeps clear of it, and the tiles have room above them.
- **Ready to quote box (steps 3 and 4):** a stray separator line and an empty gap sat above the row; both are removed. The ▸/▾ marker now has a gap before "Type answers".
- **Stepper on phones:** "5 Summary" wrapped onto its own line at 390px. All five steps now fit on one line down to 360px.
- **Stop cards on phones:** after the scenery change, phones showed placeholder bars instead of the real sample on the walk cards. `specimen.js` now runs as its own module script just before `motion.js`. The cards are filled at every width, and the walk's first layout already includes the scenery, so there's no second layout during the first scroll (4× CPU had shown a 490 ms freeze). If the file fails to load or is stale, the walk and the character keep working.
- **Stepper tap targets:** every step button stays at least 44 px wide after the phone tightening.
- **Stop 2 on the walk:** between about 700 and 1000px, the "? 2 unclear" and "! 3 missing" chips split across lines and overlapped. They now wrap as whole chips.

## The walking character is back

- The character could disappear from the walk. The new scenery was loaded with a static import, so if `specimen.js` was stale in the browser cache or failed to load, the whole walk module failed and took the character with it. The scenery now loads on its own after the walk starts. If it fails, it is simply skipped, and the walk and the character keep working.
- A new promise check serves a stale `specimen.js` and confirms the walk still runs and the character is on screen.
- The local preview server now sends `Cache-Control: no-store`, so old and new files can't mix after an update.

## Ready to quote card in the real app

- The **Ready to quote** card used to appear only at the end of the demo. Now it also opens in the real workspace whenever **Review everything** signs the brief off with nothing left open. It shows this request's real counts (findings, checklist items, client answers) and offers **Copy final brief**, **Copy client email** and **Close**. It is a native modal dialog: focus moves into it, Esc closes it, and focus returns to the done message. It only animates transform and opacity, its numbers count up only when motion is allowed, and reduced motion and lite mode show it without animation. While the demo runs, the demo's own finish card is used instead.
- The finalist test now checks that the card opens, that its numbers match the saved review, that Esc and Close work, where focus lands, and that a fresh sign-off shows the card again.

## Scenery along the walk

- The empty space around each stop now has quiet, moving scenery, all built from the sample's real output: paper tags with its own words drift beside each card (the vague phrases at Paste, missing details at Review, confirmed details at Brief, questions at Ask), a paper plane carries a real question toward the client, a slowly turning ring sends up the stage's mark (? ! ✓ ✉), and a soft lime glow breathes behind each card.
- Transform and opacity only, aria-hidden, paused while the walk is off screen, still under reduced motion, and not built in the simple walk (phones, reduced motion, lite mode). If it ever fails, the walk carries on without it (`console.warn`).
- New promise check: every tag and plane label matches the engine's output, and the static walk has none.

## Step 5: Summary

- The final review left step 4 and is now its own step, **5 Summary**, with the same content and look: request, answers, brief, checklist, **Review everything** and **Copy final brief**. Step 4 keeps the questions, the client-reply box and a new **See final summary** button, which becomes the main button once everything is answered.
- New at the top of step 5, built only from the real state: four tiles (details confirmed, client answers, questions open, checklist done) and a **Before you quote** list (open questions, unconfirmed details, checklist items without an owner, sign-off), each ticked when done.
- Two new send-off actions: **Copy client email** (subject, scope, the client's answers, then the open questions or a request to confirm) and **Download .md** (the final brief as `briefready-final-brief.md`).
- Stepper, Back, **Continue to step 5**, Undo, refresh and focus cover step 5; the heading lands below the fixed header. "Review everything" stays on step 5.
- The demo's last chapter presses **See final summary** and shows the tiles before the review. Tests follow the move with the same strictness, and step 5 joins the control-count, layout and axe checks, with new checks for the tiles, the email, the download and refresh. README updated, including the frame-rate rule from the last round.

## Buttons that never go dead, and a promise audit

- **Why buttons looked broken:** the deployed site (`novarise-briefready-2026…chatgpt.site`) still serves an older build. It has no Watch demo button at all, and its "Try a sample request" only fills the text without reviewing it. The local build had every entry point working. Redeploying `dist/` fixes the live site; it has not been deployed here.
- **One failing feature can no longer stop the buttons.**
  - The character rig loads on its own (dynamic import in `app.mjs` and the demo narrator), so a missing or broken `rig.js` leaves the workspace and demo working.
  - `cloneRig`/`setPose`, the walk init (`motion.js`) and the hero preview are each wrapped with a `console.warn`. If the walk fails, he is shown standing still.
  - Header and landing links moved from the walk animation into `src/header.js`.
  - If the demo module can't load, Watch demo opens the workspace instead of nothing. `window.__briefreadyDemo` is set only after the buttons are wired.
- **Hero:** "Open this one in the workspace" is back and loads exactly the message on screen. Hovering the area (or focusing its button) pauses the phrases. An "Ask first:" line shows the first ranked question from `analyze()`.
- **Walk end:** the door now sits right above the band that opens the workspace (`END_GAP_VH`, 0.12 of the screen). Before, about 220px stood empty under it.
- **Walk on fast machines:** the frame-rate check averaged the first 60 frames, page-load stalls included, so even a fast machine dropped to the light trail on its first visit. Its long relayout also caused a 185 ms stall under the hero. It now judges the 90th-percentile frame (`SLOW_FRAME_MS`, 40 ms), so a steady 30 fps keeps the walk and a truly slow device (20x CPU) still gets the light trail.
- **Final review:** after a changed request, the note saying what was kept now leads the final message instead of being replaced by it.
- **New `test/e2e/promises.spec.js`:** every promise is checked with real clicks and real data, including the regressions above (blocked walk, missing hero, missing rig, missing demo). It also covers the sub-path serving with production MIME types, the preloads, and cold and warm cache. It writes `test-results/promises-<browser>.md`. Run it with `BR_BROWSER=firefox|webkit` for the other engines.

## Every field says when it's filled wrongly

- Each workspace field now checks what was typed against what it asks for. When they don't match, a message appears right under that block, starting "Incorrect details:" or "Required details missing:". It names what is needed, with an example. The field gets a red border and `aria-invalid`, and the message is linked with `aria-describedby`. It clears as soon as the text is fixed.
  - **Client request** (step 1 and Final review): key-mashing, repeated letters or symbols only are always stopped. Text that names no website or thing to build is flagged once; pressing Review again uses it as written. Other scripts than Latin are trusted.
  - **Brief** (step 3 and Final review): empty, or unreadable.
  - **Checklist**: an item name that is empty or unreadable, an owner that isn't a person or role (e.g. "1234"), and a done-check that is unreadable.
  - **Question text**: empty, unreadable, or not written as a question.
  - **Answers** (Ready to quote, and Mark answered): checked against what the question asks. A date for the launch date, an inbox for form messages, a person for copy and sign-off, a site or style for design, a figure for budget, a payment method, and the rules' own patterns for bookings and checkout. A mismatch is not saved; pressing Save again keeps it as typed. Unreadable text and several answers at once are never saved.
  - **Client reply**: unreadable text is not matched.
- The checks live in `dist/src/field-check.js`; `decisions.mjs` exports its answer patterns for them. Messages are written with textContent, in #9e2f19 (above 6:1 contrast).
- Tests: the "large" request case is now a real request of exactly 10,000 characters. New cases cover keyboard mash, repeated letters and symbols only, plus three tests that go through every field's message, the press-again rule and clearing.

## Demo playback fixes

- The chapter bars now span the whole player; they used 13 columns for 9 chapters and stopped two-thirds of the way. Tablets keep the chapter names, a size smaller, instead of a blank band.
- The focus ring now starts below the fixed header, as the spotlight does, so a target scrolling away never draws a ring over the header.
- The see-through (frosted) player bar was taken back out, as asked: the bar is solid again.
- The "demo chapters fit the screen" test now also checks that the bars span the player and that the ring stays below the header.

## A hero that sorts a real message

- Next to the headline, with no box around it, the hero now shows a sample client message in faint type. The phrases the workspace's rules pull out of it lift off the exact words they come from and glide into three rows: **Confirmed**, **Unclear** and **Missing**. Missing details appear under the message, because the message never says them. Each row shows its real count. After a few seconds the phrases fade and the next sample starts.
- Everything comes from `analyze()` on the message shown and is written with textContent. A sample that fails to analyse is skipped.
- When the page opens, the character walks in from past the right edge of the screen to his spot beside the area, facing his way. A speech bubble then pops up over his head. It says hello first, and once each sample's phrases have landed it says what that sample needs, e.g. "This one has 3 missing, 2 unclear. Send 5 questions before you quote." The counts and the number of questions are `analyze()`'s own. The bubble sits in the free column beside the area, so it never covers the headline, the area or him. It hides as soon as he leaves the start, and is shown still with reduced motion or in lite mode. Phones leave it out, as they do the area.
- The character stands at the area's bottom-right corner, where the trail starts, holding his magnifier. Mile posts (Scope, Dates, Content, Sign-off) mark the trail. The walk below is unchanged.
- The motion is plain CSS animation on transform and opacity, with no script per frame. It pauses in a hidden tab and when off screen.
  - With reduced motion or in lite mode, the sorted result shows without moving.
  - Phones keep the headline and the character, without the area.
- This replaces the boxed "Client message → brief" preview, which covered the character on wide screens.
- Tests: `test/e2e/hero.cjs` checks:
  - Layout at 1440, 1710, 1024, 768 and 390: no overlaps, he is beside the area, nothing runs off the page and no blank band is taller than 30% of the screen.
  - Every phrase and count against `analyze()`, across samples and on a new text.
  - The walk-in: he starts right of his spot and only moves left, facing left and quiet while walking. Then a hello, then a summary that matches `analyze()`. The bubble hides when you scroll away and returns at the top.
  - The bubble's place at every width: beside the area, over his head, on screen and below the header.
  - The pauses.
  - The still states.
  - Frames and layout shift with the CPU slowed 4×.

## Review everything at the end, an "all done" message, a shorter demo

- Step 4's final review now ends with **Review everything**. The client request is an editable field right there; if it changed, the review reruns on step 4 and keeps your answers, brief edits and checklist. There is no need to go back to step 1.
- When Review everything finds nothing left open, the final review shows an **All done · reviewed** message with the character: "Everything is done and reviewed. Every detail is confirmed, every question has its answer, and the brief is ready to send." **Copy final brief** becomes the main button. Editing the brief afterwards asks for a new review. **Copy questions** is hidden when there is nothing left to ask.
- Landing: removed the **Try one line** section and brought back the deployed site's black SCOPE · DATES · CONTENT · SIGN-OFF · QUESTIONS band between the walk and the workspace (CSS-only scroll, still under reduced motion).
- The demo is down from 13 chapters to 9 (Paste, Review, Evidence, Brief, Questions, Reply, Last answer, Final review, Finish): about 46 s at 1× and 24 s at 2×. Filters, Extra questions and Safety nets were cut; the owner and check moved into the Brief chapter. The demo now ends on the all-done message and copies the final brief. The video was re-recorded.
- Fix: on phones, the short "Copied ✓" label let the Review everything / Copy final brief row unwrap and then wrap again, so the page jumped. The button now keeps its width while it says Copied.

## A finished result in step 4, a landing that shows real output, and submission checks

- Step 4 ends with a **Final review**: the request (editable in place, with Review keeping your work), every answer with the client's words, the brief (editable) and the checklist (tick items off). It opens by itself when every question is answered and offers **Copy final brief**. It replaces the read-only recap, so there is no need to go back to step 1 to check or change anything.
- Step 2 no longer says "Nothing in this group. Pick another filter." once everything is answered. It shows "All N details are confirmed, M of them from the client's answers" with **See the final brief**. Empty status filters are no longer offered, and answered findings say "Answered by the client".
- Landing: the stop cards show the engine's real output on the sample request. Notes between the stops explain each stage, tallies show the sample's numbers, and a new **Try one line** section runs the rules on the visitor's own words, with three Round 2 judge cases one tap away and a safe handoff to the workspace.
- Restored the worked-example link `?demo=final#workspace` named in the Round 3 submission.
- Tests: `test/acceptance.test.mjs` (Round 2 judge cases and Round 3 acceptance checks), browser tests for the finished state, the final review, the landing output, Try one line and the worked-example link.
- Fixed: the demo's Undo button was hidden during the demo, which stopped two demo steps from reaching it.

## Illustrated character, work that stays put, and a header that never hides

- The landing figure is now the illustrated businessman (Freepik, check license). His background was removed with rembg isnet-general-use plus a colour mask for the silver case. He is cut into a layered rig: head, torso, two arms, the case and two legs, exported as WebP with a PNG fallback (20 KB WebP in total) and described in `rig.json`. The old SVG figure, eye tracking and its code are gone.
- Motion is transform-only. The walk cycle follows the distance walked (legs ±10°, arms against the legs, a smaller case-arm swing, a 7px bob, ±2° sway and a shadow that follows the bob). He idles by breathing, settling his arms and tilting his head, and his head follows the cursor on desktop. Each stop has a pose: phone, magnifier, clipboard with the case set down, then a wave and paper plane. At the end he gives a thumbs-up and points. Lite, phones and reduced motion get a static pose per stop. The helper and the demo narrator reuse the same rig.
- Review keeps your work. Pressing Review again on the same request goes straight back to the review with every answer and edit in place. A changed request is re-read, and your answers, brief edits and checklist are carried over, with Undo. A "Continue to step N" button returns you to the furthest step in one tap, and step 4 ends with a recap of all four parts; any step is one tap away in the stepper. Demo chapter 11 now shows this.
- The header no longer slides away. It stays fixed and shrinks to 56px after the first scroll. Scroll padding and margins keep focused controls and step headings clear of it.
- Tests: audit 5 is now a reachability test (every control on every step at 1440, 768 and 390, by focus() and by Tab), and 5c checks that the header is always visible. The audit runs without serial mode. The figure test checks the joints at every pose and 24 walk phases, and the figure's box at four widths.

## Walking landing, workspace polish and a 13-chapter demo

- Replaced the pinned story and the "How it works" slider with one walk. A figure follows a dashed trail as you scroll, stops at four cards with a pose for each, walks back when you scroll up and points to the workspace door at the end. The page scrolls normally and uses no GSAP, Lenis or CDN. Phones, reduced motion and slower devices get a simpler zigzag. The header is now fixed.
- Workspace: added a helper figure you can hide, whose mood follows your progress. Also added a lime stepper fill, a sliding filter underline, a coloured status bar and icon on each finding, a highlighted evidence block, drawn ticks, "Copied ✓", toasts with icons, and empty states with figures.
- Request reading is more general. It handles custom page names (for example "Classes" or "Visit Us"), "needs/wants/looking for" requests and short "Website with…" requests. New tests cover 6 new requests and 4 new replies with exact offsets.
- The demo now has 13 chapters, takes about 87 s at 1× and 44 s at 2×, and never types the same text into a field twice. The spotlight stays below the header, and the focus ring stays clear of the player on phones.
- Accessibility: the "Jump to it" buttons now have names that include their visible text.


## Automatic demo and reply matching fix

- Replaced the manual/automatic guide with a self-playing 14-chapter demo (about 105 s at 1×, under 70 s at 2×). The 1× pace was slowed down a little: gentler cursor glides and a 1-second pause after each chapter. It drives the real workspace through its own handlers. It has a spotlight, an animated cursor, captions, a narrator and a seekable chapter bar. It ends on a finish card with the real counts.
- The demo pauses when you click, type or scroll. Exit restores your own work. If a step fails, the demo logs it, sets that chapter's result through the app and carries on.
- Fixed client-reply matching for replies typed with commas or no full stops. An inbox, a payment choice and a vague launch date in one sentence now give three separate rows. Added “send them to”, “messages go to”, “payments online” and “Stripe please”. Invoices, deposits and “my email is” no longer count as answers.
- Questions are grouped (before you quote, before kickoff, bookings, checkout) with an “N open · M answered” count. Checklist rows show “Ready” or “Needs details”. The request field shows a character counter. Added **Preview handoff**.
- Added `npm run demo:video` and browser tests for every chapter, pausing, seeking, failure recovery, reduced motion, blocked GSAP, phone layout and 4× CPU frame timing.

## Four-step workspace and guided demo

- Show one workspace step at a time. Keep edits when moving back, reading the original message or refreshing the tab.
- Match real client replies to inbox, payment, launch and booking decisions. Keep the exact quote and offsets with each suggestion, and update one answer per approval.
- Add a twelve-step guided demo with automatic and manual modes, playback controls, reduced-motion support and restoration of the user's own work.
- Cover real typing, ambiguous and repeated replies, independent approval, clipboard output, walkthrough recovery and workspace density on desktop and mobile.

## Round 3 · Finalist release

- Added a client-reply review with exact quote evidence, separate approvals, explicit manual linking, undo and same-tab recovery.
- Added handoff owners, acceptance checks and completeness feedback per deliverable. Copy includes their current values.
- Added conditional booking and checkout questions, with independent resolution and scope-aware suppression.
- Added a direct worked example, desktop/mobile workflow checks, and regressions for ambiguous inputs and stale proposals.
- Updated evidence tests for expandable findings and kept late-loading motion from disrupting the workspace.

## Workspace refresh

- Replaced the dark console with two light cards, a Paste/Review/Copy guide, and a single-column mobile layout.
- Added status filters and a five-item preview ordered Confirmed, Unclear, then Missing. Evidence links open the original-message accordion and highlight the exact matching text.
- Simplified the brief, checklist, and question editors. Completed deliverables show a check and a slash.
- Added concise review and clipboard feedback, reduced-motion-aware fades, and visible keyboard focus.

## Submission release

- Added the four-click sample-to-copy flow and visible review summaries.
- Added undo for clearing and replacing a review, plus same-tab refresh recovery.
- Added oversized-request feedback and prevented editor scrolling from moving the page.
- Fixed the character's joint pivots and verified the motion forwards and backwards.
- Added browser regression tests for the workspace, responsive layout, motion fallbacks, and performance.

## The freelancer’s day

A client asks for a website, mentions two deadlines, and leaves form routing open. Five illustrated scenes follow the freelancer from that message to a quote. A final workspace link opens the actual brief editor. The client’s reply in the illustration is scripted.

- **Landing page.** The inline SVG character walks, shrugs, scans the message, presents the checklist, and points to the workspace. The same figure appears in the four workflow panels.
- **Scroll story.** One scrubbed timeline drives the scene selector, captions, status counts, date collision, question, client reply, and quote stamp. A second pin serves the workflow panels. One shared ticker serves the story, ribbon, and Lenis.
- **Lightweight presentation.** Small screens, reduced motion, four or fewer logical cores, slow initial frame rates, and an unavailable animation library use five vertically stacked illustrations. Open `?motion=lite` to inspect this presentation on desktop.
- **Keyboard access.** The first link skips to the editor. Scene buttons navigate the story. The workflow panels support arrow keys, previous/next buttons, and dragging.

### Release checks

| Lighthouse profile | Performance | Accessibility | CLS |
| --- | ---: | ---: | ---: |
| Desktop | 100 | 100 | 0.0000 |
| Mobile | 100 | 100 | 0.0000 |

- Lighthouse audited the local release over HTTP with Chrome for Testing. Scores describe these runs.
- Desktop Playwright scroll, 1440 × 900, 4× CPU throttle, full motion: **60.0 fps**, **16.7 ms p95**, **0 long tasks over 50 ms** during the complete page scroll.
- Captured the six requested positions at 1440 × 900 and 390 × 844. Verified the character’s viewport bounds and inspected scene interiors for the date conflict, checklist, typed question, and resolved inbox.
- Desktop, mobile, reduced-motion, forced-lite, four-core, and missing-library checks passed. A separate blocked-network run verified that the editor still works when the CDN request fails. No page exceptions or application console errors.
- All **22 Node tests passed**. The workspace module, extraction and copy-formatting engine, and test files are byte-identical to the previous release.
- The two native motion modules total **37,848 bytes** before compression, excluding CDN libraries.

### Run

Serve the extracted project with `python3 -m http.server 8000 --directory dist` and open `http://localhost:8000/`. Run `node --test test/engine.test.mjs` for the existing test suite.

---

## Editorial view and motion

- Rebuilt the opening as one scroll-scrubbed scene with a word reveal, clause highlights, three status columns, a launch-date collision, and a typed client question.
- Added four workflow panels with keyboard and pointer navigation, a status demo, scrolling progress, an odometer, and outlined panel numerals. Narrow viewports use a vertical stack.
- Restyled the workspace as a dark console with line numbers, evidence highlights, a shared tab underline, editable deliverables, and copy feedback. Existing decisions, source offsets, and clipboard paths use the original engine and UI logic.
- Added an ink and bone palette, status colours, static SVG film grain, locally served Instrument Serif, Space Grotesk, and JetBrains Mono, and a letter-by-letter footer reveal.
- Kept motion in `dist/src/`. Transform, opacity and clip-path provide the stroke reveals, sweeps and checklist motion. Reduced motion uses static sections and short fades.
- Pinned GSAP and ScrollTrigger to 3.12.5 on cdnjs and Lenis to 1.1.20 on jsDelivr. The workspace opens with native modules and a static file server.

## Run locally

Run `python3 -m http.server 8000 --directory dist` from the archive root and open `http://localhost:8000/`. The public CDN scripts add the pinned scroll presentation. Run `node --test test/engine.test.mjs` for the 22 extraction and formatting checks.

## Verification

- **Node tests.** all 22 tests passed. The extraction module and the test suite match the previous revision byte for byte.
- **Playwright.** 1440 × 900, 390 × 844, and the native reduced-motion preference passed. Checks covered pinned scenes, keyboard navigation, evidence offsets, editing, both copy actions, clipboard denial and fallback, filtering, reset, and protection for edits.
- **Browser console.** zero errors across the three Playwright profiles.

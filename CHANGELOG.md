# BriefReady changelog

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

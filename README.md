# BriefReady

**Turn a rough website request into a brief you can quote from.**

BriefReady helps freelancers and small web studios review an English-language client request before estimating the job. It separates confirmed requirements from unclear wording and missing decisions, links findings to the original message, and prepares an editable brief, deliverables checklist, and questions for the client.

**Team NovaRise · CodeAstra India 2026**

[Live demo](https://briefready-novarise.vercel.app/) · [Open the workspace](https://briefready-novarise.vercel.app/#workspace)

## Try it in four clicks

From the landing page, select **Try a sample request** → **Review request** → **Draft & checklist** → **Copy brief**. To use your own request, open the workspace, paste the client's message, and select **Review request**.

| Workspace tab | What you can do |
| --- | --- |
| **Review** | Filter findings by Confirmed, Unclear, or Missing. Select an evidence quote to highlight the matching text in the original request. |
| **Draft & checklist** | Edit the brief, add or remove deliverables, mark items complete, and copy the brief with checklist status included. |
| **Client questions** | Edit and copy questions grouped by what to ask before quoting and before kickoff. |

The studio sample confirms Home and Contact pages and a contact form, flags “next Friday” as unclear, and asks where form submissions should go before quoting. Two other samples cover conflicting launch dates and a well-specified online store.

## Tech stack

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | HTML, CSS, inline SVG, vanilla JavaScript ES modules | Responsive workspace, evidence highlighting, and scroll-driven illustrations |
| Review engine | Plain JavaScript, regular expressions, and explicit ranking rules | Recognizes project details and classifies findings in the browser |
| Motion | GSAP and ScrollTrigger 3.12.5, Lenis 1.1.20 | Optional landing-page animation and smooth scrolling |
| Browser APIs | DOM, Clipboard API, and sessionStorage | Editing, copy actions, and same-tab refresh recovery |
| Typography | Instrument Serif, Space Grotesk, and JetBrains Mono | Self-hosted WOFF2 fonts with notices in [`dist/fonts`](dist/fonts) |
| Verification | Node.js test runner, Playwright 1.62.1, and Lighthouse 13.7.0 | Engine tests, Chromium workflow checks, and desktop/mobile audits |
| Hosting | GitHub and Vercel | Version control and automatic production deployment from `main` |

The app needs no framework, server runtime, database, account, or API key. The npm packages are for verification. The workspace remains usable when the optional animation scripts are unavailable and supports reduced-motion preferences.

## How the review works

1. **Read the request.** The engine splits the text into clauses and keeps their character offsets so a finding can highlight the exact passage.
2. **Classify the findings.** Rules check details such as page lists, feature scope, delivery dates, content ownership, and sign-off. Explicit requirements and exclusions can be Confirmed. Tentative or conflicting statements become Unclear. Decisions the request leaves open become Missing.
3. **Prepare the handoff.** Confirmed in-scope deliverables populate the checklist. Open questions are deduplicated and ranked, with quote-impacting decisions separated from kickoff questions. The user can review and edit the output before copying it.

The engine accepts up to 10,000 characters. The app analyzes the request locally in the browser. When session storage is available, reloading the same tab can restore the workspace. If clipboard access is denied, BriefReady shows the text in a dialog for manual copying.

## Run locally

With Python 3 installed, run:

```sh
git clone https://github.com/adi202023/BriefReady.git
cd BriefReady
python3 -m http.server 8000 --directory dist
```

Open [http://localhost:8000](http://localhost:8000/). The files in `dist/` are served directly.

## Project structure

| Path | Responsibility |
| --- | --- |
| [`dist/index.html`](dist/index.html) and [`dist/styles.css`](dist/styles.css) | Page structure and responsive workspace styles |
| [`dist/engine.mjs`](dist/engine.mjs) | Rule-based analysis, evidence offsets, question ordering, and output formatting |
| [`dist/app.mjs`](dist/app.mjs) | Workspace interactions, editing, undo, clipboard, and refresh recovery |
| [`dist/src/`](dist/src) and [`dist/story.css`](dist/story.css) | Illustration poses, landing-page motion, and fallbacks |
| [`test/engine.test.mjs`](test/engine.test.mjs) and [`test/e2e/`](test/e2e) | Engine and browser regression tests |
| [`vercel.json`](vercel.json) | Static production deployment configuration |

## Run verification

Run the 22 engine tests with Node.js. These tests do not require an npm install.

```sh
npm test
```

For the full suite, use Node.js 22.19 or newer and run:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

The suite starts a local server and checks review output, evidence links, clipboard behavior, keyboard navigation, viewport changes, and motion fallbacks. It also runs Lighthouse audits on desktop and mobile. Set `CHROME_PATH` to a local Chrome or Chromium executable when needed. Keep the machine idle for timing checks.

## Deployment

Vercel serves `dist/` directly. [`vercel.json`](vercel.json) configures the deployment to skip installation and compilation. Pushes to GitHub's `main` branch deploy to [briefready-novarise.vercel.app](https://briefready-novarise.vercel.app/).

See the [changelog](CHANGELOG.md) for release notes.

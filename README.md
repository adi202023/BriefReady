# BriefReady

**Turn a rough website request into a brief you can quote from.**

BriefReady helps freelancers and small web studios separate confirmed requirements from unclear wording and missing decisions. It links findings to the client’s original wording, builds an editable deliverables checklist, and puts the questions that could change the quote first.

Built by **NovaRise** for **CodeAstra India 2026**.

[Open the live workspace](https://novarise-briefready-2026.encouragingshell64.chatgpt.site/#workspace)

## Try it in four clicks

From the landing page, select **Try a sample request** → **Review request** → **Draft & checklist** → **Copy brief**.

| Workspace tab | What you can do |
| --- | --- |
| Review | Filter by status and select an evidence quote to highlight it in the original request. |
| Draft & checklist | Edit the brief, add or update deliverables, and copy the result with checklist state included. |
| Client questions | Edit and copy questions grouped by what to ask before quoting and before kickoff. |

The built-in samples cover a studio website, conflicting launch dates, and a well-specified online store. For example, the studio request confirms Home and Contact pages and a contact form, flags “next Friday” as unclear, and asks where form submissions should go before quoting.

## Run locally

```sh
git clone https://github.com/adi202023/BriefReady.git
cd BriefReady
python3 -m http.server 8000 --directory dist
```

Open [localhost:8000](http://localhost:8000/). The static app runs with native browser modules and needs no build step, account, backend, or API key. Request text is processed locally. Same-tab refresh recovery uses session storage when available. The review engine is designed for English-language website requests.

## Project structure

| Path | Responsibility |
| --- | --- |
| `dist/engine.mjs` | Rule-based extraction, evidence offsets, question ordering, and copy formatting |
| `dist/app.mjs` | Workspace actions, editing, clipboard handling, and refresh recovery |
| `dist/index.html`, `dist/*.css` | Page structure and responsive styles |
| `dist/src/` | Scroll-driven illustrations and motion controls |
| `test/` | Engine tests and Chromium browser QA |

The landing animation uses GSAP, ScrollTrigger, and Lenis. The workspace works when those scripts are unavailable. Reduced-motion and lightweight modes are also supported. Font notices are in `dist/fonts/`.

## Run verification

The 22 engine tests need Node.js and no installed packages.

```sh
npm test
```

For the full browser and Lighthouse suite, use Node.js 22.19 or newer. Install the locked dependencies and Playwright’s Chromium once, then run:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

The runner starts a local server and checks the review workflow, evidence links, clipboard, keyboard navigation, viewport changes, motion fallbacks, and desktop/mobile performance. Keep the machine idle for timing checks. Use `CHROME_PATH` to select a local Chrome executable when needed by the browser or Lighthouse. See the [changelog](CHANGELOG.md) for release notes.

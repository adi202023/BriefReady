// Browser tests for the automatic demo (dist/src/demo/*).
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { audit } = require("./walkthrough.cjs");

const OWN = "My own project request.";
const BANNED = /reconcile|acceptance|deliverable|conditional/i;
const demo = (p, js, arg) => p.evaluate(js, arg);

// Record the app's real state at the end of every chapter, plus what the
// chapters show while they run, and any banned word seen in the UI.
async function record(p) {
  await p.evaluate(async (banned) => {
    const { api } = await import("/app.mjs");
    const re = new RegExp(banned, "i");
    const t = (s) => document.querySelector(s)?.textContent?.trim() ?? "";
    const rec = (window.__rec = { end: [], groups: new Set(), notes: new Set(), banned: [], seen: {} });
    const seen = (k, v) => (rec.seen[k] ||= new Set()).add(v);
    const scan = () => {
      const labels = [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label"));
      for (const s of [document.body.innerText, ...labels]) if (re.test(s)) rec.banned.push(s.match(re)[0]);
    };
    const engine = window.__briefreadyDemo.engine;
    // Live observations from the real DOM and state while the demo runs.
    const sample = () => {
      const st = api.state(), i = engine.index;
      if (i === 1) seen("chips", document.querySelectorAll("#counts .chip").length);
      if (i === 2 && t("#source-text mark")) seen("span", t("#source-text mark"));
      if (i === 5) seen("answers", st.answers.length), seen("rows", document.querySelector("#reply-proposals")?.children.length ?? 0);
      if (i === 7) seen("done", !document.querySelector("#final-done").hidden);
      if (i === 7 && st.preview?.text) seen("copied-" + st.preview.kind, st.preview.text);
    };
    const timer = setInterval(sample, 80);
    // Also sample right after every real input, so instant (reduced motion) steps are seen.
    for (const type of ["input", "change", "click"]) document.addEventListener(type, () => queueMicrotask(sample), true);
    for (const type of ["change", "click"]) document.addEventListener(type, () => setTimeout(sample), true);
    engine.on("end", () => clearInterval(timer));
    rec.typed = [];
    engine.on("typed", (x) => rec.typed.push(x));
    engine.on("progress", (i, f) => {
      if (f !== 1) return;
      const st = api.state();
      scan();
      rec.end[i] = {
        input: st.input,
        step: st.step,
        counts: t("#counts"),
        mark: t("#source-text mark"),
        items: structuredClone(st.items),
        chip: t('.check-item[data-item="Contact form"] summary .chip'),
        draft: st.draft,
        q: t("#q-count"),
        first: t("#question-list li"),
        rows: document.querySelector("#reply-proposals")?.children.length ?? 0,
        props: t("#reply-proposals"),
        copied: t("#copied-text"),
        brief: api.briefText(),
        done: !document.querySelector("#final-done").hidden,
        final: t("#final-summary"),
      };
    });
  }, BANNED.source);
}
const recorded = (p) =>
  p.evaluate(() => ({
    ...window.__rec,
    typed: window.__rec.typed,
    groups: [...window.__rec.groups],
    notes: [...window.__rec.notes],
    seen: Object.fromEntries(Object.entries(window.__rec.seen).map(([k, v]) => [k, [...v]])),
  }));

async function start(p, speed) {
  await p.locator("#request").fill(OWN);
  await p.locator(".flow-top [data-watch]").click();
  await p.locator("#demo-player").waitFor();
  if (speed) await p.locator("#demo-speed").selectOption(String(speed));
}
async function finish(p, timeout) {
  await p.locator("#demo-finish").waitFor({ state: "visible", timeout });
  await p.waitForFunction(() => window.__briefreadyDemo.engine.finished, null, { timeout: 5000 });
  await p.waitForTimeout(600); // let the stats count up
}
async function exitKeepsOwnWork(p) {
  await p.locator("#demo-exit, #demo-paused-exit").first().click();
  assert.equal(await p.locator("#demo-player").count(), 0);
  assert.equal(await p.locator("#request").inputValue(), OWN);
  assert.equal(await p.locator("#feedback").textContent(), "Your own work was kept.");
}

function checkChapters(r) {
  const e = r.end;
  assert.equal(e.length, 9, "every chapter ended");
  assert.match(e[0].input, /Aim for next Friday/);
  assert.match(e[1].counts, /4 confirmed\s*1 unclear\s*2 missing/);
  assert.equal(e[2].mark, "Aim for next Friday.");
  assert.deepEqual(
    e[3].items.map((x) => [x.text, x.done]),
    [["Home page", true], ["Contact page", true], ["Contact form", true]],
  );
  assert.match(e[3].draft, /Budget agreed on our call\./);
  const form = e[3].items.find((x) => x.text === "Contact form");
  assert.equal(form.owner, "Aditya");
  assert.equal(form.acceptance, "A test enquiry reaches the agreed inbox");
  assert.equal(e[3].chip, "Ready");
  assert.equal(e[4].q, "3 open · 0 answered");
  assert.match(e[4].first, /form submissions/);
  assert.equal(e[5].rows, 2);
  assert.match(e[5].props, /✓ Accepted/);
  assert.match(e[5].q, /1 open · 2 answered/);
  assert.match(e[6].q, /0 open · 3 answered/);
  assert.ok(e[7].done, "the final review says everything is done");
  assert.match(e[7].final, /all done/);
  // The copied final brief (or, if the copy step was broken on purpose, the brief the app would copy).
  const cf = (r.seen["copied-final"] || []).join("\n");
  const brief = cf || e[7].brief;
  assert.match(brief, /Owner: Aditya/);
  assert.match(brief, /How to check: A test enquiry reaches the agreed inbox/);
  if (cf) assert.match(cf, /client said: 'Send enquiries to hello@studio\.com\.'/, "copied brief quotes the client");
  // No field is typed twice with the same text.
  const keys = r.typed.filter((x) => x.text).map((x) => x.el + "|" + x.text);
  assert.equal(new Set(keys).size, keys.length, "typed twice: " + JSON.stringify(keys));
  assert.deepEqual(r.banned, []);
  // Live observations made while the demo played (not only chapter ends).
  const v = r.seen, has = (k, x) => (v[k] || []).includes(x), j = JSON.stringify(v);
  assert.ok(has("chips", 3), "chips shown " + j);
  assert.ok(has("span", "Aim for next Friday."), "span highlighted " + j);
  assert.ok(has("rows", 2), "2 rows " + j);
  assert.ok(has("answers", 1) && has("answers", 2), "answers accepted one at a time " + j);
  assert.ok(has("done", true), "all-done message shown " + j);
}

async function runDemo(fresh) {
  await fresh(
    "demo at 1x plays all 9 chapters with real results in 40 to 65 s, then exit keeps own work",
    async (p) => {
      await record(p);
      const t0 = Date.now();
      await start(p);
      await finish(p, 110000);
      const secs = (Date.now() - t0) / 1000;
      console.log("demo 1x seconds", secs.toFixed(1));
      assert.ok(secs >= 40 && secs <= 65, String(secs));
      checkChapters(await recorded(p));
      assert.deepEqual(await demo(p, () => window.__demoLog), []);
      assert.deepEqual(await demo(p, () => ({ ...window.__briefreadyDemo.stats })), { findings: 7, items: 3, questions: 3 });
      const card = await p.locator("#demo-finish").innerText();
      assert.match(card, /That’s BriefReady/);
      assert.match(card, /7\s+findings[\s\S]*3\s+checklist items[\s\S]*3\s+questions/);
      await audit(p);
      await p.locator("#demo-own").click();
      assert.equal(await p.locator("#request").inputValue(), OWN);
      assert.ok(await p.locator('.flow-card[data-step="1"]').isVisible());
      assert.equal(await p.locator("#request").evaluate((e) => e === document.activeElement), true);
    },
    { query: "?motion=lite#workspace" },
  );
  await fresh(
    "demo at 2x with GSAP and Lenis blocked finishes in 40 s or less",
    async (p) => {
      const t0 = Date.now();
      await start(p, 2);
      await finish(p, 70000);
      const secs = (Date.now() - t0) / 1000;
      console.log("demo 2x seconds", secs.toFixed(1));
      assert.ok(secs <= 40, String(secs));
      assert.deepEqual(await demo(p, () => window.__demoLog), []);
      await p.locator("#demo-replay").click();
      await p.waitForFunction(() => window.__briefreadyDemo.engine.running && window.__briefreadyDemo.engine.index === 0);
      await exitKeepsOwnWork(p);
    },
    { block: ["*gsap*", "*lenis*", "*ScrollTrigger*"], query: "#workspace" },
  );
  await fresh(
    "demo pauses on user input, resumes, and keyboard controls work",
    async (p) => {
      await start(p);
      await p.waitForFunction(() => window.__briefreadyDemo.engine.index >= 1);
      const box = await p.locator("#workspace h2:visible").first().boundingBox();
      await p.mouse.click(box.x + 4, box.y + 4);
      await p.locator("#demo-paused").waitFor();
      assert.match(await p.locator("#demo-paused").innerText(), /Demo paused/);
      assert.equal(await demo(p, () => window.__briefreadyDemo.engine.paused), true);
      const at = await demo(p, () => window.__briefreadyDemo.engine.elapsed);
      await p.waitForTimeout(600);
      assert.equal(await demo(p, () => window.__briefreadyDemo.engine.elapsed), at, "time stands still while paused");
      await p.locator("#demo-resume").click();
      assert.equal(await demo(p, () => window.__briefreadyDemo.engine.paused), false);
      await p.locator("#demo-play").focus();
      await p.keyboard.press("Space");
      assert.equal(await demo(p, () => window.__briefreadyDemo.engine.paused), true);
      await p.keyboard.press("Space");
      assert.equal(await demo(p, () => window.__briefreadyDemo.engine.paused), false);
      const before = await demo(p, () => window.__briefreadyDemo.engine.index);
      await p.keyboard.press("ArrowRight");
      await p.waitForFunction((n) => window.__briefreadyDemo.engine.index === n + 1, before);
      await p.keyboard.press("ArrowLeft");
      await p.waitForFunction((n) => window.__briefreadyDemo.engine.index === n, before);
      await p.mouse.click(box.x + 4, box.y + 4);
      await p.locator("#demo-paused").waitFor();
      await exitKeepsOwnWork(p);
      await start(p);
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("#demo-player").count(), 0);
      assert.equal(await p.locator("#request").inputValue(), OWN);
    },
    { query: "?motion=lite#workspace" },
  );
  await fresh(
    "seek straight to chapter 6 and finish cleanly at 2x",
    async (p) => {
      await record(p);
      await start(p, 2);
      await p.locator(".demo-segments li").nth(5).locator("button").click();
      await p.waitForFunction(() => window.__briefreadyDemo.engine.index === 5);
      assert.match(await p.locator("#demo-title").textContent(), /6 of 9/);
      await finish(p, 60000);
      const r = await recorded(p);
      assert.equal(r.end[5].rows, 2);
      assert.ok(r.end[7].done);
      assert.match((r.seen["copied-final"] || []).join(" "), /client said: 'Send enquiries to hello@studio\.com\.'/);
      assert.deepEqual(await demo(p, () => window.__demoLog), []);
    },
    { query: "?motion=lite#workspace" },
  );
  await fresh(
    "a broken step is logged, its result is set by the app, and the demo still finishes",
    async (p) => {
      await record(p);
      await p.evaluate(() => (window.__demoBreak = "#copy-final"));
      await start(p, 2);
      await finish(p, 90000);
      const log = await demo(p, () => window.__demoLog);
      assert.ok(log.length >= 1 && log.every((e) => e.chapter === 7), JSON.stringify(log));
      checkChapters(await recorded(p));
    },
    { query: "?motion=lite#workspace" },
  );
  await fresh(
    "reduced motion on a phone: bottom sheet, no narrator, no cursor, finishes",
    async (p) => {
      await record(p);
      await start(p, 2);
      assert.equal(await p.locator(".demo-narrator").isVisible(), false);
      assert.equal(await p.locator(".demo-cursor").isVisible(), false);
      await finish(p, 90000);
      checkChapters(await recorded(p));
      assert.ok(await demo(p, () => document.documentElement.scrollWidth <= innerWidth + 1));
      await audit(p);
    },
    { width: 390, reduced: true, query: "#workspace" },
  );
  for (const width of [1440, 390])
    await fresh(
      "demo chapters fit the screen at " + width,
      async (p) => {
        await start(p, 2);
        for (const c of [2, 4, 8, 9]) {
          await demo(p, (n) => void window.__briefreadyDemo.engine.seek(n - 1), c);
          await p.waitForFunction((n) => window.__briefreadyDemo.engine.index === n - 1, c);
          await p.waitForTimeout(1400);
          const info = await demo(p, () => {
            const player = document.querySelector("#demo-player").getBoundingClientRect();
            const inside = (r) => r.left >= -1 && r.right <= innerWidth + 1;
            return {
              hscroll: document.documentElement.scrollWidth > innerWidth + 1,
              player: inside(player) && player.bottom <= innerHeight + 1,
              controls: [...document.querySelectorAll("#demo-player button, #demo-player select")]
                .filter((e) => e.checkVisibility())
                .every((e) => inside(e.getBoundingClientRect())),
              // the chapter bars span the whole player
              bars: (() => {
                const ol = document.querySelector(".demo-segments").getBoundingClientRect(),
                  last = document.querySelector(".demo-segments li:last-child").getBoundingClientRect();
                return Math.abs(last.right - ol.right) < 2;
              })(),
              // the focus ring never draws over the fixed header
              ring: (() => {
                const ring = document.querySelector(".demo-focus");
                if (ring.hidden) return true;
                return ring.getBoundingClientRect().top >= document.querySelector(".site-header").getBoundingClientRect().bottom - 1;
              })(),
            };
          });
          assert.deepEqual(info, { hscroll: false, player: true, controls: true, bars: true, ring: true }, "chapter " + c);
          if (process.env.BR_SCREENSHOTS) {
            await fs.mkdir(process.env.BR_SCREENSHOTS, { recursive: true });
            await p.screenshot({ path: path.join(process.env.BR_SCREENSHOTS, width + "-demo-ch" + c + ".png") });
          }
        }
        await audit(p);
      },
      { width, query: "?motion=lite#workspace" },
    );
  await fresh(
    "4x CPU: demo playback holds 55 fps with no long tasks",
    async (p) => {
      await p.waitForLoadState("networkidle");
      await start(p);
      await demo(p, () => void window.__briefreadyDemo.engine.seek(2));
      await p.waitForTimeout(800);
      const m = await p.evaluate(async () => {
        const longTasks = [],
          frames = [];
        const observer = new PerformanceObserver((list) =>
          longTasks.push(...list.getEntries().map((e) => e.duration).filter((n) => n > 50)),
        );
        observer.observe({ entryTypes: ["longtask"] });
        await new Promise((resolve) => {
          let start, previous;
          requestAnimationFrame(function frame(t) {
            start ??= t;
            if (previous !== undefined) frames.push(t - previous);
            previous = t;
            if (t - start > 6000) resolve();
            else requestAnimationFrame(frame);
          });
        });
        observer.disconnect();
        return { fps: (1000 * frames.length) / frames.reduce((a, b) => a + b, 0), longTasks };
      });
      console.log("demo 4x CPU", m);
      assert.ok(m.fps >= 55 && !m.longTasks.length, JSON.stringify(m));
    },
    { cpu: true, query: "?motion=lite#workspace" },
  );
  await fresh(
    "manual path typed by hand with a new request: Paste, Review, Brief, Questions, reply, Accept inbox only",
    async (p) => {
      await p.locator("#request").pressSequentially(
        "We need a website for our pottery studio with Home, Classes and Contact pages, and a contact form. Launch by 14 March. We will write the copy.",
      );
      await p.locator("#review-btn").click();
      assert.match(await p.locator("#findings").innerText(), /Classes/);
      await p.locator("#next-brief").click();
      await p.locator("#next-questions").click();
      assert.match(await p.locator("#question-list li").first().textContent(), /form submissions/);
      const before = await p.locator("#ready-4 .ready-count").textContent();
      await p.locator("#reply-panel summary").first().click();
      await p.locator("#client-reply").pressSequentially("Please send form messages to studio@claypots.org. Card payments are fine.");
      await p.locator("#match-reply").click();
      await p.locator("#reply-proposals [data-key=form-destination]").getByRole("button", { name: "Accept" }).click();
      assert.match(await p.locator("#q-count").textContent(), /1 answered/);
      const after = await p.locator("#ready-4 .ready-count").textContent();
      assert.notEqual(after, before, "Ready to quote updated: " + before + " -> " + after);
      const own = await p.evaluate(async () => (await import("/app.mjs")).api.questionText());
      assert.match(own, /studio@claypots\.org/);
    },
    { query: "#workspace" },
  );
}
module.exports = { runDemo };

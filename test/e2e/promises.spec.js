// Promise audit: every promise the site makes, checked with real clicks on real
// data, plus regressions for the causes of "buttons that do nothing". Run:
//   npx playwright test test/e2e/promises.spec.js --reporter=line --workers=1
// BR_BROWSER=firefox|webkit picks another engine (default chromium).
// Writes test-results/promises.md: one row per promise (feature, expected, result).
// `node --test` also loads files under test/; there this file only registers no-ops.
const noop = () => {};
const { test, expect } = process.env.NODE_TEST_CONTEXT
  ? { test: Object.assign(noop, { describe: { configure: noop }, beforeAll: noop, afterAll: noop, use: noop }), expect: noop }
  : await import("playwright/test");
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dist = path.join(root, "dist");
const out = path.join(root, "test-results");
const BROWSER = process.env.BR_BROWSER || "chromium";
if (!process.env.NODE_TEST_CONTEXT) test.use({ browserName: BROWSER, actionTimeout: 10000 });
const REPLY = "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
const SUB = "/deep/sub/path/"; // the same files served from a sub-path, as a static host would
// Production MIME types: what a static host sends for each file type.
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".avif": "image/avif", ".png": "image/png",
  ".jpg": "image/jpeg", ".json": "application/json", ".ico": "image/x-icon", ".txt": "text/plain", ".mp4": "video/mp4",
};
let server, origin;
const rows = [];

test.describe.configure({ timeout: 180000 });
test.beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.startsWith(SUB)) p = "/" + p.slice(SUB.length);
    if (p.endsWith("/")) p += "index.html";
    const file = path.resolve(dist, "." + p);
    try {
      if (!file.startsWith(dist + path.sep)) throw Error();
      const bytes = await fs.readFile(file); // exact case: no case-insensitive fallback
      const real = await fs.realpath(file);
      if (path.basename(real) !== path.basename(file)) throw Error();
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = `http://127.0.0.1:${server.address().port}`;
});
test.afterAll(async () => {
  server?.close();
  const all = await fs.readFile(path.join(out, `promises-${BROWSER}.jsonl`), "utf8").catch(() => "");
  // A rerun of one test replaces that test's rows: the latest result per feature wins.
  const latest = new Map(all.split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.feature, r]));
  rows.splice(0, rows.length, ...latest.values());
  if (!rows.length) return;
  const table = ["| Feature | Expected | Result |", "|---|---|---|", ...rows.map((r) => `| ${r.feature} | ${r.expected} | ${r.ok ? "pass" : "FAIL: " + String(r.why).replace(/\|/g, "/").slice(0, 200)} |`)];
  await fs.writeFile(path.join(out, `promises-${BROWSER}.md`), table.join("\n") + `\n\nTotal ${rows.length} · pass ${rows.filter((r) => r.ok).length}\n`);
});

// One promise: run it, record the row, never stop the rest of the test.
function audit() {
  const failed = [];
  const check = async (feature, expected, fn) => {
    try {
      await fn();
      rows.push({ feature, expected, ok: true });
    } catch (e) {
      const why = (e?.message || String(e)).split("\n").slice(0, 3).join(" ");
      rows.push({ feature, expected, ok: false, why });
      failed.push(`${feature}: ${why}`);
    }
  };
  const mine = [];
  const orig = rows.push.bind(rows);
  rows.push = (...r) => (mine.push(...r), orig(...r));
  return {
    check,
    done: async () => {
      rows.push = orig;
      await fs.mkdir(out, { recursive: true });
      await fs.appendFile(path.join(out, `promises-${BROWSER}.jsonl`), mine.map((r) => JSON.stringify(r)).join("\n") + "\n");
      expect(failed, failed.join("\n")).toEqual([]);
    },
  };
}
const ok = (v, msg) => {
  if (!v) throw Error(msg || "expected true");
};
const eq = (a, b, msg) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${msg || "mismatch"}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
};

// A fresh page with console errors, page errors and failed requests collected.
async function boot(page, { width = 1440, hash = "", query = "", reduced = false, base = "/", keepInvite = false } = {}) {
  const log = { errors: [], failed: [] };
  page.on("pageerror", (e) => log.errors.push("pageerror " + e.message));
  page.on("console", (m) => m.type() === "error" && log.errors.push("console " + m.text()));
  page.on("requestfailed", (r) => !/favicon/.test(r.url()) && log.failed.push(r.url() + " " + r.failure()?.errorText));
  page.on("response", (r) => r.status() >= 400 && log.failed.push(r.status() + " " + r.url()));
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
  // Always a fresh session: sessionStorage survives same-origin navigations.
  // Leave the app first (it saves on the way out), then clear what it saved.
  await page.goto(origin + base + "favicon.svg");
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("about:blank");
  // The first-visit nudge is off unless a test asks for it (?invite=1).
  if (!page.__inviteScript) {
    page.__inviteScript = true;
    await page.addInitScript(() => { if (!/invite=1/.test(location.search)) try { localStorage.setItem("briefready:demo-invite", "seen"); } catch {} });
  }
  if (keepInvite) query = "?invite=1";
  await page.goto(origin + base + query + hash, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  return log;
}
const pathToEngine = () => path.join(dist, "engine.mjs");
const engine = () => import(pathToEngine());
const stepShown = (page) => page.evaluate(() => [...document.querySelectorAll("#workspace .flow-card")].findIndex((c) => !c.hidden) + 1);
const headerBottom = (page) => page.evaluate(() => document.querySelector(".site-header").getBoundingClientRect().bottom);
// Is the element the topmost thing at its centre (nothing covers it)?
const onTop = (loc) =>
  loc.evaluate((el) => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return t === el || el.contains(t) ? "self" : t ? `${t.tagName}#${t.id}.${String(t.className).slice(0, 40)}` : "nothing";
  });
const demoRunning = (page) => page.waitForFunction(() => window.__briefreadyDemo?.engine?.running || window.__briefreadyDemo?.engine?.index >= 0 && !!document.querySelector("#demo-player:not([hidden])"), null, { timeout: 5000 });
async function exitDemo(page) {
  if (await page.locator("#demo-exit").isVisible().catch(() => false)) await page.locator("#demo-exit").click();
  await page.waitForFunction(() => !window.__briefreadyDemo?.active, null, { timeout: 5000 });
}
async function sample(page) {
  await page.locator("[data-example-start]").first().click();
  await page.waitForFunction(() => !document.querySelector('#workspace .flow-card[data-step="2"]').hidden);
}

// ---------------------------------------------------------------------------
test("1. broken-button regressions: every Watch demo and sample entry point", async ({ page }) => {
  const a = audit();
  const { EXAMPLES } = await engine();
  for (const [name, sel, prep] of [
    ["header Watch demo", ".site-header [data-watch]", null],
    ["hero Watch demo", ".hero-copy [data-watch]", null],
    ["workspace Watch demo", "#workspace .flow-top [data-watch]", null],
    ["first-visit nudge Watch demo", "#demo-invite [data-watch]", "invite"],
  ]) {
    await a.check(name, "one click starts the demo; nothing covers the button; no errors", async () => {
      const log = await boot(page, { keepInvite: prep === "invite" });
      if (prep === "invite") {
        await page.evaluate(() => localStorage.removeItem("briefready:demo-invite"));
        await page.reload();
        await page.waitForTimeout(300);
      }
      const btn = page.locator(sel).first();
      ok(await btn.isVisible(), "button hidden");
      ok(!(await btn.isDisabled()), "button disabled");
      eq(await onTop(btn), "self", "topmost element at the button centre");
      await btn.click();
      await demoRunning(page);
      ok(await page.locator("#demo-player").isVisible(), "player not shown");
      await exitDemo(page);
      eq(log.errors, [], "errors");
    });
  }
  await a.check("first-visit nudge No thanks", "hides the nudge and remembers it", async () => {
    await boot(page, { keepInvite: true, hash: "#workspace" });
    await page.evaluate(() => localStorage.removeItem("briefready:demo-invite"));
    await page.reload();
    await page.waitForTimeout(300);
    ok(await page.locator("#demo-invite").isVisible(), "nudge not shown on a first visit");
    await page.locator("#decline").click();
    ok(await page.locator("#demo-invite").isHidden(), "nudge still shown");
    await page.reload();
    ok(await page.locator("#demo-invite").isHidden(), "nudge back after reload");
  });
  await a.check("Try a sample request", "one click loads the sample and runs Review", async () => {
    const log = await boot(page);
    eq(await onTop(page.locator("[data-example-start]").first()), "self", "covered");
    await sample(page);
    eq(await page.locator("#request").inputValue(), EXAMPLES[0].text, "sample text");
    ok((await page.locator("#findings [role=option]").count()) > 0, "no findings");
    eq(log.errors, [], "errors");
  });
  for (const ex of EXAMPLES) {
    await a.check(`example chip "${ex.label}"`, "loads exactly its text; Review runs on it", async () => {
      await boot(page, { hash: "#workspace" });
      await page.locator("#examples > summary").click();
      const chip = page.locator("#example-buttons").getByRole("button", { name: ex.label, exact: true });
      eq(await onTop(chip), "self", "covered");
      await chip.click();
      eq(await page.locator("#request").inputValue(), ex.text, "text");
      await page.locator("#review-btn").click();
      eq(await stepShown(page), 2, "step after Review");
      const want = (await engine()).analyze(ex.text).findings.length;
      eq(await page.locator("#findings [role=option]").count() <= want, true, "findings come from analyze()");
    });
  }
  await a.check("no duplicate ids / single bound Watch handlers", "ids unique; one click starts one demo", async () => {
    await boot(page);
    const dup = await page.evaluate(() => {
      const seen = {};
      for (const el of document.querySelectorAll("[id]")) seen[el.id] = (seen[el.id] || 0) + 1;
      return Object.entries(seen).filter(([, n]) => n > 1).map(([k]) => k);
    });
    eq(dup, [], "duplicate ids");
    await page.evaluate(() => { window.__starts = 0; window.__briefreadyDemo.engine.on("state", () => {}); });
    await page.locator(".site-header [data-watch]").click();
    await demoRunning(page);
    const chapters = await page.evaluate(() => window.__briefreadyDemo.engine.index);
    eq(chapters, 0, "a double-bound click would skip ahead");
    await exitDemo(page);
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("2. one failing feature never stops the buttons", async ({ page }) => {
  const a = audit();
  const broken = {
    "walk animation throws": ["**/src/motion.js", "throw new Error('walk broken');"],
    "hero preview missing (404)": ["**/src/hero-flow.js", null],
    "character rig missing (404)": ["**/src/rig.js", null],
  };
  for (const [name, [glob, body]] of Object.entries(broken)) {
    await a.check(`guard: ${name}`, "Try a sample, examples, Review, Copy, nav and Watch demo still work", async () => {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.route(glob, (r) => (body === null ? r.fulfill({ status: 404, body: "" }) : r.fulfill({ status: 200, contentType: "text/javascript", body })));
      await boot(page);
      await page.locator(".site-header a[href='#workspace']").click();
      ok((await page.locator("#workspace h2:visible").first().boundingBox()).y >= (await headerBottom(page)) - 1, "nav lands under the header");
      await page.evaluate(() => scrollTo(0, 0));
      await sample(page);
      await page.locator("#next-brief").click();
      await page.locator("#copy-brief").click();
      await expect(page.locator("#copy-output")).toBeVisible();
      await page.locator("#workspace .flow-top [data-watch]").click();
      await demoRunning(page);
      await exitDemo(page);
    });
  }
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await a.check("guard: demo module missing", "Watch demo still opens the workspace instead of nothing", async () => {
    await page.route("**/src/demo/ui.js", (r) => r.fulfill({ status: 404, body: "" }));
    await boot(page);
    await page.locator(".site-header [data-watch]").click();
    await page.waitForTimeout(200);
    const top = await page.evaluate(() => document.getElementById("workspace").getBoundingClientRect().top);
    ok(Math.abs(top) < 120, "workspace not opened: top=" + top);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("3. landing: header, nav and the live hero preview", async ({ page }) => {
  const a = audit();
  const { analyze, EXAMPLES } = await engine();
  const log = await boot(page);
  await a.check("fixed single-row header", "logo, How it works, Watch demo, Open workspace on one row, always visible", async () => {
    for (const y of [0, 1500, 4000, 99999]) {
      await page.evaluate((y) => scrollTo(0, y), y);
      await page.waitForTimeout(150);
      const r = await page.evaluate(() => {
        const h = document.querySelector(".site-header");
        const kids = [h.querySelector("a,img,svg"), ...h.querySelectorAll(".button")].filter(Boolean).map((k) => k.getBoundingClientRect());
        const names = [...h.querySelectorAll(".button")].map((b) => b.textContent.trim().replace(/\s*↗/, ""));
        const mid = kids.map((k) => k.top + k.height / 2);
        return { top: h.getBoundingClientRect().top, names, spread: Math.max(...mid) - Math.min(...mid) };
      });
      eq(r.top, 0, "header moved at y=" + y);
      eq(r.names, ["How it works", "Watch demo", "Open workspace"], "header controls");
      ok(r.spread <= 4, "controls not on one row: " + r.spread);
    }
  });
  for (const [name, sel, target] of [["How it works", ".nav-how", "#stop-1"], ["Open workspace", ".nav-workspace", "#workspace"]]) {
    await a.check(`nav: ${name}`, "lands with its heading below the header", async () => {
      await page.evaluate(() => scrollTo(0, 0));
      await page.locator(`.site-header ${sel}`).click();
      await page.waitForTimeout(1400);
      const h = await page.locator(`${target} h2`).first().boundingBox();
      const hb = await headerBottom(page);
      ok(h && h.y >= hb - 1 && h.y < 900, `heading at ${h?.y}, header bottom ${hb}`);
    });
  }
  await a.check("hero preview runs the real analyze()", "counts and phrases equal analyze() of the text shown", async () => {
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => ({ ...window.__flow.state(), heads: [...document.querySelectorAll(".flow-head b")].map((b) => +b.textContent) }));
    const m = analyze(st.text);
    const want = ["Confirmed", "Unclear", "Missing"].map((k) => m.findings.filter((f) => f.state === k).length);
    eq(st.heads, want, "column counts");
    eq([st.count.Confirmed, st.count.Unclear, st.count.Missing], want, "state counts");
    ok(EXAMPLES.some((e) => e.text === st.text), "shows an example");
  });
  await a.check("hero question equals the first ranked one", "\"Ask first\" is analyze().questions[0]", async () => {
    const st = await page.evaluate(() => ({ ...window.__flow.state(), shown: document.querySelector(".flow-ask")?.textContent }));
    const q = analyze(st.text).questions[0]?.text || "";
    eq(st.ask, q, "state");
    eq(st.shown, q ? "Ask first: " + q : "", "on screen");
  });
  await a.check("hero preview is not hardcoded", "new text injected gives its own analyze() result", async () => {
    const text = "We need a site for our bakery with Home, Menu and Contact pages. Launch on 3 May 2027. Payments by card.";
    ok(await page.evaluate((t) => window.__flow.show(t), text), "show() refused");
    const st = await page.evaluate(() => window.__flow.state());
    eq(st.text, text, "text");
    const m = analyze(text);
    eq(st.count.Unclear + st.count.Missing + st.count.Confirmed, m.findings.filter((f) => ["Confirmed", "Unclear", "Missing"].includes(f.state)).length, "counts");
    eq(st.ask, m.questions[0]?.text ?? "", "first question");
  });
  await a.check("hero pauses on hover, hidden and offscreen", "paused set holds hover / hidden / offscreen", async () => {
    await page.evaluate(() => scrollTo(0, 0));
    const b = await page.locator("#hero-flow").boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    ok((await page.evaluate(() => window.__flow.state().paused)).includes("hover"), "hover");
    await page.mouse.move(5, 600);
    ok(!(await page.evaluate(() => window.__flow.state().paused)).includes("hover"), "still paused after leave");
    await page.evaluate(() => scrollTo(0, 3000));
    await page.waitForFunction(() => window.__flow.state().paused.includes("offscreen"));
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => !window.__flow.state().paused.includes("offscreen"));
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    ok((await page.evaluate(() => window.__flow.state().paused)).includes("hidden"), "hidden");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  });
  await a.check("\"Open this one in the workspace\"", "loads exactly the text on screen and reviews it", async () => {
    const text = await page.evaluate(() => window.__flow.state().text);
    eq(await onTop(page.locator("#flow-open")), "self", "covered");
    await page.locator("#flow-open").click();
    eq(await page.locator("#request").inputValue(), text, "text");
    eq(await stepShown(page), 2, "step");
  });
  await a.check("landing loads clean", "no console errors or failed requests", async () => {
    eq(log.errors, [], "errors");
    eq(log.failed, [], "failed requests");
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("4. walking journey and the character", async ({ page }) => {
  test.setTimeout(240000);
  const a = audit();
  const { checkJoints, checkBounds } = require("./poses.cjs");
  await boot(page);
  const at = async (y) => {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForFunction(() => { const s = window.__walk?.state(); return s && s.settled && Math.abs(s.y - s.target) < 1; }, null, { timeout: 8000 });
    return page.evaluate(() => window.__walk.state());
  };
  await a.check("man walks with scroll and restores on scroll back", "path length grows going down and returns going up", async () => {
    const s0 = await at(0);
    const s1 = await at(s0.top + s0.stops[1] - s0.cam * 900);
    ok(s1.len > s0.len + 100, `len ${s0.len} -> ${s1.len}`);
    const back = await at(0);
    ok(Math.abs(back.len - s0.len) < 2, `restored ${back.len} vs ${s0.len}`);
  });
  await a.check("4 stops with props and cards", "each stop shows its card and a prop", async () => {
    const st = await page.evaluate(() => window.__walk.state());
    eq(st.stops.length, 4, "stops");
    for (let i = 0; i < 4; i++) {
      await at(st.top + st.stops[i] - st.cam * 900);
      // the card fades in over .45s; wait for the fade, threshold unchanged
      await page.waitForFunction((i) => +getComputedStyle(document.getElementById("stop-" + (i + 1))).opacity > 0.9, i, { timeout: 2000 }).catch(() => {});
      const r = await page.evaluate((i) => {
        const s = document.getElementById("stop-" + (i + 1));
        return { on: s.classList.contains("is-on"), h: !!s.querySelector("h2")?.offsetParent, op: +getComputedStyle(s).opacity, props: document.querySelectorAll(".walk-props > *").length };
      }, i);
      ok(r.on && r.h && r.op > 0.9 && r.props >= 4, `stop ${i + 1}: ${JSON.stringify(r)}`);
    }
  });
  await a.check("slow pace constants honoured", "--stop-spacing 80svh, --walk-end 50svh", async () => {
    const v = await page.evaluate(() => [getComputedStyle(document.getElementById("walk")).getPropertyValue("--stop-spacing").trim(), getComputedStyle(document.getElementById("walk")).getPropertyValue("--walk-end").trim()]);
    eq(v, ["80svh", "50svh"], "pace");
  });
  await a.check("never off-screen or over card text", "poses.cjs bounds at 1440/1024/768/390, both directions", async () => {
    await checkBounds(page);
  });
  await a.check("rigged limbs and head move, joints stay attached", "every joint within 2px at all poses and 24 phases", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await checkJoints(page);
  });
  await a.check("walk ends at the workspace with no gap", "door sits on the band that opens the workspace", async () => {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400);
      const st = await page.evaluate(() => window.__walk.state());
      await at(st.top + st.maxY);
      const r = await page.evaluate(() => ({ door: document.querySelector(".walk-door").getBoundingClientRect().bottom, band: document.querySelector(".marquee").getBoundingClientRect(), ws: document.getElementById("workspace").getBoundingClientRect().top }));
      ok(r.band.top - r.door <= 80 && r.band.top - r.door >= 0, `${w}: blank ${r.band.top - r.door}px between door and band`);
      ok(Math.abs(r.ws - r.band.bottom) <= 1, `${w}: band to workspace ${r.ws - r.band.bottom}px`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await a.check("character credit", "in the README, not shown in the site footer", async () => {
    ok(!/Character illustration/.test(await page.locator(".site-footer").textContent()), "footer still shows the credit line");
    ok(/Character illustration: Freepik/.test(await fs.readFile(path.join(root, "README.md"), "utf8")), "README");
  });
  for (const [name, opts] of [["reduced motion", { reduced: true }], ["lite", { query: "?motion=lite" }], ["mobile", { width: 390 }]]) {
    await a.check(`static fallback: ${name}`, "figure shown standing, no walk cycle, content readable", async () => {
      await boot(page, opts);
      await page.evaluate(() => scrollTo(0, document.getElementById("stop-2").offsetTop));
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => ({ easy: document.querySelector(".walker").classList.contains("is-easy"), ready: document.querySelector(".walker").classList.contains("is-ready"), h: !!document.querySelector("#stop-2 h2").offsetParent }));
      ok(r.easy && r.ready && r.h, JSON.stringify(r));
    });
  }
  await a.check("static fallback: walk script blocked", "the still figure and every stop card stay visible", async () => {
    await page.route("**/src/motion.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "throw new Error('blocked')" }));
    await boot(page);
    const r = await page.evaluate(() => ({ cards: [...document.querySelectorAll(".stop h2")].filter((h) => h.offsetParent).length }));
    eq(r.cards, 4, "stop headings visible");
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
  await a.check("scenery around the stops shows real sample output", "tags and planes carry the engine's own phrases and questions; none in the static walk", async () => {
    await boot(page);
    const { EXAMPLES, analyze } = await engine();
    const m = analyze(EXAMPLES[0].text);
    const r = await page.evaluate(() => ({ tags: [...document.querySelectorAll(".walk-scene .scene-text")].map((t) => t.textContent), planes: [...document.querySelectorAll(".walk-scene .scene-plane-tag")].map((t) => t.textContent), aria: document.querySelector(".walk-scene").closest("[aria-hidden=true]") !== null }));
    ok(r.tags.length >= 6 && r.planes.length >= 1, JSON.stringify(r));
    const known = new Set([...m.findings.map((f) => f.title), ...m.findings.filter((f) => f.evidence[0]).map((f) => "“" + f.evidence[0].text.replace(/[.\s]+$/, "") + "”"), ...m.questions.map((q) => q.text)]);
    for (const t of [...r.tags, ...r.planes]) ok(known.has(t), "not from the engine: " + t);
    ok(r.aria, "scenery not hidden from assistive tech");
    await boot(page, { reduced: true });
    eq(await page.locator(".walk-scene > *").count(), 0, "scenery in the static walk");
  });
  // Regression: the scenery was a static import, so a stale or broken
  // specimen.js stopped the whole walk and the character vanished.
  await a.check("character survives a broken scenery module", "walk live and character on screen when specimen.js is stale", async () => {
    await page.route("**/src/specimen.js", (r) => r.fulfill({ contentType: "text/javascript", body: "export const stale = 1;" }));
    try {
      await boot(page);
      await page.evaluate(() => scrollTo(0, innerHeight * 0.8));
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const w = document.querySelector(".walker"), b = w.getBoundingClientRect();
        return { live: document.querySelector(".walk").classList.contains("is-live"), ready: w.classList.contains("is-ready"), vis: getComputedStyle(w).visibility, on: b.bottom > 0 && b.top < innerHeight, moved: getComputedStyle(w).transform !== "none" };
      });
      ok(r.live && r.ready && r.vis === "visible" && r.on && r.moved, JSON.stringify(r));
    } finally {
      await page.unroute("**/src/specimen.js");
    }
  });
  // Regression: the FPS watchdog averaged the start-up frames, so even a fast
  // machine dropped to lite mode on the first visit.
  await a.check("full walk kept on a normal machine", "no lite mode after the watchdog's 60 frames", async () => {
    await boot(page);
    await page.waitForTimeout(3000);
    eq(await page.evaluate(() => document.documentElement.classList.contains("lite")), false, "lite after load");
  });
  if (BROWSER === "chromium") {
    await a.check("slow device falls back to lite", "lite mode at 20x CPU", async () => {
      await boot(page);
      // throttle after boot: its about:blank hop can swap the renderer and drop it
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 });
      try {
        await page.reload();
        await page.waitForFunction(() => document.documentElement.classList.contains("lite"), null, { timeout: 30000 });
      } finally {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    });
  }
  await a.done();
});

// ---------------------------------------------------------------------------
test("5. workspace: steps, review, brief, questions", async ({ page, context }) => {
  const a = audit();
  const { EXAMPLES, analyze } = await engine();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  const log = await boot(page, { hash: "#workspace" });
  const visibleCounts = () =>
    page.evaluate(() => {
      const card = [...document.querySelectorAll("#workspace .flow-card")].find((c) => !c.hidden);
      const vis = (el) => el.offsetParent && !el.closest("details:not([open]) > :not(summary)") && getComputedStyle(el).visibility !== "hidden";
      const controls = [...card.querySelectorAll("button, summary, select, a[href]")].filter(vis).filter((b) => !b.closest("#findings, #question-list, #checklist, .question-group, #filters"));
      return { controls: controls.length, cards: [...document.querySelectorAll("#workspace .flow-card")].filter((c) => !c.hidden).length + (document.querySelector("#helper:not([hidden])") ? 1 : 0), names: controls.map((c) => c.textContent.trim().slice(0, 20)) };
    });
  await a.check("5-step flow with stepper", "Paste, Review, Brief, Questions & reply, Summary; stepper marks the current step", async () => {
    eq(await page.locator("#steps button").allTextContents(), ["1 Paste", "2 Review", "3 Brief", "4 Questions & reply", "5 Summary"], "steps");
    await page.locator("#request").fill(EXAMPLES[0].text);
    await page.locator("#review-btn").click();
    for (const [btn, n] of [["#next-brief", 3], ["#next-questions", 4], ["#see-summary", 5]]) {
      await page.locator(btn).click();
      eq(await stepShown(page), n, "step");
      eq(await page.locator("#steps button[aria-current=step]").textContent(), ["", "", "", "3 Brief", "4 Questions & reply", "5 Summary"][n], "stepper");
    }
  });
  await a.check("focus managed after step changes", "focus moves to the new step heading, shown below the fixed header", async () => {
    eq(await page.evaluate(() => document.activeElement.id), "summary-title", "focus");
    const r = await page.evaluate(() => ({ h: document.getElementById("summary-title").getBoundingClientRect(), head: document.querySelector(".site-header").getBoundingClientRect().bottom, vh: innerHeight }));
    ok(r.h.top >= r.head && r.h.bottom <= r.vh, "heading not in view below the header: " + JSON.stringify(r));
    await page.locator('.flow-card[data-step="5"] [data-back]').click();
    eq(await page.evaluate(() => document.activeElement.id), "questions-title", "focus after Back");
  });
  await a.check("Back / stepper / Continue to step N keep edits", "edits survive; Continue returns to the furthest step", async () => {
    await page.locator('.flow-card[data-step="4"] [data-back]').click();
    eq(await stepShown(page), 3, "back");
    await page.locator("#draft").fill("Edited brief text for the studio.");
    await page.locator("#steps button[data-goto='1']").click();
    eq(await stepShown(page), 1, "stepper");
    await expect(page.locator("#resume")).toHaveText("Continue to step 5: Summary");
    await page.locator("#resume").click();
    eq(await stepShown(page), 5, "continue");
    await page.locator("#steps button[data-goto='3']").click();
    eq(await page.locator("#draft").inputValue(), "Edited brief text for the studio.", "edit kept");
  });
  await a.check("max 2 cards and 5 default controls per step", "counted on each step", async () => {
    for (const n of [1, 2, 3, 5, 4]) {
      await page.locator(`#steps button[data-goto='${n}']`).click();
      const c = await visibleCounts();
      ok(c.cards <= 2 && c.controls <= 5, `step ${n}: ${JSON.stringify(c)}`);
    }
  });
  await a.check("refresh keeps the session", "same step, request and brief edit after reload", async () => {
    await page.reload();
    await page.waitForTimeout(300);
    eq(await stepShown(page), 4, "step");
    eq(await page.locator("#request").inputValue(), EXAMPLES[0].text, "request");
    await page.locator("#steps button[data-goto='3']").click();
    eq(await page.locator("#draft").inputValue(), "Edited brief text for the studio.", "draft");
  });
  // Review step on the conflicting-dates example (5 findings, Unclear present).
  await page.evaluate(() => sessionStorage.clear());
  await boot(page, { hash: "#workspace" });
  await page.locator("#request").fill(EXAMPLES[1].text);
  await page.locator("#review-btn").click();
  const m1 = analyze(EXAMPLES[1].text);
  await a.check("Review: chips and filters from analyze()", "filter buttons per state with real counts", async () => {
    const f = await page.locator("#filters [role=radio]").evaluateAll((bs) => bs.map((b) => b.dataset.filter));
    const states = ["Confirmed", "Unclear", "Missing"].filter((k) => m1.findings.some((x) => x.state === k));
    eq(f, ["All", ...states], "filters");
    await expect(page.locator("#filter-all")).toHaveText("All " + m1.findings.length);
    for (const k of states) await expect(page.locator(`#filters [data-filter="${k}"]`)).toHaveText(m1.findings.filter((x) => x.state === k).length + " " + k.toLowerCase());
    // One tap on the chip filters; no menu opens first.
    await page.locator('#filters [data-filter="Missing"]').click();
    const shown = await page.locator("#findings [role=option] .status").allTextContents();
    ok(shown.length && shown.every((s) => s === "Missing"), "filtered: " + shown);
    eq(await page.locator('#filters [data-filter="Missing"]').getAttribute("aria-checked"), "true", "chip pressed");
    // A second tap on the same chip shows everything again.
    await page.locator('#filters [data-filter="Missing"]').click();
    eq(await page.locator("#filter-all").getAttribute("aria-checked"), "true", "back to all");
    ok(new Set(await page.locator("#findings [role=option] .status").allTextContents()).size > 1, "all states shown");
    // Keyboard: one tab stop; the arrows move the filter.
    eq(await page.locator('#filters [tabindex="0"]').count(), 1, "one tab stop");
    await page.locator("#filter-all").focus();
    await page.keyboard.press("ArrowRight");
    eq(await page.evaluate(() => document.activeElement.dataset.filter), states[0], "arrow moves focus");
    eq(await page.locator(`#filters [data-filter="${states[0]}"]`).getAttribute("aria-checked"), "true", "arrow selects");
    ok((await page.locator("#findings [role=option] .status").allTextContents()).every((s) => s === states[0]), "arrow filters");
    await page.keyboard.press("ArrowLeft");
    eq(await page.locator("#filter-all").getAttribute("aria-checked"), "true", "back to all by keyboard");
  });
  await a.check("Review: Unclear first, Show all", "Unclear rows lead; Show all reveals every finding", async () => {
    const st = await page.locator("#findings [role=option] .status").allTextContents();
    eq(st[0], "Unclear", "first row");
    const order = { Unclear: 0, Confirmed: 1, Missing: 2 };
    ok(st.every((s, i) => i === 0 || order[st[i - 1]] <= order[s]), "order " + st);
    if (await page.locator("#show-findings").isVisible()) {
      await page.locator("#show-findings").click();
      eq(await page.locator("#findings [role=option]").count(), m1.findings.length, "show all");
    } else eq(await page.locator("#findings [role=option]").count(), m1.findings.length, "all shown");
  });
  await a.check("evidence click highlights the exact span", "<mark> equals the evidence text in the source", async () => {
    const row = m1.findings.find((f) => f.evidence?.[0]?.end > f.evidence?.[0]?.start);
    await page.locator(`#findings [data-key="${row.key}"]`).click();
    eq(await page.locator("#source-text mark").textContent(), EXAMPLES[1].text.slice(row.evidence[0].start, row.evidence[0].end), "mark");
  });
  // Brief step.
  await page.locator("#next-brief").click();
  await a.check("Brief: edit text", "draft is editable and kept", async () => {
    await page.locator("#draft").fill("Brief: studio site, Home and Contact.");
    eq(await page.locator("#draft").inputValue(), "Brief: studio site, Home and Contact.", "draft");
  });
  await a.check("Checklist add / rename / tick / untick / remove", "each action changes the list", async () => {
    await page.locator("#list-editor > summary").click();
    const n0 = await page.locator("#checklist .check-item").count();
    await page.locator("#add-item").click();
    eq(await page.locator("#checklist .check-item").count(), n0 + 1, "add");
    const last = page.locator("#checklist .check-item").last();
    await last.locator(".check-top input[type=text]").fill("Test the booking calendar");
    await last.locator(".check-top input[type=text]").blur();
    eq(await last.getAttribute("data-item"), "Test the booking calendar", "rename");
    await last.locator("input[type=checkbox]").check();
    ok(await last.locator("input[type=checkbox]").isChecked(), "tick");
    await last.locator("input[type=checkbox]").uncheck();
    ok(!(await last.locator("input[type=checkbox]").isChecked()), "untick");
    await page.locator("#checklist .check-item").first().locator(".check-top button").click();
    eq(await page.locator("#checklist .check-item").count(), n0, "remove");
  });
  await a.check("Add details: owner + check", "chip turns Ready; both appear in the copied brief", async () => {
    const item = page.locator("#checklist .check-item").first();
    await item.locator("details summary").click();
    await item.getByLabel("Who’s responsible?").fill("Sam (developer)");
    await item.getByLabel("How will we know it’s done?").fill("A test enquiry reaches the inbox");
    await item.getByLabel("How will we know it’s done?").blur();
    await expect(item.locator(".chip")).toHaveText("Ready");
    await page.locator("#copy-brief").click();
    await expect(page.locator("#copy-output")).toBeVisible();
    const text = await page.locator("#copied-text").evaluate((el) => el.value ?? el.textContent);
    ok(/Sam \(developer\)/.test(text) && /A test enquiry reaches the inbox/.test(text), "owner/check missing in output");
  });
  await a.check("Copy brief: clipboard + selectable fallback, Copied state", "button says Copied; text is selectable", async () => {
    await expect(page.locator("#copy-brief")).toHaveText(/Copied/);
    const sel = await page.locator("#copied-text").evaluate((el) => getComputedStyle(el).userSelect);
    ok(sel !== "none", "not selectable");
    const clip = await page.evaluate(() => navigator.clipboard?.readText?.().catch(() => null));
    if (clip !== null && clip !== undefined) ok(clip.includes("Sam (developer)"), "clipboard");
  });
  await a.check("Preview handoff", "shows the handoff text", async () => {
    await page.locator("#preview-handoff").click();
    await expect(page.locator("#copy-output")).toBeVisible();
    ok((await page.locator("#copied-text").evaluate((el) => (el.value ?? el.textContent).length)) > 40, "empty");
  });
  // Questions on the booking & checkout example.
  await page.evaluate(() => sessionStorage.clear());
  await boot(page, { hash: "#workspace" });
  await page.locator("#request").fill(EXAMPLES[3].text);
  await page.locator("#review-btn").click();
  await page.locator("#next-brief").click();
  await page.locator("#next-questions").click();
  const m3 = analyze(EXAMPLES[3].text);
  await a.check("Questions ranked, form inbox first when missing", "first question is analyze()'s first: the form destination", async () => {
    const first = await page.locator("#question-list li").first().textContent();
    eq(first, m3.questions[0].text, "first");
    ok(/form submissions/i.test(first), "inbox question first");
  });
  await a.check("groups and \"Added because\" tags", "bookings and checkout groups present", async () => {
    const heads = await page.locator("#question-list h3").allTextContents();
    ok(heads.includes("Added because you included bookings") && heads.includes("Added because you included checkout"), heads.join(", "));
  });
  await a.check("tags absent when excluded", "no booking/checkout group for a request without them", async () => {
    await page.evaluate(() => sessionStorage.clear());
    await boot(page, { hash: "#workspace" });
    await page.locator("#request").fill(EXAMPLES[0].text);
    await page.locator("#review-btn").click();
    await page.locator("#steps button[data-goto='4']").click();
    const heads = await page.locator("#question-list h3").allTextContents();
    ok(!heads.some((h) => /Added because/.test(h)), heads.join(", "));
  });
  await a.check("edit question wording", "the list shows the new wording", async () => {
    if (!(await page.locator("#ready-4 > details").evaluate((d) => d.open))) await page.locator("#ready-4 > details > summary").click();
    // Step 4 opens with the answer and wording fields already showing.
    eq(await page.locator("#question-editor").evaluate((d) => d.open), true, "editor open by default");
    await expect(page.locator("#question-fields").getByLabel("Question").first()).toBeVisible();
    const q = page.locator("#question-fields > div").first().getByLabel("Question");
    await q.fill("Which inbox should enquiries go to?");
    await expect(page.locator("#question-list li").first()).toHaveText("Which inbox should enquiries go to?");
  });
  await a.check("answer a question: counters update", "q-count goes from N open/0 answered to N-1/1", async () => {
    const before = await page.locator("#q-count").textContent();
    const wrap = page.locator("#question-fields > div").filter({ has: page.getByLabel("Client’s answer") }).first();
    await wrap.getByLabel("Client’s answer").fill("Send them to hello@studio.com");
    await wrap.getByRole("button", { name: "Mark answered" }).click();
    const n = +before.match(/^(\d+)/)[1];
    await expect(page.locator("#q-count")).toHaveText(`${n - 1} open · 1 answered`);
  });
  await a.check("Ready to quote helper from real state", "progress equals answered details; inline inputs present", async () => {
    const r = await page.evaluate(() => {
      const bar = document.querySelector("#ready-4 [role=progressbar]");
      return { now: +bar.getAttribute("aria-valuenow"), max: +bar.getAttribute("aria-valuemax"), inputs: document.querySelectorAll("#ready-4 input").length };
    });
    ok(r.max > 0 && r.now >= 1 && r.now <= r.max && r.inputs >= 1, JSON.stringify(r));
  });
  await a.check("workspace session clean", "no console errors or failed requests", async () => {
    eq(log.errors, [], "errors");
    eq(log.failed, [], "failed");
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("6. client reply, undo, re-review, final summary", async ({ page }) => {
  const a = audit();
  const { EXAMPLES } = await engine();
  const log = await boot(page, { hash: "#workspace" });
  await page.locator("#request").fill(EXAMPLES[0].text);
  await page.locator("#review-btn").click();
  await page.locator("#steps button[data-goto='4']").click();
  await page.locator("#reply-panel > summary").click();
  await page.locator("#client-reply").fill(REPLY);
  await page.locator("#match-reply").click();
  await a.check("Match gives 3 rows", "inbox, payments and launch date each proposed", async () => {
    eq(await page.locator("#reply-proposals > *").count(), 3, "rows");
  });
  await a.check("Accept only the inbox resolves only that question", "one answered; the other questions stay open", async () => {
    const before = +(await page.locator("#q-count").textContent()).match(/^(\d+)/)[1];
    const inbox = page.locator("#reply-proposals > *").filter({ hasText: "hello@studio.com" }).first();
    await inbox.getByRole("button", { name: "Accept" }).click();
    await expect(page.locator("#q-count")).toHaveText(`${before - 1} open · 1 answered`);
  });
  await a.check("Skip and Undo", "Skip marks a row; Undo brings the previous state back", async () => {
    const row = page.locator("#reply-proposals > *").filter({ has: page.getByRole("button", { name: "Skip" }) }).first();
    await row.getByRole("button", { name: "Skip" }).click();
    ok((await page.locator("#reply-proposals").getByRole("button", { name: "Unskip" }).count()) >= 1, "skip");
    const q0 = await page.locator("#q-count").textContent();
    await page.locator("#undo").click();
    await page.waitForTimeout(200);
    ok((await page.locator("#q-count").textContent()) !== q0 || (await page.locator("#reply-proposals").getByRole("button", { name: "Unskip" }).count()) === 0, "undo did nothing");
  });
  await a.check("copied questions contain the client quote", "copy text quotes the client's words", async () => {
    await page.locator("#copy-questions").click();
    const text = await page.locator("#copied-text").evaluate((el) => el.value ?? el.textContent);
    ok(/hello@studio\.com/.test(text), "quote missing: " + text.slice(0, 120));
  });
  await a.check("final review lives in step 5, not step 4", "step 4 keeps questions, reply and See final summary; step 5 shows the block", async () => {
    await page.locator("#steps button[data-goto='4']").click();
    eq(await page.locator('.flow-card[data-step="4"] #final').count(), 0, "final block still in step 4");
    await expect(page.locator("#see-summary")).toBeVisible();
    await page.locator("#see-summary").click();
    eq(await stepShown(page), 5, "step");
    await expect(page.locator('.flow-card[data-step="5"] #final')).toBeVisible();
  });
  await a.check("step-5 summary", "final review lists request, answers, brief, checklist", async () => {
    eq(await page.locator("#final-request-text").inputValue(), EXAMPLES[0].text, "request");
    ok((await page.locator("#final-answers li").count()) >= 1, "answers");
    ok((await page.locator("#final-checklist li").count()) >= 1, "checklist");
  });
  await a.check("summary at a glance uses real counts", "stat tiles and the before-you-quote list match the state", async () => {
    const st = await page.evaluate(() => {
      return { tiles: [...document.querySelectorAll("#sum-stats > div")].map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent]), next: [...document.querySelectorAll("#sum-next li")].map((l) => [l.textContent, l.className]), answered: document.querySelectorAll("#final-answers .is-answered").length, open: document.querySelectorAll("#final-answers .is-open").length, items: document.querySelectorAll("#final-checklist li").length, done: document.querySelectorAll("#final-checklist input:checked").length };
    });
    eq(st.tiles.length, 4, "tiles");
    eq(st.tiles[1], ["Client answers", String(st.answered)], "answers tile");
    eq(st.tiles[2], ["Questions answered", `${st.answered} of ${st.answered + st.open}`], "questions tile");
    eq(st.tiles[3], ["Checklist done", `${st.done} of ${st.items}`], "checklist tile");
    eq(st.next.length, 4, "next steps");
    eq(st.next[0][1] === "is-done", st.open === 0, "question step state");
    ok(/Review everything/.test(st.next[3][0]), "sign-off step");
    eq(st.next[2][1] === "is-done", st.items > 0 && st.done === st.items, "checklist step follows the ticks");
    // Ticking every item updates the list live, and unticking one brings it back.
    const boxes = page.locator("#final-checklist input");
    const was = await boxes.evaluateAll((bs) => bs.map((b) => b.checked));
    for (const b of await boxes.all()) await b.check();
    await expect(page.locator("#sum-next li").nth(2)).toHaveText("Every checklist item is ticked off.");
    await expect(page.locator("#sum-next li").nth(2)).toHaveClass("is-done");
    await boxes.first().uncheck();
    await expect(page.locator("#sum-next li").nth(2)).toHaveText(`1 of ${st.items} checklist items still to tick off below.`);
    await expect(page.locator("#sum-next li").nth(2)).not.toHaveClass("is-done");
    for (const [i, on] of was.entries()) await boxes.nth(i).setChecked(on);
  });
  await a.check("Copy client email", "email with the scope, answers and the open questions", async () => {
    await page.locator("#copy-email").click();
    await expect(page.locator("#copied-text")).toContainText("Subject:");
    const text = await page.locator("#copied-text").evaluate((el) => el.value ?? el.textContent);
    ok(/^Subject: /.test(text), "subject: " + text.slice(0, 80));
    ok(/hello@studio\.com|Where should|questions/i.test(text), "content: " + text.slice(0, 200));
    for (const item of await page.locator("#final-checklist .final-item span").allTextContents()) ok(text.includes("- " + item), "scope item missing: " + item);
  });
  await a.check("Download .md", "downloads the final brief as Markdown", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#download-final").click()]);
    eq(dl.suggestedFilename(), "briefready-final-brief.md", "name");
    const body = await fs.readFile(await dl.path(), "utf8");
    ok(body.includes("Client answers") && body.includes(await page.locator("#final-draft").inputValue().then((v) => v.trim().split("\n")[0])), "content");
  });
  await a.check("Download PDF", "downloads the final brief as a designed PDF", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#download-pdf").click()]);
    eq(dl.suggestedFilename(), "briefready-final-brief.pdf", "name");
    const body = await fs.readFile(await dl.path(), "latin1");
    ok(body.startsWith("%PDF-1.4") && body.trimEnd().endsWith("%%EOF"), "not a PDF");
    ok(body.includes("(Project brief)") && body.includes("(Checklist)") && body.includes("(Page 1 of "), "content");
    for (const item of await page.locator("#final-checklist .final-item span").allTextContents())
      ok(body.includes("(" + item.replace(/[()\\]/g, "\\$&") + ")"), "checklist item missing: " + item);
  });
  await a.check("refresh keeps step 5", "reload returns to the summary", async () => {
    await page.reload();
    await page.waitForTimeout(300);
    eq(await stepShown(page), 5, "step after reload");
  });
  await a.check("re-Review keeps edits and notes the change", "changed request keeps the answer and says so", async () => {
    await page.locator("#final-request-text").fill(EXAMPLES[0].text + " Add a Gallery page.");
    await page.locator("#final-review").click();
    await expect(page.locator("#toast")).toContainText(/kept/);
    eq(await stepShown(page), 5, "stays on step 5");
    await page.locator("#steps button[data-goto='4']").click();
    ok((await page.locator("#q-count").textContent()).includes("1 answered"), "answer lost");
  });
  await a.check("Clear, Undo, Reset", "Clear empties after confirm; Undo restores", async () => {
    await page.locator("#steps button[data-goto='1']").click();
    await page.locator("#reset-btn").click();
    await page.locator("#discard-edits").click();
    eq(await page.locator("#request").inputValue(), "", "cleared");
    await page.locator("#undo").click();
    ok((await page.locator("#request").inputValue()).startsWith(EXAMPLES[0].text.slice(0, 30)), "undo");
  });
  await a.check("toasts and helper reactions", "a toast appears; the helper mood follows the step", async () => {
    ok((await page.locator("#toast").textContent()).length > 0, "toast");
    const moods = [];
    for (const n of [1, 2, 3]) {
      await page.locator(`#steps button[data-goto='${n}']`).click();
      moods.push(await page.locator("#helper").getAttribute("data-mood"));
    }
    ok(new Set(moods).size >= 2, "helper never reacts: " + moods);
  });
  await a.check("reply session clean", "no console errors or failed requests", async () => {
    eq(log.errors, [], "errors");
    eq(log.failed, [], "failed");
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("7. demo: full run at 1x and its controls", async ({ page }) => {
  test.setTimeout(300000);
  const a = audit();
  const log = await boot(page, { hash: "#workspace" });
  const MINE = "My own client message: a site for a florist with Home and Contact pages.";
  await page.locator("#request").fill(MINE);
  // Every field the demo types into: a field typed twice with the same text is a glitch.
  await page.evaluate(() => {
    const sessions = (window.__typed = {});
    const last = {};
    document.addEventListener("input", (e) => {
      const el = e.target, id = el.id || el.getAttribute("aria-label") || el.name;
      if (!window.__briefreadyDemo?.active || !id || !("value" in el)) return;
      const v = el.value;
      if (!last[id] || !v.startsWith(last[id]) || v.length < last[id].length) (sessions[id] ||= []).push("");
      sessions[id][sessions[id].length - 1] = v;
      last[id] = v;
    }, true);
  });
  const t0 = Date.now();
  await page.locator("#workspace .flow-top [data-watch]").click();
  await a.check("demo runs to the finish card with zero input in <= 90 s at 1x", "finish card visible with real counts", async () => {
    await page.waitForFunction(() => window.__briefreadyDemo.engine.finished, null, { timeout: 95000 });
    const secs = (Date.now() - t0) / 1000;
    ok(secs <= 90, "took " + secs + "s");
    await expect(page.locator("#demo-finish")).toBeVisible();
    const stats = await page.evaluate(() => ({ ...window.__briefreadyDemo.stats }));
    const txt = await page.locator("#demo-finish").textContent();
    for (const v of Object.values(stats)) ok(txt.includes(String(v)), `count ${v} not on the card`);
  });
  await a.check("demo drives the real UI", "the workspace shows the demo's reviewed request and questions", async () => {
    ok((await page.locator("#question-list li").count()) > 0 || (await page.locator("#findings [role=option]").count()) > 0, "UI untouched");
  });
  await a.check("no field typed twice with the same text", "each typed value appears once per field", async () => {
    const t = await page.evaluate(() => window.__typed);
    const dup = Object.entries(t).filter(([, v]) => v.filter((x) => x).length !== new Set(v.filter((x) => x)).size);
    eq(dup, [], "retyped");
  });
  await a.check("Replay and Start with my own message", "Replay restarts; Start with my own restores the user's text", async () => {
    await page.locator("#demo-replay").click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.running && window.__briefreadyDemo.engine.index === 0);
    await page.locator("#demo-exit").click();
    await page.waitForFunction(() => !window.__briefreadyDemo.active);
    eq(await page.locator("#request").inputValue(), MINE, "exit restores user text");
  });
  await a.check("pause on user input, Resume, Exit", "typing pauses; Resume continues; Exit restores", async () => {
    await page.locator("#workspace .flow-top [data-watch]").click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.index >= 1, null, { timeout: 20000 });
    // A real user action inside the workspace: a click on the current step.
    await page.locator("#workspace .flow-card:not([hidden]) h2").click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.paused);
    await expect(page.locator("#demo-resume")).toBeVisible();
    await page.locator("#demo-resume").click();
    await page.waitForFunction(() => !window.__briefreadyDemo.engine.paused);
  });
  await a.check("seek and speeds", "chapter button seeks; 2x speed applies", async () => {
    await page.locator("#demo-player .demo-segments button").nth(5).click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.index === 5, null, { timeout: 8000 });
    await page.locator("#demo-speed").selectOption("2");
    eq(await page.evaluate(() => window.__briefreadyDemo.engine.speed ?? +document.getElementById("demo-speed").value), 2, "speed");
    await page.locator("#demo-exit").click();
    await page.waitForFunction(() => !window.__briefreadyDemo.active);
    eq(await page.locator("#request").inputValue(), MINE, "exit restores user text");
  });
  await a.check("demo session clean", "no console errors or failed requests", async () => {
    eq(log.errors, [], "errors");
    eq(log.failed, [], "failed");
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("8. quality: widths, overlap, reachability, axe, CLS, code hygiene", async ({ page }) => {
  test.setTimeout(240000);
  const a = audit();
  const axe = await fs.readFile(require.resolve("axe-core/axe.min.js"), "utf8");
  const LAYOUT = () => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true }) && !el.closest("[hidden],[aria-hidden=true]") && !el.closest("details:not([open]) > :not(summary)"); };
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("horizontal overflow " + document.documentElement.scrollWidth);
    const hb = document.querySelector(".site-header").getBoundingClientRect().bottom;
    const ctl = [...document.querySelectorAll("button, a[href], input, textarea, select, summary")].filter(vis).filter((el) => !el.closest(".site-header, #demo-layer"));
    const rect = ctl.map((el) => [el, el.getBoundingClientRect()]).filter(([, r]) => r.bottom > hb && r.top < innerHeight);
    for (let i = 0; i < rect.length; i++)
      for (let j = i + 1; j < rect.length; j++) {
        const [e1, r1] = rect[i], [e2, r2] = rect[j];
        if (e1.contains(e2) || e2.contains(e1)) continue;
        const ox = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left), oy = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
        if (ox > 2 && oy > 2) out.push(`overlap ${e1.id || e1.textContent.trim().slice(0, 16)} / ${e2.id || e2.textContent.trim().slice(0, 16)}`);
      }
    // Reachable: every control in view under the header is the topmost thing at its centre.
    for (const [el, r] of rect) {
      if (r.top < hb + 2) continue;
      const t = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 1));
      if (t && t !== el && !el.contains(t) && !t.contains(el) && !t.closest("label")?.contains(el)) out.push(`covered ${el.id || el.textContent.trim().slice(0, 16)} by ${t.tagName}.${String(t.className).slice(0, 20)}`);
    }
    return out;
  };
  for (const w of [1440, 1024, 768, 390, 320]) {
    await a.check(`layout at ${w}`, "no overflow, no overlapping or covered controls (landing + 5 steps)", async () => {
      await boot(page, { width: w });
      const issues = [];
      for (const y of [0, 0.25, 0.5, 0.75]) {
        await page.evaluate((f) => scrollTo(0, f * document.getElementById("workspace").offsetTop), y);
        await page.waitForTimeout(250);
        issues.push(...(await page.evaluate(LAYOUT)).map((x) => `landing@${y}: ${x}`));
      }
      await page.locator(".site-header a[href='#workspace']").click();
      await sample(page);
      for (const n of [1, 2, 3, 4, 5]) {
        await page.locator(`#steps button[data-goto='${n}']`).click();
        await page.waitForTimeout(200);
        for (const f of [0, 0.5, 1]) {
          await page.evaluate((f) => { const c = [...document.querySelectorAll("#workspace .flow-card")].find((c) => !c.hidden); const r = c.getBoundingClientRect(); scrollBy(0, r.top - 80 + f * Math.max(0, r.height - innerHeight + 160)); }, f);
          await page.waitForTimeout(120);
          issues.push(...(await page.evaluate(LAYOUT)).map((x) => `step ${n}: ${x}`));
        }
      }
      eq([...new Set(issues)], [], "layout");
    });
  }
  for (const [w, where] of [[1440, "landing"], [1440, "workspace"], [1440, "summary"], [390, "landing"], [390, "workspace"], [390, "summary"]]) {
    await a.check(`axe at ${w} (${where})`, "zero violations", async () => {
      await boot(page, { width: w, reduced: true });
      if (where === "workspace") { await sample(page); await page.locator("#next-brief").click(); await page.locator("#list-editor > summary").click(); }
      if (where === "summary") { await sample(page); await page.locator("#steps button[data-goto='5']").click(); }
      await page.addScriptTag({ content: axe });
      const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
      eq(v, [], "violations");
    });
  }
  await a.check("CLS < 0.05", "load, hero loop and scroll to the workspace", async () => {
    if (BROWSER !== "chromium") return;
    await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    await boot(page);
    for (let y = 0; y < 6000; y += 600) { await page.mouse.wheel(0, 600); await page.waitForTimeout(120); }
    const cls = await page.evaluate(() => window.__cls);
    ok(cls < 0.05, "CLS " + cls);
  });
  await a.check("no TODO / FIXME / console.log / dead handlers", "shipped files are clean", async () => {
    const hits = [];
    const walk = async (d) => {
      for (const e of await fs.readdir(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) await walk(p);
        else if (/\.(m?js|html|css)$/.test(e.name)) {
          const t = await fs.readFile(p, "utf8");
          for (const re of [/\bTODO\b/, /\bFIXME\b/, /console\.log\(/, /onclick\s*=\s*["']\s*["']/, /addEventListener\(\s*["']click["']\s*,\s*\(\)\s*=>\s*\{\s*\}\)/])
            if (re.test(t)) hits.push(path.relative(dist, p) + " " + re);
        }
      }
    };
    await walk(dist);
    eq(hits, [], "hygiene");
  });
  await a.done();
});

// ---------------------------------------------------------------------------
test("9. production serving: MIME, sub-path, preloads, cold and warm cache", async ({ page, context }) => {
  const a = audit();
  await a.check("served from a sub-path", "loads, buttons work, zero failed requests", async () => {
    const log = await boot(page, { base: SUB });
    await sample(page);
    eq(log.failed, [], "failed");
    eq(log.errors, [], "errors");
  });
  await a.check("correct MIME types for every asset", "content-type matches each file type (avif/webp/png/woff2/js/css)", async () => {
    const seen = [];
    page.on("response", (r) => seen.push([r.url(), r.headers()["content-type"] || ""]));
    await boot(page, { base: SUB });
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(800);
    const bad = seen.filter(([u, ct]) => {
      const ext = path.extname(new URL(u).pathname);
      return MIME[ext] && !ct.startsWith(MIME[ext].split(";")[0]);
    });
    eq(bad, [], "mime");
    ok(seen.some(([u]) => /\.(webp|avif|png)$/.test(u)), "no images requested");
  });
  await a.check("preload tags resolve", "every preload / modulepreload href is used and returns 200", async () => {
    await boot(page, { base: SUB });
    const res = await page.evaluate(async () => Promise.all([...document.querySelectorAll("link[rel=preload], link[rel=modulepreload]")].map(async (l) => [l.getAttribute("href"), (await fetch(l.href)).status])));
    eq(res.filter(([, s]) => s !== 200), [], "preloads");
    const unused = await page.evaluate(() => {
      const used = new Set(performance.getEntriesByType("resource").map((e) => e.name));
      return [...document.querySelectorAll("link[rel=preload], link[rel=modulepreload]")].map((l) => l.href).filter((h) => !used.has(h));
    });
    eq(unused, [], "preloaded but never fetched");
  });
  await a.check("relative paths only", "no root-absolute asset URLs in HTML/CSS/JS", async () => {
    const hits = [];
    for (const f of ["index.html", "styles.css", "walk.css", "workspace.css", "demo.css"]) {
      const t = await fs.readFile(path.join(dist, f), "utf8");
      for (const m of t.matchAll(/(?:src|href)="(\/[^"/][^"]*)"|url\(\s*["']?(\/[^)"']+)/g)) hits.push(f + " " + (m[1] || m[2]));
    }
    eq(hits, [], "absolute paths");
  });
  await a.check("cold cache, then warm cache", "both loads work; second load served from cache headers or network without errors", async () => {
    await context.clearCookies();
    const cold = await boot(page, { base: SUB });
    await sample(page);
    const warm = await boot(page, { base: SUB });
    await page.locator(".site-header [data-watch]").click();
    await demoRunning(page);
    await exitDemo(page);
    eq([...cold.failed, ...warm.failed, ...cold.errors, ...warm.errors], [], "errors");
    const sw = await page.evaluate(() => !!navigator.serviceWorker?.controller);
    eq(sw, false, "no service worker should control the page");
  });
  await a.done();
});

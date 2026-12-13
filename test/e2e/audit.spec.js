// Audit: every control, the main flows, header links, the demo overlay and
// layout alignment at six widths. Run:
//   npx playwright test test/e2e/audit.spec.js --reporter=line --workers=1
// Uses the test runner bundled in the `playwright` package (no extra deps).
// `node --test` also loads files under test/; there this file only registers no-ops.
const noop = () => {};
const { test, expect } = process.env.NODE_TEST_CONTEXT
  ? { test: Object.assign(noop, { describe: { configure: noop }, beforeAll: noop, afterAll: noop }), expect: noop }
  : await import("playwright/test");
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dist = path.join(root, "dist");
const out = path.join(root, "test-results");
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const REPLY = "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
const WIDTHS = [1920, 1440, 1024, 768, 390, 320];
let server, url;
const rows = [];

test.beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    const file = path.resolve(dist, "." + (p === "/" ? "/index.html" : p));
    try {
      if (!file.startsWith(dist + path.sep)) throw Error();
      const bytes = await fs.readFile(file);
      res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${server.address().port}/`;
});
test.afterAll(async () => {
  server?.close();
  if (!rows.length) return;
  await fs.mkdir(out, { recursive: true });
  const table = ["| Control | Expected effect | Result |", "|---|---|---|", ...rows.map((r) => `| ${r.control} | ${r.expected} | ${r.ok ? "pass" : "FAIL " + (r.why || "")} |`)];
  await fs.writeFile(path.join(out, "audit-controls.md"), table.join("\n") + `\n\nTotal ${rows.length} · pass ${rows.filter((r) => r.ok).length}\n`);
});

// Opens the app with console/page errors collected.
async function boot(page, { width = 1440, hash = "#workspace", reduced = false } = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
  // Always a fresh document: a hash-only change would keep the old page (and a demo) alive.
  if (page.url().startsWith(url)) await page.evaluate(() => sessionStorage.clear());
  await page.goto("about:blank");
  await page.goto(url + hash);
  await page.evaluate(async () => {
    const { api } = await import("/app.mjs");
    window.__api = api;
    sessionStorage.clear();
    api.blank();
  });
  return errors;
}

// In-page helpers: a stable path for any element, and a signature of
// everything a control could visibly change.
const HELPERS = () => {
  if (window.__h) return;
  const pathOf = (el) => {
    if (!el || el === document.body) return "body";
    if (el.id) return "#" + CSS.escape(el.id);
    const parent = el.parentElement,
      i = [...parent.children].filter((c) => c.tagName === el.tagName).indexOf(el) + 1;
    return pathOf(parent) + ">" + el.tagName.toLowerCase() + ":nth-of-type(" + i + ")";
  };
  let h = 0;
  const hash = (s) => {
    h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
  };
  const sig = (clicked) => {
    const e = window.__briefreadyDemo?.engine;
    return JSON.stringify({
      s: window.__api.state(),
      hash: location.hash,
      y: Math.round(scrollY / 8),
      focus: document.activeElement === clicked ? "" : pathOf(document.activeElement),
      dialogs: [...document.querySelectorAll("dialog[open]")].map((d) => d.id),
      details: [...document.querySelectorAll("details")].map((d) => d.open),
      text: hash(document.body.innerText),
      attrs: [...document.querySelectorAll("[aria-pressed],[aria-selected],[aria-current],[aria-expanded]")].map(
        (x) => [x.getAttribute("aria-pressed"), x.getAttribute("aria-selected"), x.getAttribute("aria-current"), x.getAttribute("aria-expanded")].join(),
      ),
      demo: e ? [e.index, e.paused, e.speed, e.running] : null,
      player: !!document.querySelector("#demo-player"),
      disabled: [...document.querySelectorAll("button, select, input")].map((x) => x.disabled),
      hidden: [...document.querySelectorAll("#workspace [id]")].map((x) => x.hidden),
      scroll: [...document.querySelectorAll("textarea, pre, #findings, #source-text")].map((x) => Math.round(x.scrollLeft + x.scrollTop)),
    });
  };
  const visible = (el) => {
    if (!el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !el.closest("#demo-layer") && !el.closest("[inert]");
  };
  const controls = (scope = document) =>
    [...scope.querySelectorAll("button, a[href], [role=tab], [role=button], input, textarea, select, summary")]
      .filter(visible)
      .map((el) => ({
        path: pathOf(el),
        tag: el.tagName.toLowerCase(),
        type: el.type || "",
        name: (el.getAttribute("aria-label") || el.textContent || el.placeholder || el.id || "").trim().replace(/\s+/g, " ").slice(0, 48),
        disabled: !!el.disabled,
        reason: el.title || "",
        readonly: !!el.readOnly,
        href: el.getAttribute("href") || "",
      }));
  window.__h = { pathOf, sig, controls, visible };
};

const expectedFor = (c) =>
  c.disabled
    ? "disabled, with a reason"
    : c.tag === "a"
      ? `goes to ${c.href}`
      : c.tag === "summary"
        ? "opens or closes its section"
        : c.tag === "select"
          ? "choice is applied"
          : c.type === "checkbox"
            ? "item ticked"
            : ["input", "textarea"].includes(c.tag)
              ? c.readonly
                ? "text ready to select"
                : "typed text is saved"
              : /watch demo/i.test(c.name)
                ? "demo starts"
                : "visible change";

// Runs every visible control in a scenario, restoring the scenario before each.
async function auditScenario(page, label, setup, scope = "body") {
  await page.evaluate(HELPERS);
  await page.evaluate(setup);
  await page.waitForTimeout(150);
  const list = await page.evaluate((sc) => window.__h.controls(document.querySelector(sc)), scope);
  const failures = [];
  for (const c of list) {
    await page.evaluate(setup);
    await page.waitForTimeout(60);
    const el = page.locator(c.path).first();
    const row = { control: `${label}: ${c.name || c.path} (${c.tag})`, expected: expectedFor(c), ok: true };
    try {
      if (c.disabled) {
        row.ok = !!c.reason;
        row.why = "disabled without a reason";
      } else if (c.readonly) {
        row.ok = (await el.inputValue()).length > 0;
      } else {
        await page.evaluate(() => (window.__before = null));
        await el.evaluate((node) => (window.__before = window.__h.sig(node)));
        if (c.tag === "select") {
          const n = await el.locator("option").count();
          const cur = await el.evaluate((s) => s.selectedIndex);
          await el.selectOption({ index: cur === n - 1 ? 0 : n - 1 });
        } else if (c.type === "checkbox") await el.click();
        else if (["input", "textarea"].includes(c.tag)) await el.fill("Audit text " + c.tag);
        else await el.click({ timeout: 3000 });
        await page.waitForTimeout(c.tag === "a" ? 1100 : 450);
        const changed = await page.evaluate((p) => window.__h.sig(document.querySelector(p)) !== window.__before, c.path);
        row.ok = changed;
        if (!changed) row.why = "no effect";
      }
    } catch (e) {
      row.ok = false;
      row.why = String(e.message).split("\n")[0].slice(0, 80);
    }
    // Leave nothing behind for the next control.
    await page.evaluate(() => {
      const exit = [...document.querySelectorAll("#demo-player button")].find((b) => /exit/i.test(b.textContent));
      exit?.click();
      for (const d of document.querySelectorAll("dialog[open]")) d.close();
    });
    rows.push(row);
    if (!row.ok) failures.push(row.control + " — " + row.why);
  }
  return { count: list.length, failures };
}

const S = {
  step1: () => {
    window.__api.blank();
    // A first visit: the invite shows until it is watched or declined.
    localStorage.removeItem("briefready:demo-invite");
    document.querySelector("#demo-invite").hidden = false;
    scrollTo(0, document.querySelector("#workspace").offsetTop);
  },
  step1Example: () => {
    window.__api.blank();
    window.__api.mutate((x) => ((x.input = window.__api.EXAMPLES[0].text), (x.shown.examples = true)));
    scrollTo(0, document.querySelector("#workspace").offsetTop);
  },
  step2: () => {
    window.__api.load(window.__api.EXAMPLES[1].text, 2);
    window.__api.mutate((x) => ((x.shown["summary-filter"] = true), (x.source = { key: "delivery", n: 0 })));
    scrollTo(0, document.querySelector("#workspace").offsetTop);
  },
  step3: () => {
    window.__api.load(window.__api.EXAMPLES[0].text, 3);
    window.__api.mutate((x) => ((x.shown["list-editor"] = true), (x.details = [0])));
    scrollTo(0, document.querySelector("#workspace").offsetTop);
  },
  step4: () => {
    window.__api.load("Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.", 4);
    window.__api.mutate((x) => {
      x.shown["question-editor"] = true;
      x.shown["ready-4"] = true;
      x.shown["reply-panel"] = true;
      x.reply = "Send enquiries to hello@studio.com. We'll take card payments. Launch date, will confirm later.";
      x.matched = true;
    });
    document.querySelector("#manual-link").open = true;
    scrollTo(0, document.querySelector("#workspace").offsetTop);
  },
  landing: () => {
    window.__api.blank();
    scrollTo(0, 0);
  },
};

test("1. every control has a real effect", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await boot(page);
  const all = [];
  all.push(await auditScenario(page, "Step 1", S.step1, "#workspace"));
  all.push(await auditScenario(page, "Step 1 + example", S.step1Example, "#flow-main"));
  all.push(await auditScenario(page, "Step 2", S.step2, "#flow-main"));
  all.push(await auditScenario(page, "Step 3", S.step3, "#flow-main"));
  all.push(await auditScenario(page, "Step 4", S.step4, "#flow-main"));
  all.push(await auditScenario(page, "Header", S.landing, ".site-header"));
  all.push(await auditScenario(page, "Footer", S.landing, ".site-footer"));
  all.push(await auditScenario(page, "Help dialog", () => document.querySelector("#help-dialog").open || document.querySelector("#help-btn").click(), "#help-dialog"));
  all.push(
    await auditScenario(
      page,
      "Replace dialog",
      () => {
        if (document.querySelector("#confirm-dialog").open) return;
        window.__api.load(window.__api.EXAMPLES[0].text, 1);
        window.__api.mutate((x) => (x.dirty = true));
        document.querySelector("#review-btn").click();
      },
      "#confirm-dialog",
    ),
  );
  all.push(
    await auditScenario(
      page,
      "Copy dialog",
      () => {
        if (document.querySelector("#clipboard-dialog").open) return;
        navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
        document.execCommand = () => false;
        window.__api.load(window.__api.EXAMPLES[0].text, 3);
        document.querySelector("#copy-brief").click();
      },
      "#clipboard-dialog",
    ),
  );
  const failures = all.flatMap((a) => a.failures);
  console.log(`controls: ${all.reduce((n, a) => n + a.count, 0)} audited, ${failures.length} failed`);
  expect(failures).toEqual([]);
  expect(errors).toEqual([]);
});

test("1b. landing page controls", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await boot(page, { hash: "" });
  await page.waitForTimeout(800);
  const r1 = await auditScenario(page, "Landing hero", () => scrollTo(0, 0), ".walk-hero");
  const r2 = await auditScenario(
    page,
    "Landing door",
    () => scrollTo(0, document.querySelector("#walk").offsetTop + document.querySelector("#walk").offsetHeight - innerHeight * 0.9),
    ".walk-door",
  );
  expect(r1.count).toBeGreaterThanOrEqual(2);
  expect(r2.count).toBeGreaterThanOrEqual(1);
  expect([...r1.failures, ...r2.failures]).toEqual([]);
  expect(errors).toEqual([]);
});

test("1c. demo player controls", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  await page.locator(".flow-top [data-watch]").click();
  await page.waitForFunction(() => window.__briefreadyDemo?.engine.running);
  const E = (fn) => page.evaluate(fn);
  const at = async (n) => {
    await page.evaluate((i) => void window.__briefreadyDemo.engine.seek(i), n);
    await page.waitForFunction((i) => window.__briefreadyDemo.engine.index === i, n);
  };
  const check = async (name, expected, fn) => {
    let ok = true, why = "";
    try {
      await fn();
    } catch (e) {
      ok = false;
      why = e.message.split("\n")[0].slice(0, 80);
    }
    rows.push({ control: "Demo: " + name, expected, ok, why });
    return ok;
  };
  const results = [];
  await at(3);
  results.push(await check("Next chapter", "goes to chapter 5", async () => {
    await page.locator("#demo-player button[aria-label^='Next']").click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.index === 4);
  }));
  results.push(await check("Previous chapter", "goes back one chapter", async () => {
    await page.locator("#demo-player button[aria-label^='Previous']").click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.index === 3);
  }));
  results.push(await check("Pause / play", "pauses then resumes", async () => {
    await page.locator("#demo-player .demo-controls button").nth(1).click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.paused);
    await page.locator("#demo-player .demo-controls button").nth(1).click();
    await page.waitForFunction(() => !window.__briefreadyDemo.engine.paused);
  }));
  results.push(await check("Speed", "plays at 2x", async () => {
    await page.locator("#demo-speed").selectOption("2");
    await page.waitForFunction(() => window.__briefreadyDemo.engine.speed === 2);
    await page.locator("#demo-speed").selectOption("1");
  }));
  results.push(await check("Chapter segment", "jumps to chapter 9", async () => {
    await page.locator("#demo-player .demo-segments button").nth(8).click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.index === 8);
  }));
  results.push(await check("Restart", "back to chapter 1", async () => {
    await page.locator("#demo-player button", { hasText: "Restart" }).click();
    await page.waitForFunction(() => window.__briefreadyDemo.engine.index === 0);
  }));
  results.push(await check("Exit demo", "closes and restores your text", async () => {
    await page.locator("#demo-exit").click();
    await expect(page.locator("#demo-player")).toHaveCount(0);
    expect(await E(() => window.__api.state().input)).toBe("");
  }));
  expect(rows.filter((r) => r.control.startsWith("Demo:") && !r.ok).map((r) => r.control + " — " + r.why)).toEqual([]);
  expect(errors).toEqual([]);
});

test("2. flows: next/back, stepper, refresh, sample, clear/undo/reset, focus", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  const st = () => page.evaluate(() => window.__api.state());
  // One click on the sample gives a review.
  await page.goto(url);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.locator(".walk-hero [data-example-start]").click();
  await page.waitForFunction(() => document.querySelector('.flow-card[data-step="2"]')?.checkVisibility());
  await page.evaluate(async () => (window.__api = (await import("/app.mjs")).api));
  expect((await st()).step).toBe(2);
  // Focus lands on the step heading after Next and Back.
  await page.locator("#next-brief").click();
  expect(await page.evaluate(() => document.activeElement.id)).toBe("brief-title");
  await page.locator("#draft").fill("My edited brief");
  await page.locator("#next-questions").click();
  expect(await page.evaluate(() => document.activeElement.id)).toBe("questions-title");
  await page.locator('.flow-card[data-step="4"] [data-back]').click();
  expect(await page.locator("#draft").inputValue()).toBe("My edited brief");
  await page.locator('.flow-card[data-step="3"] [data-back]').click();
  expect(await page.evaluate(() => document.activeElement.id)).toBe("review-title");
  // Stepper.
  await page.locator('#steps [data-goto="4"]').click();
  expect((await st()).step).toBe(4);
  await page.locator('#steps [data-goto="1"]').click();
  expect((await st()).step).toBe(1);
  await page.locator('#steps [data-goto="3"]').click();
  expect(await page.locator("#draft").inputValue()).toBe("My edited brief");
  // Refresh keeps the session.
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.reload();
  await page.evaluate(async () => (window.__api = (await import("/app.mjs")).api));
  expect((await st()).step).toBe(3);
  expect(await page.locator("#draft").inputValue()).toBe("My edited brief");
  // No duplicate handlers after re-renders: one click, one item.
  for (const n of [4, 3, 4, 3]) await page.locator(`#steps [data-goto="${n}"]`).click();
  await page.locator("#list-editor > summary").click();
  const before = (await st()).items.length;
  await page.locator("#add-item").click();
  expect((await st()).items.length).toBe(before + 1);
  expect(await page.evaluate(() => document.activeElement.matches("#checklist input[type=text]"))).toBe(true);
  await page.locator("#checklist .check-item:last-child .check-top button").click();
  expect((await st()).items.length).toBe(before);
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  // Going back to Review keeps every edit, and one tap returns to the furthest step.
  await page.locator('#steps [data-goto="1"]').click();
  await page.locator("#review-btn").click();
  await expect(page.locator("#confirm-dialog")).toBeHidden();
  await expect(page.locator('.flow-card[data-step="2"]')).toBeVisible();
  await page.locator("#resume").click();
  expect(await page.locator("#draft").inputValue()).toBe("My edited brief");
  // Clear + Undo.
  await page.locator('#steps [data-goto="1"]').click();
  await page.locator("#reset-btn").click();
  await page.locator("#discard-edits").click();
  expect((await st()).input).toBe("");
  await page.locator("#undo").click();
  expect((await st()).draft).toBe("My edited brief");
  // Reply: one Accept click, one answer; focus stays in the workspace.
  await page.locator('#steps [data-goto="4"]').click();
  await page.locator("#reply-panel > summary").click();
  await page.locator("#client-reply").fill("Send enquiries to hello@studio.com.");
  await page.locator("#match-reply").click();
  await page.locator('#reply-proposals [data-key="form-destination"] button', { hasText: "Accept" }).click();
  expect((await st()).answers.length).toBe(1);
  expect(await page.evaluate(() => document.querySelector("#workspace").contains(document.activeElement))).toBe(true);
  expect(errors).toEqual([]);
});

test("2b. header links land below the header", async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await boot(page, { hash: "" });
  for (const [sel, target] of [
    [".site-header .nav-how", "#stop-1"],
    [".site-header .nav-workspace", "#paste-title"],
    [".skip", "#paste-title"],
  ]) {
    await page.evaluate(() => scrollTo(0, 0));
    if (sel === ".skip") {
      await page.focus(sel);
      await page.keyboard.press("Enter");
    } else await page.locator(sel).click();
    await page.waitForTimeout(1300);
    const r = await page.evaluate((t) => {
      const el = document.querySelector(t),
        b = el.getBoundingClientRect(),
        header = document.querySelector(".site-header").getBoundingClientRect();
      const top = document.elementFromPoint(b.left + 4, b.top + b.height / 2);
      const fixedHeader = getComputedStyle(document.querySelector(".site-header")).position === "fixed";
      return { top: b.top, bottom: b.bottom, hb: fixedHeader ? header.bottom : 0, hit: el.contains(top) || top?.contains(el), h: innerHeight };
    }, target);
    expect(r.top, sel).toBeGreaterThanOrEqual(r.hb - 1);
    expect(r.bottom, sel).toBeLessThanOrEqual(r.h);
    expect(r.hit, sel).toBe(true);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator(".site-header [data-watch]").click();
  await page.waitForFunction(() => window.__briefreadyDemo?.engine.running);
  await page.evaluate(() => Promise.all(document.querySelector(".site-header").getAnimations({ subtree: true }).map((a) => a.finished)));
  const [ws, hb] = await page.evaluate(() => [document.querySelector("#workspace").getBoundingClientRect().top, document.querySelector(".site-header").getBoundingClientRect().bottom]);
  expect(ws - hb).toBeGreaterThanOrEqual(-1);
  expect(ws - hb).toBeLessThanOrEqual(10);
  expect(errors).toEqual([]);
});

// Layout checks for whatever is on screen now.
const LAYOUT = (label) => {
  const issues = [];
  const vis = (el) => el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().width > 0;
  const R = (el) => el.getBoundingClientRect();
  const name = (el) => (el.id ? "#" + el.id : el.tagName.toLowerCase() + "." + [...el.classList].join(".")) + "[" + (el.textContent || "").trim().slice(0, 20) + "]";
  const doc = document.scrollingElement;
  if (doc.scrollWidth > innerWidth + 1) issues.push(`horizontal overflow ${doc.scrollWidth} > ${innerWidth}`);
  // Header: items centred on one line.
  const header = document.querySelector(".site-header");
  if (header && vis(header) && R(header).bottom > 0) {
    const hc = R(header).top + R(header).height / 2;
    for (const el of header.querySelectorAll(".brand, .header-actions > *"))
      if (vis(el) && Math.abs(R(el).top + R(el).height / 2 - hc) > 2) issues.push(`header item off centre ${name(el)}`);
  }
  // Workspace content scrolled fully behind the header is off screen, like content above the
  // viewport. Anything that shows below the header line is checked, and is flagged when the
  // header covers part of it.
  const hb0 = document.querySelector(".site-header").getBoundingClientRect().bottom;
  const scope = document.querySelector("dialog[open]") || document;
  const interactive = [...scope.querySelectorAll("#workspace button, #workspace summary, #workspace input, #workspace textarea, #workspace select, #workspace a[href], .site-header a, .site-header button, dialog[open] button, dialog[open] textarea, #demo-player button, #demo-player select")].filter(
    (el) => vis(el) && R(el).bottom > (el.closest("#workspace") && !el.closest("dialog[open]") ? hb0 : 0) && R(el).top < innerHeight,
  );
  // Rows of buttons share top and height.
  for (const row of document.querySelectorAll("#workspace .actions, .dialog-actions, .header-actions, .ready-answer, .demo-controls")) {
    const kids = [...row.children].filter((k) => vis(k) && /^(BUTTON|A|SELECT)$/.test(k.tagName));
    for (const a of kids)
      for (const b of kids) {
        if (a === b || Math.abs(R(a).top - R(b).top) > 20) continue;
        if (Math.abs(R(a).top - R(b).top) > 2 || Math.abs(R(a).height - R(b).height) > 2) issues.push(`row misaligned ${name(a)} vs ${name(b)}`);
      }
  }
  // Cards share a left edge.
  const card = [...document.querySelectorAll(".flow-card")].find(vis);
  if (card && !document.querySelector("dialog[open]")) {
    const left = R(card).left + parseFloat(getComputedStyle(card).paddingLeft);
    for (const el of card.children) if (vis(el) && Math.abs(R(el).left - left) > 2 && getComputedStyle(el).position !== "absolute") issues.push(`card child off the left edge ${name(el)} ${Math.round(R(el).left - left)}px`);
    for (const id of ["#copy-output", ".flow-top"]) {
      const el = document.querySelector(id);
      if (el && vis(el) && Math.abs(R(el).left - R(card).left) > 2 && Math.abs(R(el).left - left) > 2) issues.push(`${id} not aligned with the card`);
    }
  }
  // Nothing visible in the workspace may sit under the fixed header, even partly.
  const headerBottom = document.querySelector(".site-header").getBoundingClientRect().bottom;
  for (const el of interactive)
    if (el.closest("#workspace") && !el.closest("dialog[open], #toast") && R(el).top < headerBottom - 1) issues.push(`hidden under the fixed header ${name(el)} ${Math.round(R(el).top)}-${Math.round(R(el).bottom)} hb ${Math.round(headerBottom)}`);
  // Targets, overlap and clipping.
  for (const el of interactive) {
    const r = R(el);
    const inline = el.tagName === "A" && getComputedStyle(el).display === "inline";
    if (!inline && getComputedStyle(el).pointerEvents !== "none" && (r.height < 43.5 || r.width < 43.5)) issues.push(`small target ${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (el.scrollWidth > el.clientWidth + 1 && !/^(TEXTAREA|INPUT|SELECT)$/.test(el.tagName)) issues.push(`clipped text ${name(el)}`);
  }
  for (let i = 0; i < interactive.length; i++)
    for (let j = i + 1; j < interactive.length; j++) {
      const a = interactive[i], b = interactive[j];
      if (a.contains(b) || b.contains(a) || a.closest("label")?.contains(b) || b.closest("label")?.contains(a)) continue;
      const x = R(a), y = R(b);
      const ox = Math.min(x.right, y.right) - Math.max(x.left, y.left), oy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
      if (ox > 1 && oy > 1) issues.push(`overlap ${name(a)} / ${name(b)}`);
    }
  for (const el of document.querySelectorAll("#workspace :is(.chip, .tag, label, h2, h3, strong), dialog[open] h2, #demo-player :is(strong, p)"))
    if (vis(el) && !el.matches(".sr-only") && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== "visible") issues.push(`clipped ${name(el)}`);
  return issues.map((x) => label + ": " + x);
};

// Reachability: a control is reachable when, once focused and scrolled to the nearest
// edge, its whole box is on screen, below the header, and nothing covers it.
const SEE = (el) => {
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const r = el.getBoundingClientRect(),
    hb = document.querySelector(".site-header").getBoundingClientRect().bottom;
  const name = (e) => (!e ? "nothing" : e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : "") + "[" + (e.textContent || e.value || "").trim().slice(0, 18) + "]");
  const why = [];
  if (r.top < hb - 0.5) why.push(`top ${Math.round(r.top)} under header ${Math.round(hb)}`);
  if (r.bottom > innerHeight + 0.5 || r.left < -0.5 || r.right > innerWidth + 0.5) why.push(`outside viewport ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)}`);
  // Probe just inside the corners, past any rounded edge.
  const rad = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
  const k = rad * 0.3 + 2;
  for (const [x, y] of [[r.left + r.width / 2, r.top + r.height / 2], [r.left + k, r.top + k], [r.right - k, r.top + k], [r.left + k, r.bottom - k], [r.right - k, r.bottom - k]]) {
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(hit === el || el.contains(hit))) why.push(`covered at ${Math.round(x)},${Math.round(y)} by ${name(hit)}`);
  }
  return why.length ? name(el) + ": " + why.join("; ") : "";
};
const CONTROLS = '#workspace :is(button, summary, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"]))';
const SIZES = [[1440, 900], [768, 1024], [390, 844]];

test("5. every control on every step is reachable below the header", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await boot(page);
  let checked = 0;
  const fails = [];
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    for (const [label, fn] of Object.entries({ step1: S.step1Example, step2: S.step2, step3: S.step3, step4: S.step4 })) {
      await page.evaluate(fn);
      await page.waitForTimeout(150);
      // element.focus() on every visible, enabled control.
      const viaFocus = await page.evaluate(
        ([sel, see]) => {
          const SEE = eval("(" + see + ")");
          const out = [];
          for (const el of document.querySelectorAll(sel)) {
            if (!el.checkVisibility() || !el.getBoundingClientRect().width || el.disabled) continue;
            el.focus();
            if (document.activeElement !== el) continue;
            out.push(SEE(el));
          }
          return out;
        },
        [CONTROLS, SEE.toString()],
      );
      checked += viaFocus.length;
      fails.push(...viaFocus.filter(Boolean).map((x) => `${w}x${h} ${label} focus(): ${x}`));
      // The keyboard Tab order through the workspace.
      await page.evaluate((sel) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && !e.disabled)?.focus(), CONTROLS);
      const seen = new Set();
      for (let n = 0; n < 150; n++) {
        const f = await page.evaluate((see) => {
          const el = document.activeElement;
          if (!el || !el.closest("#workspace")) return null;
          return { id: el.id || el.outerHTML.slice(0, 80) + [...el.parentNode.children].indexOf(el), why: eval("(" + see + ")")(el) };
        }, SEE.toString());
        if (!f || seen.has(f.id)) break;
        seen.add(f.id);
        checked++;
        if (f.why) fails.push(`${w}x${h} ${label} Tab: ${f.why}`);
        await page.keyboard.press("Tab");
      }
    }
    // Header links land with their target heading fully below the header.
    for (const [sel, target] of [[".site-header .nav-how", "#stop-1"], [".site-header .nav-workspace", "#paste-title"]]) {
      await page.evaluate(() => (window.__api.blank(), scrollTo(0, 0)));
      await page.waitForTimeout(100);
      if (!(await page.locator(sel).isVisible())) continue;
      await page.locator(sel).click();
      await page.waitForTimeout(1300);
      checked++;
      const why = await page.evaluate((t) => {
        const r = document.querySelector(t).getBoundingClientRect(),
          hb = document.querySelector(".site-header").getBoundingClientRect().bottom;
        return r.top < hb - 0.5 || r.bottom > innerHeight ? `${t} ${Math.round(r.top)}-${Math.round(r.bottom)} header ${Math.round(hb)}` : "";
      }, target);
      if (why) fails.push(`${w}x${h} header link ${sel}: ${why}`);
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator(".site-header [data-watch]").click();
    await page.waitForFunction(() => window.__briefreadyDemo?.engine.running);
    checked++;
    const [gap, info] = await page.evaluate(() => {
      const hd = document.querySelector(".site-header");
      return [document.querySelector("#workspace").getBoundingClientRect().top - hd.getBoundingClientRect().bottom, `${hd.className} y=${Math.round(scrollY)} hb=${Math.round(hd.getBoundingClientRect().bottom)}`];
    });
    if (gap < -0.5) fails.push(`${w}x${h} Watch demo: workspace ${Math.round(gap)}px under the header (${info})`);
    // Leave the demo, then reload as a fresh visit.
    await page.evaluate(() => (window.__briefreadyDemo.engine.stop(), sessionStorage.clear()));
    await page.goto("about:blank");
    await page.goto(url + "#workspace");
    await page.evaluate(async () => {
      const { api } = await import("/app.mjs");
      window.__api = api;
      localStorage.setItem("briefready:demo-invite", "declined");
      sessionStorage.clear();
      api.blank();
    });
  }
  const report = `Reachability: checked ${checked} · failed ${fails.length}\n` + fails.join("\n") + "\n";
  await fs.mkdir(out, { recursive: true });
  await fs.writeFile(path.join(out, "reachability.txt"), report);
  console.log(report.split("\n")[0]);
  expect(fails).toEqual([]);
  expect(checked).toBeGreaterThan(150);
  expect(errors).toEqual([]);
});

test("5c. the header is always visible", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, { hash: "" });
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    for (const at of ["0", "300", "mid", "end"]) {
      await page.evaluate((at) => {
        const end = document.scrollingElement.scrollHeight - innerHeight;
        scrollTo(0, at === "end" ? end : at === "mid" ? end / 2 : Number(at));
      }, at);
      await page.waitForTimeout(350);
      const r = await page.evaluate(() => {
        const hd = document.querySelector(".site-header"),
          b = hd.getBoundingClientRect(),
          brand = hd.querySelector(".brand").getBoundingClientRect();
        const hit = document.elementFromPoint(brand.left + brand.width / 2, brand.top + brand.height / 2);
        return { top: b.top, bottom: b.bottom, y: scrollY, shown: hd.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }), hit: hd.contains(hit) };
      });
      expect(r.shown, `${w} ${at}`).toBe(true);
      expect(r.top, `${w} ${at}`).toBeGreaterThanOrEqual(-0.5);
      expect(r.bottom, `${w} ${at}`).toBeGreaterThan(40);
      expect(r.hit, `${w} ${at} header on top`).toBe(true);
      if (r.y > 4) expect(r.bottom, `${w} ${at} compact`).toBeLessThanOrEqual(56.5);
    }
  }
  expect(errors).toEqual([]);
});

test("5a. alignment at six widths", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await boot(page);
  const issues = [];
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: w < 500 ? 844 : 900 });
    for (const [label, fn] of Object.entries({ step1: S.step1Example, step2: S.step2, step3: S.step3, step4: S.step4 })) {
      await page.evaluate(fn);
      await page.waitForTimeout(120);
      // Land on the workspace the way the page links do (honouring scroll-padding for the
      // fixed header), then read it one screen at a time. Each next screen starts at the
      // first control that did not fit, placed just below the header.
      await page.evaluate(() => document.querySelector("#workspace").scrollIntoView({ block: "start", behavior: "instant" }));
      for (let n = 0; n < 40; n++) {
        await page.waitForTimeout(40);
        // Read the screen once the header has finished settling into its compact height.
        await page.evaluate(() => Promise.all(document.querySelector(".site-header").getAnimations({ subtree: true }).map((a) => a.finished)));
        const y = await page.evaluate(() => Math.round(scrollY - document.querySelector("#workspace").offsetTop));
        issues.push(...(await page.evaluate(LAYOUT, `${w} ${label} +${y}`)));
        const next = await page.evaluate(() => {
          const ws = document.querySelector("#workspace").getBoundingClientRect();
          if (ws.bottom <= innerHeight) return -1;
          const hb = document.querySelector(".site-header").getBoundingClientRect().bottom;
          const rs = [...document.querySelectorAll("#workspace :is(button, summary, input, textarea, select, a[href])")]
            .filter((e) => e.checkVisibility() && e.getBoundingClientRect().width)
            .map((e) => e.getBoundingClientRect());
          // Scroll by the largest step that keeps the last screen's bottom in view and puts
          // the header line in a gap between controls, never through one.
          const room = document.scrollingElement.scrollHeight - innerHeight - scrollY;
          const max = Math.min(innerHeight - hb - 8, room);
          // A superset of LAYOUT's rule (top above the line, bottom below it), with 1px to spare.
          const straddles = (d) => rs.some((r) => r.top < hb + d + 1 && r.bottom > hb + d - 1);
          for (let d = Math.floor(max); d >= 24; d--) if (!straddles(d)) return scrollY + d;
          return scrollY + Math.max(max, 24);
        });
        if (next < 0) break;
        await page.evaluate((y) => scrollTo(0, y), next);
      }
      // Keyboard: every control reached by Tab and Shift+Tab lands fully below the header.
      await page.evaluate(() => document.querySelector("#workspace").querySelector("button, summary, input, textarea, a[href]").focus());
      for (const key of ["Tab", "Shift+Tab"]) {
        for (let n = 0; n < 80; n++) {
          await page.keyboard.press(key);
          const f = await page.evaluate(() => {
            const el = document.activeElement;
            if (!el || !el.closest("#workspace")) return null;
            const r = el.getBoundingClientRect(), hb = document.querySelector(".site-header").getBoundingClientRect().bottom;
            return r.top < hb - 1 ? (el.id ? "#" + el.id : el.tagName.toLowerCase() + "." + el.className) + " top " + Math.round(r.top) + " < " + Math.round(hb) : "";
          });
          if (f === null) break;
          if (f) issues.push(`${w} ${label} ${key}: focused control under the fixed header ${f}`);
        }
        await page.evaluate(() => document.querySelector("#workspace").querySelector("button, summary, input, textarea, a[href]").focus());
      }
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(100);
    issues.push(...(await page.evaluate(LAYOUT, `${w} header`)));
    await page.evaluate(() => document.querySelector("#help-btn").click());
    issues.push(...(await page.evaluate(LAYOUT, `${w} help dialog`)));
    await page.evaluate(() => document.querySelector("#help-dialog").close());
    await page.evaluate(() => {
      window.__api.load(window.__api.EXAMPLES[0].text, 1);
      window.__api.mutate((x) => (x.dirty = true));
      document.querySelector("#reset-btn").click();
    });
    issues.push(...(await page.evaluate(LAYOUT, `${w} confirm dialog`)));
    await page.evaluate(() => document.querySelector("#confirm-dialog").close());
    // Toast stays on screen.
    await page.evaluate(() => window.__api.notice("Accepted: Form submission destination."));
    const t = await page.evaluate(() => {
      const r = document.querySelector("#toast").getBoundingClientRect();
      return [r.left, r.right, innerWidth];
    });
    if (t[0] < 0 || t[1] > t[2]) issues.push(`${w} toast off screen`);
  }
  await fs.writeFile("test-results/layout-issues.txt", [...new Set(issues)].join("\n"));
  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});

test("5b. demo overlay never covers the control it shows", async ({ page }) => {
  test.setTimeout(400_000);
  const issues = [];
  for (const w of [1440, 390, 320]) {
    const errors = await boot(page, { width: w });
    await page.locator(".flow-top [data-watch]").click();
    await page.waitForFunction(() => window.__briefreadyDemo?.engine.running);
    await page.evaluate(() => (window.__briefreadyDemo.engine.speed = 2));
    // Sample the overlay while the demo runs.
    const found = await page.evaluate(async () => {
      const out = new Set();
      const e = window.__briefreadyDemo.engine;
      const R = (s) => document.querySelector(s)?.getBoundingClientRect();
      const hit = (a, b) => a && b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
      await new Promise((done) => {
        const t = setInterval(() => {
          if (e.finished || e.index >= 12) return clearInterval(t), done();
          const ring = document.querySelector(".demo-focus");
          if (!ring || getComputedStyle(ring).opacity === "0" || ring.hidden) return;
          const r = ring.getBoundingClientRect();
          if (r.width < 4) return;
          for (const s of ["#demo-player", ".demo-bubble", ".demo-narrator"]) if (!document.querySelector(s)?.closest(".demo-tucked") && hit(r, R(s))) out.add(`ch${e.index + 1} ring under ${s} ring=${r.top | 0}-${r.bottom | 0},${r.left | 0}-${r.right | 0} ov=${R(s).top | 0}-${R(s).bottom | 0},${R(s).left | 0}-${R(s).right | 0} tucked=${!!document.querySelector(".demo-tucked")}`);
          if (document.scrollingElement.scrollWidth > innerWidth + 1) out.add(`ch${e.index + 1} overflow`);
        }, 100);
      });
      return [...out];
    });
    issues.push(...found.map((f) => w + " " + f));
    issues.push(...(await page.evaluate(LAYOUT, `${w} demo player`)).filter((x) => /demo|overflow/.test(x)));
    expect(errors).toEqual([]);
  }
  console.log(issues.join("\n"));
  expect(issues).toEqual([]);
});

// The walking landing: he stays on screen, walks one way with scroll and
// back again, never covers text, and no stretch of the page is empty.
test("6. landing walk at five sizes", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await boot(page, { hash: "" });
  const issues = [];
  for (const [w, h] of [[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(400);
    const range = await page.evaluate(() => { const s = document.querySelector("#walk"); return s.offsetTop + s.offsetHeight - innerHeight; });
    const settle = () => page.waitForFunction(() => { const s = window.__walk.state(); return s.settled && s.y === s.target; }, null, { timeout: 8000 });
    const sample = (label) =>
      page.evaluate((label) => {
        const out = [];
        const R = (e) => e.getBoundingClientRect();
        const fig = R(document.querySelector(".walker .rig"));
        const hb = R(document.querySelector(".site-header")).bottom;
        if (fig.top < hb - 1 || fig.bottom > innerHeight + 1 || fig.left < -1 || fig.right > innerWidth + 1) out.push(`${label} figure outside viewport ${fig.left | 0},${fig.top | 0},${fig.right | 0},${fig.bottom | 0}`);
        // Shrink the figure box to the drawn body (the viewBox has side margins).
        const body = { left: fig.left + fig.width * 0.2, right: fig.right - fig.width * 0.2, top: fig.top + 4, bottom: fig.bottom - 4 };
        const texts = [...document.querySelectorAll(".walk-hero :is(h1,p:not(.scroll-cue),a,button), .stop.is-on :is(h2,p), .site-header")];
        for (const t of texts) {
          const r = R(t);
          if (!r.width || getComputedStyle(t).visibility === "hidden") continue;
          if (Math.min(r.right, body.right) - Math.max(r.left, body.left) > 2 && Math.min(r.bottom, body.bottom) - Math.max(r.top, body.top) > 2) out.push(`${label} figure over "${t.textContent.trim().slice(0, 24)}"`);
        }
        if (document.documentElement.scrollWidth > innerWidth) out.push(`${label} horizontal overflow ${document.documentElement.scrollWidth}`);
        const s = window.__walk.state();
        return { out, len: s.len, docY: fig.bottom + scrollY, pose: s.pose };
      }, label);
    const forward = [];
    for (let i = 0; i < 8; i++) {
      await page.evaluate((y) => scrollTo(0, y), Math.round((range * i) / 7));
      await page.waitForTimeout(60);
      await settle();
      const r = await sample(`${w}x${h} pos${i}`);
      issues.push(...r.out, ...(await page.evaluate(LAYOUT, `${w} landing pos${i}`)));
      forward.push(r);
    }
    for (let i = 1; i < 8; i++) {
      if (forward[i].len < forward[i - 1].len - 0.5) issues.push(`${w} trail length went back at pos${i}`);
      if (forward[i].docY < forward[i - 1].docY - 0.5) issues.push(`${w} figure moved up the page at pos${i}`);
    }
    if (forward[7].len - forward[0].len < 200) issues.push(`${w} figure barely moved`);
    for (let i = 6; i >= 0; i--) {
      await page.evaluate((y) => scrollTo(0, y), Math.round((range * i) / 7));
      await page.waitForTimeout(60);
      await settle();
      const r = await sample(`${w} back pos${i}`);
      if (Math.abs(r.len - forward[i].len) > 1) issues.push(`${w} scroll back pos${i}: ${r.len} vs ${forward[i].len}`);
    }
    const cards = await page.evaluate(() =>
      [...document.querySelectorAll(".stop")].map((c) => ({ id: c.id, shown: c.dataset.shown, op: getComputedStyle(c).opacity, size: parseFloat(getComputedStyle(c.querySelector("p")).fontSize) })),
    );
    for (const c of cards) if (c.shown !== "1" || c.op !== "1" || c.size < 16) issues.push(`${w} ${c.id} shown=${c.shown} opacity=${c.op} size=${c.size}`);
    // Largest vertical stretch of the landing with no trail, prop or content.
    const gap = await page.evaluate(() => {
      const s = document.querySelector("#walk");
      const top = s.getBoundingClientRect().top;
      const st = window.__walk.state();
      const spans = [[st.stops ? Math.min(...st.stops) - 99999 : 0, 0]];
      const path = document.querySelector(".trail-ghost").getBBox();
      spans.push([path.y, path.y + path.height]);
      for (const e of s.querySelectorAll(".walk-hero > *, .stop, .walk-props > *, .walk-door")) {
        const r = e.getBoundingClientRect();
        if (r.height) spans.push([r.top - top, r.bottom - top]);
      }
      spans.sort((a, b) => a[0] - b[0]);
      let end = 0, worst = 0;
      for (const [a, b] of spans) { if (a > end) worst = Math.max(worst, a - end); end = Math.max(end, b); }
      worst = Math.max(worst, s.offsetHeight - end);
      return worst / innerHeight;
    });
    if (gap > 0.6) issues.push(`${w} blank stretch of ${gap.toFixed(2)} viewports`);
  }
  await fs.mkdir(out, { recursive: true });
  await fs.writeFile(path.join(out, "landing-issues.txt"), [...new Set(issues)].join("\n"));
  expect([...new Set(issues)]).toEqual([]);
  expect(errors).toEqual([]);
});

const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { click } = require("./workspace.cjs");
async function audit(p) {
  if (!(await p.evaluate(() => !!window.axe)))
    await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const v = await p.evaluate(async () =>
    (await axe.run(document)).violations.map((v) => [
      v.id,
      v.nodes.map((n) => n.target),
    ]),
  );
  assert.deepEqual(v, []);
}
async function density(p, n, width) {
  const card = p.locator(".flow-card:visible");
  assert.equal(await card.count(), 1);
  const info = await card.evaluate((c) => {
    const controls = [
      ...c.querySelectorAll(
        "button,summary,input,textarea,select,[tabindex='0']",
      ),
    ].filter((e) => e.checkVisibility() && e.getClientRects().length);
    const rects = controls.map((e) => e.getBoundingClientRect());
    const collision = rects.some((a, i) =>
      rects
        .slice(i + 1)
        .some(
          (b) =>
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
        ),
    );
    return {
      // Every visible control in the step, the Ready to quote panel and the helper included.
      count: controls.length,
      ids: controls.map((e) => e.id || e.className || e.tagName).join(" "),
      collision,
      small: rects.some((r) => r.width < 43.9 || r.height < 43.9),
      overflow:
        document.documentElement.scrollWidth > innerWidth + 1 ||
        rects.some((r) => r.left < -1 || r.right > innerWidth + 1),
    };
  });
  assert.ok(info.count <= 5, "step " + n + " " + JSON.stringify(info));
  assert.ok(
    !info.collision && !info.small && !info.overflow,
    JSON.stringify(info),
  );
  await audit(p);
  if (process.env.BR_SCREENSHOTS) {
    await fs.mkdir(process.env.BR_SCREENSHOTS, { recursive: true });
    await p
      .locator("#workspace")
      .screenshot({
        path: path.join(
          process.env.BR_SCREENSHOTS,
          width + "-step-" + n + ".png",
        ),
      });
  }
}
async function runWalkthrough(fresh) {
  for (const width of [1440, 390])
    await fresh(
      "four default steps, density and axe " + width,
      async (p) => {
        await click(p, "decline");
        await density(p, 1, width);
        await p
          .locator("#request")
          .fill(
            "Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.",
          );
        await click(p, "review-btn");
        await density(p, 2, width);
        await click(p, "next-brief");
        await density(p, 3, width);
        await click(p, "next-questions");
        await density(p, 4, width);
      },
      { width, reduced: true, query: "#workspace" },
    );
  await fresh(
    "exit midway and refresh during the demo keep the edited brief and current step",
    async (p) => {
      await p.locator("#request").fill("Build a website with a contact form.");
      await click(p, "review-btn");
      await click(p, "next-brief");
      await p.locator("#draft").fill("Keep these exact edits");
      await p.locator(".flow-top [data-watch]").click();
      await p.waitForFunction(() => window.__briefreadyDemo.engine.index >= 1);
      await click(p, "demo-exit");
      assert.ok(await p.locator('.flow-card[data-step="3"]').isVisible());
      assert.equal(await p.locator("#draft").inputValue(), "Keep these exact edits");
      assert.equal(await p.locator(".flow-card:visible").count(), 1);
      await p.locator(".flow-top [data-watch]").click();
      await p.waitForFunction(() => window.__briefreadyDemo.engine.index >= 1);
      await p.reload();
      assert.equal(await p.locator("#demo-player").count(), 0);
      assert.equal(await p.locator("#draft").inputValue(), "Keep these exact edits");
      assert.ok(await p.locator('.flow-card[data-step="3"]').isVisible());
    },
    { reduced: true, query: "#workspace" },
  );
}
module.exports = { runWalkthrough, audit, density };

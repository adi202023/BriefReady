const assert = require("node:assert/strict");
const click = (p, id) => p.locator("#" + id).click();
const LABELS = ["Studio website", "Conflicting dates + bookings", "Clear e-commerce scope", "Booking & checkout"];
async function example(p, i = 0) {
  await p.locator("#examples summary").click();
  await p.locator("#example-buttons").getByRole("button", { name: LABELS[i], exact: true }).click();
  await click(p, "review-btn");
}
async function runFunctional(fresh) {
  for (const [i, counts] of [
    [0, [4, 2, 3]],
    [1, [5, 1, 3]],
    [2, [11, 0, 0]],
  ])
    await fresh(
      "example " + (i + 1) + " evidence and filters",
      async (p) => {
        await example(p, i);
        const text = await p.locator("#request").inputValue();
        for (const [j, label] of [
          "Confirmed",
          "Unclear",
          "Missing",
        ].entries()) {
          // The coloured count chip is the filter itself: no menu to open first.
          const filter = p.locator(`#filters [role=radio][data-filter="${label}"]`);
          if (!counts[j]) {
            // An empty group is not offered as a filter; everything confirmed shows the result.
            assert.equal(await filter.count(), 0, label + " filter hidden when empty");
            if (counts[1] + counts[2] === 0)
              assert.match(await p.locator("#findings-empty").textContent(), /All \d+ details are confirmed/);
            continue;
          }
          // Wait out the count-up, then the chip must read exactly "<n> <state>".
          await p.waitForFunction(([k, want]) => document.querySelector(`#filters [role=radio][data-filter="${k}"]`)?.textContent === want, [label, counts[j] + " " + label.toLowerCase()], { timeout: 3000 });
          await filter.click();
          assert.equal(await filter.getAttribute("aria-checked"), "true", label + " chip pressed");
          if (await p.locator("#show-findings").isVisible())
            await click(p, "show-findings");
          const rows = p.locator("#findings [role=option]");
          assert.equal(await rows.count(), counts[j]);
          if (label !== "Missing")
            for (const row of await rows.all()) {
              await row.click();
              const quote = await p.locator("#source-text mark").textContent();
              assert.ok(text.includes(quote));
              assert.equal(await p.locator("#source-text").textContent(), text);
            }
        }
      },
      { reduced: true, query: "#workspace" },
    );
  for (const [name, input, valid] of [
    ["blank", "", false],
    ["whitespace", "  ", false],
    // Exactly 10,000 characters of a real request: the largest accepted.
    ["large", "Build a website with Home and Contact pages and a contact form. ".repeat(160).slice(0, 10000), true],
    ["keyboard mash", "asdfgh qwerty jkl", false],
    ["repeated letters", "aaaaaa bbbbbb", false],
    ["symbols only", "!!! ??? ...", false],
    ["oversize", "z".repeat(10001), false],
    ["unicode and HTML", "🚀 Build a website. <b>Test</b>", true],
  ]) {
    await fresh(
      name,
      async (p) => {
        await p.locator("#request").fill(input);
        await click(p, "review-btn");
        assert.equal(
          await p.locator('.flow-card[data-step="2"]').isVisible(),
          valid,
        );
        if (!valid) {
          assert.match(await p.locator("#request-error").textContent(), /^(Incorrect|Required) details/);
          assert.equal(await p.locator("#request").getAttribute("aria-invalid"), "true");
        }
      },
      { reduced: true, query: "#workspace" },
    );
  }
  await fresh(
    "checklist editing, navigation, clear, replacement and refresh",
    async (p) => {
      await example(p);
      await click(p, "next-brief");
      await p.locator("#draft").fill("Edited scope");
      await p.locator("#list-editor summary").first().click();
      await click(p, "add-item");
      await p
        .locator(".check-item:last-child input[aria-label^=Item]")
        .fill("Handoff");
      await p.locator(".check-item:last-child input[type=checkbox]").check();
      await p
        .getByRole("button", { name: "Remove item 2", exact: true })
        .click();
      await click(p, "copy-brief");
      assert.match(
        await p.evaluate(() => navigator.clipboard.readText()),
        /\[x\] Handoff/,
      );
      await p.reload();
      assert.equal(await p.locator("#draft").inputValue(), "Edited scope");
      await p.locator('.flow-card[data-step="3"] [data-back]').click();
      await p.locator('.flow-card[data-step="2"] [data-back]').click();
      await click(p, "review-btn");
      assert.equal(await p.locator("#confirm-dialog").isVisible(), false);
      await click(p, "resume");
      assert.equal(await p.locator("#draft").inputValue(), "Edited scope", "Review again keeps the brief");
      await p.locator('#steps [data-goto="1"]').click();
      const orig = await p.locator("#request").inputValue();
      await p.locator("#request").fill(orig + " Also add a blog.");
      await click(p, "review-btn");
      assert.equal(await p.locator("#confirm-dialog").isVisible(), false);
      await p.locator('#steps [data-goto="3"]').click();
      assert.match(await p.locator("#draft").inputValue(), /^Edited scope\n/, "a changed request keeps brief edits and adds what is new");
      await click(p, "undo");
      assert.equal(await p.locator("#draft").inputValue(), "Edited scope", "Undo returns to the review before the change");
      await click(p, "reset-btn");
      await click(p, "discard-edits");
      assert.equal(await p.locator("#request").inputValue(), "");
      await click(p, "undo");
      assert.ok(await p.locator("#request").inputValue());
    },
    { reduced: true, query: "#workspace" },
  );
  await fresh(
    "field checks: a request that isn't about a website is flagged once",
    async (p) => {
      await p.locator("#request").fill("I like pizza and long walks.");
      await click(p, "review-btn");
      assert.equal(await p.locator('.flow-card[data-step="2"]').isVisible(), false);
      assert.match(await p.locator("#request-error").textContent(), /doesn’t mention a website.*Press Review again/);
      await p.locator("#request").press("End");
      await p.locator("#request").pressSequentially(" ");
      assert.equal(await p.locator("#request-error").textContent(), "", "typing clears the message");
      assert.equal(await p.locator("#request").getAttribute("aria-invalid"), null);
      await click(p, "review-btn");
      assert.match(await p.locator("#request-error").textContent(), /doesn’t mention a website/, "changed text is checked again");
      await click(p, "review-btn");
      assert.equal(await p.locator('.flow-card[data-step="2"]').isVisible(), true, "pressing Review again uses it as written");
    },
    { reduced: true, query: "#workspace" },
  );
  await fresh(
    "field checks: brief, checklist, answers and questions say what they need",
    async (p) => {
      const msg = (sel) => p.locator(sel).evaluate((e) => document.getElementById(e.id + "-msg")?.textContent || "");
      await example(p);
      await click(p, "next-brief");
      await p.locator("#draft").fill("zzzzzz qqqq");
      await p.locator("#draft").press("Tab");
      assert.match(await msg("#draft"), /^Incorrect details: the brief/);
      // the message sits right under the brief, and the field is marked
      assert.equal(await p.locator("#draft + .field-msg").count(), 1);
      assert.equal(await p.locator("#draft").getAttribute("aria-invalid"), "true");
      await p.locator("#draft").fill("");
      assert.match(await msg("#draft"), /^Required details missing/);
      await p.locator("#draft").fill("Home and Contact pages with a contact form.");
      assert.equal(await msg("#draft"), "");
      assert.equal(await p.locator("#draft").getAttribute("aria-invalid"), null);

      await p.locator("#list-editor summary").first().click();
      await click(p, "add-item");
      const item = p.locator(".check-item:last-child");
      await item.locator("input[aria-label^=Item]").fill("asdfgh");
      await item.locator("input[aria-label^=Item]").press("Tab");
      assert.match(await item.locator(".check-top + .field-msg").textContent(), /^Incorrect details: this doesn’t read as a checklist item/);
      await item.locator("input[aria-label^=Item]").fill("Handoff");
      assert.equal(await item.locator(".field-msg").count(), 0);
      await item.locator("summary").click();
      const owner = item.getByLabel("Who’s responsible?");
      await owner.fill("1234");
      await owner.press("Tab");
      assert.match(await item.locator("label + .field-msg").first().textContent(), /name a person or role/);
      await owner.fill("Sam (developer)");
      assert.equal(await item.locator(".field-msg").count(), 0);

      await click(p, "next-questions");
      await p.locator("#ready-4 summary").first().click();
      const li = p.locator('#ready-4 li[data-key="delivery"]');
      const answer = li.locator("input");
      await answer.fill("blue and green");
      await li.locator(".ready-answer button").click();
      assert.match(await li.locator(".ready-answer + .field-msg").textContent(), /needs a date.*Press Save again/);
      assert.equal(await li.getAttribute("data-state"), "Needs answer", "a mismatch is not saved");
      await answer.fill("qwerty asdf");
      assert.equal(await li.locator(".field-msg").count(), 0, "editing clears the message");
      await li.locator(".ready-answer button").click();
      assert.match(await li.locator(".field-msg").textContent(), /^Incorrect details: this doesn’t read as an answer/);
      await li.locator(".ready-answer button").click();
      assert.match(await li.locator(".field-msg").textContent(), /doesn’t read as an answer/, "unreadable text is never saved");
      await answer.fill("Launch on 14 March 2027.");
      await li.locator(".ready-answer button").click();
      assert.equal(await p.locator('#ready-4 li[data-key="delivery"]').getAttribute("data-state"), "Done");

      const form = p.locator('#ready-4 li[data-key="form-destination"]');
      await form.locator("input").fill("on tuesday");
      await form.locator(".ready-answer button").click();
      assert.match(await form.locator(".field-msg").textContent(), /needs where form messages go/);
      await form.locator(".ready-answer button").click();
      assert.equal(await p.locator('#ready-4 li[data-key="form-destination"]').getAttribute("data-state"), "Done", "Save again keeps it as typed");

      assert.equal(await p.locator("#question-editor").evaluate((d) => d.open), true, "the editor is open on arrival at step 4");
      const q = p.locator('#question-fields [data-key="design"] input').first();
      await q.fill("banana");
      await q.press("Tab");
      assert.match(await msg('#question-fields [data-key="design"] input >> nth=0'), /^Incorrect format: write it as a question/);
      await q.fill("");
      assert.match(await msg('#question-fields [data-key="design"] input >> nth=0'), /^Required details missing/);
      await q.fill("Which site do you like?");
      assert.equal(await msg('#question-fields [data-key="design"] input >> nth=0'), "");
    },
    { reduced: true, query: "#workspace" },
  );
  await fresh(
    "field checks: client reply and final review",
    async (p) => {
      await example(p);
      await click(p, "next-brief");
      await click(p, "next-questions");
      await p.locator("#reply-panel summary").first().click();
      await p.locator("#client-reply").fill("jjjjjj kkkkk");
      await click(p, "match-reply");
      assert.match(await p.locator("#client-reply + .field-msg").textContent(), /^Incorrect details: this doesn’t read as the client’s reply/);
      assert.equal(await p.locator("#reply-proposals article").count(), 0);
      await p.locator("#client-reply").fill("Send enquiries to hello@studio.com.");
      assert.equal(await p.locator("#client-reply + .field-msg").count(), 0);
      await click(p, "match-reply");
      assert.ok(await p.locator("#reply-proposals article").count());
      // Final review appears once an answer is accepted.
      await p.locator("#reply-proposals button").filter({ hasText: /^Accept$/ }).first().click();
      await click(p, "see-summary");
      assert.ok(await p.locator('[data-step="5"]').isVisible(), "summary is step 5");
      const text = p.locator("#final-request-text");
      await text.fill("");
      await click(p, "final-review");
      assert.match(await p.locator("#final-request-text + .hint + .field-msg").textContent(), /^Required details missing/);
      await text.fill("zxcvbn mnbvc");
      assert.equal(await p.locator(".final-part .field-msg").count(), 0);
      await click(p, "final-review");
      assert.match(await p.locator(".final-part .field-msg").textContent(), /^Incorrect details: this doesn’t read as a client message/);
    },
    { reduced: true, query: "#workspace" },
  );
}
module.exports = { click, example, runFunctional };

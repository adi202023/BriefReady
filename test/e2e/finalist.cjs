const assert = require("node:assert/strict");
const { typed } = require("./typed.cjs");
const { click } = require("./workspace.cjs");
async function runFinalist(fresh) {
  for (const width of [1440, 390])
    await fresh(
      "real typed reply and recorded answer " + width,
      async (p) => {
        await typed(p);
        assert.equal(await p.locator("#reply-proposals > *").count(), 3);
        const inbox = p.locator("#reply-proposals [data-key=form-destination]"),
          payment = p.locator("#reply-proposals [data-key=checkout-payment]");
        await inbox.getByRole("button", { name: "Accept" }).click();
        assert.match(await payment.textContent(), /Waiting for you/);
        assert.match(
          await p.locator("#still-open").textContent(),
          /Launch date/,
        );
        await click(p, "copy-questions");
        const copied = await p.evaluate(() => navigator.clipboard.readText());
        assert.match(
          copied,
          /Answered: .*client said: 'Send enquiries to Sales@studio.com\.'/,
        );
        assert.match(copied, /Waiting for you/);
        await click(p, "undo");
        assert.ok(
          await inbox.getByRole("button", { name: "Accept" }).isVisible(),
        );
        await payment.getByRole("button", { name: "Skip" }).click();
        assert.match(await payment.textContent(), /Skipped/);
        await inbox.getByRole("button", { name: "Accept" }).click();
        for (const n of [4, 3, 2])
          await p.locator('[data-step="' + n + '"] [data-back]').click();
        await click(p, "review-btn");
        assert.equal(await p.locator("#confirm-dialog").isVisible(), false);
        assert.ok(await p.locator('[data-step="2"]').isVisible(), "Review returns to step 2");
      },
      { width, reduced: true, query: "#workspace" },
    );
  await fresh(
    "reply typed with commas and no full stops still gives 3 rows",
    async (p) => {
      await p.locator("#request").pressSequentially(
        "Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.",
      );
      await click(p, "review-btn");
      await click(p, "next-brief");
      await click(p, "next-questions");
      await p.locator("#reply-panel summary").first().click();
      await p.locator("#client-reply").pressSequentially(
        "send enquiries to hello@studio.com, we'll take card payments, launch date will confirm later",
      );
      await click(p, "match-reply");
      assert.equal(await p.locator("#reply-proposals > *").count(), 3);
      const inbox = p.locator("#reply-proposals [data-key=form-destination]");
      await inbox.getByRole("button", { name: "Accept" }).click();
      assert.match(await p.locator("#reply-proposals [data-key=checkout-payment]").textContent(), /Waiting for you/);
      assert.match(await p.locator("#still-open").textContent(), /Launch date/);
      assert.match(await p.locator("#q-count").textContent(), /1 answered/);
      await click(p, "undo");
      assert.doesNotMatch(await inbox.textContent(), /Accepted/);
      assert.match(await p.locator("#q-count").textContent(), /0 answered/);
      await inbox.getByRole("button", { name: "Accept" }).click();
      assert.match(await p.locator("#q-count").textContent(), /1 answered/);
      await p.locator('.flow-card[data-step="4"] [data-back]').click();
      await p.locator('.flow-card[data-step="3"] [data-back]').click();
      await p.locator('.flow-card[data-step="2"] [data-back]').click();
      await click(p, "review-btn");
      assert.equal(await p.locator("#confirm-dialog").isVisible(), false, "an unchanged request needs no confirm");
      assert.ok(await p.locator('.flow-card[data-step="2"]').isVisible());
      assert.ok(await p.locator("#resume").isVisible(), "one tap back to step 4");
      await click(p, "resume");
      assert.ok(await p.locator('.flow-card[data-step="4"]').isVisible());
      assert.equal(await p.locator("#final-answers .is-answered").count(), 1, "the final review lists the accepted answer");
      assert.equal(
        await p.evaluate(async () => (await import("/app.mjs")).api.state().answers.length),
        1,
        "Review again keeps the accepted answer in place",
      );
    },
    { reduced: true, query: "#workspace" },
  );
  await fresh(
    "reply edge cases and manual evidence",
    async (p) => {
      await typed(p);
      const reply = p.locator("#client-reply");
      await reply.fill("   ");
      assert.ok(await p.locator("#match-reply").isDisabled());
      for (const raw of ["thanks", "Send to a@ex.com and b@ex.com."]) {
        await reply.fill(raw);
        await click(p, "match-reply");
        assert.match(
          await p.locator("#reply-feedback").textContent(),
          /No clear matches/,
        );
      }
      const clause = "Send enquiries to UPPER@EXAMPLE.COM <b>literal</b>.";
      await reply.fill(" ".repeat(10000 - clause.length) + clause);
      await click(p, "match-reply");
      await click(p, "match-reply");
      assert.equal(await p.locator("#reply-proposals article").count(), 1);
      assert.equal(
        await p.locator("#reply-proposals blockquote").textContent(),
        clause,
      );
      assert.equal(await p.locator("#reply-proposals blockquote b").count(), 0);
      await reply.fill("Use the shared reception desk.");
      await click(p, "match-reply");
      await p.locator("#manual-link summary").click();
      await p.locator("#manual-question").selectOption("form-destination");
      await p.locator("#manual-clause").selectOption("0");
      await click(p, "approve-link");
      await p.locator("#answered summary").click();
      assert.match(
        await p.locator("#answered").textContent(),
        /shared reception desk/,
      );
      await p.getByRole("button", { name: "Reopen" }).click();
      assert.match(
        await p.locator("#question-list").textContent(),
        /form submissions/,
      );
    },
    { reduced: true, query: "#workspace" },
  );
}
// Everything answered: step 2 shows the result, step 4 holds the whole final
// brief, editable in place, and the judges' worked-example link still works.
async function runComplete(fresh) {
  for (const width of [1440, 390])
    await fresh(
      "all answered: result, final review in place " + width,
      async (p) => {
        await p.locator("#request").fill("Build a modern website with Home and Contact pages and a contact form. We’ll supply the logo. Aim for next Friday.");
        await click(p, "review-btn");
        await p.locator('#steps [data-goto="4"]').click();
        await p.locator("#reply-panel > summary").click();
        await p.locator("#client-reply").fill("Send enquiries to hello@studio.com. Launch on 18 December 2026. We will write the page copy. Sign-off is by Priya after a test enquiry arrives. Make it look like stripe.com.");
        await click(p, "match-reply");
        for (const key of ["delivery", "form-destination", "copy-owner", "approval"])
          await p.locator(`#reply-proposals [data-key=${key}]`).getByRole("button", { name: "Accept" }).click();
        await p.locator("#manual-link summary").click();
        await p.locator("#manual-question").selectOption("design");
        await p.locator("#manual-clause").selectOption("4");
        await click(p, "approve-link");
        // Step 4 offers the summary; the final review is step 5 and says it is ready.
        assert.equal(await p.locator('[data-step="4"] #final').count(), 0, "final review is not in step 4");
        assert.ok(await p.locator("#see-summary").evaluate((b) => b.classList.contains("main-action")), "See final summary leads when everything is answered");
        await click(p, "see-summary");
        assert.ok(await p.locator('[data-step="5"]').isVisible(), "step 5 shows");
        assert.ok(await p.locator("#final").isVisible(), "final review shown in step 5");
        assert.match(await p.locator("#final-summary").textContent(), /ready to send/);
        assert.equal(await p.locator("#final-answers .is-answered").count(), 5);
        assert.equal(await p.locator("#final-answers .is-open").count(), 0);
        // Edit the brief here; step 3 sees the same text.
        await p.locator("#final-draft").fill("Final scope agreed.");
        await click(p, "copy-final");
        const copied = await p.evaluate(() => navigator.clipboard.readText());
        assert.match(copied, /^Final scope agreed\./);
        assert.match(copied, /client said: 'Send enquiries to hello@studio.com\.'/);
        await p.locator("#final-checklist input").first().check();
        assert.match(await p.locator("#final-status").textContent(), /1 of 3 checklist items done/);
        // Step 2: a result, never an empty filter.
        await p.locator('#steps [data-goto="2"]').click();
        const done = p.locator("#findings-empty .is-done");
        assert.ok(await done.isVisible());
        assert.match(await done.textContent(), /All 9 details are confirmed, 5 of them from the client/);
        assert.doesNotMatch(await p.locator('[data-step="2"]').textContent(), /filter/i);
        assert.equal(await p.locator("#filters [role=radio]").count(), 2, "only All and Confirmed are offered as filters");
        // Nothing left to ask: step 4 has no "Copy questions".
        await p.locator('#steps [data-goto="4"]').click();
        assert.ok(await p.locator("#copy-questions").isHidden());
        await p.locator('#steps [data-goto="2"]').click();
        await click(p, "see-final");
        assert.ok(await p.locator('[data-step="5"]').isVisible());
        assert.equal(await p.locator("#final-draft").inputValue(), "Final scope agreed.");
        await p.locator('#steps [data-goto="3"]').click();
        assert.equal(await p.locator("#draft").inputValue(), "Final scope agreed.");
        await p.locator('#steps [data-goto="5"]').click();
        // Review everything, here at the end: the all-done message appears.
        assert.ok(await p.locator("#final-done").isHidden());
        await click(p, "final-review");
        assert.ok(await p.locator('[data-step="5"]').isVisible(), "stays on step 5");
        assert.ok(await p.locator("#final-done").isVisible(), "all done message after the review");
        assert.match(await p.locator("#final-done").textContent(), /Everything is done and reviewed/);
        assert.match(await p.locator("#final-summary").textContent(), /all done/);
        assert.ok(await p.locator("#copy-final").evaluate((b) => b.classList.contains("main-action")));
        // The "Ready to quote" card opens with this request's real counts.
        const ready = p.locator("#ready-dialog");
        assert.ok(await ready.isVisible(), "ready-to-quote card after the review");
        assert.match(await ready.locator(".ready-stamp").textContent(), /Ready to quote/);
        await p.waitForTimeout(1000);
        const real = await p.evaluate(() => {
          const { s: st } = JSON.parse(sessionStorage.getItem("briefready:four-steps:v1"));
          return [st.model.findings.length, st.items.length, st.answers.length].map(String);
        });
        const shown = await ready.locator(".ready-stats b").allTextContents();
        assert.deepEqual(shown, real, "counts match the review");
        assert.ok(shown.every((t) => +t > 0), "non-zero counts");
        await p.keyboard.press("Escape");
        assert.ok(await ready.isHidden(), "Esc closes the card");
        assert.equal(await p.evaluate(() => document.activeElement?.id), "final-done", "focus returns to the done message");
        // Change the request here: the review reruns on step 5 and keeps the work.
        await p.locator("#final-request-text").fill("Build a modern website with Home, About and Contact pages and a contact form. We’ll supply the logo. Aim for next Friday.");
        await click(p, "final-review");
        assert.ok(await p.locator('[data-step="5"]').isVisible(), "stays on step 5");
        assert.match(await p.locator("#final-request-text").inputValue(), /About/);
        assert.ok((await p.locator("#final-answers .is-answered").count()) >= 4, "answers survive the change");
        assert.match(await p.locator("#final-draft").inputValue(), /^Final scope agreed\./);
        assert.ok(await ready.isVisible(), "a fresh sign-off shows the card again");
        await ready.getByRole("button", { name: "Close" }).click();
        assert.ok(await ready.isHidden(), "Close closes the card");
        // Editing the brief after the sign-off asks for a new review.
        await p.locator("#final-draft").fill("Final scope agreed. Plus a FAQ.");
        assert.ok(await p.locator("#final-done").isHidden(), "an edit after the review clears the all-done message");
        // A request edit here is kept when step 5 redraws (a checklist tick) and shows in step 1 too.
        const edited = (await p.locator("#final-request-text").inputValue()) + " Add a blog.";
        await p.locator("#final-request-text").fill(edited);
        await p.locator("#final-checklist input[type=checkbox]").first().click();
        assert.equal(await p.locator("#final-request-text").inputValue(), edited, "request edit survives a step 5 redraw");
        assert.equal(await p.locator("#request").inputValue(), edited, "step 1 shows the same request");
      },
      { width, reduced: true, query: "#workspace" },
    );
  for (const width of [1440, 390])
    await fresh(
      "landing shows real output, then the band " + width,
      async (p) => {
        await p.waitForFunction(() => document.querySelector(".walk.is-live"));
        // Stop cards carry the engine's own output for the sample request.
        assert.match(await p.locator("#stop-1 .bubble").textContent(), /Aim for next Friday/);
        assert.equal(await p.locator("#stop-1 .bubble mark").count(), 2, "both vague phrases marked");
        assert.match(await p.locator("#stop-2 .v-chips").textContent(), /4 confirmed.*2 unclear.*3 missing/);
        assert.deepEqual(await p.locator("#stop-3 .v-check > span").allTextContents(), ["Home page", "Contact page", "Contact form"]);
        assert.match(await p.locator("#stop-4 .v-ask").textContent(), /Where should form submissions go\?.*hello@studio\.com.*Matched/);
        assert.equal(await p.locator(".walk-notes .note").count(), 4);
        assert.equal(await p.locator(".walk-notes .tally:visible").count(), width > 767 ? 4 : 0);
        // Between the walk and the workspace: the band, and no extra form.
        assert.equal(await p.locator("#try").count(), 0);
        await p.locator(".marquee").scrollIntoViewIfNeeded();
        assert.match(await p.locator(".marquee").textContent(), /SIGN-OFF/);
        const box = await p.locator(".marquee").boundingBox();
        assert.ok(box.width >= width - 1, "full width");
      },
      { width, query: "" },
    );
  await fresh(
    "worked example link ?demo=final",
    async (p) => {
      await p.waitForFunction(() => !document.querySelector('[data-step="2"]').hidden);
      assert.match(await p.locator("#counts").textContent(), /confirmed/);
      assert.match(await p.locator("#request").inputValue(), /online bookings and checkout/);
    },
    { reduced: true, query: "?demo=final#workspace" },
  );
}
module.exports = { runFinalist: async (fresh) => { await runFinalist(fresh); await runComplete(fresh); } };

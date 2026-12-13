const assert = require("node:assert/strict");
async function typed(p) {
  await p
    .locator("#request")
    .fill(
      "Build a website with Home and Contact pages and a contact form. Aim for next Friday. Client will provide the page copy.",
    );
  await p.locator("#review-btn").click();
  await p.locator("#next-brief").click();
  await p.locator("#next-questions").click();
  await p.locator("#reply-panel summary").first().click();
  await p
    .locator("#client-reply")
    .pressSequentially(
      "Send enquiries to Sales@studio.com. We'll take card payments. Launch date, will confirm later.",
    );
  await p.locator("#match-reply").click();
  assert.equal(
    await p
      .locator("#reply-proposals button")
      .filter({ hasText: /^Accept$/ })
      .count(),
    2,
  );
}
module.exports = { typed };

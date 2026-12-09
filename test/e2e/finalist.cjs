const assert=require('node:assert/strict');
const {click,example}=require('./workspace.cjs');
async function scenario(p){
  await example(p,3);
  await click(p,'go-reply');
  const reply='Send form enquiries to hello@studio.com. Bookings are available on weekdays. Use Stripe at checkout.';
  await p.locator('#client-reply').fill(reply);
  await click(p,'match-reply');
  assert.equal(await p.locator('#reply-proposals article').count(),3);
  await p.getByRole('button',{name:'Approve answer for Form submission destination',exact:true}).click();
  assert.equal(await p.locator('#reply-proposals article').count(),2);
  assert.match(await p.locator('#reply-feedback').textContent(),/approved/);
  await click(p,'tab-review');
  await click(p,'show-findings');
  const source=p.locator('#findings button.reply-evidence').first();
  await source.click();
  assert.equal(await p.locator('#reply-source-text mark').textContent(),'Send form enquiries to hello@studio.com.');
  assert.equal(await p.locator('#reply-source-text').textContent(),reply);
  assert.match(await p.locator('#findings article.unclear').allTextContents().then(a=>a.join(' ')),/next Friday/);
  await click(p,'tab-draft');
  const details=p.locator('.handoff-details').first();
  await details.locator('summary').click();
  await details.getByRole('textbox',{name:'Owner for deliverable 1'}).fill('Aditya');
  await details.getByRole('textbox',{name:'Acceptance check for deliverable 1'}).fill('Home page links to Contact.');
  await p.locator('#checklist input[type=checkbox]').first().check();
  assert.match(await p.locator('#handoff-status').textContent(),/^1 of 5/);
  await click(p,'copy-brief');
  const copied=await p.evaluate(()=>navigator.clipboard.readText());
  assert.match(copied,/hello@studio.com/);
  assert.match(copied,/\[x\] Home page\n    Owner: Aditya\n    Acceptance check: Home page links to Contact\./);
  await p.reload();
  await p.locator('#view-draft:visible').waitFor();
  assert.match(await p.locator('#handoff-status').textContent(),/^1 of 5/);
  await click(p,'tab-questions');
  await click(p,'match-reply');
  await p.getByRole('button',{name:'Approve answer for Checkout payment method'}).click();
  await click(p,'undo');
  await click(p,'match-reply');
  assert.equal(await p.locator('#reply-proposals article').count(),2);
  await p.locator('#client-reply').fill('Please email the invoice to billing@example.org.');
  await click(p,'match-reply');
  assert.equal(await p.locator('#reply-proposals article').count(),0);
  assert.match(await p.locator('#reply-feedback').textContent(),/No clear match/);
  // A decision without a recognised rule still supports an explicit, attributable human link.
  await p.locator('#client-reply').fill('Our production date is the first business day after the expo.');
  await click(p,'match-reply');
  await p.locator('#manual-link summary').click();
  await p.locator('#manual-question').selectOption('delivery');
  await p.locator('#manual-clause').selectOption('0');
  await click(p,'approve-link');
  await click(p,'tab-draft');
  assert.match(await p.locator('#draft').inputValue(),/first business day after the expo/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
async function runFinalist(fresh){
  await fresh('direct finalist demo and intentionally cleared reload',async p=>{
    await p.locator('#result-body:visible').waitFor();
    assert.match(await p.locator('#request').inputValue(),/online bookings and checkout/);
    await click(p,'reset-btn');await p.reload();
    assert.equal(await p.locator('#request').inputValue(),'');
    assert.equal(await p.locator('#empty-state').isVisible(),true);
  },{query:'?demo=final#workspace'});
  for(const width of [1440,390]) await fresh('client reply to copied handoff at '+width,scenario,{width,reduced:true,query:'#workspace'});
}
module.exports={runFinalist,scenario};

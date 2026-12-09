const assert=require('node:assert/strict');
const click=(p,id)=>p.locator('#'+id).click();
async function example(p,i=0){
  await p.locator('#example-buttons button').nth(i).click();
  await click(p,'review-btn');
  await p.locator('#findings article').first().waitFor();
}
async function copy(p,id,expected){
  await click(p,id);
  await p.waitForFunction(want=>navigator.clipboard.readText().then(value=>value===want),expected);
}
async function runFunctional(fresh){
  for(const [i,counts] of [[0,[4,2,3]],[1,[4,2,1]],[2,[11,0,0]],[3,[6,1,6]]]){
    await fresh('example '+(i+1)+' evidence, source offsets, counts, filters',async p=>{
      await example(p,i);
      const source=await p.locator('#request').inputValue();
      const rows=p.locator('#findings article');
      assert.equal(await rows.count(),counts.reduce((a,b)=>a+b));
      if (await p.locator("#show-findings").isVisible()) await click(p,"show-findings");
      for(const quote of await p.locator('#findings .evidence').all()){
        const text=(await quote.textContent()).slice(1,-1);
        await quote.click();
        const mark=p.locator('#source-text mark');
        assert.equal(await mark.textContent(),text);
        const start=await mark.evaluate(n=>n.previousSibling.textContent.length);
        assert.equal(source.slice(start,start+text.length),text);
        if(source.indexOf(text)===source.lastIndexOf(text)) assert.equal(start,source.indexOf(text));
        assert.equal(await p.locator('#source-text').textContent(),source);
        await p.waitForFunction(()=>{const r=document.querySelector('#source-text mark').getBoundingClientRect();return r.top<innerHeight&&r.bottom>0;});
      }
      for(const [index,label] of ['Confirmed','Unclear','Missing'].entries()){
        await p.getByRole('button',{name:label+' '+counts[index],exact:true}).click();
        assert.equal(await rows.count(),counts[index]);
        assert.equal(await p.locator('#findings .'+label.toLowerCase()+'.finding').count(),counts[index]);
      }
      await p.getByRole('button',{name:'All '+counts.reduce((a,b)=>a+b),exact:true}).click();
      assert.equal(await rows.count(),counts.reduce((a,b)=>a+b));
    },{query:'?motion=lite#workspace'});
  }
  await fresh('judge path in 4 clicks; worked example, checklist editing and exact copy',async p=>{
    const start=p.locator('.story-editorial [data-example-start]');
    await start.waitFor();const box=await start.boundingBox();assert.ok(box.y+box.height<=900);
    await start.click(); await click(p,'review-btn');
    assert.match(await p.locator('#findings article.unclear').allTextContents().then(a=>a.join(' ')),/Aim for next Friday/);
    await click(p,'tab-draft');
    const fields=p.locator('#checklist input[type=text]');
    assert.deepEqual(await fields.evaluateAll(a=>a.map(e=>e.value)),['Home page','Contact page','Contact form']);
    const draft=p.locator('#draft');
    await copy(p,'copy-brief',(await draft.inputValue())+'\n\nDeliverables checklist\n\n[ ] Home page\n[ ] Contact page\n[ ] Contact form');
    await draft.fill('Revised brief');await click(p,'add-item');await fields.last().fill('Handoff');await fields.first().fill('Landing');
    const toggle=p.locator('#checklist input[type=checkbox]').first();
    await toggle.check();await toggle.uncheck();await toggle.check();
    await p.getByRole('button',{name:'Remove deliverable 2'}).click();
    await copy(p,'copy-brief','Revised brief\n\nDeliverables checklist\n\n[x] Landing\n[ ] Contact form\n[ ] Handoff');
  });
  await fresh('ranked questions, kickoff, exact copy, clipboard denied',async(p,cdp,url)=>{
    await example(p);await click(p,'tab-questions');
    const fields=p.locator('#question-list textarea');
    assert.match(await fields.first().inputValue(),/Where should form submissions go/);
    await click(p,'more-questions');
    assert.deepEqual(await p.locator('#question-list h4').allTextContents(),['Before you quote','Before kickoff']);
    await fields.first().fill('Which inbox?');
    const output=(await fields.evaluateAll(a=>a.map((e,i)=>(i+1)+'. '+e.value))).join('\n');
    await copy(p,'copy-questions',output);
    const {targetInfo}=await cdp.send('Target.getTargetInfo');
    await cdp.send('Browser.setPermission',{permission:{name:'clipboard-write'},setting:'denied',origin:new URL(url).origin,browserContextId:targetInfo.browserContextId});
    await click(p,'copy-questions');await p.locator('#clipboard-dialog[open]').waitFor();
    assert.equal(await p.locator('#clipboard-text').evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),output);
  },{query:'?motion=lite#workspace'});
  await fresh('replace, cancel, undo, clear, refresh and keyboard tabs',async p=>{
    await example(p);await click(p,'tab-review');await p.keyboard.press('ArrowRight');
    assert.equal(await p.locator(':focus').getAttribute('id'),'tab-draft');
    await p.locator('#draft').fill('Edited scope');await click(p,'review-btn');await click(p,'keep-edits');
    assert.equal(await p.locator('#draft').inputValue(),'Edited scope');
    await click(p,'review-btn');await click(p,'discard-edits');assert.notEqual(await p.locator('#draft').inputValue(),'Edited scope');
    await click(p,'undo');assert.equal(await p.locator('#draft').inputValue(),'Edited scope');
    await p.reload();await p.locator('#view-draft:visible').waitFor();assert.equal(await p.locator('#draft').inputValue(),'Edited scope');
    await click(p,'reset-btn');await click(p,'discard-edits');
    assert.equal(await p.locator('#request').inputValue(),'');assert.equal(await p.locator('#count').innerText(),'0 / 10,000');
    assert.equal(await p.locator('#findings article,#source-text mark,#filters button').count(),0);
    await click(p,'undo');assert.equal(await p.locator('#draft').inputValue(),'Edited scope');
  },{query:'?motion=lite#workspace'});
  for(const [label,value,invalid] of [['empty','',true],['whitespace',' \n ',true],['10,000 characters','a '.repeat(5000),false],['10,001 characters','x'.repeat(10001),true],['long word','x'.repeat(10000),false],['unicode and literal HTML','🚀 Build Home and Contact pages and a contact form. <script>alert(1)</script> café.',false]]){
    await fresh(label,async p=>{
      let dialog=false;p.on('dialog',async d=>{dialog=true;await d.dismiss();});
      await p.locator('#request').fill(value);await click(p,'review-btn');
      if(invalid)assert.match(await p.locator('#request-error').innerText(),value.trim()?/10,000/:/Paste a client request/);
      else{
        await p.locator('#review-btn').dblclick();assert.equal(await p.locator('#source-text').textContent(),value);
        assert.equal(await p.locator('#source-text script').count(),0);
      }
      assert.equal(dialog,false);
    },{query:'?motion=lite#workspace'});
  }
}
module.exports={runFunctional,click,example};

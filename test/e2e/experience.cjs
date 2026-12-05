const assert=require('node:assert/strict');
const {click}=require('./workspace.cjs');
async function frameSample(page,duration){
  return page.evaluate(async duration=>{
    const longTasks=[],frames=[];
    const observer=new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>e.duration).filter(n=>n>50)));
    observer.observe({entryTypes:['longtask']});
    const max=document.documentElement.scrollHeight-innerHeight;
    await new Promise(resolve=>{
      let start,previous;
      requestAnimationFrame(function frame(t){
        start??=t;if(previous!==undefined)frames.push(t-previous);previous=t;
        const fraction=Math.min(1,(t-start)/duration);
        window.scrollTo(0,max*fraction);
        if(fraction===1)resolve();else requestAnimationFrame(frame);
      });
    });
    await new Promise(r=>setTimeout(r,100));observer.disconnect();
    frames.sort((a,b)=>a-b);
    return {fps:1000*frames.length/frames.reduce((a,b)=>a+b,0),p95:frames[Math.floor(frames.length*.95)],longTasks};
  },duration);
}
async function runExperience(fresh){
  await fresh('attached character joints and props in both scroll directions',require('./poses.cjs').checkPoses);
  for(const width of [1440,1024,768,390]){
    await fresh('layout, navigation and keyboard '+width,async p=>{
      await p.keyboard.press('Tab');assert.equal(await p.locator(':focus').getAttribute('href'),'#workspace');
      assert.notEqual(await p.locator(':focus').evaluate(e=>getComputedStyle(e).outlineStyle),'none');
      await p.keyboard.press('Enter');await p.waitForFunction(()=>location.hash==='#workspace');
      await p.locator('#run-example').focus();await p.keyboard.press('Space');
      for(const id of ['tab-draft','tab-questions','tab-review','tab-draft']){
        await click(p,id);await p.waitForTimeout(250);
        const problems=await p.evaluate(()=>{
          const visible=e=>e.getClientRects().length&&!!e.offsetHeight&&!e.closest('[aria-hidden=true],.fade-ghost');
          const problems=[];
          if(document.documentElement.scrollWidth>innerWidth+1)problems.push('page overflow');
          for(const e of document.querySelectorAll('#workspace button,#workspace input,#workspace textarea,#workspace p,#workspace h4')){
            if(!visible(e))continue;
            const r=e.getBoundingClientRect();
            if(r.right>innerWidth+1||r.left< -1)problems.push(e.outerHTML.slice(0,90)+' outside');
            if(e.matches('button,input,textarea')&&(r.width<43.9||r.height<43.9))problems.push(e.outerHTML.slice(0,90)+' small target');
            if(parseFloat(getComputedStyle(e).fontSize)<16)problems.push(e.outerHTML.slice(0,90)+' small text');
          }
          return [...new Set(problems)];
        });
        assert.deepEqual(problems,[]);
      }
      await p.goBack();await p.goForward();assert.equal(await p.locator('#draft').isVisible(),true);
    },{width});
  }
  for(const [name,options] of [['reduced',{reduced:true}],['low power',{query:'?motion=lite'}],['GSAP blocked',{block:['*gsap.min.js*']}],['Lenis blocked',{block:['*lenis.min.js*']}],['slow 3G',{slow:true}]]){
    await fresh(name,async p=>{
      await p.locator('.story-editorial [data-example-start]').click();
      await click(p,'review-btn');await click(p,'tab-draft');
      assert.ok((await p.locator('#draft').inputValue()).includes('Project brief'));
      assert.equal(await p.locator('dialog[open],.preloader:visible').count(),0);
    },options);
  }
  await fresh('resize during pin and return to desktop',async p=>{
    await p.waitForFunction(()=>window.ScrollTrigger?.getById('studio-story'));
    await p.mouse.wheel(0,1100);await p.setViewportSize({width:390,height:844});
    await p.waitForFunction(()=>document.documentElement.classList.contains('lite'));
    assert.equal(await p.locator('.pin-spacer').count(),0);
    await p.setViewportSize({width:1440,height:900});
    await p.waitForFunction(()=>window.ScrollTrigger.getAll().filter(t=>t.pin).length===2);
    await p.locator('.nav-workspace').click();await click(p,'run-example');assert.ok(await p.locator('#result-body').isVisible());
  });
  for(const width of [1440,390])await fresh('4x CPU scroll '+width,async p=>{
    await p.waitForLoadState('networkidle');await p.waitForTimeout(1800);
    for(const duration of [9000,1600]){
      await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(500);
      const m=await frameSample(p,duration);console.log('scroll',width,duration,m);
      assert.ok(m.fps>=55&&m.p95<=25&&!m.longTasks.length,JSON.stringify(m));
    }
  },{width,cpu:true});
}
module.exports={runExperience};

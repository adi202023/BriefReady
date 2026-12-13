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
    return {fps:1000*frames.length/frames.reduce((a,b)=>a+b,0),p95:frames[Math.floor(frames.length*.95)],max:frames[frames.length-1],longTasks};
  },duration);
}
async function runExperience(fresh){
  await fresh('character joints hold and the figure stays clear in both scroll directions',require('./poses.cjs').checkPoses);
  for(const width of [1440,1024,768,390]){
    await fresh('layout, navigation and keyboard '+width,async p=>{
      await p.keyboard.press('Tab');assert.equal(await p.locator(':focus').getAttribute('href'),'#workspace');
      assert.notEqual(await p.locator(':focus').evaluate(e=>getComputedStyle(e).outlineStyle),'none');
      await p.keyboard.press('Enter');await p.waitForFunction(()=>location.hash==='#workspace');
      await p.locator('#request').fill('Build a website with Home and Contact pages and a contact form.');
      await p.locator('#request').press('Control+Enter');
      await p.locator('#next-brief').focus();await p.keyboard.press('Space');
      assert.ok(await p.locator('#draft').isVisible());
      await click(p,'next-questions');assert.ok(await p.locator('#question-list').isVisible());
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    },{width});
  }
  for(const [name,options] of [['reduced',{reduced:true}],['low power',{query:'?motion=lite'}],['GSAP and Lenis blocked',{block:['*gsap*','*lenis*','*ScrollTrigger*']}],['4 cores',{init:()=>Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})}],['slow 3G',{slow:true}]]){
    await fresh(name,async p=>{
      await p.locator('.walk-hero [data-example-start]').click();
      // One click loads the sample and reviews it.
      await p.locator('#findings').waitFor();await click(p,'next-brief');
      assert.ok((await p.locator('#draft').inputValue()).includes('Project brief'));
      assert.equal(await p.locator('dialog[open],.preloader:visible').count(),0);
    },options);
  }
  await fresh('resize mid-walk and return to desktop',async p=>{
    const st=()=>p.evaluate(()=>window.__walk.state());
    await p.evaluate(()=>window.scrollTo(0,1100));await p.waitForTimeout(400);
    await p.setViewportSize({width:390,height:844});
    await p.waitForFunction(()=>window.__walk.state().easy===true);
    await p.setViewportSize({width:1440,height:900});
    // Back to the full walk (unless the FPS watchdog switched this browser to lite).
    await p.waitForFunction(()=>window.__walk.state().easy===document.documentElement.classList.contains('lite')&&window.__walk.state().settled);
    const r=await p.evaluate(()=>{const b=document.querySelector('.walker').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth;});
    assert.ok(r,'figure back inside the viewport '+JSON.stringify(await st()));
    assert.equal(await p.locator('.pin-spacer').count(),0);
    await p.locator('.nav-workspace').click();await p.locator('#request').fill('Build a website.');await click(p,'review-btn');assert.ok(await p.locator('#findings').isVisible());
  });
  await fresh('4 cores turns on lite',async p=>{
    await p.waitForFunction(()=>document.documentElement.classList.contains('lite'));
    assert.equal((await p.evaluate(()=>window.__walk.state())).easy,true);
  },{init:()=>Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})});
  for(const width of [1440,390]){
    await fresh('4x CPU scroll '+width,async p=>{
      await p.waitForLoadState('networkidle');await p.waitForTimeout(1800);
      for(const duration of [9000,1600]){
        await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(500);
        const m=await frameSample(p,duration);console.log('scroll',width,duration,m);
        assert.ok(m.fps>=55&&m.p95<=25&&m.max<=50&&!m.longTasks.length,JSON.stringify(m));
      }
    },{width,cpu:true});
    // Scrolling straight after load: the lite decision must not pause a frame.
    await fresh('4x CPU scroll from first paint '+width,async p=>{
      const m=await frameSample(p,4000);console.log('scroll at load',width,m);
      assert.ok(m.max<=50&&!m.longTasks.length,JSON.stringify(m));
    },{width,cpu:true});
  }
}
module.exports={runExperience};

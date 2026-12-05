const assert=require('node:assert/strict');
async function checkPoses(page){
  await page.waitForFunction(()=>window.ScrollTrigger?.getById('studio-story'));
  await page.waitForTimeout(1450);
  for(const width of [1440,1024,768,1440]){
    await page.setViewportSize({width,height:900});
    await page.waitForTimeout(350);
    for(const progress of [.16,.34,.5,.69,.85,.99,.72,.39,.1]){
      await page.evaluate(p=>{
        const t=ScrollTrigger.getById('studio-story');
        window.scrollTo(0,t.start+p*(t.end-t.start));
      },progress);
      await page.waitForTimeout(660);
      const result=await page.evaluate(()=>{
        const actor=document.querySelector('.actor'),plate=document.querySelector('.plate').getBoundingClientRect();
        const errors=[];
        for(const [name,x,y] of [['upper',77,96],['lower',63,132],['head',102,80],['right',128,96]]){
          const g=actor.querySelector('[data-joint='+name+']');
          const anchor=new DOMPoint(x,y);
          const a=anchor.matrixTransform(g.getScreenCTM()),b=anchor.matrixTransform(g.parentNode.getScreenCTM());
          if(Math.hypot(a.x-b.x,a.y-b.y)>1)errors.push(name+' detached');
        }
        for(const part of actor.querySelectorAll('use')){
          if(getComputedStyle(part).opacity==='0')continue;
          const r=part.getBoundingClientRect();
          if(r.left<plate.left||r.right>plate.right||r.top<plate.top||r.bottom>plate.bottom)errors.push(part.getAttribute('href')+' outside frame');
        }
        return {errors,angle:actor.querySelector('[data-joint=lower]').getAttribute('transform')};
      });
      assert.deepEqual(result.errors,[],width+'px at '+progress);
      if(progress===.5)assert.match(result.angle,/rotate\(150 /);
    }
  }
}
module.exports={checkPoses};

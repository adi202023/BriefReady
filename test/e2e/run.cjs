const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const execFile = require('node:util').promisify(require('node:child_process').execFile);
const { chromium } = require('playwright');
const { runFunctional } = require('./workspace.cjs');
const { runExperience } = require('./experience.cjs');

const root = path.resolve(__dirname,'../..');
const dist = path.join(root,'dist');
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server = http.createServer(async (req,res)=>{
  const pathname = new URL(req.url,'http://localhost').pathname;
  const file = path.resolve(dist,'.'+(pathname==='/'?'/index.html':pathname));
  try {
    if (!file.startsWith(dist+path.sep)) throw Error();
    const bytes = await fs.readFile(file);
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
    res.end(bytes);
  } catch {res.writeHead(404);res.end();}
});

async function main() {
  if(!process.env.BR_ONLY)execFileSync(process.execPath,['--test','test/*.test.mjs'],{cwd:root,stdio:'inherit'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:'+server.address().port+'/';
  let failures=0;
  async function fresh(name, check, options={}) {
    if (process.env.BR_ONLY && !name.includes(process.env.BR_ONLY)) return;
    const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, args:process.env.BR_SINGLE_PROCESS?['--single-process','--disable-gpu']:[]});
    try {
      const ctx = await browser.newContext({viewport:{width:options.width||1440,height:options.width===390?844:900},reducedMotion:options.reduced?'reduce':'no-preference',permissions:['clipboard-read','clipboard-write']});
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{
        if(['error','warning'].includes(m.type()) && !(options.block && /gsap|lenis|ScrollTrigger/i.test(m.location().url)))errors.push(m.text());
      });
      page.on('requestfailed',r=>{
        if(!(options.block && /gsap|lenis|ScrollTrigger/i.test(r.url())) && r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url()+' '+r.failure()?.errorText);
      });
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      if(options.block){await cdp.send('Network.enable');await cdp.send('Network.setBlockedURLs',{urls:options.block});}
      if(options.slow){await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:50000,uploadThroughput:50000});}
      if(options.cpu)await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
      if(options.init)await page.addInitScript(options.init);
      await page.goto(url+(options.query||''),{waitUntil:'domcontentloaded',timeout:90000});
      await check(page,cdp,url);
      assert.deepEqual(errors,[]);
      console.log('PASS',name);
    } catch(e){failures++;console.error('FAIL',name,e);}
    finally {await browser.close();}
  }
  try{
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='functional')await runFunctional(fresh);
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='finalist')await require('./finalist.cjs').runFinalist(fresh);
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='walkthrough')await require('./walkthrough.cjs').runWalkthrough(fresh);
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='demo')await require('./demo.cjs').runDemo(fresh);
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='hero')await require('./hero.cjs').runHero(fresh);
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='experience')await runExperience(fresh);
    if(!process.env.BR_GROUP || process.env.BR_GROUP==='lighthouse'){
      const cli=path.resolve(path.dirname(require.resolve('lighthouse/package.json')),'cli/index.js');
      for(const mode of ['mobile','desktop']){
        const flags=['--quiet','--only-categories=performance,accessibility,best-practices','--output=json','--output-path=stdout',
          '--chrome-flags=--headless --disable-gpu --no-sandbox --run-all-compositor-stages-before-draw'+(process.env.BR_SINGLE_PROCESS?' --single-process':'')];
        const {audits,categories}=JSON.parse((await execFile(process.execPath,[cli,url,...flags,...(mode==='desktop'?['--preset=desktop']:[])],{maxBuffer:16000000})).stdout);
        const scores=['performance','accessibility','best-practices'].map(k=>categories[k].score*100);
        const cls=audits['cumulative-layout-shift'].numericValue;
        console.log('Lighthouse',mode,scores,'CLS',cls);
        if(scores[0]<90||scores[1]<95||scores[2]<95||!(cls<.05))failures++;
      }
    }
  }finally{server.close();}
  if(failures)process.exitCode=1;
}
if(require.main===module && !process.env.NODE_TEST_CONTEXT)main().catch(e=>{console.error(e);server.close();process.exitCode=1;});

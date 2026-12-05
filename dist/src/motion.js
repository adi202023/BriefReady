import { mountStory } from "./story.js";
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => Array.from(root.querySelectorAll(selector));
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const desktop = matchMedia("(min-width: 768px) and (min-height: 530px)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
const runtime = {scene:null,lenis:null,track:null,section:false,index:0};
const viewport = $(".how-viewport");
const rail = $(".how-track");
const panels = $$(".how-panel");
const digits = $$(".odometer span").map(node=>node.textContent);
const input = $("#request");
const viewAnimations = new Map();
let tabGhost = null;
let rowFrames = null;
let scrollTicket = 0;

function animate(node, frames, options={}) {
  if (!node) return null;
  const simple = reduced.matches ? [{opacity:.72},{opacity:1}] : frames;
  return node.animate(simple,{duration:reduced.matches?140:600,easing:ease,...options,
    ...(reduced.matches?{duration:140,delay:0,easing:"linear",iterations:1}:{})});
}

function keepAnimation(key,node,frames,options={}) {
  viewAnimations.get(key)?.cancel();
  const result=animate(node,frames,options);
  if(result)viewAnimations.set(key,result);
  return result;
}

function splitLines(heading) {
  for(const line of Array.from(heading.children)) {
    const text=line.textContent;
    line.classList.add("split-mask");
    line.replaceChildren();
    for(const token of text.split(/(\s+)/)) {
      if(/^\s+$/.test(token)) line.append(document.createTextNode(token));
      else {
        const word=document.createElement("span");
        word.className="split-word";
        word.textContent=token;
        line.append(word);
      }
    }
  }
}

function splitLetters(wordmark) {
  const text=wordmark.textContent;
  const spoken=document.createElement("span");
  spoken.className="sr-only";
  spoken.textContent=text;
  const mask=document.createElement("span");
  mask.className="split-mask";
  mask.setAttribute("aria-hidden","true");
  for(const char of text) {
    const letter=document.createElement("span");
    letter.className="split-letter";
    letter.textContent=char;
    mask.append(letter);
  }
  wordmark.replaceChildren(spoken,mask);
}

function revealWords(node, delay=0) {
  const words=$$(".split-word",node);
  if(reduced.matches || root.classList.contains("lite")) {
    animate(node,[{opacity:0},{opacity:1}],{duration:140});
    return;
  }
  for(const [i,word] of words.entries()) {
    animate(word,[{transform:"translateY(120%)",opacity:0},{transform:"translateY(0)",opacity:1}],
      {duration:720,delay:delay+i*80,fill:"backwards"});
  }
}

function installReveals() {
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries) {
      if(!isIntersecting)continue;
      observer.unobserve(target);
      if(root.classList.contains("lite") && !target.closest(".workspace-shell")) animate(target,[{opacity:.8},{opacity:1}],{duration:180});
      else if(target.hasAttribute("data-split-lines")) revealWords(target);
      else if(target.hasAttribute("data-split-letters")) {
        if(reduced.matches) animate(target,[{opacity:0},{opacity:1}]);
        else for(const [i,letter] of $$(".split-letter",target).entries()) {
          animate(letter,[{transform:"translateY(112%)",opacity:0},{transform:"translateY(0)",opacity:1}],
            {duration:710,delay:i*55,fill:"backwards"});
        }
      } else if(target.matches("[data-rule]")) {
        if(reduced.matches)continue;
        const rule=document.createElement("i");
        rule.className="rule-draw";
        rule.setAttribute("aria-hidden","true");
        target.append(rule);
        const drawn=animate(rule,[{transform:"scaleX(0)",opacity:1},{transform:"scaleX(1)",opacity:.45}],{duration:860});
        drawn.onfinish=()=>rule.remove();
      } else if(!runtime.track) {
        animate(target,[{opacity:0,transform:"translateY(24px)"},{opacity:1,transform:"translateY(0)"}],{duration:680});
      }
    }
  },{threshold:.17});
  $$("[data-split-lines]:not(#hero-title),[data-split-letters],[data-reveal],[data-rule]").forEach(node=>observer.observe(node));
}

function scrollTo(target, {offset=0,instant=false}={}) {
  if(runtime.lenis) {
    runtime.lenis.scrollTo(target,{offset,immediate:instant,duration:.8,force:true});
  } else if(typeof target==="number") {
    window.scrollTo({top:target,behavior:reduced.matches||instant?"instant":"smooth"});
  } else {
    target.scrollIntoView({block:"start",behavior:reduced.matches||instant?"instant":"smooth"});
  }
}

function installAnchors() {
  for(const link of $$("[data-jump]")) {
    link.addEventListener("click",event=>{
      if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||event.button!==0)return;
      const id=link.hash;
      const target=id?document.getElementById(id.slice(1)):null;
      if(!target)return;
      event.preventDefault();
      const heading=$("h2",target);
      if(heading){
        if(!heading.hasAttribute("tabindex"))heading.tabIndex=-1;
        heading.focus({preventScroll:true});
      }
      if(location.hash!==id)history.pushState(null,"",id);
      scrollTo(target);
    });
  }
}

function setPanel(index, pinned=Boolean(runtime.track)) {
  const first=index===0;
  const last=index===panels.length-1;
  if(runtime.index===index && runtime.section===pinned)return;
  runtime.index=index;
  runtime.section=pinned;
  $("#how-prev").disabled=first;
  $("#how-next").disabled=last;
  const indexLabel=$(".odometer-reel");
  if(pinned) {
    for(const [i,panel] of panels.entries()) panel.inert=i!==index;
    const previous=getComputedStyle(indexLabel).transform;
    const next=`translateY(${-index*1.2}em)`;
    indexLabel.style.transform=next;
    if(previous!=="none")keepAnimation("odometer",indexLabel,[{transform:previous},{transform:next}],{duration:340});
  } else {
    panels.forEach(panel=>{panel.inert=false;});
    indexLabel.style.removeProperty("transform");
    $(".odometer span").textContent=digits[index];
  }
  $(".how-progress i").style.transform=`scaleX(${(index+1)/panels.length})`;
}

function goPanel(index) {
  const next=Math.min(panels.length-1,Math.max(0,index));
  if(runtime.track) {
    const {start,end}=runtime.track;
    scrollTo(start+(end-start)*(next/(panels.length-1)));
  } else if(desktop.matches&&!root.classList.contains("lite")) {
    viewport.scrollTo({left:panels[next].offsetLeft,behavior:reduced.matches?"instant":"smooth"});
  } else {
    scrollTo(panels[next]);
  }
  if(!runtime.track)setPanel(next,false);
}

function createRail(gsap) {
  const contents=panels.map(panel=>$(".how-panel-inner",panel));
  const numbers=$$(".panel-number");
  const skew=contents.map(node=>gsap.quickTo(node,"skewX",{duration:.38,ease:"power3.out"}));
  const drift=numbers.map(node=>gsap.quickTo(node,"x",{duration:.34,ease:"power3.out"}));
  let last=0;
  const tween=gsap.to(rail,{
    x:()=>-viewport.clientWidth*(panels.length-1),ease:"none",
    scrollTrigger:{
      trigger:".how-stage",start:"top top",pin:true,anticipatePin:1,scrub:.52,
      end:()=>"+="+viewport.clientWidth*(panels.length-1),invalidateOnRefresh:true,
      onScrubComplete:()=>skew.forEach(set=>set(0)),
      onUpdate:trigger=>{
        const local=trigger.progress*(panels.length-1);
        const i=Math.round(local);
        setPanel(i,true);
        if(last!==i)skew[last](0);
        skew[i](Math.max(-4,Math.min(4,trigger.getVelocity()/760)));
        drift[i]((local-i)*112);
        last=i;
      },
    },
  });
  runtime.track=tween.scrollTrigger;
  setPanel(0,true);
  const stopSkew=()=>skew.forEach(set=>set(0));
  ScrollTrigger.addEventListener("scrollEnd",stopSkew);
  return ()=>{
    ScrollTrigger.removeEventListener("scrollEnd",stopSkew);
    panels.forEach(panel=>{panel.inert=false;});
    runtime.track=null;
    $$(".odometer span").forEach((node,i)=>{node.textContent=digits[i];});
    setPanel(0,false);
  };
}

function installPanelControls() {
  $("#how-prev").disabled=true;
  $("#how-prev").addEventListener("click",()=>goPanel(runtime.index-1));
  $("#how-next").addEventListener("click",()=>goPanel(runtime.index+1));
  viewport.addEventListener("keydown",event=>{
    if(event.target!==viewport)return;
    const destinations={ArrowLeft:runtime.index-1,ArrowRight:runtime.index+1,Home:0,End:panels.length-1};
    if(event.key in destinations) {event.preventDefault();goPanel(destinations[event.key]);}
  });
  let drag=null;
  viewport.addEventListener("pointerdown",event=>{
    if(!runtime.track||event.button!==0||event.target.closest("button,a,input,textarea"))return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  window.addEventListener("pointerup",event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const dx=event.clientX-drag.x;
    const dy=event.clientY-drag.y;
    if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.3)goPanel(runtime.index+(dx<0?1:-1));
    drag=null;
  });
  viewport.addEventListener("pointercancel",()=>{drag=null;});
  viewport.addEventListener("scroll",()=>{
    if(!runtime.track&&desktop.matches&&!root.classList.contains("lite"))setPanel(Math.round(viewport.scrollLeft/viewport.clientWidth),false);
  },{passive:true});
  const io=new IntersectionObserver(entries=>{
    if(runtime.track||desktop.matches&&!root.classList.contains("lite"))return;
    const item=entries.find(entry=>entry.isIntersecting);
    if(item)setPanel(panels.indexOf(item.target),false);
  },{threshold:.64});
  panels.forEach(panel=>io.observe(panel));
}

function installParseDemo() {
  const controls=$$(".parse-controls button");
  const summary={
    confirmed:"The requested pages are stated explicitly.",
    unclear:"Two possible launch dates need one decision.",
    missing:"The client did not say what counts as sign-off.",
  };
  const update=(state,withMotion)=>{
    for(const button of controls)button.setAttribute("aria-pressed",String(button.dataset.demo===state));
    for(const part of $$("[data-demo-part]"))part.classList.toggle("is-active",part.dataset.demoPart===state);
    const feedback=$("#parse-feedback");
    feedback.textContent=summary[state];
    if(withMotion)keepAnimation("parse",feedback,[{opacity:0,transform:"translateY(6px)"},{opacity:1,transform:"translateY(0)"}],{duration:360});
  };
  controls.forEach(button=>button.addEventListener("click",()=>update(button.dataset.demo,true)));
  update("confirmed",false);
}

function installMarquee(gsap) {
  const marquee=$(".marquee");
  const [band,second]=$$(".marquee-track");
  const opposite=gsap.quickSetter(second,"x","px");
  const wipe=$(".block-wipe");
  gsap.fromTo(wipe,{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 -100% 0 100%)",ease:"none",scrollTrigger:{trigger:marquee,start:"top 95%",end:"bottom 55%",scrub:true}});
  let visible=false,x=0,last=scrollY,width=1,velocity=0,direction=1;
  const setX=gsap.quickSetter(band,"x","px");
  const measure=()=>{
    const next=band.firstElementChild.offsetWidth;
    if(next)width=next;
  };
  measure();
  const resize=new ResizeObserver(measure);
  resize.observe(band);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=scrollY;});
  observer.observe(marquee);
  const tick=(_,delta)=>{
    const y=scrollY;
    const change=y-last;
    last=y;
    if(!visible)return;
    if(Math.abs(change)>.1)direction=Math.sign(change);
    velocity+=(Math.min(5,Math.abs(change)*.3)-velocity)*.1;
    x+=direction*(.38+velocity)*Math.min(delta/16.67,2);
    const offset=((x%width+width)%width);
    setX(-offset);opposite(offset-width);
  };
  return {frame:tick,stop(){
    observer.disconnect();resize.disconnect();
    gsap.set([band,second],{clearProps:"transform"});
  }};
}

function installPointer(gsap) {
  const dot=$(".cursor-dot");
  const ring=$(".cursor-ring");
  const magnets=$$("[data-magnet]");
  const targets=magnets.map(node=>({
    node,box:null,
    moveX:gsap.quickTo(node,"x",{duration:.38,ease:"power3.out"}),
    moveY:gsap.quickTo(node,"y",{duration:.38,ease:"power3.out"}),
  }));
  let mode="";
  let x=0,y=0;
  let lastDark=false;
  let pending=false;
  const setDotX=gsap.quickSetter(dot,"x","px");
  const setDotY=gsap.quickSetter(dot,"y","px");
  const ringX=gsap.quickTo(ring,"x",{duration:.26,ease:"power3.out"});
  const ringY=gsap.quickTo(ring,"y",{duration:.26,ease:"power3.out"});
  const changeMode=(next)=>{
    if(next===mode)return;
    mode=next;
    ring.dataset.mode=mode;
    ring.firstElementChild.textContent=mode==="open"?"OPEN":"Review";
    gsap.to(ring,{scaleX:mode==="text"?.29:["open","review"].includes(mode)?2.08:mode==="button"?1.3:1,
      scaleY:mode==="text"?.8:["open","review"].includes(mode)?1.52:mode==="button"?1.3:1,
      duration:.22,ease:"power3.out",overwrite:"auto"});
  };
  const hide=()=>{
    root.classList.remove("cursor-active");
    targets.forEach(item=>{item.moveX(0);item.moveY(0);});
  };
  const measure=()=>{
    pending=false;
    for(const item of targets) {
      const box=item.node.getBoundingClientRect();
      item.box={x:box.left+box.width/2-(Number(gsap.getProperty(item.node,"x"))||0),
        y:box.top+box.height/2-(Number(gsap.getProperty(item.node,"y"))||0)};
    }
  };
  const measureSoon=()=>{
    if(pending)return;
    pending=true;
    requestAnimationFrame(measure);
  };
  const move=event=>{
    if(event.pointerType!=="mouse"||$("dialog[open]")||!finePointer.matches){hide();return;}
    if(!root.classList.contains("cursor-active")){
      gsap.set(ring,{x:event.clientX-16,y:event.clientY-16,scale:1});
      root.classList.add("cursor-active");
    }
    x=event.clientX;y=event.clientY;
    setDotX(x-2.5);setDotY(y-2.5);ringX(x-16);ringY(y-16);
    const element=event.target;
    const dark=Boolean(element.closest?.(".workspace-shell"));
    if(dark!==lastDark) {
      dot.toggleAttribute("data-dark",dark);ring.toggleAttribute("data-dark",dark);lastDark=dark;
    }
    const next=element.closest?.("textarea,input[type=text]")?"text":
      element.closest?.("[data-cursor=open]")?"open":element.closest?.("[data-cursor=review]")?"review":
      element.closest?.("button,a")?"button":"default";
    changeMode(next);
    for(const item of targets) {
      if(!item.box)continue;
      const dx=x-item.box.x;
      const dy=y-item.box.y;
      const inside=Math.hypot(dx,dy)<80;
      item.moveX(inside?dx*.18:0);
      item.moveY(inside?dy*.18:0);
    }
  };
  measure();
  window.addEventListener("pointermove",move,{passive:true});
  document.documentElement.addEventListener("pointerleave",hide);
  window.addEventListener("keydown",hide);
  window.addEventListener("blur",hide);
  window.addEventListener("scroll",measureSoon,{passive:true});
  window.addEventListener("resize",measureSoon);
  return ()=>{
    hide();
    window.removeEventListener("pointermove",move);
    document.documentElement.removeEventListener("pointerleave",hide);
    window.removeEventListener("keydown",hide);
    window.removeEventListener("blur",hide);
    window.removeEventListener("scroll",measureSoon);
    window.removeEventListener("resize",measureSoon);
    gsap.set([dot,ring,...magnets],{clearProps:"transform"});
  };
}

let slowFrames = false;
let dependencyPromise;
function lightweight() {
  return !desktop.matches || reduced.matches || navigator.hardwareConcurrency <= 4 ||
    slowFrames || new URLSearchParams(location.search).get("motion") === "lite";
}

function startScenes() {
  const {gsap, ScrollTrigger, Lenis} = window;
  const full = !lightweight() && Boolean(gsap && ScrollTrigger);
  if (runtime.scene && full) return;
  runtime.scene?.finish();
  runtime.scene = null;
  root.classList.toggle("lite", !full);
  if (!full) return;
  gsap.registerPlugin(ScrollTrigger);
  root.dataset.motion = "full";
  const cleaners = [];
  const context = gsap.context(() => {
    const story = mountStory(gsap, scrollTo);
    const ribbon = installMarquee(gsap);
    const lenis = Lenis ? new Lenis({duration:.86,smoothWheel:true,anchors:false}) : null;
    runtime.lenis = lenis;
    lenis?.on("scroll", ScrollTrigger.update);
    const tick = (time, delta) => {
      lenis?.raf(time*1000);
      story.frame(); ribbon.frame(time,delta);
    };
    gsap.ticker.add(tick);
    cleaners.push(()=>gsap.ticker.remove(tick), story.stop, ribbon.stop, createRail(gsap));
    if (finePointer.matches) cleaners.push(installPointer(gsap));
    if (lenis) cleaners.push(()=>{lenis.destroy();runtime.lenis=null;});
  });
  runtime.scene = {finish() {
    cleaners.forEach(stop=>stop());context.revert();
    delete root.dataset.motion;ScrollTrigger.refresh();
  }};
  document.fonts.ready.then(()=>ScrollTrigger.refresh());
  if (location.hash === "#workspace" || location.hash === "#how") {
    requestAnimationFrame(()=>scrollTo($(location.hash),{instant:true}));
  }
}

function script(url) {
  return new Promise(resolve => {
    const node=document.createElement("script");
    node.src=url;node.onload=()=>resolve(true);node.onerror=()=>resolve(false);
    document.head.append(node);
  });
}
async function configure() {
  if (lightweight()) {startScenes();return;}
  if (!dependencyPromise) dependencyPromise = (async()=>{
    if (!await script("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js") || !window.gsap) return;
    await Promise.all([
      script("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"),
      script("https://cdn.jsdelivr.net/npm/lenis@1.1.20/dist/lenis.min.js")
    ]);
  })();
  await dependencyPromise;
  startScenes();
}

function sampleFrames() {
  if (lightweight()) return;
  let first, frames=0;
  function sample(now) {
    if (document.hidden) {first=undefined;frames=0;requestAnimationFrame(sample);return;}
    first ??= now;
    if (frames++ < 60) {requestAnimationFrame(sample);return;}
    slowFrames = 60000 / (now-first) < 50;
    if (slowFrames) startScenes();
  }
  requestAnimationFrame(sample);
}

function syncNumbers() {
  const gutter=$("#editor-lines");
  const info=getComputedStyle(input);
  const available=input.clientWidth-parseFloat(info.paddingLeft)-parseFloat(info.paddingRight);
  const cols=Math.max(1,Math.floor(available/(parseFloat(info.fontSize)*.602)));
  gutter.textContent=input.value.split("\n").map((line,i)=>{
    let rendered=1, position=0;
    for(const word of line.split(/(?<=\s)|(?=\s)/)) {
      const length=Array.from(word).length;
      if(position && length<=cols && position+length>cols){rendered++;position=0;}
      position+=length;
      if(position>cols){
        rendered+=Math.floor((position-1)/cols);
        position=(position-1)%cols+1;
      }
    }
    return String(i+1).padStart(2,"0")+"\n".repeat(rendered);
  }).join("").trimEnd();
  gutter.style.transform=`translateY(${-input.scrollTop}px)`;
}

function syncUnderline(control, motion=true) {
  const underline=$(".tab-underline");
  if(!control||!underline||control.getClientRects().length===0)return;
  if(reduced.matches){
    delete root.dataset.uiMotion;
    return;
  }
  const before=getComputedStyle(underline).transform;
  root.dataset.uiMotion="true";
  const after=`translateX(${control.offsetLeft}px) scaleX(${control.offsetWidth})`;
  underline.style.transform=after;
  if(motion&&before!=="none")keepAnimation("tab",underline,[{transform:before},{transform:after}],{duration:250});
}

function snapshotGhost(node) {
  const ghost=node.cloneNode(true);
  ghost.removeAttribute("id");
  ghost.removeAttribute("role");
  ghost.removeAttribute("aria-labelledby");
  ghost.setAttribute("aria-hidden","true");
  ghost.inert=true;
  ghost.querySelectorAll("[id]").forEach(child=>child.removeAttribute("id"));
  return ghost;
}

function tabBefore(panel) {
  if(!panel||panel.hidden||reduced.matches)return;
  tabGhost?.remove();
  tabGhost=snapshotGhost(panel);
  tabGhost.classList.add("fade-ghost");
  panel.parentNode.append(tabGhost);
}

function changeTab({control,changed}) {
  syncUnderline(control,changed);
  if(!changed)return;
  const panel=document.getElementById(control.getAttribute("aria-controls"));
  animate(panel,[{opacity:.45,transform:"translateY(12px)"},{opacity:1,transform:"translateY(0)"}],{duration:265});
  if(tabGhost){
    const ghost=tabGhost;
    tabGhost=null;
    animate(ghost,[{opacity:1,transform:"translateY(0)"},{opacity:0,transform:"translateY(-8px)"}],{duration:195})
      .onfinish=()=>ghost.remove();
  }
}

function playReview(findings) {
  if(!reduced.matches) {
    const line=$(".scan-line");
    const height=input.offsetHeight;
    keepAnimation("scan",line,[{transform:"translateY(0)",opacity:0},{transform:`translateY(${height*.12}px)`,opacity:1,offset:.12},
      {transform:`translateY(${height}px)`,opacity:0}],{duration:700});
    keepAnimation("editor",input,[{opacity:1},{opacity:.65,offset:.24},{opacity:1}],{duration:630});
  }
  for(const [i,card] of Array.from(findings.children).slice(0,18).entries()) {
    animate(card,[{opacity:0,transform:"translateY(12px)"},{opacity:1,transform:"translateY(0)"}],
      {duration:360,delay:reduced.matches?0:Math.min(i*35,245),fill:"backwards"});
  }
}

function flashQuote(mark) {
  if(!mark)return;
  if(reduced.matches){
    animate(mark,[{opacity:.55},{opacity:1}]);
    return;
  }
  const line=document.createElement("i");
  line.setAttribute("aria-hidden","true");
  mark.append(line);
  animate(line,[{opacity:1,transform:"scale(1)"},{opacity:0,transform:"scale(1.08,1.55)"}],{duration:700}).onfinish=()=>line.remove();
}

function listBefore({container,row,removed}) {
  if(reduced.matches)return;
  const rows=$$(".check-row",container);
  rowFrames=rows.map(node=>node.getBoundingClientRect());
  if(!removed||!row)return;
  const box=rowFrames[rows.indexOf(row)];
  const ghost=snapshotGhost(row);
  ghost.style.cssText=`position:fixed;z-index:7;left:${box.left}px;top:${box.top}px;width:${box.width}px;pointer-events:none;`;
  document.body.append(ghost);
  animate(ghost,[{opacity:1,transform:"scaleY(1)",clipPath:"inset(0)"},{opacity:0,transform:"scaleY(.68)",clipPath:"inset(46% 0 46% 0)"}],
    {duration:240}).onfinish=()=>ghost.remove();
}

function listAfter({container,index,removed}) {
  const rows=$$(".check-row",container);
  const old=rowFrames;
  rowFrames=null;
  if(reduced.matches||!old){
    if(!removed)animate(rows[index],[{opacity:0},{opacity:1}]);
    return;
  }
  const next=rows.map(node=>node.getBoundingClientRect());
  for(const [i,row] of rows.entries()) {
    if(!removed&&i===index) {
      animate(row,[{opacity:0,transform:"scaleY(.74)",clipPath:"inset(43% 0)"},{opacity:1,transform:"scaleY(1)",clipPath:"inset(0)"}],{duration:350});
      continue;
    }
    const prior=old[removed&&i>=index?i+1:i];
    if(prior) {
      const dy=prior.top-next[i].top;
      if(dy)animate(row,[{transform:`translateY(${dy}px)`},{transform:"translateY(0)"}],{duration:320});
    }
  }
}

const copyTimers=new WeakMap();
function showCopied(message) {
  const selector={"Brief and checklist copied.":"#copy-brief","Client questions copied.":"#copy-questions"}[message];
  if(!selector)return;
  const button=$(selector);
  const label=$(".copy-label",button);
  clearTimeout(copyTimers.get(button));
  $(".copy-wipe",button)?.remove();
  label.textContent="Copied ✓";
  button.classList.add("copy-success");
  const wipe=document.createElement("i");
  wipe.className="copy-wipe";
  wipe.setAttribute("aria-hidden","true");
  button.prepend(wipe);
  animate(wipe,[{clipPath:"inset(0 100% 0 0)",opacity:1},{clipPath:"inset(0 0% 0 0)",opacity:1}],{duration:340});
  copyTimers.set(button,setTimeout(()=>{
    wipe.remove();
    label.textContent=button.getAttribute("aria-label");
    button.classList.remove("copy-success");
  },1500));
}

function installExamplePreviews() {
  const preview=$("#example-preview");
  for(const button of $$("[data-example-text]")){
    const reveal=()=>{
      preview.textContent=button.dataset.exampleText;
      keepAnimation("example",preview,[{clipPath:"inset(0 100% 0 0)",opacity:1},{clipPath:"inset(0 0% 0 0)",opacity:1}],
        {duration:690,easing:"steps(26, end)"});
    };
    const hide=()=>{preview.textContent="";};
    button.addEventListener("pointerenter",reveal);
    button.addEventListener("focus",reveal);
    button.addEventListener("pointerleave",hide);
    button.addEventListener("blur",hide);
  }
}

window.addEventListener("briefready:view",event=>{
  const {detail}=event;
  switch(detail.type){
    case "input": syncNumbers(); break;
    case "tab-before": tabBefore(detail.panel); break;
    case "tab": changeTab(detail); break;
    case "review": playReview(detail.findings); break;
    case "quote": flashQuote(detail.mark); break;
    case "list-before": listBefore(detail); break;
    case "list-after": listAfter(detail); break;
    case "tick":
      animate(detail.tick,[{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)"}],{duration:285});
      break;
    case "toast":
      showCopied(detail.message);
      keepAnimation("toast",detail.status,[{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"translateY(0)"}],{duration:250});
      break;
  }
});

window.addEventListener("briefready:focus",event=>{
  event.preventDefault();
  const {node}=event.detail;
  const rect=node.getBoundingClientRect();
  if(rect.top<18||rect.bottom>innerHeight-15){
    if(runtime.lenis)scrollTo(node,{offset:-Math.round(innerHeight*.29)});
    else node.scrollIntoView({block:"center",behavior:reduced.matches?"instant":"smooth"});
  }
});

$$("[data-split-lines]").forEach(splitLines);
$$("[data-split-letters]").forEach(splitLetters);
installReveals();
installAnchors();
installPanelControls();
installParseDemo();
installExamplePreviews();

syncNumbers();

let sizeScheduled=false;
const resizeWorkspace=()=>{
  if(sizeScheduled)return;
  sizeScheduled=true;
  requestAnimationFrame(()=>{
    sizeScheduled=false;
    syncNumbers();
    syncUnderline($('[role="tab"][aria-selected="true"]'),false);
  });
};
new ResizeObserver(resizeWorkspace).observe(input);
new ResizeObserver(resizeWorkspace).observe($(".result-tabs"));
input.addEventListener("scroll",()=>{
  if(scrollTicket)return;
  scrollTicket=requestAnimationFrame(()=>{
    scrollTicket=0;
    $("#editor-lines").style.transform=`translateY(${-input.scrollTop}px)`;
  });
},{passive:true});

for(const query of [reduced,desktop,finePointer]) query.addEventListener("change",()=>{
  resizeWorkspace();configure();
});
configure();
if(document.readyState==="complete")sampleFrames();
else window.addEventListener("load",sampleFrames,{once:true});

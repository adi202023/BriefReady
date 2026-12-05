// The illustration is a sample correspondence. It never reads or writes the real brief.
const stage = document.querySelector(".story-stage");
const one = selector => stage.querySelector(selector);
const all = selector => [...stage.querySelectorAll(selector)];
const starts = [0, 15, 35, 60, 80, 95];
const stops = [0, .245, .52, .70, .91];
const buttons = all("[data-step]");
const captions = all(".caption-mask span");
const counts = all(".live-counts b");
const trays = all(".story-tray b");
const titles = all(".scene-title");
const countLabel = one(".chapter-count");
const pad = number => String(number).padStart(2, "0");
let active = -1;
let navigate = null;

function selectScene(index) {
  if (active === index) return;
  active = index;
  buttons.forEach((button, i) => {
    if (i === Math.min(index, 4)) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  titles.forEach((title, i) => title.setAttribute("aria-hidden", String(i !== index)));
  countLabel.textContent = pad(Math.min(index + 1, 5)) + " / 05";
}

function setCounts(values) {
  values.forEach((number, i) => {
    const next = pad(number);
    if (counts[i].textContent !== next) counts[i].textContent = trays[i].textContent = next;
  });
}

const staticCards = [stage, ...document.querySelectorAll(".static-scene")];
const staticObserver = new IntersectionObserver(entries => {
  if (navigate) return;
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const index = staticCards.indexOf(entry.target);
    buttons.forEach((b, i) => i === index ? b.setAttribute("aria-current","step") : b.removeAttribute("aria-current"));
    if (index && !entry.target.dataset.seen) {
      entry.target.animate([{opacity:.75},{opacity:1}], {duration:220});
      entry.target.dataset.seen = "true";
    }
  }
}, {rootMargin:"-15% 0px -25% 0px"});
staticCards.forEach(card => staticObserver.observe(card));
buttons.forEach((button, i) => button.addEventListener("click", () => {
  if (navigate) navigate(stops[i]);
  else staticCards[i].scrollIntoView({block:"start",behavior:"instant"});
}));
selectScene(0);

export function mountStory(gsap, scrollTo) {
  const plate = one(".plate");
  const chat = all(".chat");
  const tray = all(".story-tray");
  const props = Object.fromEntries(all("[data-prop]").map(node => [node.dataset.prop,node]));
  const joints = Object.fromEntries(all("[data-joint]").map(node => [node.dataset.joint,node]));
  // Keep joint pivots in the drawing's local coordinates, including on resize.
  const pivots={head:"102 80",upper:"77 96",lower:"63 132",right:"128 96",legA:"121 163",legB:"87 163"};
  const rotate=(joint,angle)=>({transform:`rotate(${angle} ${pivots[joint]})`});
  const stretch=(y,scale)=>({transform:`translate(0 ${y}) scale(1 ${scale}) translate(0 ${-y})`});
  for(const joint of Object.keys(pivots)){
    gsap.set(joints[joint],{attr:rotate(joint,joint==="right"?-8:0)});
  }
  gsap.set(joints.torso,{attr:stretch(165,1)});
  gsap.set(joints.eyes,{attr:stretch(55,1)});
  gsap.set(joints.brows,{attr:{transform:"translate(0 0)"}});
  const tl = gsap.timeline({defaults:{ease:"power2.inOut"},scrollTrigger:{
    id:"studio-story",trigger:"#hero-scene",pin:stage,start:"top top",
    end:()=>"+="+Math.round(innerHeight*5),scrub:.6,invalidateOnRefresh:true,anticipatePin:1
  }});
  const add = (node, vars, time) => tl.to(node, vars, time);
  const state = {time:0,notice:1,c:0,u:0,m:0,letters:0};
  const message = one(".ask-card>span");
  const question = message.textContent;
  const notification = one(".deadline b");
  let previousLetters = -1;
  add(state,{time:100,duration:100,ease:"none",onUpdate:()=>{
    let i=starts.length-1;
    while (i>0 && state.time<starts[i]) i--;
    selectScene(i);
    setCounts([state.c,state.u,state.m].map(Math.round));
    const n=pad(Math.round(state.notice));
    if(notification.textContent!==n)notification.textContent=n;
    const length=Math.round(state.letters);
    if(length!==previousLetters){message.textContent=question.slice(0,length);previousLetters=length;}
  }},0);
  gsap.set(titles.slice(1),{autoAlpha:0});
  gsap.set(captions.slice(1),{autoAlpha:0});
  for(let i=1;i<starts.length;i++){
    const at=starts[i];
    add([titles[i-1],captions[i-1]],{autoAlpha:0,y:-10,duration:.8},at-1.7);
    tl.fromTo([titles[i],captions[i]],{autoAlpha:0,y:12},{autoAlpha:1,y:0,duration:.9},at-.9);
  }
  add(one(".outline-copy"),{yPercent:-16,duration:82},4);
  chat.slice(0,3).forEach((node,i)=>{if(i===2)tl.fromTo(node,{x:60,opacity:0},{x:0,opacity:1,duration:2.8},i*2);});
  chat.slice(3).forEach((node,i)=>tl.fromTo(node,{x:85,opacity:0},{x:0,opacity:1,duration:2.1},8+i*2.1));
  add(one(".cloud"),{rotation:-3,transformOrigin:"55% 54%",duration:6},13);
  add(one(".chaos-marks"),{opacity:1,y:-6,duration:1.6},13.2);
  add(one(".deadline"),{opacity:1,rotation:4,duration:1.4},13.4);
  add(one(".deadline"),{opacity:.66,repeat:3,yoyo:true,duration:1.5},18);
  add(state,{notice:14,duration:10},16);
  chat.forEach((node,i)=>add(node,{x: i%2?8:-10,y:i%2?-6:5,rotation:(i%3-1)*3,duration:2.5+i*.12,repeat:3,yoyo:true},16+i*.2));
  function pose(at,head,brow,upper,lower,right,duration=2.6) {
    add(joints.head,{attr:rotate("head",head),duration},at);
    add(joints.brows,{attr:{transform:`translate(0 ${brow})`},duration},at);
    add(joints.upper,{attr:rotate("upper",upper),duration},at);
    add(joints.lower,{attr:rotate("lower",lower),duration},at);
    add(joints.right,{attr:rotate("right",right),duration},at);
  }
  pose(13,-12,-3,22,52,-22);
  pose(28,-5,-1,-6,95,-8);
  pose(33,-8,-2,-10,150,-4);
  add(props.glass,{opacity:1,duration:1},33);
  add([one(".deadline"),one(".chaos-marks")],{opacity:0,duration:1.4},32.4);
  add(one(".cloud"),{rotation:0,duration:1.5},33);
  const sweep=one(".sweep");
  add(sweep,{opacity:1,duration:.45},34);
  add(sweep,{y:()=>plate.clientHeight*.66,duration:3.5},34.45);
  add(sweep,{opacity:0,duration:.6},37.5);
  // Recalculate destinations only on setup / refresh, never on a scroll frame.
  const destinations = [1,1,1,0,1,0];
  const layout = [];
  function measure() {
    const height=plate.clientHeight;
    for(const [i,node] of chat.entries()){
      const item=tray[destinations[i]];
      layout[i]={x:plate.clientWidth*.06+item.offsetWidth*.3-node.offsetLeft,
        y:height*.3+item.offsetTop+item.offsetHeight*.5-node.offsetTop};
    }
  }
  measure();
  window.ScrollTrigger.addEventListener("refreshInit",measure);
  add(one(".tray-set"),{opacity:1,duration:1.2},36);
  chat.forEach((node,i)=>{
    const label=document.createElement("small");
    label.className="chat-tag s"+destinations[i];
    label.textContent=destinations[i]?"UNCLEAR":"CONFIRMED";
    node.firstElementChild.append(label);
    tl.fromTo(label,{opacity:0},{opacity:1,duration:.5},34+i*.14);
    add(node,{x:()=>layout[i].x,y:()=>layout[i].y,scale:.45,opacity:0,rotation:0,duration:2.2},37+i*.38);
  });
  add(state,{c:4,u:4,m:1,duration:4.5},36);
  add(one(".date-note"),{opacity:1,duration:1},42);
  tl.fromTo(one(".date-note span:first-child"),{x:-32},{x:0,duration:1.6},42);
  tl.fromTo(one(".date-note span:nth-child(2)"),{x:32},{x:0,duration:1.6},42);
  add(one(".date-note"),{x:3,repeat:3,yoyo:true,duration:.22},43.6);
  all(".date-circle path").forEach((arc,i)=>{
    tl.fromTo(arc,{rotation:180,svgOrigin:"65 18"},{rotation:0,duration:1,ease:"none"},44.2+i);
  });
  add([one(".tray-set"),one(".date-note"),props.glass],{opacity:0,duration:1.3},57.5);
  pose(57,3,0,14,97,-5);
  add(props.board,{opacity:1,duration:1},59);
  tl.fromTo(one(".check-card"),{opacity:0,x:38,y:26,scale:.8},{opacity:1,x:0,y:0,scale:1,duration:1.7},58.3);
  all(".check-card i").forEach((node,i)=>tl.fromTo(node,{opacity:0,scale:.4},{opacity:1,scale:1,duration:.9},60+i*.8));
  tl.fromTo(one(".ask-card"),{opacity:0,y:18},{opacity:1,y:0,duration:1.6},63);
  add(state,{letters:question.length,duration:5,ease:"none"},64);
  add(one(".recipient"),{opacity:1,duration:1},72);
  add(one(".ask-card"),{scale:.12,opacity:0,rotation:-13,duration:1.4},74);
  add(one(".plane"),{opacity:1,duration:.4},75);
  add(one(".plane"),{x:()=>plate.clientWidth*.55,y:()=>-plate.clientHeight*.44,rotation:-25,duration:2.6},75.4);
  add([one(".plane"),one(".recipient"),one(".check-card"),props.board],{opacity:0,duration:1},78);
  tl.fromTo(one(".answer-card"),{opacity:0,x:90},{opacity:1,x:0,duration:1.5},78.5);
  add(one(".dock"),{opacity:1,duration:.75},79.8);
  tl.fromTo(one(".answer-card b"),{y:0},{y:()=>plate.clientHeight*.21,opacity:0,duration:1.05},81);
  add(one(".dock-answer"),{opacity:1,duration:.5},81.8);
  tl.fromTo(one(".dock-answer i"),{scaleX:0},{scaleX:1,duration:.6},82.1);
  add(state,{c:9,u:0,m:0,duration:2},81);
  pose(82,-2,0,5,157,-8);
  add(props.thumb,{opacity:1,duration:.7},83);
  tl.fromTo(one(".stamp"),{opacity:0,scale:1.4,rotation:-13},{opacity:1,scale:1,rotation:-5,duration:1.4},84);
  pose(93,9,0,12,-15,-6);
  add(props.thumb,{opacity:0,duration:.6},93);
  add(props.point,{opacity:1,duration:.7},93.6);
  add(one(".studio-cta"),{scale:1.045,repeat:1,yoyo:true,duration:1},95);
  navigate=p=>scrollTo(tl.scrollTrigger.start+(tl.scrollTrigger.end-tl.scrollTrigger.start)*p);
  // Ambient motion uses GSAP's own clock and sleeps when the stage leaves view.
  const ambient=gsap.timeline({paused:true,repeat:-1});
  ambient.to(joints.torso,{attr:stretch(165,1.01),duration:2,yoyo:true,repeat:1,ease:"sine.inOut"},0);
  ambient.to(joints.eyes,{attr:stretch(55,.1),duration:.09,yoyo:true,repeat:1},3.6);
  const walk=gsap.timeline({paused:true});
  walk.from(one(".walker"),{x:-65,duration:1.2,ease:"power2.out"},0);
  [joints.legA,joints.legB].forEach((leg,i)=>{
    const joint=i?"legB":"legA";
    walk.fromTo(leg,{attr:rotate(joint,i?8:-8)},{attr:rotate(joint,i?-8:8),duration:.24,repeat:3,yoyo:true,ease:"sine.inOut"},0);
    walk.to(leg,{attr:rotate(joint,0),duration:.24},.96);
  });
  const eyeX=gsap.quickTo(joints.pupils,"x",{duration:.2});
  const eyeY=gsap.quickTo(joints.pupils,"y",{duration:.2});
  const nudges=all(".nudge").map(node=>({node,x:gsap.quickTo(node,"x",{duration:.3}),y:gsap.quickTo(node,"y",{duration:.3})}));
  let pointer=null, visible=false;
  function move(e){if(e.pointerType==="mouse")pointer={x:e.clientX,y:e.clientY};}
  function reset(){pointer=null;eyeX(0);eyeY(0);nudges.forEach(n=>{n.x(0);n.y(0);});}
  function frame(){
    if(!visible||!pointer)return;
    const {x,y}=pointer;pointer=null;
    const box=plate.getBoundingClientRect();
    const clamp=gsap.utils.clamp(-4,4);
    eyeX(clamp((x-box.left-box.width*.72)/30));eyeY(clamp((y-box.top-box.height*.39)/32));
    if(state.time>38)return;
    const centers=chat.map(node=>node.getBoundingClientRect());
    centers.forEach((b,i)=>{
      const dx=b.left+b.width/2-x,dy=b.top+b.height/2-y,d=Math.hypot(dx,dy);
      const pull=Math.max(0,1-d/140)*14/(d||1);
      nudges[i].x(dx*pull);nudges[i].y(dy*pull);
    });
  }
  const io=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible){ambient.play();walk.play();}else{ambient.pause();walk.pause();}
  });
  io.observe(stage);stage.addEventListener("pointermove",move);stage.addEventListener("pointerleave",reset);
  return {frame, stop(){
    navigate=null;io.disconnect();ambient.kill();walk.kill();
    stage.removeEventListener("pointermove",move);stage.removeEventListener("pointerleave",reset);
    window.ScrollTrigger.removeEventListener("refreshInit",measure);
    all(".chat-tag").forEach(n=>n.remove());message.textContent=question;selectScene(0);setCounts([0,0,0]);
  }};
}

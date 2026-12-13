import { POSES, pose as poseRig, stride } from "./rig.js";

// Landing walk. A freelancer follows a hand-drawn trail down the page as
// you scroll: his place on the trail comes from scroll position through
// path.getPointAtLength, so scrolling up walks him back. No libraries, no
// network, no scroll-jacking: the page scrolls normally and only transform
// and opacity change on the walker.

const STOP_SPACING_VH = 80; // scroll distance between two stops (CSS --stop-spacing)
const WALK_END_VH = 50; // trail after the last stop, ending at the workspace door
const SLOW_FRAME_MS = 40; // lite mode when 1 frame in 10 is slower than this (under ~25 fps; a steady 30 fps keeps the walk)
const END_GAP_VH = 0.12; // the door's feet line, this far above the end of the walk
const WALK_SPEED_PX = 150; // trail pixels per full stride of the walk cycle
const CAMERA = { full: 0.58, narrow: 0.72 }; // where his feet sit in the viewport
const LAG_VH = 0.22; // he may trail the camera by at most this much while easing
const STOP_ZONE = 0.2; // share of the stop spacing in which he takes the stop pose

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 767px)");
const fine = matchMedia("(hover: hover) and (pointer: fine)");
const walk = $("#walk");
const world = $(".walk-world");
const walker = $(".walker");
const rig = $(".rig", walker);
const ghost = $(".trail-ghost");
const ink = $(".trail-ink");
const reveal = $(".trail-reveal");
const trail = $(".trail");
const propsBox = $(".walk-props");
// Ambient scenery: a separate layer, so it can be dropped without touching the props.
const sceneBox = document.createElement("div");
sceneBox.className = "walk-scene";
propsBox.after(sceneBox);
let sceneData = null;
const door = $(".walk-door");
const stops = $$(".stop", walk);
// The hero's live preview card: he starts at its bottom-right corner.
const flowBox = $("#hero-flow");
// His speech bubble at the start: what the sorting area found, in his words.
const say = $(".walker-say");
let heroPose = window.__heroPose ?? null;

let lite = new URLSearchParams(location.search).get("motion") === "lite" || (navigator.hardwareConcurrency || 8) <= 4;
const simple = () => lite || narrow.matches || reduced.matches;

const STOP_POSES = ["phone", "glass", "board", "send"];
const EASE_S = 0.14; // pose easing time constant: about 0.45s to settle
const THUMB_MS = 1200; // at the door: thumbs-up first, then point at the workspace
const WAVE_MS = 2400; // at stop 4 the free arm waves this long

let geo = null;
let cur = null;
let lastLen = null;
let dist = 0;
let face = 1;
let raf = 0;
let lastScroll = 0;
let entering = 0;
let poseName = "neutral";
let poseSince = 0;
let lastNow = 0;
let inView = true;
const STILL = { legL: 0, legR: 0, armL: 0, armR: 0, bob: 0, sway: 0, shadow: 1 };
const J = { armL: 0, armR: 0, legL: 0, legR: 0, head: 0, headX: 0, bob: 0, sway: 0, down: 0, shadow: 1 };
const look = { r: 0, x: 0 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function svgEl(tag, attrs) {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}
// Around each stop, in the space nobody uses: paper tags with the sample's
// own words drifting beside the card, a slowly turning ring with marks rising
// out of it, and a paper plane taking a question to the client. Decoration
// only (the layer is aria-hidden); it moves with transform and opacity.
// specimen.js fills the stop cards with real output and provides the scenery.
// It is its own <script> just before this one, never a static import: if it
// fails (or a stale copy is cached), the walk and the character keep working
// with the placeholders. Normally it has already run, so the first layout has
// everything; the import below is only a fallback and lays out once more.
let scenery = null,
  sceneLoad = null;
const readyScenery = () => (typeof window.__specimen?.scenery === "function" ? window.__specimen.scenery : null);
function loadScenery() {
  sceneLoad ??= import("./specimen.js")
    .then((m) => {
      scenery = typeof m.scenery === "function" ? m.scenery : null;
      if (scenery) relayout();
    })
    .catch((e) => console.warn("BriefReady: scenery skipped", e));
}
function buildScene(W, easy) {
  sceneBox.replaceChildren();
  if (easy || !geo) return;
  scenery ??= readyScenery();
  if (!scenery) return loadScenery();
  sceneData ??= scenery();
  const at = (cls, x, y, extra = {}) => {
    const n = document.createElement("span");
    n.className = cls;
    n.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    for (const [k, v] of Object.entries(extra)) n.style.setProperty(k, v);
    sceneBox.append(n);
    return n;
  };
  const text = (parent, cls, t) => {
    const n = document.createElement("span");
    n.className = cls;
    n.textContent = t;
    parent.append(n);
    return n;
  };
  geo.stops.forEach((s, i) => {
    const d = sceneData[i];
    const card = stops[i];
    if (!d || !card) return;
    const cl = card.offsetLeft, cw = card.offsetWidth, ct = card.offsetTop, ch = card.offsetHeight;
    const cardRight = cl + cw / 2 > s.x;
    // 0 · a soft glow behind the card that slowly breathes.
    const gw = Math.round(cw * 1.6);
    text(at("scene-halo", cl + cw / 2 - gw / 2, ct + ch / 2 - gw / 2, { "--s": gw + "px", "--d": -i * 2.5 + "s" }), "scene-glow", "");
    // 1 · tags beside the card, on its far side, when there is room.
    const lo = cardRight ? cl + cw + 48 : 32;
    const hi = cardRight ? W - 32 : cl - 48;
    const tw = Math.min(230, hi - lo);
    if (tw >= 150)
      d.tags.forEach(([mark, t], k) => {
        const x = cardRight ? lo + (hi - lo - tw) * (k ? 0.75 : 0.2) : lo + (hi - lo - tw) * (k ? 0.25 : 0.8);
        const n = at("scene-tag", x, ct + 6 + k * 92, { "--w": tw + "px", "--r": (k ? 2.5 : -2) + "deg", "--d": -k * 2.2 - i * 0.7 + "s" });
        const f = text(n, "scene-float", "");
        text(f, "scene-mark", mark);
        text(f, "scene-text", t);
      });
    // 2 · a ring on the trail's outer side, below the signpost, marks rising from it.
    const out = s.x < W / 2 ? -1 : 1;
    const rx = Math.min(Math.max(s.x + out * 0.15 * W, 80), W - 80);
    const ry = s.y + 70;
    const ring = at("scene-ring", rx - 60, ry - 60, { "--d": -i * 6 + "s" });
    ring.innerHTML = '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="56"/><circle cx="60" cy="60" r="38"/></svg>';
    for (let k = 0; k < 3; k++) text(at("scene-rise", rx - 14 + (k - 1) * 26, ry - 14, { "--d": -k * 1.5 - i * 0.4 + "s" }), "", d.mark);
    // 3 · a paper plane leaving the trail below the card, toward the client side.
    if (d.plane) {
      const dir = cardRight ? 1 : -1;
      const span = Math.min(0.32 * W, 420);
      const px = cardRight ? cl + cw * 0.15 : cl + cw * 0.85 - 150;
      const p = at("scene-plane", px, ct + ch + 70, { "--dx": dir * span + "px", "--d": -i * 2 + "s", "--flip": dir });
      const body = text(p, "scene-plane-body", "");
      body.innerHTML = '<svg viewBox="0 0 40 28"><path d="M2 14 38 2 26 26 19 17z"/><path d="M19 17 38 2"/></svg>';
      text(p, "scene-plane-tag", d.plane);
    }
  });
}
function prop(name, x, y, w, label) {
  const box = document.createElement("span");
  box.className = "prop prop-" + name;
  box.style.width = w + "px";
  box.style.transform = `translate(${Math.round(x - w / 2)}px,${Math.round(y)}px)`;
  const vb = { laptop: "0 0 80 60", mailbox: "0 0 60 90", cup: "0 0 50 50", grass: "0 0 40 20", sign: "0 0 60 90" }[name];
  const s = svgEl("svg", { viewBox: vb, "aria-hidden": "true" });
  s.append(svgEl("use", { href: "#prop-" + name }));
  box.append(s);
  if (label) {
    const t = document.createElement("span");
    t.textContent = label;
    box.append(t);
  }
  propsBox.append(box);
  return box;
}

// Build the trail from the real layout: a curve with vertical tangents at
// every anchor, so its height only ever grows along its length.
function layout() {
  walk.classList.add("is-live");
  walker.classList.toggle("is-easy", simple());
  const W = walk.clientWidth;
  const H = walk.offsetHeight;
  const vh = innerHeight;
  const easy = simple();
  const heroH = $(".walk-hero").offsetHeight;
  const sp = (H - heroH) / (4 + WALK_END_VH / STOP_SPACING_VH);
  const cam = narrow.matches ? CAMERA.narrow : CAMERA.full;
  const top = walk.getBoundingClientRect().top + scrollY;
  const figH = walker.offsetHeight;
  const figW = walker.offsetWidth;
  const xs = easy ? [0.15, 0.23] : [0.28, 0.72];
  const start = [(narrow.matches ? 0.8 : 0.74) * W, cam * vh - top];
  const straight = sp * 0.16;
  // Beside the hero's sorting area (hidden on phones): feet level with its
  // bottom edge, just right of it, kept on screen and never above the camera line.
  const beside = !!(flowBox && flowBox.offsetWidth && !narrow.matches);
  let right = 0;
  if (beside) {
    // The area itself never moves; only the phrases inside it animate.
    const r = flowBox.getBoundingClientRect();
    right = r.right - walk.getBoundingClientRect().left;
    start[0] = Math.min(right + 24 + figW / 2, W - figW / 2 - 8);
    start[1] = clamp(r.bottom + scrollY - top, cam * vh - top, vh - top - 16);
  }
  // Keep the whole figure on screen at every stop, even on the narrowest phone.
  const sx = (f) => Math.max(f * W, figW / 2 + 4);
  const stopPts = [0, 1, 2, 3].map((i) => ({ x: sx(xs[i % 2]), y: heroH + (i + 0.5) * sp }));
  // The trail ends just above the band that opens the workspace: the door and
  // its "Workspace" link sit right over it, with no blank stretch in between.
  const end = [easy ? sx(xs[0]) : 0.5 * W, H - END_GAP_VH * vh];
  // Stop cards sit beside him, on the side away from the trail. Width and left
  // first: the first card's height decides where the trail from the hero lands.
  stops.forEach((card, i) => {
    const s = stopPts[i];
    let left;
    let width;
    if (easy) {
      left = Math.round(sx(xs[1]) + figW / 2 + 12);
      width = Math.min(416, W - left - 16);
    } else {
      width = Math.min(416, Math.round(W * 0.4));
      left = s.x < W / 2 ? Math.round(W * 0.42) : Math.round(W * 0.58 - width);
    }
    card.style.width = width + "px";
    card.style.left = left + "px";
  });
  const cardTop = (i) => Math.round(stopPts[i].y - figH * 0.55 - stops[i].offsetHeight / 2);
  const entries = stopPts.map((s) => s.y - straight);
  // Coming from the hero area he crosses the page above the first stop card,
  // then walks straight down beside it.
  if (beside) entries[0] = Math.max(start[1] + 40, Math.min(entries[0], cardTop(0) - 12));
  const pts = [start];
  // From the card he first walks straight down, clear of it, then curves away.
  if (beside) pts.push([start[0], start[1] + Math.min(0.25 * vh, (entries[0] - start[1]) / 2)]);
  stopPts.forEach((s, i) => pts.push([s.x, entries[i]], [s.x, s.y + straight]));
  pts.push(end);
  let d = `M${start[0].toFixed(1)} ${start[1].toFixed(1)}`;
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1];
    const [x1, y1] = pts[k];
    if (Math.abs(x1 - x0) < 1) d += `L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    else {
      const m = (y1 - y0) * 0.5;
      d += `C${x0.toFixed(1)} ${(y0 + m).toFixed(1)} ${x1.toFixed(1)} ${(y1 - m).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
  }
  trail.setAttribute("width", W);
  trail.setAttribute("height", H);
  trail.setAttribute("viewBox", `0 0 ${W} ${H}`);
  for (const p of [ghost, ink, reveal]) p.setAttribute("d", d);
  const total = ink.getTotalLength();
  const step = 8;
  const n = Math.ceil(total / step) + 1;
  const xsS = new Float32Array(n);
  const ysS = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = ink.getPointAtLength(Math.min(total, i * step));
    xsS[i] = p.x;
    ysS[i] = p.y;
  }
  reveal.style.strokeDasharray = `${total} ${total}`;
  geo = { W, H, vh, sp, cam, top, figH, figW, total, step, xs: xsS, ys: ysS, minY: start[1], maxY: end[1], easy };
  geo.stops = stopPts.map((s) => ({ ...s, len: lenAtY(s.y) }));
  geo.beside = beside;
  // The bubble sits over his head, in the free column between the sorting
  // area and the screen edge, its tail pointing down at him.
  if (say) {
    say.hidden = !beside;
    if (beside) {
      const L = right + 14;
      const w = Math.min(290, W - 10 - L);
      const left = clamp(start[0] - w * 0.55, L, W - 10 - w);
      say.style.width = w + "px";
      say.style.left = left.toFixed(1) + "px";
      say.style.bottom = (H - (start[1] - figH * 0.98 - 4)).toFixed(1) + "px";
      say.style.setProperty("--tail", (start[0] - left).toFixed(1) + "px");
    }
  }

  stops.forEach((card, i) => { card.style.top = cardTop(i) + "px"; });

  // Cheap decoration so no stretch of the page is empty.
  propsBox.replaceChildren();
  if (!easy) {
    if (!beside) {
      prop("cup", start[0] + 0.1 * W, start[1] - 46, 48);
      prop("grass", start[0] - 0.07 * W, start[1] - 18, 40);
    }
    const names = ["Paste", "Review", "Brief", "Ask"];
    geo.stops.forEach((s, i) => {
      const out = s.x < W / 2 ? -1 : 1;
      prop("sign", s.x + out * 0.13 * W, s.y - 140, 84, `${i + 1} ${names[i]}`);
      prop("grass", s.x - out * 0.06 * W, s.y + figH * 0.2, 40);
    });
  }
  // Between two stops: a note on what that stage gives you, on one side of
  // the trail, and a prop on the other. Phones get the note beside the trail.
  const between = ["laptop", "mailbox", "cup", "laptop"];
  const notes = $$(".walk-notes .note");
  const tallies = $$(".walk-notes .tally");
  geo.stops.forEach((s, i) => {
    const y = s.y + geo.sp * 0.5;
    const n = notes[i];
    const right = i % 2 === 1;
    const t = tallies[i];
    if (t) t.hidden = easy;
    if (!easy) {
      if (t) {
        const w = Math.min(220, Math.round(W * 0.17));
        t.style.width = w + "px";
        t.style.left = clamp(Math.round((right ? 0.12 : 0.88) * W - w / 2), 16, W - w - 16) + "px";
        t.style.top = Math.round(y - t.offsetHeight / 2 + 40) + "px";
      } else prop(between[i], (right ? 0.1 : 0.9) * W, y - 40, i % 2 ? 64 : 96);
    }
    if (!n) return;
    let w;
    let left;
    if (easy) {
      left = Math.round(sx(xs[1]) + figW / 2 + 12);
      w = Math.min(280, W - left - 16);
    } else {
      w = Math.min(280, Math.round(W * 0.22));
      left = clamp(Math.round((right ? 0.88 : 0.12) * W - w / 2), 16, W - w - 16);
    }
    n.style.width = w + "px";
    n.style.left = left + "px";
    n.style.top = Math.round(y - n.offsetHeight / 2) + "px";
  });
  // Mile-posts on the first stretch of trail: what the review checks.
  if (beside) {
    const L = lenAtY(entries[0]);
    ["Scope", "Dates", "Content", "Sign-off"].forEach((name, i) => {
      const p = pointAt((L * (i + 1.2)) / 5.2);
      const post = document.createElement("span");
      post.className = "milepost";
      post.textContent = name;
      const left = p.x + 22 + 120 > W ? p.x - 22 - 120 : p.x + 22;
      post.style.transform = `translate(${Math.round(left)}px,${Math.round(p.y - 40)}px)`;
      if (left < p.x) post.classList.add("is-left");
      propsBox.append(post);
    });
  }
  try {
    buildScene(W, easy);
  } catch (e) {
    console.warn("BriefReady: scenery skipped", e);
  }
  door.style.transform = `translate(${Math.round(end[0] + figW * 0.45)}px,${Math.round(end[1] - 150)}px)`;
  cur = null;
  schedule();
}

function lenAtY(y) {
  const { ys, step, total } = geo;
  let lo = 0;
  let hi = ys.length - 1;
  if (y <= ys[0]) return 0;
  if (y >= ys[hi]) return total;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ys[mid] < y) lo = mid;
    else hi = mid;
  }
  const t = ys[hi] === ys[lo] ? 0 : (y - ys[lo]) / (ys[hi] - ys[lo]);
  return Math.min(total, (lo + t) * step);
}
function pointAt(len) {
  const { xs, ys, step } = geo;
  const f = clamp(len / step, 0, xs.length - 1);
  const i = Math.floor(f);
  const j = Math.min(xs.length - 1, i + 1);
  const t = f - i;
  return { x: xs[i] + (xs[j] - xs[i]) * t, y: ys[i] + (ys[j] - ys[i]) * t };
}
const targetY = () => clamp(scrollY - geo.top + geo.cam * innerHeight, geo.minY, geo.maxY);

function setPose(name, now) {
  if (name === poseName) return;
  poseName = name;
  poseSince = now;
  rig.dataset.pose = name;
}

function frame(now) {
  raf = 0;
  if (!geo) return;
  const t = targetY();
  const smooth = !geo.easy;
  if (cur === null || !smooth) cur = t;
  else {
    cur += (t - cur) * 0.16;
    const lag = LAG_VH * innerHeight;
    cur = clamp(cur, t - lag, t + lag);
    if (Math.abs(t - cur) < 0.3) cur = t;
  }
  const len = lenAtY(cur);
  const p = pointAt(len);
  const dl = lastLen === null ? 0 : len - lastLen;
  lastLen = len;

  let ex = 0;
  let k = 1;
  if (entering) {
    // On arrival he walks in from past the right edge of the screen to his spot.
    const from = geo.W - (p.x - geo.figW / 2) + 12;
    k = clamp((now - entering) / clamp(from * 7, 1500, 2600), 0, 1);
    const e = 1 - (1 - k) ** 2;
    ex = (1 - e) * from;
    dist += Math.abs(ex - (J.ex ?? ex));
    J.ex = ex;
    if (k >= 1) entering = 0;
  }
  dist += Math.abs(dl);
  const moving = Math.abs(dl) > 0.25 || !!entering;
  if (entering) face = -1;
  else if (Math.abs(dl) > 0.25) {
    const a = pointAt(len - 6);
    const b = pointAt(len + 6);
    const dx = (b.x - a.x) * Math.sign(dl);
    if (Math.abs(dx) > 2) face = Math.sign(dx);
  }

  const atEnd = cur >= geo.maxY - 2;
  const stop = geo.stops.findIndex((s) => Math.abs(cur - s.y) < geo.sp * STOP_ZONE);
  const slow = !moving || now - lastScroll > 320;
  // At the start, beside the hero area, he holds the pose it asks for.
  const atStart = heroPose && !entering && cur <= geo.minY + 1;
  if (atStart) face = -1;
  setPose(atEnd ? "point" : stop >= 0 && slow ? STOP_POSES[stop] : atStart ? heroPose : "neutral", now);
  const since = now - poseSince;
  // At the door: thumbs-up, then point. Lite and phones go straight to the final pose.
  const shown = poseName === "point" && !geo.easy && since < THUMB_MS ? "thumb" : poseName;
  const P = POSES[shown];
  const waving = P.wave && !geo.easy && since < WAVE_MS;
  const walkOn = moving && !geo.easy && poseName === "neutral";
  const W = walkOn ? stride((dist / WALK_SPEED_PX) * Math.PI * 2) : STILL;
  const tracking = fine.matches && !geo.easy;
  const goal = {
    legL: W.legL,
    legR: W.legR,
    armL: P.armL + W.armL,
    armR: P.armR + W.armR + (waving ? Math.sin(since / 170) * 9 : 0),
    head: P.head + (tracking ? look.r * face : 0),
    headX: tracking ? look.x * face : 0,
    bob: W.bob,
    sway: W.sway,
    down: P.down,
    shadow: W.shadow,
  };
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 1;
  lastNow = now;
  const ease = 1 - Math.exp(-dt / EASE_S);
  let busy = waving || (poseName === "point" && !geo.easy && since < THUMB_MS);
  for (const key in goal) {
    const g = goal[key];
    // Walk-cycle values follow the stride directly; everything else eases into place.
    const direct = geo.easy || (walkOn && (key === "legL" || key === "legR" || key === "bob" || key === "sway" || key === "shadow"));
    const v = direct ? g : J[key] + (g - J[key]) * ease;
    J[key] = Math.abs(v - g) < 0.05 ? g : v;
    if (J[key] !== g) busy = true;
  }
  poseRig(rig, J, P.held);

  walker.style.transform = `translate3d(${(p.x + ex - geo.figW / 2).toFixed(1)}px,${(p.y - geo.figH * 0.98).toFixed(1)}px,0)`;
  walker.style.opacity = "";
  if (say && geo.beside) say.classList.toggle("is-on", walker.classList.contains("is-ready") && !entering && cur <= geo.minY + 1);
  walker.classList.toggle("face-left", face < 0);
  reveal.style.strokeDashoffset = (geo.total - Math.min(geo.total, len + 24)).toFixed(1);

  geo.stops.forEach((s, i) => {
    if (cur >= s.y - geo.sp * 0.3 && !stops[i].classList.contains("is-on")) {
      stops[i].classList.add("is-on");
      stops[i].dataset.shown = String(Number(stops[i].dataset.shown || 0) + 1);
    }
  });
  door.classList.toggle("is-open", atEnd);
  const settled = !moving && !busy && !entering && cur === t;
  walker.classList.toggle("is-idle", settled);
  walker.dataset.settled = settled;
  walker.dataset.len = len.toFixed(1);
  if (!settled) schedule();
  else lastNow = 0;
}
function schedule() {
  if (!raf && geo && inView) raf = requestAnimationFrame(frame);
}

function onScroll() {
  lastScroll = performance.now();
  if (scrollY > 24) walk.classList.add("cue-off");
  schedule();
}

function onPointer(e) {
  if (!geo || geo.easy || !fine.matches) return;
  // The head turns toward the cursor: up to 5 degrees and 3px.
  const r = walker.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2);
  const dy = e.clientY - (r.top + r.height * 0.2);
  const k = clamp(dx / (Math.hypot(dx, dy) + 120), -1, 1);
  look.r = k * 5;
  look.x = k * 3;
  schedule();
}

// Where a landing link to a stop scrolls to (header.js handles the links).
function stopScrollTop(id) {
  const i = stops.findIndex((s) => s.id === id);
  if (i < 0 || !geo) return null;
  return Math.max(0, geo.top + geo.stops[i].y - geo.cam * innerHeight);
}
// FPS watchdog: fall back to the light trail on slow devices.
function watchFrames() {
  if (lite || simple()) {
    root.classList.toggle("lite", lite);
    return;
  }
  // Judge the steady pace, not the start-up: the 90th-percentile frame ignores the
  // few long frames while the page loads (a plain average put every first visit,
  // even on a fast machine, into lite mode), yet still catches a slow device.
  let prev;
  let gaps = [];
  let lastInput = -1e9;
  const mark = () => (lastInput = performance.now());
  for (const t of ["scroll", "wheel", "touchmove", "keydown"]) addEventListener(t, mark, { passive: true });
  const sample = (now) => {
    if (document.hidden) {
      prev = undefined;
      gaps = [];
    } else {
      if (prev !== undefined) gaps.push(now - prev);
      prev = now;
      if (gaps.length < 60) return requestAnimationFrame(sample);
      const p90 = gaps.sort((a, b) => a - b)[Math.floor(gaps.length * 0.9)];
      if (p90 > SLOW_FRAME_MS) {
        // Switch while nobody is scrolling, so the relayout never lands mid-gesture.
        const apply = () => {
          if (performance.now() - lastInput < 300) return setTimeout(apply, 150);
          const run = () => {
            lite = true;
            root.classList.add("lite");
            layout();
          };
          "requestIdleCallback" in window ? requestIdleCallback(run, { timeout: 600 }) : setTimeout(run, 0);
        };
        apply();
      }
      return;
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}

// The walk is decoration. If it fails to start, he is shown standing still and
// every link and button keeps working.
let pending = 0;
const relayout = () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(layout);
};
try {
  let lastW = 0;
  new ResizeObserver(() => {
    if (walk.clientWidth !== lastW || !geo || Math.abs(innerHeight - geo.vh) > 80) {
      lastW = walk.clientWidth;
      relayout();
    }
  }).observe(walk);
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    sceneBox.classList.toggle("is-play", inView);
    schedule();
  }).observe(walk);
  for (const q of [reduced, narrow]) q.addEventListener("change", relayout);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("pointermove", onPointer, { passive: true });
  walk.style.setProperty("--stop-spacing", STOP_SPACING_VH + "svh");
  walk.style.setProperty("--walk-end", WALK_END_VH + "svh");
  // He appears only once torso and head are decoded, so he never paints half-built.
  Promise.all($$(".part-torso img, .part-head img", walker).map((i) => i.decode().catch(() => {}))).then(() => {
    walker.classList.add("is-ready");
    schedule();
  });
  document.fonts.ready.then(relayout);
  layout();
  if (!simple() && scrollY < 10) {
    entering = performance.now();
    // He enters facing his way: no turn-around transition on the first frame.
    face = -1;
    walker.classList.add("face-left");
    rig.style.transition = "none";
    requestAnimationFrame(() => requestAnimationFrame(() => (rig.style.transition = "")));
  }
  if (scrollY > 24) walk.classList.add("cue-off");
  if (location.hash.startsWith("#stop-")) {
    const top = stopScrollTop(location.hash.slice(1));
    if (top !== null) scrollTo({ top, behavior: "instant" });
  }
  if (document.readyState === "complete") watchFrames();
  else addEventListener("load", watchFrames, { once: true });
} catch (e) {
  console.warn("BriefReady: walk disabled, showing the still figure", e);
  root.classList.add("lite");
  walker?.classList.add("is-ready");
}

window.__walk = {
  layout,
  stopTop: stopScrollTop,
  setHeroPose(name) {
    heroPose = name;
    schedule();
  },
  state: () => ({
    len: lastLen,
    y: cur,
    target: geo && targetY(),
    pose: poseName,
    face,
    settled: walker.dataset.settled === "true",
    total: geo?.total,
    stops: geo?.stops.map((s) => s.y),
    easy: geo?.easy,
    cam: geo?.cam,
    top: geo?.top,
    maxY: geo?.maxY,
  }),
};

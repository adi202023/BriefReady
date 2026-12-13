// "Watch demo": a self-playing tour that drives the real workspace.
// Theater (scrim + spotlight), cursor, player bar, pause sheet and finish card.
// Everything moves with transform or opacity only.
import { api } from "../../app.mjs";
import { createEngine } from "./engine.js";
import { buildChapters } from "./script.js";
import { createNarrator } from "./narrator.js";

const $ = (id) => document.getElementById(id);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const workspace = $("workspace");
const stats = {};
let original = null,
  opener = null,
  cursorAt = { x: innerWidth / 2, y: innerHeight / 2 },
  target = null,
  frame = 0;

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}
const fmt = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};

// ---------- overlay layer ----------
const scrim = h("div", { class: "demo-scrim" });
const focusRing = h("div", { class: "demo-focus" });
const cursor = h(
  "div",
  { class: "demo-cursor" },
  (() => {
    const t = document.createElement("template");
    t.innerHTML =
      '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2.5 19.5 13l-7 1.2 4 7.3-3 1.6-4-7.4L4 21z" fill="#0d0d0b" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    return t.content.firstChild;
  })(),
  h("span", { class: "demo-key" }),
);
const ripple = h("span", { class: "demo-ripple" });
const narrator = createNarrator();
const layer = h("div", { id: "demo-layer", "aria-hidden": "true" }, scrim, focusRing, ripple, cursor, narrator.el);

// ---------- player ----------
const titleEl = h("strong", { id: "demo-title" });
const captionEl = h("p", { id: "demo-caption" });
const live = h("div", { class: "demo-live", "aria-live": "polite", "aria-atomic": "true" }, titleEl, captionEl);
const segments = h("ol", { class: "demo-segments", "aria-label": "Chapters" });
const timeEl = h("span", { class: "demo-time", "aria-label": "Elapsed time" });
const playBtn = h("button", { type: "button", id: "demo-play", class: "demo-main" });
const prevBtn = h("button", { type: "button", id: "demo-prev", "aria-label": "Previous chapter", text: "←" });
const nextBtn = h("button", { type: "button", id: "demo-next", "aria-label": "Next chapter", text: "→" });
const restartBtn = h("button", { type: "button", id: "demo-restart", text: "Restart" });
const speedSel = h("select", { id: "demo-speed", "aria-label": "Playback speed" });
for (const v of ["1", "1.5", "2"]) speedSel.append(new Option(v + "×", v));
const exitBtn = h("button", { type: "button", id: "demo-exit", text: "Exit demo" });
const pausedBox = h(
  "div",
  { id: "demo-paused", role: "status" },
  h("span", { text: "Demo paused." }),
  h("button", { type: "button", id: "demo-resume", text: "Resume" }),
  h("button", { type: "button", id: "demo-paused-exit", text: "Exit" }),
);
pausedBox.hidden = true;
const player = h(
  "section",
  { id: "demo-player", "aria-label": "Demo player" },
  live,
  segments,
  h("div", { class: "demo-controls" }, prevBtn, playBtn, nextBtn, timeEl, speedSel, restartBtn, exitBtn),
  pausedBox,
);

// ---------- finish card ----------
const finish = h("section", { id: "demo-finish", "aria-labelledby": "demo-finish-title", tabindex: "-1" });
finish.hidden = true;

// ---------- engine ----------
const ui = {
  key(text) {
    const k = cursor.lastChild;
    k.textContent = text;
    k.getAnimations().forEach((a) => a.cancel());
    k.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 1, offset: 0.6 }, { opacity: 0, transform: "translateY(-6px)" }], {
      duration: 700,
      fill: "forwards",
    });
  },
  finish: showFinish,
};
const { chapters, after } = buildChapters({ api, ui, stats });

function visible(el) {
  return el && el.isConnected && el.getClientRects().length ? el : null;
}
const driver = {
  resolve(el) {
    if (window.__demoBreak && typeof el === "string" && el.includes(window.__demoBreak)) return null;
    return visible(typeof el === "function" ? el() : typeof el === "string" ? document.querySelector(el) : el);
  },
  // null restores the chapter's own caption after a short aside.
  caption(text) {
    captionEl.textContent = text ?? chapters[engine.index]?.caption ?? "";
  },
  // Scroll only as far as needed to show el above the player, with a short
  // eased glide instead of a jump. Returns the glide time at 1x.
  scrollTo(el) {
    const r = el.getBoundingClientRect(),
      top = 88,
      bottom = innerHeight - player.offsetHeight - 24;
    let dy = 0;
    if (r.top < top) dy = r.top - top;
    else if (r.bottom > bottom) dy = Math.min(r.bottom - bottom, r.top - top);
    // Never stop with a control cut by the fixed header: reveal it whole if
    // the target still fits, otherwise scroll it fully out of view.
    const hb = document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
    // One shift can cut a control already checked, so repeat until none is.
    const controls = [...workspace.querySelectorAll("button, input, textarea, select, summary, a[href]")].filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect());
    for (let pass = 0; pass < 4; pass++) {
      const b = controls.find((b) => b.top - dy < hb && b.bottom - dy > hb);
      if (!b) break;
      const up = b.top - dy - (hb + 8);
      if (r.bottom - dy - up <= bottom) dy += up;
      else dy += b.bottom - dy - hb + 2;
    }
    if (Math.abs(dy) < 2) return place(), 0;
    if (reduced.matches) return window.scrollBy(0, dy), place(), 0;
    const from = scrollY,
      ms = Math.min(480, 200 + Math.abs(dy) * 0.3),
      t0 = performance.now();
    const step = (now) => {
      const f = Math.min(1, (now - t0) / (ms / engine.speed)),
        e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      window.scrollTo(0, from + dy * e);
      place();
      if (f < 1 && engine.running) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return ms;
  },
  highlight(el) {
    target = el;
    place();
    if (!reduced.matches)
      focusRing.animate([{ opacity: 0, transform: focusRing.style.transform + " scale(1.06)" }, { opacity: 1, transform: focusRing.style.transform }], {
        duration: 260,
        easing: "ease-out",
      });
  },
  moveTo(el) {
    const r = el.getBoundingClientRect();
    const to = { x: r.left + Math.min(r.width / 2, 60), y: r.top + Math.min(r.height / 2, 24) };
    const from = cursorAt,
      dist = Math.hypot(to.x - from.x, to.y - from.y);
    const ms = Math.min(840, 330 + dist * 0.5);
    // A curved glide: bend the straight path sideways by a fraction of its length.
    const mid = { x: (from.x + to.x) / 2 - (to.y - from.y) * 0.18, y: (from.y + to.y) / 2 + (to.x - from.x) * 0.18 };
    const frames = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10,
        x = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * mid.x + t * t * to.x,
        y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * mid.y + t * t * to.y;
      frames.push({ transform: `translate(${x}px,${y}px)` });
    }
    cursor.style.transform = frames.at(-1).transform;
    cursor.animate(frames, { duration: ms / engine.speed, easing: "cubic-bezier(.45,0,.2,1)" });
    cursorAt = to;
    return ms;
  },
  click(el) {
    if (!reduced.matches) {
      ripple.style.transform = `translate(${cursorAt.x}px,${cursorAt.y}px)`;
      ripple.animate([{ transform: ripple.style.transform + " scale(.2)", opacity: 0.7 }, { transform: ripple.style.transform + " scale(2.2)", opacity: 0 }], {
        duration: 480,
        easing: "ease-out",
      });
      cursor.firstChild.animate([{ transform: "scale(.82)" }, { transform: "none" }], { duration: 200 });
    }
    el.click();
    requestAnimationFrame(place);
  },
  focus(el) {
    el.focus({ preventScroll: true });
    driver.highlight(el);
  },
  blur(el) {
    el.blur();
  },
  value: (el) => el.value,
  setValue(el, v, ch) {
    el.value = v;
    // Keep the caret, and the words being typed, in view.
    if (el.setSelectionRange) el.setSelectionRange(v.length, v.length);
    if (el.tagName === "TEXTAREA") el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (ch && !reduced.matches) ui.key(ch === " " ? "␣" : ch === "\n" ? "↵" : ch);
  },
  enter(n, chapter) {
    target = null;
    titleEl.textContent = `${n + 1} of ${chapters.length} · ${chapter.title}`;
    captionEl.textContent = chapter.caption;
    narrator.pose(chapter.pose);
    narrator.say(chapter.caption.replace(/^What you get: (.)/, (_, c) => c.toUpperCase()));
    [...segments.children].forEach((li, i) => li.toggleAttribute("data-current", i === n));
    place();
  },
  async reset(n) {
    hideFinish();
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    if (n === 0) api.blank();
    else after[n - 1]();
    target = null;
    workspace.scrollIntoView({ block: "start", behavior: "instant" });
    place();
  },
};
const engine = createEngine({ chapters, driver, reduced: () => reduced.matches });

chapters.forEach((c, i) => {
  const b = h("button", { type: "button", "aria-label": `Chapter ${i + 1}: ${c.short && !c.title.includes(c.short) ? c.short + " (" + c.title + ")" : c.title}` }, h("i", { class: "demo-fill" }), h("span", { text: c.short || c.title }));
  b.addEventListener("click", () => {
    hidePaused();
    engine.seek(i);
  });
  segments.append(h("li", {}, b));
});
engine.on("progress", (n, f, elapsed) => {
  const fill = segments.children[n]?.querySelector(".demo-fill");
  if (fill) fill.style.transform = `scaleX(${f})`;
  showTime(elapsed);
});
// Chapter lengths are estimates, so the total never shows less than the time
// already played, and a finished demo reads e.g. 1:39 / 1:39.
function showTime(elapsed) {
  const total = Math.max(engine.total() / engine.speed, elapsed);
  timeEl.textContent = fmt(engine.finished ? total : elapsed) + " / " + fmt(total);
}
engine.on("state", syncControls);
engine.on("log", (e) => (window.__demoLog ||= []).push(e));

function syncControls() {
  const paused = engine.paused || (!engine.running && !engine.finished);
  playBtn.textContent = engine.finished ? "Replay" : paused ? "Play" : "Pause";
  playBtn.setAttribute("aria-label", engine.finished ? "Replay demo" : paused ? "Play demo" : "Pause demo");
  prevBtn.disabled = engine.index <= 0;
  nextBtn.disabled = engine.index >= chapters.length - 1;
  prevBtn.title = prevBtn.disabled ? "This is the first chapter" : "";
  nextBtn.title = nextBtn.disabled ? "This is the last chapter" : "";
  showTime(engine.elapsed);
}

// ---------- spotlight ----------
function place() {
  frame = 0;
  if (!original) return;
  const card = document.querySelector("#workspace .flow-card:not([hidden])");
  const parts = [card, $("copy-output"), target].map(visible).filter(Boolean);
  const W = innerWidth,
    H = innerHeight;
  let d = `M0 0H${W}V${H}H0Z`;
  if (parts.length) {
    const rs = parts.map((p) => p.getBoundingClientRect());
    const x = Math.min(...rs.map((r) => r.left)) - 10,
      // The spotlight starts below the fixed header, so the header stays dimmed.
      y = Math.max(document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0, Math.min(...rs.map((r) => r.top)) - 10),
      r = Math.max(...rs.map((r) => r.right)) + 10,
      b = Math.max(...rs.map((r) => r.bottom)) + 10;
    d += `M${x} ${y}V${b}H${r}V${y}Z`;
  }
  scrim.style.clipPath = `path(evenodd,"${d}")`;
  const t = visible(target);
  let show = !!t;
  if (t) {
    // The ring stops above the player: the part it frames is always in view.
    // It also starts below the fixed header, as the spotlight does, so a
    // target scrolling away never draws its ring over the header.
    const r = t.getBoundingClientRect(),
      top = Math.max(r.top - 6, document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0),
      limit = player.isConnected ? player.getBoundingClientRect().top - 8 : H,
      bottom = Math.min(r.bottom + 6, limit);
    show = bottom - top > 16;
    focusRing.style.width = r.width + 12 + "px";
    focusRing.style.height = Math.max(0, bottom - top) + "px";
    focusRing.style.transform = `translate(${r.left - 6}px,${top}px)`;
    // The narrator steps aside when the shown control runs under it.
    // Compare with its untransformed box so tucking cannot flip it back.
    const el = narrator.el,
      n = { left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight };
    el.classList.toggle("demo-tucked", show && r.right + 6 > n.left && r.left - 6 < n.right && bottom > n.top && top < n.bottom);
  }
  focusRing.hidden = !show;
  // Content can shift under the ring without a scroll or resize: follow it.
  if (engine.running && !engine.paused) schedule();
}
const schedule = () => {
  if (original && !frame) frame = requestAnimationFrame(place);
};
addEventListener("scroll", schedule, { passive: true });
addEventListener("resize", schedule);
// A longer caption grows the player or the bubble: keep the ring clear of both.
// Placed in the same frame (before paint), so the ring never shows under a taller player.
const grow = new ResizeObserver(() => {
  if (frame) cancelAnimationFrame(frame);
  place();
});
grow.observe(player);
grow.observe(narrator.el);

// ---------- pause on user input ----------
const editable = (el) => el?.closest?.("input,textarea,select,[contenteditable]");
const inDemoUi = (el) => el?.closest?.("#demo-player,#demo-finish,#demo-layer");
function interrupt(e) {
  if (!original || !e.isTrusted) return;
  const t = e.target;
  if (e.type === "keydown") {
    if (e.key === "Escape") {
      e.preventDefault();
      exit();
      return;
    }
    if (!editable(t) && !(t.closest?.("button") && (e.key === " " || e.key === "Enter"))) {
      if (e.key === " ") {
        e.preventDefault();
        if (engine.finished) engine.start();
        else engine.toggle();
        hidePaused();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (t.closest?.("#findings")) return;
        e.preventDefault();
        hidePaused();
        engine.seek(engine.index + (e.key === "ArrowRight" ? 1 : -1));
        return;
      }
    }
  }
  if (inDemoUi(t) || t.closest?.("[data-watch]") || !t.closest?.("#workspace, dialog")) return;
  if (engine.running && !engine.paused) {
    engine.pause();
    pausedBox.hidden = false;
    $("demo-resume").focus({ preventScroll: true });
  }
}
for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, interrupt, true);
for (const type of ["wheel", "touchstart"])
  document.addEventListener(type, interrupt, { capture: true, passive: true });
function hidePaused() {
  pausedBox.hidden = true;
}

// ---------- finish card ----------
function showFinish() {
  const st = api.state();
  const n = {
    findings: stats.findings ?? st.model?.findings.length ?? 0,
    items: stats.items ?? st.items.length,
    questions: stats.questions ?? (st.model?.questions.length ?? 0) + st.answers.length, // open + answered
  };
  const stat = (num, label) => {
    const b = h("b", { text: reduced.matches ? String(num) : "0" });
    b.dataset.value = num;
    return h("li", {}, b, h("span", { text: label }));
  };
  finish.replaceChildren(
    h("p", { class: "demo-stamp", text: "Ready to quote" }),
    h("h2", { id: "demo-finish-title", text: "That’s BriefReady" }),
    h("p", { text: "Here’s what the demo produced from one short message:" }),
    h("ul", { class: "demo-stats" }, stat(n.findings, "findings"), stat(n.items, "checklist items"), stat(n.questions, "questions")),
    h(
      "div",
      { class: "demo-finish-actions" },
      h("button", { type: "button", id: "demo-own", class: "demo-main", text: "Start with my own message", onclick: () => exit(true) }),
      h("button", { type: "button", id: "demo-replay", text: "Replay", onclick: () => engine.start() }),
    ),
  );
  finish.hidden = false;
  finish.focus({ preventScroll: true });
  target = null;
  place();
  if (!reduced.matches) {
    finish.animate([{ opacity: 0, transform: "translate(-50%,-46%) scale(.97)" }, { opacity: 1, transform: "translate(-50%,-50%)" }], {
      duration: 380,
      easing: "cubic-bezier(.22,1,.36,1)",
    });
    const t0 = performance.now(),
      nums = [...finish.querySelectorAll(".demo-stats b")];
    requestAnimationFrame(function tick(t) {
      const f = Math.min(1, (t - t0) / 900);
      for (const b of nums) b.textContent = String(Math.round(b.dataset.value * (1 - (1 - f) ** 3)));
      if (f < 1) requestAnimationFrame(tick);
    });
  }
}
function hideFinish() {
  finish.hidden = true;
}

// ---------- start / exit ----------
function mount() {
  document.body.append(layer, player, finish);
  document.body.classList.add("demo-on");
  const pad = () => document.documentElement.style.setProperty("--demo-pad", player.offsetHeight + 24 + "px");
  pad();
  new ResizeObserver(pad).observe(player);
}
function unmount() {
  layer.remove();
  player.remove();
  finish.remove();
  document.body.classList.remove("demo-on");
}
function start(e) {
  opener = e?.currentTarget || null;
  dismissInvite();
  if (!original) {
    api.save();
    original = api.snapshot();
    mount();
  }
  hidePaused();
  for (const k in stats) delete stats[k];
  window.__demoLog = [];
  if (location.hash !== "#workspace") history.replaceState(null, "", "#workspace");
  workspace.scrollIntoView({ block: "start", behavior: "instant" });
  playBtn.focus({ preventScroll: true });
  engine.start();
}
function exit(own = false) {
  if (!original) return;
  engine.stop();
  const saved = original;
  original = null;
  hidePaused();
  unmount();
  api.restore(saved);
  api.save();
  if (own) {
    api.go(1);
    $("request").focus();
  } else opener?.focus({ preventScroll: true });
  api.notice("Your own work was kept.");
}

playBtn.addEventListener("click", () => {
  hidePaused();
  if (engine.finished) engine.start();
  else if (!engine.running) engine.seek(Math.max(0, engine.index));
  else engine.toggle();
});
prevBtn.addEventListener("click", () => (hidePaused(), engine.seek(engine.index - 1)));
nextBtn.addEventListener("click", () => (hidePaused(), engine.seek(engine.index + 1)));
restartBtn.addEventListener("click", () => (hidePaused(), engine.start()));
speedSel.addEventListener("change", () => engine.setSpeed(speedSel.value));
exitBtn.addEventListener("click", () => exit());
pausedBox.querySelector("#demo-resume").addEventListener("click", () => {
  hidePaused();
  engine.resume();
});
pausedBox.querySelector("#demo-paused-exit").addEventListener("click", () => exit());

function dismissInvite() {
  $("demo-invite").hidden = true;
  try {
    localStorage.setItem("briefready:demo-invite", "seen");
  } catch {
    /* The invite simply shows again next time. */
  }
}
document.querySelectorAll("[data-watch]").forEach((b) => b.addEventListener("click", start));
// Set only once the buttons are wired: header.js falls back while this is missing.
window.__briefreadyDemo = { engine, stats, get active() { return !!original; } };
$("decline").addEventListener("click", dismissInvite);
try {
  $("demo-invite").hidden = !!localStorage.getItem("briefready:demo-invite");
} catch {
  $("demo-invite").hidden = false;
}
api.attach({
  get active() {
    return !!original;
  },
});

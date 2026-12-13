// Landing hero background: a sample client message, and the phrases the
// workspace's own rules pull out of it gliding into Confirmed / Unclear /
// Missing columns. Every phrase, column and count comes from analyze() on the
// sample shown; nothing is canned per example. The motion is plain CSS
// animation on transform and opacity (no per-frame script), paused off screen
// and in hidden tabs. Reduced motion and lite mode show the sorted result still.
import { analyze, EXAMPLES } from "../engine.mjs";

const box = document.getElementById("hero-flow");
// The preview is decoration: if it fails, the page and its buttons keep working.
if (box)
  try {
    init();
  } catch (e) {
    console.warn("BriefReady: hero preview disabled", e);
  }

function init() {
  const src = box.querySelector(".flow-src");
  const layer = box.querySelector(".flow-pills");
  const lanes = [...box.querySelectorAll(".flow-lane")];
  const STATES = ["Confirmed", "Unclear", "Missing"];
  const CLS = { Confirmed: "ok", Unclear: "un", Missing: "mi" };
  const STAGGER = 320; // ms between phrases
  const PILL_H = 34;
  const GAP = 8;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const liteFlag = new URLSearchParams(location.search).get("motion") === "lite" || (navigator.hardwareConcurrency || 8) <= 4;
  const still = () => reduced.matches || liteFlag || document.documentElement.classList.contains("lite");
  const pose = (name) => { window.__heroPose = name; window.__walk?.setHeroPose?.(name); };

  // The man's speech bubble (placed by motion.js): a hello, then what this
  // sample needs, from the same analyze() result as the phrases.
  const sayText = document.querySelector(".walker-say .say-text");
  const SORT_SHARE = 0.24; // a phrase lands this far into its 7.2s animation
  let sayTimer = 0;
  let greeted = false;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function summary(ex) {
    const { Unclear: u, Missing: m } = ex.count;
    if (!u && !m) return "This one is clear. You can quote it as it stands.";
    const gaps = [m && `${m} missing`, u && `${u} unclear`].filter(Boolean).join(", ");
    return ex.questions
      ? `This one has ${gaps}. Send ${plural(ex.questions, "question", "questions")} before you quote.`
      : `This one has ${gaps}. Check those before you quote.`;
  }
  function speak(line) {
    if (!sayText || sayText.textContent === line) return;
    sayText.textContent = line;
    const bubble = sayText.parentElement;
    bubble.dataset.line = String(Number(bubble.dataset.line || 0) + 1);
    bubble.classList.remove("is-new");
    void bubble.offsetWidth;
    bubble.classList.add("is-new");
  }
  function narrate(ex, n) {
    clearTimeout(sayTimer);
    if (still()) return speak(summary(ex));
    let wait = 7200 * SORT_SHARE + Math.max(0, n - 1) * STAGGER + 400;
    if (!greeted) {
      // He is still walking in for the first ~2s: leave the hello up a while.
      greeted = true;
      speak("Hi! I sort a client’s message so you know what to ask. Watch this one.");
      wait += 1800;
    }
    sayTimer = setTimeout(() => speak(summary(ex)), wait);
  }

  const texts = EXAMPLES.map((e) => e.text);
  let slot = -1;
  let cur = null;
  const paused = new Set();

  // What analyze() says about one text, reduced to what the area draws.
  function prepare(text) {
    let model;
    try {
      model = analyze(text);
    } catch {
      return null;
    }
    if (!model?.findings?.length) return null;
    const count = { Confirmed: 0, Unclear: 0, Missing: 0 };
    const items = [];
    for (const f of model.findings) {
      if (!(f.state in count)) continue;
      count[f.state]++;
      const ev = f.state === "Missing" ? null : f.evidence?.find((e) => e.end > e.start);
      items.push({
        key: f.key,
        state: f.state,
        text: ev ? text.slice(ev.start, ev.end).trim() : f.title,
        start: ev ? ev.start : Infinity,
        end: ev ? ev.end : Infinity,
      });
    }
    // Reading order: phrases as they appear in the message, then what is missing.
    items.sort((a, b) => a.start - b.start);
    return { text, count, items, questions: model.questions?.length ?? 0, ask: model.questions?.[0]?.text ?? "" };
  }

  function place(ex) {
    src.textContent = ex.text;
    layer.replaceChildren();
    const area = box.getBoundingClientRect();
    const node = src.firstChild;
    const srcBox = src.getBoundingClientRect();
    // Each row: its heading, then phrases left to right, wrapping onto a second line.
    const rows = lanes.map((lane) => {
      const r = lane.getBoundingClientRect();
      const top = lane.querySelector(".flow-head").getBoundingClientRect().bottom + 8;
      const lines = Math.max(1, Math.floor((r.bottom - top + GAP) / (PILL_H + GAP)));
      return { left: r.left - area.left, top: top - area.top, width: r.width, lines, x: 0, line: 0 };
    });
    let n = 0;
    for (const it of ex.items) {
      const row = rows[STATES.indexOf(it.state)];
      const p = document.createElement("span");
      p.className = "fp " + CLS[it.state];
      p.textContent = it.text;
      p.dataset.state = it.state;
      p.dataset.key = it.key;
      p.style.maxWidth = Math.round(row.width) + "px";
      layer.append(p);
      const w = p.offsetWidth;
      if (row.x && row.x + w > row.width) {
        row.line++;
        row.x = 0;
      }
      if (row.line >= row.lines) {
        p.remove();
        continue;
      }
      // Start where the words sit in the message; missing details start just
      // under its last line, since the message never says them.
      let x0 = srcBox.right - area.left - w;
      let y0 = srcBox.bottom - area.top - 4;
      if (it.start !== Infinity && node) {
        const r = document.createRange();
        r.setStart(node, Math.min(it.start, node.length));
        r.setEnd(node, Math.min(it.end, node.length));
        const rect = r.getClientRects()[0];
        if (rect) {
          x0 = rect.left - area.left;
          y0 = rect.top - area.top - (PILL_H - rect.height) / 2;
        }
      }
      const x1 = row.left + row.x;
      const y1 = row.top + row.line * (PILL_H + GAP);
      row.x += w + GAP;
      p.style.cssText += `--x0:${x0.toFixed(1)}px;--y0:${y0.toFixed(1)}px;--x1:${x1.toFixed(1)}px;--y1:${y1.toFixed(1)}px;--d:${n * STAGGER}ms`;
      n++;
    }
    lanes.forEach((lane, i) => {
      lane.querySelector("b").textContent = String(ex.count[STATES[i]]);
    });
    const ask = box.querySelector(".flow-ask");
    if (ask) {
      ask.replaceChildren();
      if (ex.ask) ask.append(Object.assign(document.createElement("b"), { textContent: "Ask first: " }), ex.ask);
    }
    box.style.setProperty("--n", String(n));
    box.dataset.text = ex.text;
    return n;
  }

  function play(index) {
    for (let tries = 0; tries < texts.length; tries++) {
      const i = (index + tries) % texts.length;
      const ex = prepare(texts[i]);
      if (!ex || !ex.items.length) continue;
      slot = i;
      cur = ex;
      unglide();
      sync();
      // Restart the CSS animations: drop the class, flush once, put it back.
      box.classList.remove("is-run");
      const n = place(ex);
      narrate(ex, n);
      if (!still()) {
        void box.offsetWidth;
        box.classList.add("is-run");
        const last = layer.children[n - 1];
        last?.addEventListener("animationend", () => play(slot + 1), { once: true });
      }
      return true;
    }
    return false;
  }

  // Holding to read: a mid-flight pause would freeze phrases on top of each
  // other, so on hover every phrase first glides on to its place in its
  // column (a fading one glides back), the message fades back in, and only
  // then do the animations pause. The glide sets each animation's speed (or
  // runs it backwards) so they all arrive together, and no phrase ever moves
  // faster than SPEED times its normal pace: the glide takes at least GLIDE
  // ms, longer when a phrase has further to go.
  const DUR = 7200;
  const GLIDE = 1400;
  const SPEED = 0.9;
  let gliding = null;
  // A phrase already in its column gets no distance (rate 0, stays put), so it
  // cannot drift into its fade-out while the others are still gliding in.
  function glideTo(a, t, target, moves) {
    moves.push([a, Math.abs(target - t) < 1 ? t : target, target - t]);
  }
  function settle() {
    if (!box.classList.contains("is-run") || paused.has("offscreen") || paused.has("hidden")) return;
    const moves = [];
    for (const p of layer.children) {
      const a = p.getAnimations?.()[0];
      if (!a) continue;
      const d = parseFloat(p.style.getPropertyValue("--d")) || 0,
        landed = d + DUR * 0.3,
        leaving = d + DUR * 0.88,
        t0 = Number(a.currentTime) || 0;
      // A phrase still waiting for its turn is invisible: start its flight
      // now instead of fast-forwarding through the wait.
      if (t0 < d) a.currentTime = d;
      const t = Math.max(t0, d);
      glideTo(a, t, Math.min(Math.max(t, landed), leaving), moves);
    }
    const s = src.getAnimations?.()[0];
    if (s) {
      const total = DUR + (layer.children.length || 1) * STAGGER,
        t = Number(s.currentTime) || 0;
      glideTo(s, t, Math.min(Math.max(t, total * 0.06), total * 0.92), moves);
    }
    const far = Math.max(0, ...moves.map(([, , gap]) => Math.abs(gap)));
    if (far < 1) return;
    const time = Math.max(GLIDE, far / SPEED);
    for (const [a, , gap] of moves) a.playbackRate = Math.abs(gap) < 1 ? 0 : gap / time;
    gliding = {
      moves,
      timer: setTimeout(() => {
        for (const [a, target] of moves) {
          a.playbackRate = 1;
          a.currentTime = target;
        }
        gliding = null;
        sync();
      }, time),
    };
  }
  // Leaving mid-glide: carry on from wherever each phrase has got to.
  function unglide() {
    if (!gliding) return;
    clearTimeout(gliding.timer);
    for (const [a] of gliding.moves) a.playbackRate = 1;
    gliding = null;
  }
  function sync() {
    const held = [...paused].some((w) => !gliding || (w !== "hover" && w !== "focus"));
    box.classList.toggle("is-paused", held);
    box.classList.toggle("is-gliding", !!gliding);
    box.dataset.paused = [...paused].join(" ");
  }

  function setPaused(why, on) {
    const reading = (w) => w === "hover" || w === "focus";
    const wasReading = paused.has("hover") || paused.has("focus");
    if (on) paused.add(why);
    else paused.delete(why);
    const isReading = paused.has("hover") || paused.has("focus");
    if (reading(why) && isReading && !wasReading) settle();
    else if (!isReading || (on && !reading(why))) unglide();
    sync();
  }

  function setMode() {
    const isStill = still();
    box.classList.toggle("is-static", isStill);
    pose(isStill ? null : "glass");
    play(isStill ? 0 : Math.max(0, slot));
  }

  new IntersectionObserver(([e]) => setPaused("offscreen", !e.isIntersecting)).observe(box);
  // Hovering the area (or focusing its button) holds the phrases still so they
  // can be read. The area itself takes no pointer events, so this reads the
  // pointer position instead of using enter/leave.
  const inside = (e) => {
    const r = box.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  addEventListener("pointermove", (e) => e.pointerType === "mouse" && setPaused("hover", inside(e)), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => setPaused("hover", false));
  box.addEventListener("focusin", () => setPaused("focus", true));
  box.addEventListener("focusout", () => setPaused("focus", false));
  // "Open this one in the workspace": exactly the message on screen.
  box.querySelector(".flow-open")?.addEventListener("click", () => {
    if (!cur) return;
    document.dispatchEvent(new CustomEvent("briefready:open", { detail: { text: cur.text } }));
  });
  document.addEventListener("visibilitychange", () => setPaused("hidden", document.hidden));
  reduced.addEventListener("change", () => {
    wasStill = still();
    setMode();
  });
  // Lite mode arrives as a class on <html>; other class changes are ignored.
  let wasStill = still();
  new MutationObserver(() => {
    if (still() !== wasStill) {
      wasStill = still();
      setMode();
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  // Phrase positions follow the layout: redo them when the area changes size.
  let lastW = 0;
  new ResizeObserver(() => {
    if (!box.offsetWidth || box.offsetWidth === lastW) return;
    lastW = box.offsetWidth;
    if (cur) play(slot);
  }).observe(box);
  document.fonts?.ready.then(() => cur && play(slot));

  setMode();
  box.classList.add("is-on");

  // Test hook: what is on screen, and a way to show any text.
  window.__flow = {
    state: () => ({
      text: cur?.text ?? "",
      slot,
      paused: [...paused],
      mode: still() ? "static" : "live",
      count: cur && { ...cur.count },
      questions: cur?.questions ?? 0,
      ask: cur?.ask ?? "",
      said: sayText?.textContent ?? "",
    }),
    show(text) {
      const ex = prepare(String(text ?? ""));
      if (!ex || !ex.items.length) return false;
      texts.push(ex.text);
      return play(texts.length - 1);
    },
  };
}

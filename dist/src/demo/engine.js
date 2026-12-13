// Deterministic demo timeline. It knows nothing about the DOM: a driver
// performs each action, and a clock provides time, so the engine can be
// tested in Node with a fake clock.
//
// Action shapes (plain objects, built by script.js):
//   {op:"type", el, text, cps}   {op:"click", el}      {op:"wait", ms}
//   {op:"waitFor", cond, timeout, label}               {op:"scrollTo", el}
//   {op:"highlight", el}         {op:"caption", text}  {op:"assert", cond, label}
//   {op:"call", fn}              {op:"paste", el, text} (whole text at once, like ⌘V)
// A chapter is {title, caption, est, actions(ctx) -> Action[], outcome()}.
// outcome() sets the chapter's end state directly through the app; it is used
// for seeking and to recover when an action cannot complete.

export const realClock = {
  now: () => performance.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

const CANCEL = Symbol("cancel");
const SLICE = 40;

export function createEngine({ chapters, driver, clock = realClock, reduced = () => false }) {
  let epoch = 0,
    index = -1,
    speed = 1,
    paused = false,
    running = false,
    finished = false,
    resumeGate = null,
    resumeOpen = null,
    chapterSpent = 0,
    elapsed = 0;
  const log = [];
  const listeners = {};
  const emit = (name, ...args) => {
    for (const fn of listeners[name] || []) {
      try {
        fn(...args);
      } catch {
        /* A listener must never stop playback. */
      }
    }
  };
  const total = () => chapters.reduce((t, c) => t + (c.est || 0), 0);

  function check(token) {
    if (token !== epoch) throw CANCEL;
  }
  async function gate(token) {
    while (paused) {
      if (!resumeGate) resumeGate = new Promise((r) => (resumeOpen = r));
      await resumeGate;
      check(token);
    }
  }
  // Time is consumed in small slices so pause and speed changes act at once.
  async function sleep(ms, token) {
    let left = ms;
    while (left > 0) {
      await gate(token);
      const step = Math.min(SLICE, left / speed);
      await clock.sleep(step);
      check(token);
      if (paused) continue;
      left -= step * speed;
      chapterSpent += step * speed;
      elapsed += step;
      const est = chapters[index]?.est || 1;
      emit("progress", index, Math.min(0.97, chapterSpent / est), elapsed);
    }
  }
  async function waitFor(cond, timeout, token) {
    const start = clock.now();
    for (;;) {
      await gate(token);
      if (safe(cond)) return true;
      if (clock.now() - start > timeout) return false;
      await clock.sleep(50);
      check(token);
    }
  }
  function safe(fn) {
    try {
      return !!fn();
    } catch {
      return false;
    }
  }
  function fail(n, i, action, reason) {
    const entry = { chapter: n, action: i, op: action?.op, label: action?.label, reason: String(reason) };
    log.push(entry);
    emit("log", entry);
  }

  async function perform(a, token) {
    const r = (el) => driver.resolve(el);
    switch (a.op) {
      case "wait":
        await sleep(a.ms, token);
        return true;
      case "caption":
        driver.caption(a.text);
        return true;
      case "call":
        await a.fn();
        return true;
      case "assert":
        return safe(a.cond);
      case "waitFor":
        return waitFor(a.cond, a.timeout ?? 3000, token);
      case "scrollTo":
      case "highlight": {
        const el = r(a.el);
        if (!el) return false;
        const glide = driver.scrollTo(el);
        if (glide) await sleep(glide, token);
        if (a.op === "highlight") driver.highlight(el);
        return true;
      }
      case "click": {
        const el = r(a.el);
        if (!el && a.optional) return true; // e.g. a dialog that only appears sometimes
        if (!el || el.disabled) return false;
        const scrolled = driver.scrollTo(el);
        if (scrolled) await sleep(scrolled, token);
        const glide = reduced() ? 0 : driver.moveTo(el);
        if (glide) await sleep(glide, token);
        driver.click(el);
        await sleep(a.after ?? 260, token);
        return true;
      }
      case "paste": {
        const el = r(a.el);
        if (!el) return false;
        const scrolled = driver.scrollTo(el);
        if (scrolled) await sleep(scrolled, token);
        const glide = reduced() ? 0 : driver.moveTo(el);
        if (glide) await sleep(glide, token);
        driver.focus(el);
        emit("typed", { chapter: index, op: "paste", el: a.el, text: a.text });
        driver.setValue(el, a.text, "⌘V");
        await sleep(a.after ?? 300, token);
        driver.blur(el);
        return driver.value(el) === a.text;
      }
      case "type": {
        const el = r(a.el);
        if (!el) return false;
        const scrolled = driver.scrollTo(el);
        if (scrolled) await sleep(scrolled, token);
        const glide = reduced() ? 0 : driver.moveTo(el);
        if (glide) await sleep(glide, token);
        driver.focus(el);
        const text = a.text;
        const kept = text.startsWith(driver.value(el)) ? driver.value(el).length : 0;
        emit("typed", { chapter: index, op: "type", el: a.el, text: text.slice(kept) });
        if (reduced()) {
          driver.setValue(el, text);
        } else {
          if (!text.startsWith(driver.value(el))) driver.setValue(el, "");
          const delay = 1000 / (a.cps || 36);
          for (let n = driver.value(el).length + 1; n <= text.length; n++) {
            driver.setValue(el, text.slice(0, n), text[n - 1]);
            await sleep(delay, token);
          }
        }
        driver.blur(el);
        return driver.value(el) === text;
      }
      default:
        return false;
    }
  }

  async function runChapter(n, token) {
    const chapter = chapters[n];
    index = n;
    chapterSpent = 0;
    driver.enter?.(n, chapter);
    emit("chapter", n, chapter);
    let actions = [];
    try {
      actions = chapter.actions() || [];
    } catch (e) {
      fail(n, -1, null, e?.message || e);
    }
    for (let i = 0; i < actions.length; i++) {
      check(token);
      let ok;
      try {
        ok = await perform(actions[i], token);
      } catch (e) {
        if (e === CANCEL) throw e;
        ok = false;
        fail(n, i, actions[i], e?.message || e);
      }
      check(token);
      if (!ok) {
        if (log.at(-1)?.chapter !== n || log.at(-1)?.action !== i)
          fail(n, i, actions[i], "not reached");
        // Recover: set the expected end state with the app's own functions.
        try {
          await chapter.outcome?.();
        } catch (e) {
          fail(n, i, actions[i], "recovery: " + (e?.message || e));
        }
        break;
      }
    }
    emit("progress", n, 1, elapsed);
  }

  async function play(from, token) {
    running = true;
    finished = false;
    emit("state");
    try {
      for (let n = from; n < chapters.length; n++) await runChapter(n, token);
      running = false;
      finished = true;
      emit("state");
      emit("end");
    } catch (e) {
      if (e !== CANCEL) throw e;
    }
  }

  function cancel() {
    epoch++;
    running = false;
    if (resumeOpen) resumeOpen();
    resumeGate = resumeOpen = null;
  }

  const api = {
    log,
    on(name, fn) {
      (listeners[name] ||= []).push(fn);
      return api;
    },
    get index() {
      return index;
    },
    get paused() {
      return paused;
    },
    get running() {
      return running;
    },
    get finished() {
      return finished;
    },
    get speed() {
      return speed;
    },
    get elapsed() {
      return elapsed;
    },
    total,
    // Start or jump to chapter n. Earlier chapters' outcomes set the state.
    async seek(n = 0) {
      n = Math.max(0, Math.min(chapters.length - 1, n));
      cancel();
      const token = epoch;
      paused = false;
      elapsed = chapters.slice(0, n).reduce((t, c) => t + (c.est || 0), 0) / speed;
      for (let i = 0; i < chapters.length; i++) emit("progress", i, i < n ? 1 : 0, elapsed);
      try {
        await driver.reset(n, chapters);
      } catch (e) {
        fail(n, -1, null, "reset: " + (e?.message || e));
      }
      if (token !== epoch) return;
      return play(n, token);
    },
    start() {
      return api.seek(0);
    },
    pause() {
      if (!running || paused) return;
      paused = true;
      emit("state");
    },
    resume() {
      if (!paused) return;
      paused = false;
      if (resumeOpen) resumeOpen();
      resumeGate = resumeOpen = null;
      emit("state");
    },
    toggle() {
      paused ? api.resume() : api.pause();
    },
    setSpeed(x) {
      speed = Number(x) > 0 ? Number(x) : 1;
      emit("state");
    },
    stop() {
      cancel();
      paused = false;
      emit("state");
    },
  };
  return api;
}

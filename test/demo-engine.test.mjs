import test from "node:test";
import assert from "node:assert/strict";
import { createEngine } from "../dist/src/demo/engine.js";

function fakeClock() {
  let t = 0;
  return {
    now: () => t,
    sleep: (ms) => new Promise((r) => setImmediate(() => ((t += ms), r()))),
    get t() {
      return t;
    },
  };
}
const turns = (n) => new Promise(async (r) => { for (let i = 0; i < n; i++) await new Promise(setImmediate); r(); });

function fakeDriver(elements = {}) {
  const ops = [];
  const values = new Map();
  return {
    ops,
    values,
    resolve: (el) => (typeof el === "function" ? el() : elements[el] ?? null),
    caption: (t) => ops.push(["caption", t]),
    scrollTo: () => {},
    highlight: (el) => ops.push(["highlight", el.id]),
    moveTo: () => 100,
    focus: () => {},
    blur: () => {},
    click: (el) => { ops.push(["click", el.id]); el.onclick?.(); },
    value: (el) => values.get(el) ?? "",
    setValue: (el, v) => values.set(el, v),
    enter: (n) => ops.push(["enter", n]),
    reset: (n) => ops.push(["reset", n]),
  };
}

const el = (id, extra = {}) => ({ id, ...extra });

test("runs chapters in order, types character by character and clicks", async () => {
  const box = el("box"), btn = el("btn");
  const d = fakeDriver({ "#box": box, "#btn": btn });
  const clock = fakeClock();
  const typed = [];
  d.setValue = (e, v) => { typed.push(v); d.values.set(e, v); };
  const e = createEngine({
    clock,
    driver: d,
    chapters: [
      { est: 500, actions: () => [{ op: "caption", text: "one" }, { op: "type", el: "#box", text: "abc", cps: 10 }] },
      { est: 500, actions: () => [{ op: "click", el: "#btn" }, { op: "wait", ms: 200 }] },
    ],
  });
  let ended = false;
  e.on("end", () => (ended = true));
  await e.start();
  assert.ok(ended && e.finished);
  assert.deepEqual(typed, ["a", "ab", "abc"]);
  assert.deepEqual(d.ops.filter((o) => o[0] !== "enter" && o[0] !== "reset"), [["caption", "one"], ["click", "btn"]]);
  assert.deepEqual(e.log, []);
});

test("reduced motion sets text instantly and skips cursor glides", async () => {
  const box = el("box");
  const d = fakeDriver({ "#box": box });
  const typed = [];
  d.setValue = (e, v) => { typed.push(v); d.values.set(e, v); };
  d.moveTo = () => { throw Error("no glide in reduced motion"); };
  const e = createEngine({ clock: fakeClock(), driver: d, reduced: () => true,
    chapters: [{ actions: () => [{ op: "type", el: "#box", text: "hello" }] }] });
  await e.start();
  assert.deepEqual(typed, ["hello"]);
  assert.deepEqual(e.log, []);
});

test("pause stops progress until resume", async () => {
  const d = fakeDriver();
  const clock = fakeClock();
  const e = createEngine({ clock, driver: d, chapters: [{ actions: () => [{ op: "wait", ms: 2000 }, { op: "caption", text: "done" }] }] });
  const run = e.start();
  await turns(5);
  e.pause();
  await turns(3); // the slice already in flight may finish
  const t = clock.t;
  await turns(50);
  assert.equal(clock.t, t);
  assert.ok(!d.ops.some((o) => o[1] === "done"));
  e.resume();
  await run;
  assert.ok(d.ops.some((o) => o[1] === "done"));
});

test("speed 2 halves the time spent waiting", async () => {
  const times = [];
  for (const speed of [1, 2]) {
    const clock = fakeClock();
    const e = createEngine({ clock, driver: fakeDriver(), chapters: [{ actions: () => [{ op: "wait", ms: 1000 }] }] });
    e.setSpeed(speed);
    await e.start();
    times.push(clock.t);
  }
  assert.equal(times[0], 1000);
  assert.equal(times[1], 500);
});

test("a failed waitFor, assert, missing element or throwing action recovers and continues", async () => {
  for (const bad of [
    { op: "waitFor", cond: () => false, timeout: 300, label: "never" },
    { op: "assert", cond: () => false, label: "wrong" },
    { op: "click", el: "#missing" },
    { op: "call", fn: () => { throw Error("boom"); } },
    { op: "assert", cond: () => { throw Error("bad selector"); } },
  ]) {
    const d = fakeDriver();
    let recovered = 0;
    const e = createEngine({ clock: fakeClock(), driver: d, chapters: [
      { actions: () => [bad, { op: "caption", text: "skipped" }], outcome: () => recovered++ },
      { actions: () => [{ op: "caption", text: "next chapter" }] },
    ] });
    await e.start();
    assert.equal(recovered, 1, JSON.stringify(bad.op));
    assert.equal(e.log.length, 1);
    assert.equal(e.log[0].chapter, 0);
    assert.ok(!d.ops.some((o) => o[1] === "skipped"));
    assert.ok(d.ops.some((o) => o[1] === "next chapter"));
    assert.ok(e.finished);
  }
});

test("a recovery that throws is logged and playback still finishes", async () => {
  const e = createEngine({ clock: fakeClock(), driver: fakeDriver(), chapters: [
    { actions: () => [{ op: "assert", cond: () => false }], outcome: () => { throw Error("x"); } },
    { actions: () => [] },
  ] });
  await e.start();
  assert.ok(e.finished);
  assert.equal(e.log.length, 2);
});

test("seek resets to the chapter's known state and plays from there", async () => {
  const d = fakeDriver();
  const chapters = [0, 1, 2, 3].map((n) => ({ est: 100, actions: () => [{ op: "caption", text: "c" + n }] }));
  const e = createEngine({ clock: fakeClock(), driver: d, chapters });
  await e.seek(2);
  assert.deepEqual(d.ops.filter((o) => o[0] === "reset"), [["reset", 2]]);
  assert.deepEqual(d.ops.filter((o) => o[0] === "caption").map((o) => o[1]), ["c2", "c3"]);
});

test("seeking while playing cancels the old run; stop halts everything", async () => {
  const d = fakeDriver();
  const chapters = [0, 1, 2].map((n) => ({ actions: () => [{ op: "wait", ms: 500 }, { op: "caption", text: "c" + n }] }));
  const e = createEngine({ clock: fakeClock(), driver: d, chapters });
  const first = e.start();
  await turns(3);
  const second = e.seek(2);
  await Promise.all([first, second]);
  assert.deepEqual(d.ops.filter((o) => o[0] === "caption").map((o) => o[1]), ["c2"]);
  const third = e.start();
  await turns(3);
  e.stop();
  await third;
  assert.ok(!e.running && !e.finished);
});

test("pausing then seeking does not deadlock", async () => {
  const d = fakeDriver();
  const chapters = [0, 1].map((n) => ({ actions: () => [{ op: "wait", ms: 500 }, { op: "caption", text: "c" + n }] }));
  const e = createEngine({ clock: fakeClock(), driver: d, chapters });
  const first = e.start();
  await turns(3);
  e.pause();
  const second = e.seek(1);
  await Promise.all([first, second]);
  assert.ok(e.finished);
});

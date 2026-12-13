// The landing hero's sorting area: layout at five sizes (one of them the wide
// screen the area was redesigned for), every phrase and count against
// analyze() on the message shown, the pauses, the still states and performance.
const assert = require('node:assert/strict');

// What the area shows, read from the DOM, next to analyze() on the same text.
const readFlow = (p) =>
  p.evaluate(async () => {
    const { analyze } = await import('./engine.mjs');
    const box = document.getElementById('hero-flow');
    const text = box.querySelector('.flow-src').textContent;
    const m = analyze(text);
    const count = { Confirmed: 0, Unclear: 0, Missing: 0 };
    for (const f of m.findings) if (f.state in count) count[f.state]++;
    const heads = [...box.querySelectorAll('.flow-head b')].map((b) => +b.textContent);
    const area = box.getBoundingClientRect();
    const lanes = [...box.querySelectorAll('.flow-lane')].map((l) => l.getBoundingClientRect());
    const pills = [...box.querySelectorAll('.fp')].map((el) => {
      const f = m.findings.find((x) => x.key === el.dataset.key);
      const ev = f && f.state !== 'Missing' ? f.evidence.find((e) => e.end > e.start) : null;
      // Where it settles: its resting transform, whatever the animation is doing now.
      const x1 = parseFloat(el.style.getPropertyValue('--x1')), y1 = parseFloat(el.style.getPropertyValue('--y1'));
      const lane = lanes[['Confirmed', 'Unclear', 'Missing'].indexOf(el.dataset.state)];
      return {
        key: el.dataset.key, state: el.dataset.state, realState: f?.state, text: el.textContent,
        want: f ? (ev ? text.slice(ev.start, ev.end).trim() : f.title) : null,
        inLane: area.top + y1 >= lane.top - 1 && area.top + y1 + el.offsetHeight <= lane.bottom + 1 && area.left + x1 >= lane.left - 1 && area.left + x1 + el.offsetWidth <= lane.right + 1,
      };
    });
    return { text, count: [count.Confirmed, count.Unclear, count.Missing], heads, pills };
  });

// The man's speech bubble: its words against analyze() on the message shown.
const readSay = (p) =>
  p.evaluate(async () => {
    const { analyze } = await import('./engine.mjs');
    const text = document.querySelector('#hero-flow .flow-src').textContent;
    const m = analyze(text);
    const n = (s) => m.findings.filter((f) => f.state === s).length;
    return { said: document.querySelector('.walker-say .say-text').textContent, u: n('Unclear'), mi: n('Missing'), q: m.questions.length };
  });
const checkSay = (s, label) => {
  const parts = [s.mi && `${s.mi} missing`, s.u && `${s.u} unclear`].filter(Boolean).join(', ');
  const want = !s.u && !s.mi ? 'This one is clear. You can quote it as it stands.'
    : s.q ? `This one has ${parts}. Send ${s.q} ${s.q === 1 ? 'question' : 'questions'} before you quote.`
    : `This one has ${parts}. Check those before you quote.`;
  assert.equal(s.said, want, label + ': he says what analyze() found');
};

const checkFlow = (f, label) => {
  assert.ok(f.text.length > 20, label + ': a message is shown');
  assert.deepEqual(f.heads, f.count, label + ': row counts are analyze() counts');
  assert.ok(f.pills.length >= 5, label + ': phrases shown ' + f.pills.length);
  for (const p of f.pills) {
    assert.equal(p.state, p.realState, label + ': ' + p.key + ' sits in its real row');
    assert.equal(p.text, p.want, label + ': ' + p.key + ' shows its evidence or title');
    assert.ok(p.inLane, label + ': ' + p.key + ' settles inside its row');
  }
};

async function runHero(fresh) {
  for (const [w, h] of [[1440, 900], [1710, 950], [1024, 768], [768, 1024], [390, 844]]) {
    await fresh('hero layout ' + w + 'x' + h, async (p) => {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForFunction(() => window.__flow && window.__walk?.state());
      // He walks in on arrival: measure once he has stopped (and spoken, if he has room).
      await p.waitForFunction(() => { const s = window.__walk.state(); return s.settled && s.y === s.target; }, null, { timeout: 8000 });
      if (w >= 768) await p.waitForSelector('.walker-say.is-on', { timeout: 8000 });
      await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const R = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        const fig = R('.walker .rig');
        const body = { l: fig.l + fig.w * 0.2, r: fig.r - fig.w * 0.2, t: fig.t + 4, b: fig.b - 4 };
        const boxes = { h1: R('.walk-hero h1'), sub: R('.walk-sub'), cta: R('.walk-cta'), flow: R('#hero-flow'), say: R('.walker-say') };
        const hit = (a, b) => a.w && b.w && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
        const overlaps = [];
        const names = Object.keys(boxes);
        for (let i = 0; i < names.length; i++) {
          if (hit(body, boxes[names[i]])) overlaps.push('man/' + names[i]);
          for (let j = i + 1; j < names.length; j++) if (hit(boxes[names[i]], boxes[names[j]])) overlaps.push(names[i] + '/' + names[j]);
        }
        // Tallest stretch of the first screen with nothing drawn across it.
        const drawn = [...Object.values(boxes), fig, R('.hero-key'), R('.scroll-cue')].filter((b) => b.w);
        const cuts = [R('.site-header').b, innerHeight];
        for (const b of drawn) cuts.push(Math.min(innerHeight, Math.max(0, b.t)), Math.min(innerHeight, Math.max(0, b.b)));
        cuts.sort((a, b) => a - b);
        let blank = 0;
        for (let k = 1; k < cuts.length; k++) {
          const mid = (cuts[k - 1] + cuts[k]) / 2;
          if (mid > R('.site-header').b && !drawn.some((b) => b.t <= mid && mid <= b.b)) blank = Math.max(blank, cuts[k] - cuts[k - 1]);
        }
        return { overlaps, fig, flow: boxes.flow, say: boxes.say, header: R('.site-header').b, blank: blank / innerHeight, overflow: document.documentElement.scrollWidth > innerWidth, vw: innerWidth, vh: innerHeight };
      });
      assert.deepEqual(r.overlaps, [], w + ' no overlaps');
      assert.ok(!r.overflow, w + ' no horizontal overflow');
      assert.ok(r.fig.l >= 0 && r.fig.r <= r.vw && r.fig.b <= r.vh, w + ' he is fully on the first screen');
      assert.ok(r.blank <= 0.3, w + ' blank band ' + r.blank.toFixed(2));
      if (w >= 768) {
        assert.ok(r.flow.w > 300, w + ' the area is shown');
        assert.ok(r.flow.b <= r.vh, w + ' the area fits the first screen');
        assert.ok(r.fig.l >= r.flow.r, w + ' he stands right of the area');
        assert.ok(Math.abs(r.fig.b - r.flow.b) < 24, w + ' his feet are level with its bottom');
        assert.ok(r.say.w >= 180 && r.say.l >= r.flow.r && r.say.r <= r.vw && r.say.t >= r.header && r.say.b <= r.fig.t, w + ' his bubble sits over his head, beside the area, on screen ' + JSON.stringify(r.say));
        checkFlow(await readFlow(p), w + '');
      } else {
        assert.equal(r.flow.w, 0, 'phones leave the area out');
        assert.equal(r.say.w, 0, 'phones leave the bubble out');
      }
    }, { width: w === 390 ? 390 : 1440 });
  }

  await fresh('he walks in from the right edge, then says what the sample needs', async (p) => {
    await p.waitForFunction(() => document.querySelector('.walker.is-ready') && window.__walk?.state().len !== null);
    const seen = await p.evaluate(() => new Promise((done) => {
      const xs = [];
      const fig = document.querySelector('.walker .rig');
      (function tick() {
        const r = fig.getBoundingClientRect();
        xs.push({ x: r.left, face: window.__walk.state().face, say: document.querySelector('.walker-say').classList.contains('is-on') });
        if (window.__walk.state().settled || xs.length > 400) done(xs);
        else requestAnimationFrame(tick);
      })();
    }));
    const end = seen[seen.length - 1].x;
    assert.ok(seen[0].x > end + 100, 'he starts well right of his spot ' + seen[0].x.toFixed(0) + ' > ' + end.toFixed(0));
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i].x <= seen[i - 1].x + 0.5, 'he only walks left on the way in');
    const walking = seen.filter((s, i) => i + 1 < seen.length && seen[i + 1].x < s.x - 0.05);
    assert.ok(walking.length > 20, 'he is seen walking ' + walking.length + ' frames');
    assert.ok(walking.every((s) => s.face === -1 && !s.say), 'he faces his way and keeps quiet while walking');
    await p.waitForSelector('.walker-say.is-on');
    assert.match(await p.locator('.walker-say').innerText(), /^Hi!/, 'first a hello');
    await p.waitForFunction(() => /^This one/.test(window.__flow.state().said), null, { timeout: 15000 });
    checkSay(await readSay(p), 'sample 1');
    await p.evaluate(() => scrollTo(0, 400));
    await p.waitForFunction(() => !document.querySelector('.walker-say.is-on'));
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForSelector('.walker-say.is-on');
  });

  await fresh('hero area cycles samples and matches analyze() each time, also on new text', async (p) => {
    await p.waitForFunction(() => window.__flow?.state().text);
    checkFlow(await readFlow(p), 'sample 1');
    const first = (await p.evaluate(() => window.__flow.state())).slot;
    await p.waitForFunction((s) => window.__flow.state().slot !== s, first, { timeout: 20000 });
    await p.waitForTimeout(200);
    checkFlow(await readFlow(p), 'sample 2');
    const text = 'We need a portfolio site with Home, About and Contact pages. Launch on 20 March 2027. The client will provide photos.';
    assert.equal(await p.evaluate((t) => window.__flow.show(t), text), true);
    const f = await readFlow(p);
    assert.equal(f.text, text);
    checkFlow(f, 'new text');
    assert.equal(await p.evaluate(() => window.__flow.show('   ')), false, 'text with nothing to sort is skipped');
    assert.equal((await readFlow(p)).text, text);
  });

  await fresh('hero area pauses in a hidden tab and off screen', async (p) => {
    await p.waitForFunction(() => document.querySelector('#hero-flow.is-run .fp'));
    const playing = () => p.evaluate(() => [...new Set(document.querySelector('#hero-flow .fp').getAnimations().map((a) => a.playState))]);
    const setHidden = (on) => p.evaluate((on) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
      document.dispatchEvent(new Event('visibilitychange'));
    }, on);
    assert.deepEqual(await playing(), ['running']);
    await setHidden(true);
    assert.deepEqual(await playing(), ['paused'], 'hidden tab');
    await setHidden(false);
    assert.deepEqual(await playing(), ['running']);
    await p.evaluate(() => scrollTo(0, innerHeight * 2));
    await p.waitForFunction(() => window.__flow.state().paused.includes('offscreen'));
    assert.deepEqual(await playing(), ['paused'], 'off screen');
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForFunction(() => !window.__flow.state().paused.length);
  });

  await fresh('hovering mid-flight glides every phrase to its column, clear of Ask first, then holds', async (p) => {
    const { EXAMPLES } = await p.evaluate(async () => ({ EXAMPLES: (await import('./engine.mjs')).EXAMPLES.map((e) => e.text) }));
    const box = await p.locator('#hero-flow').boundingBox();
    const settled = () => p.evaluate(() => {
      const ps = [...document.querySelectorAll('#hero-flow .fp')];
      const off = ps.filter((e) => {
        const m = new DOMMatrix(getComputedStyle(e).transform);
        return Math.abs(m.e - parseFloat(e.style.getPropertyValue('--x1'))) > 1 || Math.abs(m.f - parseFloat(e.style.getPropertyValue('--y1'))) > 1 || +getComputedStyle(e).opacity < 0.99;
      }).map((e) => e.textContent);
      const rs = ps.map((e) => e.getBoundingClientRect());
      const ask = document.querySelector('#hero-flow .flow-ask');
      const a = ask.textContent ? ask.getBoundingClientRect() : null;
      return {
        n: ps.length, off,
        overlap: rs.some((r, i) => rs.slice(i + 1).some((c) => Math.min(r.right, c.right) - Math.max(r.left, c.left) > 1 && Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 1)),
        onAsk: a ? ps.filter((e) => e.getBoundingClientRect().bottom > a.top).map((e) => e.textContent) : [],
        src: +getComputedStyle(document.querySelector('#hero-flow .flow-src')).opacity,
      };
    });
    for (const [i, text] of EXAMPLES.entries())
      for (const wait of [500, 1400, 6900]) {
        await p.mouse.move(2, 2);
        await p.waitForFunction(() => !window.__flow.state().paused.includes('hover'));
        assert.ok(await p.evaluate((t) => window.__flow.show(t), text));
        await p.waitForTimeout(wait);
        const label = 'example ' + (i + 1) + ' hovered at ' + wait + 'ms';
        // Watch every frame from the hover on: phrases must glide, not snap.
        const watch = p.evaluate(() => new Promise((done) => {
          const tracks = new Map();
          let start;
          requestAnimationFrame(function f(t) {
            start ??= t;
            for (const e of document.querySelectorAll('#hero-flow .fp')) {
              const m = new DOMMatrix(getComputedStyle(e).transform);
              (tracks.get(e) || tracks.set(e, []).get(e)).push([m.e, m.f]);
            }
            if (t - start < 2800) requestAnimationFrame(f);
            else done([...tracks].map(([e, pts]) => {
              let step = 0, travel = 0;
              for (let k = 1; k < pts.length; k++) {
                const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
                step = Math.max(step, d);
                travel += d;
              }
              return { text: e.textContent, step, travel, frames: pts.length };
            }));
          });
        }));
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await p.waitForFunction(() => window.__flow.state().paused.includes('hover'));
        const rates = await p.evaluate(() => [...document.querySelectorAll('#hero-flow .fp, #hero-flow .flow-src')].flatMap((e) => e.getAnimations().map((x) => Math.abs(x.playbackRate))));
        assert.ok(Math.max(...rates) <= 0.9 + 1e-9, label + ': no phrase rushes into place (fastest at ' + Math.max(...rates).toFixed(2) + 'x normal speed)');
        const moving = (await watch).filter((t) => t.travel > 40);
        // At 6900ms the first phrases are fading out: they glide back, a short move.
        if (wait < 6900) assert.ok(moving.length > 0, label + ': some phrases were still on their way');
        for (const t of moving) assert.ok(t.step < t.travel * 0.5, label + ': "' + t.text + '" glides to its column (largest frame step ' + t.step.toFixed(0) + 'px of ' + t.travel.toFixed(0) + 'px)');
        await p.waitForFunction(() => !document.getElementById('hero-flow').classList.contains('is-gliding'));
        const s = await settled();
        assert.ok(s.n > 0, label + ': phrases shown');
        assert.deepEqual(s.off, [], label + ': every phrase sits in its column');
        assert.equal(s.overlap, false, label + ': no phrases on top of each other');
        assert.deepEqual(s.onAsk, [], label + ': no phrase covers Ask first');
        assert.equal(s.src, 1, label + ': the message stays readable');
        const a = await p.evaluate(() => [...document.querySelectorAll('#hero-flow .fp')].map((e) => getComputedStyle(e).transform).join());
        await p.waitForTimeout(400);
        assert.equal(await p.evaluate(() => [...document.querySelectorAll('#hero-flow .fp')].map((e) => getComputedStyle(e).transform).join()), a, label + ': held still');
      }
    await p.mouse.move(2, 2);
    await p.waitForFunction(() => document.querySelector('#hero-flow .fp')?.getAnimations().some((x) => x.playState === 'running'));
  });

  for (const [name, options] of [['reduced motion', { reduced: true }], ['lite', { query: '?motion=lite' }]]) {
    await fresh('hero still state: ' + name, async (p) => {
      await p.waitForFunction(() => window.__flow?.state().text);
      await p.waitForTimeout(600);
      assert.equal((await p.evaluate(() => window.__flow.state())).mode, 'static');
      assert.equal(await p.evaluate(() => document.getElementById('hero-flow').getAnimations({ subtree: true }).length), 0, name + ': nothing moves');
      checkFlow(await readFlow(p), name);
      await p.waitForSelector('.walker-say.is-on');
      checkSay(await readSay(p), name);
    }, options);
  }

  await fresh('hero area at 4x CPU: frames and layout shift', async (p) => {
    await p.evaluate(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await p.waitForFunction(() => document.querySelector('#hero-flow.is-run .fp'));
    const m = await p.evaluate(async () => {
      const frames = [], long = [];
      const o = new PerformanceObserver((l) => long.push(...l.getEntries().map((e) => e.duration)));
      o.observe({ entryTypes: ['longtask'] });
      await new Promise((done) => {
        let prev, start;
        requestAnimationFrame(function f(t) {
          start ??= t;
          if (prev !== undefined) frames.push(t - prev);
          prev = t;
          if (t - start < 6000) requestAnimationFrame(f);
          else done();
        });
      });
      o.disconnect();
      frames.sort((a, b) => a - b);
      return { fps: (1000 * frames.length) / frames.reduce((a, b) => a + b, 0), max: frames[frames.length - 1], long, cls: window.__cls };
    });
    console.log('hero area 4x CPU', m);
    assert.ok(m.fps >= 55 && m.max <= 50, JSON.stringify(m));
    assert.ok(m.cls < 0.05, 'CLS ' + m.cls);
  }, { cpu: true });
}
module.exports = { runHero };

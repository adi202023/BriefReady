// The layered character (dist/src/rig.js, dist/walk.css).
// (a) Joints hold: at every pose and at 24 walk phases each layer's joint anchor stays
//     within 2px of the anchor it hangs from (torso, or the hand for the case).
// (b) The figure stays inside the viewport and never overlaps card text or the header
//     at 1440, 1024, 768 and 390, at every stop in both scroll directions.
const assert = require('node:assert/strict');
const settle = (page) => page.waitForFunction(() => { const s = window.__walk?.state(); return s && s.settled && Math.abs(s.y - s.target) < 1; }, null, { timeout: 8000 });
async function at(page, y) { await page.evaluate((y) => window.scrollTo(0, y), y); await settle(page); return page.evaluate(() => window.__walk.state()); }

async function checkJoints(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const bad = await page.evaluate(async () => {
    const { POSES, pose, stride } = await import('/src/rig.js');
    const src = document.querySelector('.walker .rig');
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:40px;top:40px;height:408px;width:142px;z-index:99';
    const st = document.createElement('style');
    st.textContent = '.joint-test,.joint-test *{transition:none!important;animation:none!important}';
    const rig = src.cloneNode(true);
    rig.classList.add('joint-test');
    box.append(rig); document.body.append(box, st);
    const A = (part, name) => { const r = rig.querySelector(`[data-part="${part}"] > [data-anchor="${name}"]`).getBoundingClientRect(); return [r.left, r.top]; };
    const pairs = [['head', 'neck', 'torso', 'neck'], ['armL', 'shoulder', 'torso', 'shoulderL'], ['armR', 'shoulder', 'torso', 'shoulderR'], ['legL', 'hip', 'torso', 'hipL'], ['legR', 'hip', 'torso', 'hipR']];
    const out = []; let n = 0;
    for (const [name, P] of Object.entries(POSES))
      for (let i = 0; i < 24; i++) {
        const W = stride((i / 24) * Math.PI * 2);
        pose(rig, { ...W, armL: P.armL + W.armL, armR: P.armR + W.armR, head: P.head, headX: 0, down: P.down }, P.held);
        rig.getBoundingClientRect();
        // Scale to source px: the test rig is drawn at 1u = 1px, so 2px here is 2 source px.
        for (const [a, an, b, bn] of P.down ? pairs : [...pairs, ['case', 'handle', 'armR', 'hand']]) {
          const [x1, y1] = A(a, an), [x2, y2] = A(b, bn), d = Math.hypot(x1 - x2, y1 - y2);
          n++;
          if (d > 2) out.push(`${name} phase ${i}: ${a}.${an} ${d.toFixed(1)}px from ${b}.${bn}`);
        }
      }
    box.remove(); st.remove();
    return { n, out: [...new Set(out)] };
  });
  assert.ok(bad.n >= 7 * 24 * 5, 'checked ' + bad.n + ' joints');
  assert.deepEqual(bad.out, [], 'joint anchors stay together');
  return bad.n;
}

async function checkBounds(page) {
  for (const width of [1440, 1024, 768, 390]) {
    const height = width < 500 ? 844 : 900;
    await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
    // Every painted frame: the figure inside the viewport, clear of the header and of card
    // text. A ResizeObserver tick runs after all animation-frame callbacks and layout,
    // just before paint, so it reads what is drawn, not the state before the walk updates.
    await page.evaluate(() => {
      window.__hits = []; cancelAnimationFrame(window.__hitRaf); window.__hitRO?.disconnect(); window.__hitTick?.remove();
      const W = document.querySelector('.walker .rig'), hd = document.querySelector('.site-header');
      const text = [...document.querySelectorAll('.walk .stop :is(h2,h3,p,li,a,button)')];
      const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const tick = document.body.appendChild(document.createElement('div'));
      tick.style.cssText = 'position:absolute;left:0;top:0;height:1px;visibility:hidden';
      window.__hitTick = tick;
      let odd = false;
      (function f() { tick.style.width = (odd = !odd) ? '1px' : '2px'; window.__hitRaf = requestAnimationFrame(f); })();
      (window.__hitRO = new ResizeObserver(() => {
        const b = W.getBoundingClientRect(), pose = window.__walk.state().pose;
        if (b.width && getComputedStyle(W).visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight) {
          if (b.left < -1 || b.right > innerWidth + 1) window.__hits.push(pose + ': outside the viewport ' + Math.round(b.left) + '-' + Math.round(b.right));
          if (hit(b, hd.getBoundingClientRect())) window.__hits.push(pose + ': under the header');
          for (const t of text) if (t.checkVisibility() && hit(b, t.getBoundingClientRect())) window.__hits.push(pose + ': over ' + t.tagName + ' ' + (t.textContent || '').trim().slice(0, 24));
        }
      })).observe(tick);
    });
    const s0 = await at(page, 0), top = s0.top;
    const poses = [], lens = [];
    for (const y of s0.stops) {
      const s = await at(page, Math.max(0, top + y - s0.cam * height));
      poses.push(s.pose); lens.push(s.len);
    }
    assert.deepEqual(poses, ['phone', 'glass', 'board', 'send'], width + ' poses ' + poses);
    for (let i = 1; i < lens.length; i++) assert.ok(lens[i] > lens[i - 1], width + ' forward ' + lens);
    const end = await at(page, top + s0.maxY - s0.cam * height + 20);
    assert.equal(end.pose, 'point', width + ' points at the door');
    for (let i = s0.stops.length - 1; i >= 0; i--) {
      const s = await at(page, Math.max(0, top + s0.stops[i] - s0.cam * height));
      assert.ok(Math.abs(s.len - lens[i]) <= 1, width + ' back ' + i + ' ' + s.len + ' vs ' + lens[i]);
    }
    assert.deepEqual([...new Set(await page.evaluate(() => window.__hits))], [], width + ' figure box clear in every frame');
  }
}
async function checkPoses(page) {
  await checkJoints(page);
  await checkBounds(page);
}
module.exports = { checkPoses, checkJoints, checkBounds };

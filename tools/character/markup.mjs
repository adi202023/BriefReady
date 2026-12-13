// Writes the layered character into dist/index.html between the rig markers,
// from dist/assets/character/rig.json. Run: node tools/character/markup.mjs
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../../dist/", import.meta.url);
const rig = JSON.parse(readFileSync(new URL("assets/character/rig.json", dir)));
const [RW, RH] = rig.size;
const p = (v) => +v.toFixed(3) + "%";
const at = (L, [x, y]) => `left:${p(((x - L.x) / L.width) * 100)};top:${p(((y - L.y) / L.height) * 100)}`;
const box = (L, P) =>
  `left:${p(((L.x - P.x) / P.width) * 100)};top:${p(((L.y - P.y) / P.height) * 100)};` +
  `width:${p((L.width / P.width) * 100)};height:${p((L.height / P.height) * 100)};` +
  `transform-origin:${p(((L.pivot[0] - L.x) / L.width) * 100)} ${p(((L.pivot[1] - L.y) / L.height) * 100)}`;
const pic = (L, eager) =>
  `<picture><source srcset="./assets/character/${L.file}" type="image/webp">` +
  `<img src="./assets/character/${L.fallback}" width="${L.width}" height="${L.height}" alt="" ` +
  (eager ? `fetchpriority="high" decoding="sync"` : `decoding="async"`) +
  `></picture>`;
// Props live in the hand, so they rotate with the arm.
const HELD = { armL: ["phone", "glass", "board"], armR: ["thumb", "point", "plane"] };
const FIGURE = { x: 0, y: 0, width: RW, height: RH };
// viewBoxes of the existing prop drawings (they were drawn in the old figure's coordinates).
const VB = { phone: "34 144 25 37", glass: "29 155 36 56", board: "20 138 60 70", thumb: "43 153 27 25", point: "44 154 25 35", plane: "0 0 25 25" };

function part(k, parent = FIGURE, inner = "") {
  const L = rig.layers[k];
  // The case can be set down: it undoes the arm's turn about the shoulder, so these are shoulder minus handle.
  const extra = L.parent
    ? `;--sx:calc(${+(rig.layers[L.parent].anchors.shoulder[0] - L.pivot[0]).toFixed(2)} * var(--u));--sy:calc(${+(rig.layers[L.parent].anchors.shoulder[1] - L.pivot[1]).toFixed(2)} * var(--u))`
    : "";
  const anchors = Object.entries(L.anchors)
    .map(([n, xy]) => `<i data-anchor="${n}" style="${at(L, xy)}"></i>`)
    .join("");
  const hand = HELD[k]
    ? `<span class="hand" style="${at(L, L.anchors.hand)}">` +
      HELD[k].map((n) => `<svg class="held held-${n}" data-prop="${n}" viewBox="${VB[n]}"><use href="#${n}-prop"/></svg>`).join("") +
      `</span>`
    : "";
  return (
    `<div class="part part-${k}" data-part="${k}" style="${box(L, parent)}${extra}">` +
    `<div class="limb">${pic(L, k === "torso" || k === "head")}${hand}${inner}</div>${anchors}</div>`
  );
}

const html =
  `<div class="rig" data-rig style="aspect-ratio:${RW}/${RH}"><span class="rig-glow"></span><span class="rig-shadow"></span>` +
  `<div class="rig-body">${part("legL")}${part("legR")}<div class="rig-upper">` +
  `${part("torso")}${part("armL")}${part("armR", FIGURE, part("case", rig.layers.armR))}${part("head")}` +
  `</div></div></div>`;

const file = new URL("index.html", dir);
const src = readFileSync(file, "utf8");
if (!/<!-- rig:start -->[\s\S]*?<!-- rig:end -->/.test(src)) throw new Error("rig markers not found in index.html");
writeFileSync(file, src.replace(/<!-- rig:start -->[\s\S]*?<!-- rig:end -->/, () => `<!-- rig:start -->${html}<!-- rig:end -->`));
console.log("rig markup", html.length, "bytes");

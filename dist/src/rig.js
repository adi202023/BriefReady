// The layered character (assets/character, markup from tools/character/markup.mjs).
// A pose is a set of joint angles plus the props in hand. Angles go to custom
// properties on the rig and walk.css turns them into transforms, so the same
// rig serves the landing walk, the workspace helper and the demo narrator.
// Arms: positive swings the arm out to the left of the picture, negative to the right.

export const POSES = {
  neutral: { armL: 0, armR: 0, head: 0, down: 0, held: "" },
  phone: { armL: -24, armR: 0, head: -5, down: 0, held: "phone" },
  glass: { armL: 38, armR: 0, head: -4, down: 0, held: "glass" },
  board: { armL: -18, armR: 0, head: 3, down: 1, held: "board" },
  send: { armL: 22, armR: -26, head: 2, down: 1, held: "board plane", wave: true },
  thumb: { armL: 0, armR: -26, head: 3, down: 1, held: "thumb" },
  point: { armL: 0, armR: -35, head: 5, down: 1, held: "point" },
};
// One stride at a walk phase (radians): legs swing opposite each other, each arm
// against its leg, the case arm less; the body bobs and sways with the step.
export function stride(phase) {
  const sw = Math.sin(phase),
    bob = -Math.abs(Math.cos(phase)) * 7;
  return { legL: sw * 10, legR: -sw * 10, armL: -sw * 12, armR: sw * 6, bob, sway: sw * 2, shadow: 1 + bob / 40 };
}
const KEYS = ["armL", "armR", "legL", "legR", "head", "headX", "bob", "sway", "down", "shadow"];

// Write joint values (degrees, px, 0..1) onto a rig element.
export function pose(rig, J, held) {
  const st = rig.style;
  for (const k of KEYS) if (J[k] !== undefined) st.setProperty("--" + k, +J[k].toFixed(3));
  if (held !== undefined && rig.dataset.held !== held) rig.dataset.held = held;
}

// A static copy of the landing rig, for the helper, the narrator and empty lists.
// Both helpers are decoration: a failure is logged and never stops the caller.
export function cloneRig(name = "neutral") {
  try {
    return copyRig(name);
  } catch (e) {
    console.warn("BriefReady: character unavailable", e);
    return null;
  }
}
function copyRig(name) {
  const src = document.querySelector(".walker .rig");
  if (!src) return null;
  const rig = src.cloneNode(true);
  rig.removeAttribute("style");
  rig.style.aspectRatio = src.style.aspectRatio;
  rig.classList.add("rig-static");
  rig.setAttribute("aria-hidden", "true");
  for (const img of rig.querySelectorAll("img")) img.decoding = "async";
  setPose(rig, name);
  return rig;
}
export function setPose(rig, name) {
  try {
    applyPose(rig, name);
  } catch (e) {
    console.warn("BriefReady: pose skipped", e);
  }
}
function applyPose(rig, name) {
  const P = POSES[name] || POSES.neutral;
  rig.dataset.pose = name;
  pose(rig, { armL: P.armL, armR: P.armR, head: P.head, down: P.down, legL: 0, legR: 0, headX: 0, bob: 0, sway: 0, shadow: 1 }, P.held);
}

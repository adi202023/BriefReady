// A small freelancer in the corner: the landing character, posed per
// chapter, echoing the chapter caption in a bubble. The caption itself is
// announced by the player's live region, so this figure is decorative and
// hidden from assistive technology.
// The character is optional: the demo runs without it if the rig fails to load.
let rigLib = null;
const ready = import("../rig.js").then((m) => (rigLib = m)).catch((e) => console.warn("BriefReady: narrator without character", e));

// Chapter pose numbers in script.js.
const POSE_NAMES = ["neutral", "point", "glass", "board", "thumb"];

export function createNarrator() {
  const root = document.createElement("div");
  root.className = "demo-narrator";
  root.setAttribute("aria-hidden", "true");
  const bubble = document.createElement("p");
  bubble.className = "demo-bubble";
  let rig = null;
  let posed = "neutral";
  root.append(bubble);
  ready.then(() => {
    rig = rigLib?.cloneRig(posed) ?? null;
    if (rig) root.append(rig);
  });
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    el: root,
    pose(n) {
      posed = POSE_NAMES[Math.max(0, Math.min(4, n | 0))];
      if (rig) rigLib.setPose(rig, posed);
    },
    say(text) {
      bubble.textContent = text;
      if (!calm())
        bubble.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], {
          duration: 300,
          easing: "ease-out",
        });
    },
  };
}

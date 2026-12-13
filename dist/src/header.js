// The header stays fixed and always visible. After the first scroll it settles into a
// compact 56px band (scaleY on the bar, the inverse on its contents), so only transforms
// change and nothing below it moves. Gradual scrolling eases into it; a jump (a link, the
// demo, Home/End) snaps straight there, so whatever the jump lands on is never covered.
const header = document.querySelector(".site-header");
if (header) {
  let last = scrollY;
  const update = () => {
    const jump = Math.abs(scrollY - last) > innerHeight / 2;
    last = scrollY;
    const compact = scrollY > 4;
    if (compact === header.classList.contains("is-compact")) return;
    header.classList.toggle("is-snap", jump);
    header.classList.toggle("is-compact", compact);
  };
  addEventListener("scroll", update, { passive: true });
  // The settled position always decides, even when scroll events were coalesced.
  addEventListener("scrollend", update, { passive: true });
  addEventListener("hashchange", () => requestAnimationFrame(update));
  update();
}

// Header and landing links: plain scrolling that lands below the fixed header.
// This is core navigation, so it lives here and never depends on the walk
// animation: a stop link asks the walk where to land and falls back to the
// section itself when the walk is not running.
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
for (const link of document.querySelectorAll("[data-jump]")) {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
    const id = link.hash;
    const target = id ? document.getElementById(id.slice(1)) : null;
    if (!target) return;
    event.preventDefault();
    if (location.hash !== id) history.pushState(null, "", id);
    let top = null;
    try {
      top = window.__walk?.stopTop?.(target.id) ?? null;
    } catch {}
    if (top !== null) scrollTo({ top, behavior: reduced.matches ? "instant" : "smooth" });
    else target.scrollIntoView({ block: "start", behavior: "instant" });
    if (!target.contains(document.activeElement)) {
      const heading = [...target.querySelectorAll("h2")].find((h) => h.offsetParent);
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }
  });
}

// "Watch demo" is wired by the demo module. If that module could not load, the
// button still does something useful: it opens the workspace instead of nothing.
document.addEventListener("click", (event) => {
  const watch = event.target.closest?.("[data-watch]");
  if (!watch || window.__briefreadyDemo) return;
  console.warn("BriefReady: demo unavailable, opening the workspace");
  document.getElementById("workspace")?.scrollIntoView({ block: "start", behavior: "instant" });
});

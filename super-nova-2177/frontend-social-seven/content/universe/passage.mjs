// A single, short-lived launch point for same-document navigation. No history,
// storage, timer or extra route is needed to hand off to the map.
let entry;
const moving = () => typeof Element.prototype.animate === "function" &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;

export function rememberMapEntry(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !moving()) return;
  const rect = event.currentTarget.getBoundingClientRect();
  entry = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, time: performance.now() };
  const sky = document.querySelector(".sn-sky");
  if (sky) arriveAtMap(sky);
}

export function arriveAtMap(sky) {
  const origin = entry;
  entry = null;
  if (!origin || !sky || !moving() || performance.now() - origin.time > 4000) return;
  const box = sky.getBoundingClientRect();
  const x = origin.x - box.left, y = origin.y - box.top;
  const distance = Math.hypot(box.width, box.height) + Math.abs(y);
  const opts = { duration: 680, easing: "cubic-bezier(.16,.72,.22,1)" };
  const iris = sky.animate([
    { clipPath: `circle(18px at ${x}px ${y}px)` },
    { clipPath: `circle(${distance}px at ${x}px ${y}px)` },
  ], opts);
  const approach = sky.querySelector(".sn-stage")?.animate([
    { transform: `translate(${x - box.width / 2}px, ${y - box.height / 2}px) scale(.14) rotate(-14deg)` },
    { transform: "none" },
  ], opts);
  return () => { iris.cancel(); approach?.cancel(); };
}

// Keep the real post visible outside the opening. The map has a physical
// destination of its own, the origami bird at its center.
export function enterWorld(dialog, trigger) {
  if (!moving()) return;
  const sky = trigger?.closest(".sn-sky");
  const stage = sky?.querySelector(".sn-stage");
  const box = (stage || trigger)?.getBoundingClientRect();
  const x = dialog.clientWidth / 2, y = dialog.clientHeight / 2;
  const visible = box?.width && box.bottom > 0 && box.top < 2 * y;
  const cx = visible ? box.left + box.width / 2 : x;
  const cy = visible ? box.top + box.height * (stage ? .484 : .5) : y;
  const radius = Math.hypot(x, y) + 4;
  const duration = stage ? 850 : 710;
  const animations = [];
  function play(node, frames, easing = "linear") {
    if (node) animations.push(node.animate(frames, { duration, easing }));
  }
  if (stage) {
    play(stage, [
      { transform: "scale(1)" },
      { transform: "scale(2.1) rotate(4deg)", offset: .48 },
      { transform: "scale(6) rotate(12deg)" },
    ], "cubic-bezier(.5,.06,.52,1)");
    for (const node of sky.querySelectorAll("header, footer, .sn-tools, .sn-demo")) {
      play(node, [{ opacity: 1 }, { opacity: 0, offset: .24 }, { opacity: 0 }]);
    }
  }

  // The bright rim and the clipping circle follow the same path, even for
  // a scrolled post near the edge of the screen or a direct world link.
  const stops = [
    { offset: 0, r: 0, travel: 0 },
    { offset: .26, r: 22, travel: .08 },
    { offset: .54, r: Math.min(x, y) * .64, travel: .68 },
    { offset: 1, r: radius, travel: 1 },
  ].map(({ offset, r, travel }) => ({ offset, r, px: cx + (x-cx)*travel, py: cy + (y-cy)*travel }));
  dialog.classList.add("sn-arriving");
  dialog.style.setProperty("--entry-duration", duration + "ms");
  const accelerate = "cubic-bezier(.32,.12,.35,1)";
  play(dialog, stops.map(({ offset, r, px, py }) => ({
    offset, clipPath: `circle(${r}px at ${px}px ${py}px)`,
  })), accelerate);
  play(dialog.querySelector(".sn-iris"), stops.map(({ offset, r, px, py }) => ({
    offset, opacity: offset === 1 ? 0 : 1,
    transform: `translate(${px}px, ${py}px) scale(${r / 150})`,
  })), accelerate);
  for (const node of dialog.querySelectorAll(".sn-hud, .sn-pilot, .sn-score, .sn-frame")) {
    play(node, [{ opacity: 0 }, { opacity: 0, offset: .65 }, { opacity: 1 }]);
  }

  function clear() {
    animations.forEach(a => a.cancel());
    dialog.classList.remove("sn-arriving");
    dialog.style.removeProperty("--entry-duration");
  }
  animations.at(-1).onfinish = clear;
  return clear;
}

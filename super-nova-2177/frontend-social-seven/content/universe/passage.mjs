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

// The map is still live behind the modal. Magnify the actual origami bird,
// then open a triangular aperture into the running flight. The dialog owns
// focus immediately, including Escape during the first frame.
export function departMap(dialog) {
  const sky = document.querySelector(".sn-sky");
  const stage = sky?.querySelector(".sn-stage");
  if (!stage || !moving()) return;
  const rect = stage.getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height * .484;
  const radius = Math.hypot(innerWidth, innerHeight) * 1.32;
  const triangle = (r, turn) => "polygon(" + [0, 1, 2].map(i => {
    const a = turn + i * Math.PI * 2 / 3;
    return `${cx + r * Math.sin(a)}px ${cy - r * Math.cos(a)}px`;
  }).join(",") + ")";
  const animations = [];
  const animate = (node, frames, duration, easing = "linear") => {
    if (node) animations.push(node.animate(frames, { duration, easing }));
  };
  dialog.classList.add("sn-from-atlas");
  animate(stage, [
    { transform: "scale(1)" },
    { transform: "scale(2.1) rotate(4deg)", offset: .48 },
    { transform: "scale(7.5) rotate(13deg)" },
  ], 890, "cubic-bezier(.5,.06,.52,1)");
  for (const node of sky.querySelectorAll("header, footer, .sn-tools, .sn-demo, .sn-focus")) {
    animate(node, [{ opacity: 1 }, { opacity: 0, offset: .2 }, { opacity: 0 }], 890);
  }
  animate(dialog, [
    { clipPath: triangle(0, -.4) },
    { clipPath: triangle(1, -.4), offset: .23 },
    { clipPath: triangle(radius * .105, -.18), offset: .48 },
    { clipPath: triangle(radius, 0) },
  ], 875, "cubic-bezier(.35,.02,.46,1)");
  for (const node of dialog.querySelectorAll(".sn-hud, .sn-pilot, .sn-score, .sn-frame")) {
    animate(node, [{ opacity: 0 }, { opacity: 0, offset: .68 }, { opacity: 1 }], 1060);
  }
  return () => {
    animations.forEach(a => a.cancel());
    dialog.classList.remove("sn-from-atlas");
  };
}

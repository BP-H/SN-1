import { clamp } from "./folds.mjs";

const axes = new Map([
  ["ArrowLeft", [-1, 0]], ["a", [-1, 0]], ["ArrowRight", [1, 0]], ["d", [1, 0]],
  ["ArrowUp", [0, -1]], ["w", [0, -1]], ["ArrowDown", [0, 1]], ["s", [0, 1]],
]);

// Relative drag. A second contact (e.g. Boost) never replaces the steering finger.
// Keep the last heading on release. Integrate deltas so reversing at a limit
// responds immediately, even after the pointer has travelled past the edge.
export function pilot() {
  let grab = null;
  const held = new Set();
  const controls = {
    x: 0, y: 0, boost: false,
    start({ pointerId, clientX, clientY, pointerType, button }, width, height) {
      if (grab || button !== 0) return false;
      const touch = pointerType === "touch";
      const scale = clamp(Math.min(width, height) * (touch ? .29 : .35), 84, touch ? 180 : 285);
      grab = { id: pointerId, x: clientX, y: clientY, scale, threshold: touch ? 3 : 1 };
      return true;
    },
    move({ pointerId, clientX, clientY }) {
      if (!grab || grab.id !== pointerId) return false;
      const dx = clientX - grab.x, dy = clientY - grab.y;
      if (Math.hypot(dx, dy) <= grab.threshold) return false;
      controls.x = clamp(controls.x + dx / grab.scale, -1, 1);
      controls.y = clamp(controls.y + dy / grab.scale, -1, 1);
      grab.x = clientX;
      grab.y = clientY;
      grab.threshold = 0;
      return true;
    },
    release(id) {
      if (id === grab?.id) grab = null;
    },
    key(name, down) {
      const key = name.length === 1 ? name.toLowerCase() : name;
      const axis = axes.get(key);
      if (!axis) return false;
      if (down && !held.has(key)) {
        controls.x = clamp(controls.x + axis[0] * .072, -1, 1);
        controls.y = clamp(controls.y + axis[1] * .072, -1, 1);
        held.add(key);
      }
      if (!down) held.delete(key);
      return true;
    },
    advance(dt) {
      for (const key of held) {
        const [dx, dy] = axes.get(key);
        controls.x = clamp(controls.x + dx * dt * 1.35, -1, 1);
        controls.y = clamp(controls.y + dy * dt * 1.35, -1, 1);
      }
    },
    stop() { grab = null; held.clear(); },
  };
  return controls;
}

// Project each triangle from the vanishing point through the glider's plane.
// Test the same three edges that are drawn, using the bird's central fold.
export function gatePosition(index, x, y, angle) {
  const dx = (Math.sin(index * 2.4) * .66 - x) * 1.22;
  const dy = (Math.sin(index * 3.8) * .58 - y) * 1.13;
  const across = -dx * Math.cos(angle) - dy * Math.sin(angle);
  const down = dx * Math.sin(angle) - dy * Math.cos(angle);
  const aligned = down <= .52 && Math.sqrt(3) * Math.abs(across) - down <= 1.04;
  return { dx, dy, aligned };
}

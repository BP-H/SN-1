// Small perspective canvas renderer shared by the account atlas and flight.
// Geometry and colors are generated locally. No text is evaluated as code.
export const TAU = 2 * Math.PI;
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
export const spectrum = ["#ff3184", "#ff8572", "#fff444", "#baff31", "#40ffda", "#55b9ff", "#bb8cff"];

export function seed(text) {
  let number = 917;
  for (const char of text) number = (Math.imul(number, 31) + char.codePointAt(0)) >>> 0;
  return number;
}

export function randomSeries(initial) {
  let value = initial >>> 0;
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function face(ctx, points, fill, line) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.stroke();
  }
}

export function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export function spark(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  face(
    ctx,
    [
      [0, -r],
      [r * 0.13, -r * 0.13],
      [r * 0.78, 0],
      [r * 0.13, r * 0.13],
      [0, r],
      [-r * 0.13, r * 0.13],
      [-r * 0.78, 0],
      [-r * 0.13, -r * 0.13],
    ],
    color,
  );
  ctx.restore();
}

export function crystal(ctx, x, y, size, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  const peak = [0, -1],
    left = [-0.77, 0.18],
    right = [0.65, 0.26],
    base = [0.14, 0.98],
    ridge = [-0.18, 0.04];
  face(ctx, [peak, left, ridge], "#fff");
  face(ctx, [peak, ridge, right], color);
  face(ctx, [left, ridge, base], color);
  face(ctx, [ridge, right, base], color + "82");
  ctx.restore();
}

// Side view of a crane. Fold hinges move the far and near wing independently.
// Model units span roughly 230 x 160, with the centre of mass at the origin.
export function crane(ctx, x, y, width, beat, turn = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / 230, width / 230);
  ctx.rotate(-0.065 + turn);
  ctx.lineWidth = 0.23;
  const a = [-49, 16],
    b = [19, 6],
    c = [41, 30],
    d = [8, 53],
    e = [-22, 30];
  const head = [77, -43],
    crown = [92, -38],
    jaw = [84, -28],
    neck = [59, -5];
  const tip = [-78 - beat * 8, -94 + beat * 23],
    fold = [-23, -61 + beat * 14];
  const far = [62 + beat * 3, -79 + beat * 17],
    elbow = [12, -33 + beat * 6];
  const faces = [
    // far wing and neck
    [elbow, far, [40, -19], "#edff70"],
    [elbow, [40, -19], b, "#3ff5c4"],
    [far, [40, -19], c, "#84ebff"],
    [c, [40, -19], b, "#3182ff"],
    [elbow, far, [-12, -2], "#b5ff22"],
    [elbow, b, [-12, -2], "#03858a"],
    [b, head, neck, "#fefff4"],
    [b, neck, c, "#46f6e0"],
    [neck, head, jaw, "#a7ecff"],
    [c, neck, jaw, "#06a4ec"],
    [head, crown, jaw, "#fffdee"],
    [crown, [116, -17], jaw, "#ff4287"],
    [jaw, [116, -17], [99, -22], "#fc922d"],
    // forked paper tail
    [[-117, -8], a, e, "#fff834"],
    [[-117, -8], [-56, 1], a, "#ff8850"],
    [[-108, 18], a, [-28, 32], "#74ffe4"],
    [[-95, 39], e, a, "#ff3887"],
    [a, b, c, "#fff496"],
    [a, e, d, "#ff2075"],
    [e, b, d, "#ff864c"],
    [b, c, d, "#ffe332"],
    [b, [12, 25], c, "#ffffc5"],
    [e, [12, 25], d, "#f63e83"],
    // near wing
    [tip, fold, elbow, "#ffffef"],
    [tip, elbow, e, "#fff66e"],
    [tip, [-67, -42 + beat * 9], e, "#fe5984"],
    [[-67, -42 + beat * 9], a, e, "#ff2583"],
    [elbow, e, b, "#ffae22"],
    [fold, elbow, b, "#ffffff"],
    [tip, [-28, -38 + beat * 10], e, "#ff8549"],
    [tip, [-28, -38 + beat * 10], elbow, "#fffbab"],
    [[-67, -42 + beat * 9], [-46, -7], a, "#af2470"],
  ];
  for (const [p, q, r, color] of faces) face(ctx, [p, q, r], color, "#ffffff35");
  ctx.restore();
}

// Resize in CSS pixels. Suspend work off screen, in background tabs and when
// the reader requests reduced motion. Interactions can still redraw a frame.
export function surface(canvas, draw, fps = 40) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active = true,
    paused = motion.matches,
    raf,
    last = 0,
    t = 0,
    w = 1,
    h = 1;
  function frame(now) {
    if (paused || !active || document.hidden) return;
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / fps - 0.6) return;
    const dt = last ? Math.min(0.055, (now - last) / 1000) : 0;
    last = now;
    t += dt;
    draw(ctx, w, h, t, dt);
  }
  function redraw() {
    draw(ctx, w, h, t, 0);
  }
  function restart() {
    cancelAnimationFrame(raf);
    last = 0;
    frame(performance.now());
  }
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2900000 / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }
  const observer = new ResizeObserver(resize);
  const visible = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    restart();
  });
  observer.observe(canvas);
  visible.observe(canvas);
  document.addEventListener("visibilitychange", restart);
  resize();
  restart();
  return {
    redraw,
    pause(value) {
      paused = value;
      restart();
    },
    destroy() {
      observer.disconnect();
      visible.disconnect();
      document.removeEventListener("visibilitychange", restart);
      cancelAnimationFrame(raf);
    },
  };
}

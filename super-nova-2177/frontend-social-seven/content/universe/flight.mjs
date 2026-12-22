import { TAU, clamp, crystal, face, glow, randomSeries, spark, surface } from "./folds.mjs";
import { skyline, flotilla, planet } from "./landmarks.mjs";
import { gridFromPixels, terrainFor } from "./world.mjs";

// Reading a single small frame keeps video silent and bounds texture work.
// Never fetch a visitor-provided link, iframe or arbitrary remote thumbnail.
export function readFrame(url, video, done) {
  const media = video ? document.createElement("video") : new Image();
  let finished = false;
  const stop = () => {
    finished = true;
    media.onerror = media.onloadeddata = media.onload = null;
    clearTimeout(timer);
    if (video) {
      media.removeAttribute("src");
      media.load();
    }
  };
  function finish(result) {
    if (finished) return;
    stop();
    done(result);
  }
  const timer = setTimeout(() => finish(null), 9000);
  function sample() {
    try {
      const ratio = (media.videoWidth || media.naturalWidth) / (media.videoHeight || media.naturalHeight);
      const sheet = document.createElement("canvas");
      const w = (sheet.width = Math.round(40 * Math.min(1, clamp(ratio, 0.4, 2.4))));
      const h = (sheet.height = Math.round(40 / Math.max(1, clamp(ratio, 0.4, 2.4))));
      const context = sheet.getContext("2d");
      context.drawImage(media, 0, 0, w, h);
      finish(gridFromPixels(context.getImageData(0, 0, w, h).data, w, h));
    } catch {
      finish(null);
    }
  }
  media.crossOrigin = "anonymous";
  media.onerror = () => finish(null);
  if (video) {
    media.muted = media.playsInline = true;
    media.preload = "auto";
    media.onloadeddata = sample;
  } else media.onload = sample;
  media.src = url;
  return stop;
}

// Hinged wings in chase view. Rotate around the body, keeping paper ridges
// attached to the breast while the depth of the wing tips changes.
function glider(ctx, x, y, span, t, bank, scene) {
  const beat = Math.sin(t * 3.2);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(span / 200, span / 200);
  ctx.lineWidth = 0.38;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const tip = [92 + 8 * Math.cos(beat), -34 + beat * 33];
    const elbow = [50, -20 + beat * 15],
      fold = [58, 6 + beat * 10],
      root = [7, 8];
    const neck = [0, -23],
      tail = [17, 37];
    const faces = [
      [root, tail, [0, 15], scene.light],
      [[0, 15], tail, [0, 22], scene.hot],
      [tip, fold, root, scene.hot],
      [tip, elbow, root, "#fffaff"],
      [elbow, [-1, -5], root, side > 0 ? "#e7edff" : "#ffffff"],
      [tip, [46, -1 + beat * 8], root, side < 0 ? "#ffef39" : scene.accent],
      [fold, [33, 15 + beat * 8], root, side < 0 ? "#ff4387" : "#459aff"],
      [root, neck, [0, 18], side > 0 ? "#fff177" : "#fcfeff"],
      [neck, [5, -13], [0, -15], scene.hot],
    ];
    for (const [a, b, c, color] of faces) face(ctx, [a, b, c], color, "#ffffff6b");
    ctx.restore();
  }
  ctx.restore();
}

function picture(ctx, grid, x, y, size, time) {
  const h = grid.length,
    w = grid[0].length;
  const k = size / Math.max(w, h);
  const phase = time % 14;
  if (phase > 5) return;
  const burst = clamp((phase - 2.6) / 2.4, 0, 1) ** 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = (1 - burst) * 0.98;
  ctx.lineWidth = 0.45;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const { color, luma } = grid[j][i];
      if (!color) continue;
      const z = 1 + burst * (2 + 4 * luma);
      const u = (i - w * 0.5) * k * z + burst * size * Math.sin(j * i + time) * 0.6;
      const v = (j - h * 0.5) * k * z + burst * size * Math.cos(i + time) * 0.5;
      const edge = k * (z + 0.02);
      const a = [u, v],
        b = [u + edge, v],
        c = [u, v + edge],
        d = [u + edge, v + edge];
      const diagonal = (i + j) % 2;
      face(ctx, diagonal ? [a, b, c] : [a, b, d], color, color);
      face(ctx, diagonal ? [b, c, d] : [a, c, d], grid[j][Math.min(w - 1, i + 1)].color || color, color);
      face(ctx, diagonal ? [b, c, d] : [a, c, d], "#16063229");
    }
  }
  ctx.restore();
}

function portal(ctx, x, y, r, angle, scene, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  const point = (i, s) => [Math.sin((i * TAU) / 3) * s, -Math.cos((i * TAU) / 3) * s];
  for (let i = 0; i < 3; i++) {
    const a = point(i, r),
      b = point(i + 1, r),
      c = point(i, r * 1.14),
      d = point(i + 1, r * 1.14);
    const colors = [scene.accent, scene.light, scene.hot];
    face(ctx, [a, b, c], colors[i]);
    face(ctx, [b, c, d], colors[i] + "60");
    ctx.lineWidth = Math.max(1.1, r * 0.009);
    face(ctx, [a, b, c], null, "#fffff8bc");
    glow(ctx, a[0], a[1], r * 0.23, colors[i] + "8e");
    spark(ctx, a[0], a[1], r * 0.071, "#ffffff");
  }
  ctx.restore();
}

export function fly(canvas, scene, input, frame, onGate, skipIntro) {
  const rand = randomSeries(scene.value);
  let grid = frame,
    terrain = terrainFor(scene, grid);
  const dust = Array.from({ length: 300 }, () => [rand(), rand(), rand(), rand()]);
  const shards = Array.from({ length: 122 }, () => [rand() * TAU, rand(), rand(), rand()]);
  const colors = [scene.hot, scene.accent, scene.light, scene.sun, "#ffffff"];
  let travel = 0,
    x = 0,
    y = 0,
    bank = 0,
    gateCount = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const drawing = surface(
    canvas,
    (ctx, w, h, t, dt) => {
      const entry = reduced || skipIntro ? 0 : clamp(1 - t / 1.28, 0, 1) ** 2;
      const rate = dt * scene.speed * (input.boost ? 2.8 : 1);
      travel += rate * 6.4 * (1 + entry * 5);
      x += (input.x - x) * Math.min(1, dt * 5);
      y += (input.y - y) * Math.min(1, dt * 5);
      bank += ((input.x - x) * 0.75 - bank) * Math.min(1, dt * 4);
      const focal = Math.min(w * 0.94, h * 0.94);
      const cx = w * 0.5 - x * w * 0.085,
        cy = h * 0.45 - y * h * 0.075;
      const size = Math.min(w, h);
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75);
      sky.addColorStop(0, scene.sky);
      sky.addColorStop(0.32, scene.shadow);
      sky.addColorStop(0.64, scene.horizon);
      sky.addColorStop(0.85, scene.mid);
      sky.addColorStop(1, scene.sky);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const radius = size * 0.16;
      glow(ctx, cx, cy, radius * 2.7, scene.light + "84");
      if (scene.terrain === "orbit") {
        planet(ctx, cx, cy - radius * 0.63, 1.17 * radius, t, scene);
      } else {
        const sun = ctx.createLinearGradient(0, cy - radius * 1.6, 0, cy + radius * 0.2);
        sun.addColorStop(0, "#fffdea");
        sun.addColorStop(0.62, scene.sun);
        sun.addColorStop(1, scene.hot);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy - radius * 0.5, radius, 0, TAU);
        ctx.clip();
        ctx.fillStyle = sun;
        ctx.fillRect(cx - radius, cy - radius * 1.5, 2 * radius, radius);
        for (let i = 0; i < 11; i++)
          ctx.fillRect(
            cx - radius,
            cy - radius * 0.5 + i * radius * 0.093,
            2 * radius,
            radius * (0.09 - i * 0.006),
          );
        ctx.restore();
        ctx.lineWidth = 0.8;
        for (let i = 0; i < 4; i++) {
          ctx.strokeStyle = i === 0 ? "#fffbd588" : "#fffbd534";
          ctx.beginPath();
          ctx.ellipse(
            cx,
            cy - radius * 0.5,
            radius * (1.4 + i * 0.56),
            radius * (0.37 + i * 0.23),
            -0.37 + Math.sin(t * 0.18 + i) * 0.2,
            0,
            TAU,
          );
          ctx.stroke();
        }
      }
      for (const [u, v, q, k] of dust) {
        const sx = u * w - x * q * 40,
          sy = v * h * 0.56 - y * q * 26;
        ctx.globalAlpha = 0.57 + 0.4 * Math.sin(k * 20 + t * 2.1);
        if (q > 0.94) spark(ctx, sx, sy, k * 5 + 2, "#fffbe6");
        else {
          ctx.fillStyle = "#fff";
          ctx.fillRect(sx, sy, 1 + q, 1 + q);
        }
      }
      ctx.globalAlpha = 1;
      // Moving, projected height field. Draw each strip back to front.
      let far;
      for (let j = 32; j >= 0; j--) {
        const z = 1.62 + j * 2 - (travel % 2);
        if (z <= 0.65) break;
        const row = terrain[(j + Math.floor(travel / 2)) % terrain.length];
        const near = row.map((p) => [
          cx + ((p.x - x * 3) * focal) / z,
          cy - ((p.y + y * 0.95) * focal) / z,
        ]);
        if (far) {
          ctx.globalAlpha = clamp(1.35 - j * 0.037, 0.11, 1);
          for (let i = 0; i < row.length - 1; i++) {
            const a = near[i],
              b = near[i + 1],
              c = far[i],
              d = far[i + 1];
            if (Math.max(a[0], b[0], c[0], d[0]) < 0 || Math.min(a[0], b[0], c[0], d[0]) > w) continue;
            const p = row[i];
            const light =
              p.color ||
              (p.tone > 0.9
                ? scene.light
                : p.tone > 0.76
                  ? scene.hot
                  : p.tone > 0.38
                    ? scene.mid
                    : scene.shadow);
            const shadow = p.tone > 0.46 ? scene.shadow : scene.sky;
            const water = Math.abs(i - 9.5) < 2 || scene.terrain === "sea";
            const line = water ? scene.accent + "42" : scene.hot + "38";
            face(ctx, [a, b, c], water && p.tone < 0.8 ? scene.shadow : light, line);
            face(ctx, [b, c, d], water && p.tone > 0.93 ? scene.accent : shadow, line);
          }
        }
        far = near;
      }
      ctx.globalAlpha = 1;
      if (scene.terrain === "spires") skyline(ctx, cx, cy, focal, travel, x, y, scene);
      if (scene.terrain === "sea") flotilla(ctx, cx, cy, focal, travel, x, y, scene);
      const gate = Math.floor((travel + 17) / 40);
      if (gate > gateCount) {
        if (
          Math.abs(x - Math.sin(gateCount * 2.4) * 0.6) < 0.47 &&
          Math.abs(y - Math.sin(gateCount * 3.8) * 0.55) < 0.63
        )
          onGate();
        gateCount = gate;
      }
      for (let i = gateCount + 2; i >= gateCount; i--) {
        const z = 23 + i * 40 - travel;
        const r = (focal * 4.1) / Math.max(0.2, z);
        if (z > 0.6)
          portal(
            ctx,
            cx + (Math.sin(i * 2.4) * 0.6 - x) * r * 0.9,
            cy + (Math.sin(i * 3.8) * 0.55 - y) * r * 0.73,
            r,
            Math.sin(t * 0.65 + i) * 0.22,
            scene,
            clamp(z / 2, 0, 1) * clamp(1.4 - z / 80, 0.12, 1),
          );
      }
      if (grid) picture(ctx, grid, cx, cy - size * 0.08, Math.min(size * 0.51, w * 0.75), t);
      for (const [a, z, r, k] of shards) {
        const depth = (z + travel / 56) % 1;
        const u = a + t * 0.087;
        const dist = (size * (0.16 + r * 0.65)) / (0.22 + 1 - depth);
        const sx = cx + Math.cos(u) * dist - x * depth * 108,
          sy = cy + Math.sin(u) * dist * 0.64 - y * depth * 80;
        const span = (0.5 + k ** 4 * size * 0.034) / (0.24 + 1 - depth);
        if (sx < -span || sx > w + span || sy < 0 || sy > h + span) continue;
        ctx.globalAlpha = Math.min(1, depth * 6, (1 - depth) * 8);
        crystal(ctx, sx, sy, span, u + t * k, colors[Math.floor((a / TAU) * 4.99)]);
      }
      ctx.globalAlpha = 1;
      if (entry > 0) {
        ctx.fillStyle =
          scene.sky +
          Math.round(entry * 230)
            .toString(16)
            .padStart(2, "0");
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 11; i++)
          portal(
            ctx,
            cx,
            cy,
            (size * 0.12) / (((i / 11 + entry * 1.23) % 1) + 0.03),
            entry * 4 + i * 0.14,
            scene,
            entry,
          );
      }
      const bx = w * (0.5 + x * 0.19),
        by = h * (0.695 + y * 0.12) + Math.sin(t * 2) * 6;
      const span = Math.min(w * 0.4, h * 0.31) * (1 - entry * 0.65);
      glow(ctx, bx, by, span * 0.54, scene.accent + "39");
      for (const side of [-1, 1]) {
        for (let k = 0; k < 16; k++) {
          const v = (k / 16 + t * 1.3) % 1;
          const sx = bx + span * side * (0.22 + v * 0.35) - bank * span * v;
          const sy = by + v * span * 0.65;
          ctx.globalAlpha = (1 - v) * 0.85;
          face(
            ctx,
            [
              [sx, sy],
              [sx + span * 0.025, sy + span * 0.016],
              [sx + v * span * side * 0.085, sy + span * 0.076],
            ],
            colors[k % 5],
          );
        }
      }
      ctx.globalAlpha = 1;
      glider(ctx, bx, by, span, t, clamp(bank, -0.48, 0.48), scene);
    },
    60,
  );
  return {
    ...drawing,
    changeFrame(next) {
      grid = next;
      terrain = terrainFor(scene, next);
      drawing.redraw();
    },
  };
}

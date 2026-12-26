import { TAU, clamp, crystal, face, glow, randomSeries, spark, surface } from "./folds.mjs";
import { skyline, flotilla, planet } from "./landmarks.mjs";
import { makeLens, singularity, reflection, diamond, scatter } from "./singularity.mjs";
import { gatePosition } from "./pilot.mjs";
import { starfield, starStream, wingTrails } from "./stardust.mjs";
import { gridFromPixels, terrainFor } from "./world.mjs";
import { getYouTubeId, loadYouTubePoster } from "@/utils/videoUrls";
import { movingTexture } from "./movingTexture.mjs";

// Sample the terrain and bake the spiral once. Only the reflected facets
// need a moving texture, so playback never rebuilds the mesh or lens.
export function readFrame(url, video, done) {
  const poster = getYouTubeId(url);
  let movie;
  function sample(media) {
    let grid;
    try {
      const width = media.naturalWidth || media.width;
      const height = media.naturalHeight || media.height;
      const ratio = clamp(width / height, 0.4, 2.4);
      const sheet = document.createElement("canvas");
      const w = (sheet.width = Math.round(40 * Math.min(1, ratio)));
      const h = (sheet.height = Math.round(40 / Math.max(1, ratio)));
      const context = sheet.getContext("2d");
      // Cross-origin thumbnails can be drawn as facets without reading pixels.
      if (poster) grid = [];
      else {
        context.drawImage(media, 0, 0, w, h);
        grid = gridFromPixels(context.getImageData(0, 0, w, h).data, w, h);
      }
      if (video) {
        grid.texture = media;
        grid.refresh = movie.sync;
      } else {
        const texture = document.createElement("canvas");
        texture.width = w * 16;
        texture.height = h * 16;
        texture.getContext("2d").drawImage(media, 0, 0, texture.width, texture.height);
        grid.texture = texture;
      }
      grid.lens = makeLens(grid.texture, document.createElement("canvas"));
    } catch {
      movie?.stop();
      grid = null;
    }
    done(grid);
  }
  if (poster) return loadYouTubePoster(url, sample, () => done(null));
  if (video) {
    movie = movingTexture(url, sample, () => done(null));
    return movie;
  }
  const image = new Image();
  const timer = setTimeout(fail, 9000);
  function stop() {
    clearTimeout(timer);
    image.onerror = image.onload = null;
  }
  function fail() {
    stop();
    done(null);
  }
  image.crossOrigin = "anonymous";
  image.onerror = fail;
  image.onload = () => {
    stop();
    sample(image);
  };
  image.src = url;
  return { stop };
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
  const galaxy = starfield(scene);
  const trails = wingTrails();
  let throttle = 0,
    travel = 0,
    x = 0,
    y = 0,
    bank = 0,
    lastHit = -10,
    gateCount = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const drawing = surface(
    canvas,
    (ctx, w, h, t, dt) => {
      grid?.refresh?.();
      const entry = reduced || skipIntro ? 0 : clamp(1 - t / 1.28, 0, 1) ** 2;
      input.advance(dt);
      throttle += ((input.boost ? 1 : 0) - throttle) * (1 - Math.exp(-5 * dt));
      const rate = dt * scene.speed * (1 + 1.8 * throttle);
      travel += rate * 6.4 * (1 + entry * 4);
      const follow = 1 - Math.exp(-13 * dt);
      x += (input.x - x) * follow;
      y += (input.y - y) * follow;
      const roll = clamp((input.x - x) * 1.35 + x * .12, -.51, .51);
      bank += (roll - bank) * (1 - Math.exp(-9 * dt));
      const focal = Math.min(w, h) * (.94 - throttle * .1);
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
      const planetY = cy - Math.max(size * .146, h * .105);
      const orbit = scene.terrain === "orbit";
      if (orbit) {
        ctx.fillStyle = scene.sky;
        ctx.fillRect(0, 0, w, h);
        glow(ctx, cx, cy, h * .68, scene.mid + "be");
      }
      glow(ctx, cx, cy, radius * 2.7, scene.light + "84");
      const pulse = clamp(1 - (t - lastHit) * 1.6, 0, 1);
      const lens = Boolean(grid?.lens) || scene.terrain === "peaks";
      if (lens || orbit) {
        galaxy(ctx, cx, planetY, Math.min(w, h * 1.22), t, bank, throttle + pulse);
      }
      if (lens) {
        singularity(ctx, scene, grid, cx, planetY, size, t, travel, pulse);
      } else if (orbit) {
        planet(ctx, cx, planetY, 1.1 * radius, t, scene);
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
          sy = v * h * (orbit ? 1 : .56) - y * q * 26;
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
      for (let j = orbit ? -1 : 32; j >= 0; j--) {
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
            reflection(ctx, grid?.texture, a, b, c, d, i, j + Math.floor(travel / 2), j, t, scene);
          }
        }
        far = near;
      }
      ctx.globalAlpha = 1;
      if (scene.terrain === "spires") skyline(ctx, cx, cy, focal, travel, x, y, scene);
      if (scene.terrain === "sea") flotilla(ctx, cx, cy, focal, travel, x, y, scene);
      if (!reduced) starStream(ctx, scene, dust, cx, cy, w, h, travel, t, Math.max(throttle, pulse));
      const bx = w * .5 + x * Math.min(w * .21, h * .42);
      const by = h * .66 + y * Math.min(h * .115, w * .24) + Math.sin(t * 2) * size * .007;
      const gate = Math.floor((travel + 17) / 40);
      const angleFor = i => Math.sin(t * .65 + i) * .16;
      if (gate > gateCount) {
        if (gatePosition(gateCount, x, y, angleFor(gateCount)).aligned) {
          onGate();
          lastHit = t;
        }
        gateCount = gate;
      }
      for (let i = gateCount + 2; i >= Math.max(0, gateCount - 1); i--) {
        const z = 23 + i * 40 - travel;
        if (z < -6 || z > 86) continue;
        const angle = angleFor(i);
        const { dx, dy, aligned } = gatePosition(i, x, y, angle);
        const projection = 10 / (10 + z);
        const r = size * .27 * projection;
        const gx = cx + (bx - cx) * projection + dx * r;
        const gy = cy + (by - cy) * projection + dy * r;
        const opacity = clamp(1 + z / 6, 0, 1) * clamp(1.5 - z / 56, 0, 1);
        // A single point gives the pilot a visible aim even when a gate is far away.
        if (i === gateCount && z > 2) {
          ctx.save();
          ctx.globalAlpha = clamp((z - 2) * .3, 0, .9);
          const color = aligned ? "#caff53" : "#ffffff";
          glow(ctx, gx, gy, 15, "#020118e6");
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(gx, gy, 5 + Math.sin(4 * t), 0, TAU);
          ctx.stroke();
          spark(ctx, gx, gy, 3, color);
          ctx.restore();
        }
        portal(ctx, gx, gy, r, angle, scene, opacity);
      }
      if (!reduced) scatter(ctx, shards, scene, cx, cy, w, h, (t - lastHit) / 0.86, input.boost, t);
      for (const [a, z, r, k] of shards) {
        const depth = (z + travel / 56) % 1;
        const u = a + t * 0.087;
        const dist = (size * (0.16 + r * 0.65)) / (0.22 + 1 - depth);
        const sx = cx + Math.cos(u) * dist - x * depth * 108,
          sy = cy + Math.sin(u) * dist * 0.64 - y * depth * 80;
        const span = (0.5 + k ** 4 * size * 0.034) / (0.24 + 1 - depth);
        if (sx < -span || sx > w + span || sy < 0 || sy > h + span) continue;
        ctx.globalAlpha = Math.min(1, depth * 6, (1 - depth) * 8);
        const color = colors[Math.floor((a / TAU) * 4.99)];
        if (grid?.texture && k > 0.78)
          diamond(ctx, grid.texture, sx, sy, span * 1.9, u + t * k, k, color, t);
        else crystal(ctx, sx, sy, span, u + t * k, color);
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
      const span = Math.min(w * 0.4, h * 0.31) * (1 - entry * 0.65);
      glow(ctx, bx, by, span * .57, "#1209239c");
      if (!reduced && entry < .1) trails(ctx, bx, by, bank, t, span, Math.sin(t * 3.2), throttle, scene);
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
      terrain = terrainFor(scene, next.length ? next : null);
      drawing.redraw();
    },
  };
}

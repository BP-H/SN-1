import { TAU, clamp, face, glow, spark, randomSeries } from "./folds.mjs";

// Map two opposite right triangles of a source rectangle onto a projected
// quadrilateral. The warp follows the corners as each paper facet turns.
function patch(ctx, tex, a, b, c, d, u, v, du, dv) {
  const triangle = (p, q, r, reverse) => {
    ctx.save();
    ctx.transform(q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1], p[0], p[1]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 0);
    ctx.lineTo(0, 1);
    ctx.closePath();
    ctx.clip();
    if (reverse) ctx.transform(-1, 0, 0, -1, 1, 1);
    ctx.drawImage(tex, u * tex.width, v * tex.height, du * tex.width, dv * tex.height, 0, 0, 1, 1);
    ctx.restore();
  };
  triangle(a, b, c, false);
  triangle(d, c, b, true);
}

// Bake the expensive spiral once per image. Four mirrored sectors keep
// opposite edges of a photo together. The clear gaps are intentional.
export function makeLens(texture, sheet) {
  sheet.width = sheet.height = 1024;
  const ctx = sheet.getContext("2d");
  const rand = randomSeries(2177);
  const sections = 36;
  const bands = 6;
  ctx.translate(512, 512);
  const edge = Array.from({ length: sections }, () => 0.79 + rand() * 0.2);
  function node(i, j) {
    const ratio = j / bands;
    const a = (i * TAU) / sections + 0.84 * ratio ** 1.36;
    const r = 512 * (0.282 + (edge[i % sections] - 0.282) * ratio ** 1.5);
    return [Math.sin(a) * r, -Math.cos(a) * r];
  }
  ctx.lineWidth = 0.65;
  for (let i = 0; i < sections; i++) {
    for (let j = 0; j < bands; j++) {
      const a = node(i, j),
        b = node(i + 1, j),
        c = node(i, j + 1),
        d = node(i + 1, j + 1);
      const reflected = Math.floor(i / 9) % 2;
      const u = (reflected ? 8 - (i % 9) : i % 9) / 9;
      const strength = 1 - (j / bands) ** 2;
      ctx.globalAlpha = strength;
      if (reflected) patch(ctx, texture, b, a, d, c, u, j / bands, 1 / 9, 1 / bands);
      else patch(ctx, texture, a, b, c, d, u, j / bands, 1 / 9, 1 / bands);
      const light = rand();
      face(ctx, [a, b, c], light > 0.8 ? "#ffffff28" : "#160b3938", light > 0.64 ? "#ffffff65" : null);
      if (j === bands - 1 || rand() > 0.76) {
        ctx.globalCompositeOperation = "destination-out";
        face(ctx, [b, d, c], "#000000e0");
        ctx.globalCompositeOperation = "source-over";
      }
    }
  }
  return sheet;
}

function ring(ctx, r, opacity, width, color, a = 0, b = TAU) {
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(0, 0, r, a, b);
  ctx.stroke();
}

// A luminous edge, the bent image above it and a thin edge-on reflection.
// The shadow masks the far side of the disk, leaving a clean silhouette.
export function singularity(ctx, scene, grid, cx, cy, size, t, travel, pulse) {
  const r = size * (0.113 + pulse * 0.011);
  const lens = grid?.lens;
  const spin = t * 0.073 + travel * 0.004;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.19 + 0.048 * Math.sin(t * 0.24));
  glow(ctx, 0, 0, r * 4.8, scene.hot + "92");
  glow(ctx, 0, 0, r * 2.6, scene.light + "a2");
  if (lens) {
    ctx.save();
    ctx.rotate(spin);
    ctx.globalAlpha = 0.8;
    ctx.drawImage(lens, -r * 3.54, -r * 3.54, 7.08 * r, 7.08 * r);
    if (grid.refresh) {
      // A moving ring of folded mirrors bridges the static spiral and horizon.
      ctx.rotate(-spin * 1.6);
      ctx.scale(r, r);
      for (let i = 0; i < 12; i++) {
        const reach = 2.05 + 0.26 * Math.sin(t * 1.3 + i * 2.1);
        ctx.rotate(TAU / 12);
        ctx.globalAlpha = i % 2 ? 0.54 : 0.82;
        patch(ctx, grid.texture, [1, -.13], [reach, -.38], [1.3, .27], [reach + .45, .13],
          (i % 4) / 4, .08, .25, .84);
      }
    }
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 28; i++) {
    const a = spin * ((i % 4) + 0.72) + i * 2.401;
    const radius = r * (1.02 + 0.0029 * i * i);
    const shade = i % 5 === 0 ? scene.accent : i % 2 === 0 ? scene.sun : scene.hot;
    ring(
      ctx,
      radius,
      0.16 + (i % 6) * 0.09,
      (i % 4 === 0 ? 0.015 : 0.005) * r + 0.25,
      shade,
      a,
      a + 1.15 + (i % 4) * 0.5,
    );
    if (i % 3 === 0) spark(ctx, Math.cos(a) * radius, Math.sin(a) * radius, 0.045 * r, "#ffffff");
  }
  ctx.restore();
  const corona = ctx.createRadialGradient(0, 0, r * 0.95, 0, 0, 1.78 * r);
  corona.addColorStop(0, "#ffffff");
  corona.addColorStop(0.07, scene.sun + "f2");
  corona.addColorStop(0.21, scene.light + "81");
  corona.addColorStop(1, scene.hot + "00");
  ctx.fillStyle = corona;
  ctx.fillRect(-r * 1.8, -r * 1.8, r * 3.6, r * 3.6);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  shadow.addColorStop(0, "#030108");
  shadow.addColorStop(0.78, "#0b0615");
  shadow.addColorStop(0.96, scene.shadow);
  shadow.addColorStop(1, scene.hot);
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ring(ctx, r, 0.98, r * 0.021 + 1, "#fffffc");
  ring(ctx, r * 0.925, 0.52, 1, scene.accent, Math.PI + 0.1, TAU - 0.5);
  ring(ctx, r * 1.09, 0.82, r * 0.016, scene.sun, 1.35, 4.9);
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.scale(1, 0.105);
  if (lens) {
    ctx.save();
    ctx.rotate(-spin * 1.65);
    ctx.drawImage(lens, -r * 6, -r * 6, r * 12, r * 12);
    ctx.restore();
  }
  for (let i = 0; i < 15; i++) {
    const a = i * 2.2 + spin * 2;
    ring(
      ctx,
      r * (1.46 + i * 0.265),
      0.68,
      Math.max(1, r * 0.015),
      i % 3 === 0 ? scene.accent : scene.light,
      a,
      a + 3.75,
    );
  }
  ctx.globalAlpha = 1;
  glow(ctx, 0, 0, r * 4.5, scene.hot + "bf");
  ctx.restore();
  const flare = ctx.createLinearGradient(-r * 5, 0, r * 5, 0);
  flare.addColorStop(0, scene.hot + "00");
  flare.addColorStop(0.32, scene.sun + "d4");
  flare.addColorStop(0.42, "#ffffff");
  flare.addColorStop(0.58, "#ffffff");
  flare.addColorStop(0.71, scene.accent + "bb");
  flare.addColorStop(1, scene.hot + "00");
  face(
    ctx,
    [
      [-r * 5, 0],
      [0, -0.024 * r],
      [r * 5, 0],
      [0, 0.044 * r],
    ],
    flare,
  );
  for (const side of [-1, 1]) {
    const radius = r * (0.42 + 0.09 * Math.sin(t * 1.7 + side));
    glow(ctx, side * r, 0, radius, "#fffededd");
    spark(ctx, side * r, 0, radius * 0.4, "#ffffff");
  }
  ctx.restore();
}

// A moving reflection pinned to the four central lanes of the landscape.
// Each 20 rows is one complete image, mirrored at the turn of the fold.
export function reflection(ctx, tex, a, b, c, d, i, row, depth, t, scene) {
  if (!tex || i < 8 || i >= 12 || depth > 17) return;
  const phase = row % 40;
  const reverse = phase >= 20;
  const col = i - 8;
  const u = col * 0.25;
  const v = (reverse ? 39 - phase : phase) / 20;
  ctx.save();
  ctx.globalAlpha *= 0.75 - 0.22 * (depth / 17);
  if (reverse) patch(ctx, tex, c, d, a, b, u, v, 0.25, 0.05);
  else patch(ctx, tex, a, b, c, d, u, v, 0.25, 0.05);
  const wave = Math.sin(row * 1.84 + t * 1.6 + col * 0.4);
  face(ctx, [a, b, c], wave > 0.52 ? scene.light + "58" : scene.hot + "33", "#ffffff30");
  if (wave > 0.8) face(ctx, [a, b, [a[0], a[1] + 1.3]], "#ffffffc0");
  ctx.restore();
}

// The crystal's projected width narrows as it turns edge on. Its two
// main faces see mirrored cuts of the actual source, never a flat card.
export function diamond(ctx, texture, x, y, s, angle, k, color, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const turn = Math.sin(t * 1.24 + k * 42);
  const w = s * (0.26 + 0.38 * Math.abs(turn));
  const top = [-s * 0.18, -s],
    bottom = [s * 0.12, s],
    left = [-w, -s * 0.14],
    right = [w, s * 0.05];
  const mid = [w * 0.48 * turn, s * 0.13];
  const u = (0.5 + 0.5 * Math.sin(k * 61)) * 0.53,
    v = (0.5 + 0.5 * Math.cos(k * 53)) * 0.53;
  face(ctx, [top, left, bottom, right], color);
  patch(ctx, texture, left, top, bottom, right, u, v, 0.47, 0.47);
  ctx.lineWidth = 0.72;
  face(ctx, [top, left, mid], "#ffffff6b", "#fffeeeb2");
  face(ctx, [top, mid, right], color + "30", "#ffffffa1");
  face(ctx, [mid, right, bottom], "#27113c88", "#fffdffa4");
  face(ctx, [left, mid, bottom], color + "5e");
  if (turn > 0.66) spark(ctx, top[0], top[1], s * 0.16, "#fff");
  ctx.restore();
}

export function scatter(ctx, seeds, scene, cx, cy, w, h, phase, boost, t) {
  if (phase >= 1 && !boost) return;
  ctx.save();
  const size = Math.min(w, h);
  const colors = [scene.accent, scene.sun, scene.hot, "#fff", scene.light];
  for (const [angle, z, k, m] of seeds) {
    const progress = phase < 1 ? phase : (z + t * 0.91) % 1;
    const radius = (0.08 + progress * (0.54 + k)) * size;
    const a = angle + progress * 0.37;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius * 0.79;
    const length = (0.008 + z * z * 0.08) * (boost ? 2.7 : 1) * size;
    const width = (1.1 + m * size * 0.009) * (boost ? 0.44 : 1);
    ctx.globalAlpha = clamp(1 - progress ** 2, 0, 1);
    face(
      ctx,
      [
        [x, y],
        [x + Math.cos(a) * length, y + Math.sin(a) * length],
        [x - Math.sin(a) * width, y + Math.cos(a) * width],
      ],
      colors[Math.floor(k * 5)],
    );
  }
  ctx.restore();
}

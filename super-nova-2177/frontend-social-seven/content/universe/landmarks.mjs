import { TAU, face, glow, randomSeries, spark } from "./folds.mjs";

// Low-poly towers straddling the flight corridor. The same perspective
// transform is used for windows, roof planes, tips and the foot of each tower.
export function skyline(ctx, cx, cy, focal, travel, x, y, scene) {
  for (let i = 19; i >= 0; i--) {
    const z = 3 + i * 3 - (travel % 3);
    if (z < 1.7) continue;
    const row = Math.floor(travel / 3) + i;
    for (const side of [-1, 1]) {
      const rnd = randomSeries(scene.value + row * 23737 + side * 3473);
      const px = side * (4.4 + rnd() * 5) - x * 3;
      const high = 0.7 + rnd() ** 2 * 7;
      const width = 0.45 + rnd() * 0.86;
      const project = (dx, h, dz) => [
        cx + ((px + dx) * focal) / (z + dz),
        cy - ((h + y * 0.95) * focal) / (z + dz),
      ];
      const a = project(-width, high, 0),
        b = project(width, high, 0),
        c = project(0, high * 0.8, -width);
      const d = project(-width, -3.6, 0),
        e = project(width, -3.6, 0),
        f = project(0, -3.6, -width);
      const tip = project(width * 0.3 * side, high + 0.5 + width * 1.8, -width * 0.15);
      ctx.globalAlpha = Math.min(1, 1.22 - i * 0.05);
      const light = rnd() > 0.54 ? scene.accent : scene.light;
      face(ctx, [a, c, f, d], scene.shadow, scene.hot + "a8");
      face(ctx, [b, c, f, e], scene.mid, scene.hot + "77");
      face(ctx, [a, c, tip], scene.hot);
      face(ctx, [c, b, tip], light);
      face(ctx, [b, f, e], scene.shadow + "a6");
      face(ctx, [a, f, d], scene.sky + "b8");
      for (let k = 0; k < 7; k++) {
        const h = high * 0.78 - k * 0.36;
        if (rnd() > 0.64) continue;
        face(
          ctx,
          [
            project(0.18, h, -width + 0.18),
            project(0.77 * width, h, 0.0),
            project(0.77 * width, h - 0.035, 0.0),
            project(0.18, h - 0.035, -width + 0.18),
          ],
          light + "cf",
        );
      }
      if (high > 3.1) {
        glow(ctx, ...tip, (focal * 0.6) / z, light + "77");
        spark(ctx, ...tip, (focal * 0.18) / z, "#ffffff");
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function planet(ctx, cx, cy, r, t, scene) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.38);
  glow(ctx, 0, 0, r * 1.9, scene.hot + "5a");
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  const gradient = ctx.createRadialGradient(-r * 0.57, -r * 0.71, r * 0.06, 0, 0, r * 1.27);
  gradient.addColorStop(0, scene.sun);
  gradient.addColorStop(0.36, scene.hot);
  gradient.addColorStop(0.75, scene.mid);
  gradient.addColorStop(1, scene.sky);
  ctx.fillStyle = gradient;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  for (let i = -5; i < 5; i++) {
    const a = r * Math.sin(i * 0.1 + t * 0.12) * 0.3;
    const v = i * r * 0.22;
    for (let j = -4; j < 4; j++) {
      const u = j * r * 0.35;
      face(
        ctx,
        [
          [u + a, v],
          [u + 0.35 * r + a, v],
          [u + r * 0.09 + a, v + r * 0.22],
        ],
        i + j > 1 ? "#26134d48" : "#fffaff20",
      );
    }
  }
  ctx.restore();
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = i % 5 === 0 ? scene.accent + "aa" : scene.light + "57";
    ctx.lineWidth = (i % 3 === 0 ? 0.016 : 0.005) * r;
    const a = r * (1.38 + i * 0.054);
    ctx.beginPath();
    ctx.ellipse(0, 0, a, a * 0.17, 0, -Math.acos(r / a), Math.PI + Math.acos(r / a));
    ctx.stroke();
  }
  ctx.restore();
}

export function flotilla(ctx, cx, cy, focal, travel, x, y, scene) {
  for (let i = 5; i >= 0; i--) {
    const z = 10 + i * 10 - (travel % 10);
    if (z < 3) continue;
    const k = focal / z;
    const side = (i + Math.floor(travel / 10)) % 2 ? 1 : -1;
    ctx.save();
    ctx.translate(cx + (side * 4 - x * 3) * k, cy + (2.9 - y * 0.95) * k);
    ctx.scale(side * k, k);
    ctx.rotate(Math.sin(i + travel * 0.3) * 0.08);
    face(
      ctx,
      [
        [-1, 0],
        [1, 0],
        [0.57, 0.45],
        [-0.4, 0.45],
      ],
      scene.hot,
    );
    face(
      ctx,
      [
        [-1, 0],
        [0.17, 0],
        [-0.4, 0.45],
      ],
      scene.sun,
    );
    face(
      ctx,
      [
        [0, -2.8],
        [0.08, -0.12],
        [1.2, -0.12],
      ],
      "#fffbda",
    );
    face(
      ctx,
      [
        [0, -2.8],
        [0.08, -0.12],
        [0.59, -0.12],
      ],
      "#fff",
    );
    face(
      ctx,
      [
        [-0.09, -2.18],
        [-0.12, -0.15],
        [-0.86, -0.15],
      ],
      scene.accent,
    );
    face(
      ctx,
      [
        [-1.4, 0.44],
        [1.4, 0.48],
        [0.9, 0.53],
      ],
      scene.sun,
    );
    ctx.restore();
  }
}

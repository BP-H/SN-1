import { TAU, randomSeries, glow, clamp } from "./folds.mjs";

// Bake two independent spiral populations once per world. A different angular
// speed at each depth keeps the sky moving without repainting 24k stars.
export function starfield(scene) {
  const rand = randomSeries(scene.value ^ 0x11acdf);
  const colors = [scene.accent, scene.hot, scene.light, scene.sun, "#fffaff"];
  const arms = 2 + (scene.value % 3);
  const layers = [0, 1].map(layer => {
    const sky = document.createElement("canvas");
    sky.width = sky.height = 960;
    const c = sky.getContext("2d");
    c.translate(480, 480);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12000; i++) {
      const orbit = rand() ** .86;
      const radius = 42 + orbit * 397;
      const angle = (i % arms) * TAU / arms + 4.8 * Math.sqrt(orbit) +
        (rand() + rand() + rand() - 1.5) * (.24 + layer * .63);
      const x = Math.cos(angle) * radius + (rand() - .5) * 35;
      const y = Math.sin(angle) * radius + (rand() - .5) * 35;
      const color = colors[rand() > .76 ? 4 : (i + layer) % 4];
      const fade = Math.min(1, (1 - orbit) * 4);
      if (i % 22 === 0) {
        c.globalAlpha = .09 * fade;
        glow(c, x, y, 9 + rand() * 28, color);
      }
      c.fillStyle = color;
      c.globalAlpha = (.16 + rand() * .78) * fade;
      const size = .48 + rand() ** 5 * 2;
      c.fillRect(x, y, size, size);
    }
    return sky;
  });
  return (ctx, cx, cy, size, time, roll, amount) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-.28 + roll * .21 + Math.sin(time * .13) * .08);
    ctx.scale(1, .42 + .07 * Math.sin(time * .17));
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < layers.length; i++) {
      const radius = size * (.94 + i * .35 + amount * .12);
      ctx.globalAlpha = .68 - i * .16;
      ctx.rotate(time * (.038 + i * .048));
      ctx.drawImage(layers[i], -radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();
  };
}

// Project an orbital stream around the flight path. Stars curl around a
// changing axis. Their streaks grow with speed and approach to the camera.
export function starStream(ctx, scene, stars, cx, cy, w, h, travel, t, speed) {
  const reach = Math.hypot(w, h) * .58;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let group = 0; group < 3; group++) {
    ctx.strokeStyle = [scene.accent, "#fff5ce", scene.hot][group];
    ctx.lineWidth = .85 + group * .41;
    ctx.globalAlpha = .44 + speed * .37;
    ctx.beginPath();
    for (let i = group; i < stars.length; i += 3) {
      const [a, b, c, d] = stars[i];
      const z = 1 - (b + travel * .008) % 1;
      const dist = reach * (.024 + c * .14) / (.04 + z);
      const angle = TAU * a + z * 1.38 + t * (.035 + .1 * c);
      const vx = Math.cos(angle) * dist, vy = Math.sin(angle) * dist * .87;
      const x = cx + vx, y = cy + vy;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const dash = clamp((1 - z) ** 3 * (.024 + speed * .25) * d, .004, .24);
      ctx.moveTo(x, y);
      ctx.lineTo(x + vx * dash + vy * dash * z, y + vy * dash - vx * dash * z);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Two wing-tip trails remember the actual curved path through a bank.
// Samples are timed in seconds, independent of device refresh rate.
export function wingTrails() {
  const path = [];
  return (ctx, x, y, bank, t, span, beat, speed, scene) => {
    if (!path.length || t - path[0].t > .015) path.unshift({ x, y, bank, beat, t, span });
    while (path.length > 1 && t - path.at(-1).t > .43) path.pop();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const side of [-1, 1]) {
      const ribbon = ctx.createLinearGradient(x, y - span * .22, x, y + span * .76);
      ribbon.addColorStop(0, "#ffffff");
      ribbon.addColorStop(.28, side < 0 ? scene.hot : scene.accent);
      ribbon.addColorStop(1, scene.light + "00");
      ctx.strokeStyle = ribbon;
      ctx.beginPath();
      for (const p of path) {
        const age = (t - p.t) / .43;
        const dx = p.span * (.46 + .04 * Math.cos(p.beat)) * side;
        const dy = p.span * (-.17 + .165 * p.beat);
        ctx.lineTo(p.x + dx * Math.cos(p.bank) - dy * Math.sin(p.bank) + dx * age * .27,
          p.y + dy * Math.cos(p.bank) + dx * Math.sin(p.bank) + age * span * (1 + speed * .52));
      }
      ctx.globalAlpha = .19;
      ctx.lineWidth = span * .036;
      ctx.stroke();
      ctx.globalAlpha = .9;
      ctx.lineWidth = Math.max(1.25, span * .009);
      ctx.stroke();
    }
    ctx.restore();
  };
}

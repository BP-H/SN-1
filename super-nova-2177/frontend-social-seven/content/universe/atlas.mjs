import { TAU, clamp, crane, crystal, face, glow, randomSeries, spark, spectrum } from "./folds.mjs";

export const colors = { human: "#ff5598", ai: "#53ffdd", company: "#fff451" };

// Edges are undirected. A vote link can also mean two people voted on
// the same proposal. Only public categories have a label on the map.
const activityTypes = [
  ["follows", "follow", "follows"],
  ["votes", "vote link", "vote links"],
  ["replies", "reply", "replies"],
  ["comments", "comment", "comments"],
];

export function publicActivity(reasons) {
  const labels = [];
  for (const [key, one, many] of activityTypes) {
    const count = reasons?.[key];
    if (Number.isSafeInteger(count) && count > 0) labels.push(`${count} ${count === 1 ? one : many}`);
  }
  return labels.join(" · ");
}

export function arrange(nodes, edges) {
  const rings = Math.max(1, Math.ceil(nodes.length / 17));
  const positions = nodes.map((node, i) => {
    const ring = i % rings;
    const count = Math.ceil((nodes.length - ring) / rings);
    const angle = (TAU * (Math.floor(i / rings) + ring * 0.43)) / count - 0.41;
    return { node, angle, ring, count, color: colors[node.species] || colors.human };
  });
  const index = new Map(positions.map((p) => [p.node.id, p]));
  const links = edges
    .map((edge) => ({ a: index.get(edge.source), b: index.get(edge.target), edge }))
    .filter((link) => link.a && link.b);
  return { positions, links, rings };
}

function starField(w, h, small) {
  const sheet = document.createElement("canvas");
  sheet.width = w;
  sheet.height = h;
  const c = sheet.getContext("2d");
  const rnd = randomSeries(2177);
  const size = Math.min(w * 0.8, h);
  c.fillStyle = "#09080e";
  c.fillRect(0, 0, w, h);
  glow(c, w * 0.4, h * 0.5, size * 0.78, "#ff216323");
  glow(c, w * 0.69, h * 0.48, size * 0.62, "#1ddeca23");
  c.translate(w * 0.5, h * 0.5);
  c.rotate(-0.29);
  c.scale(1, 0.36);
  glow(c, 0, 0, size * 0.83, "#cb65ff22");
  for (let i = 0; i < (small ? 420 : 5400); i++) {
    const x = (rnd() - 0.5) * w * 1.5,
      y = (rnd() + rnd() + rnd() - 1.5) * h * 1.95;
    const r = rnd() ** 6 * 1.6 + 0.48;
    c.globalAlpha = 0.18 + rnd() * 0.68;
    c.fillStyle = rnd() < 0.38 ? spectrum[i % 7] : "#fff";
    c.fillRect(x, y, r, r * 2.7);
  }
  return sheet;
}

export function atlasRenderer(layout, view, small) {
  const { positions, links, rings } = layout;
  const rnd = randomSeries(327);
  const shards = Array.from({ length: small ? 72 : 300 }, (_, i) => ({
    a: rnd() * TAU,
    r: 0.28 + rnd() ** 2 * 1.38,
    z: rnd(),
    n: rnd() ** 3,
    drift: rnd() * 0.16,
    color: spectrum[i % 7],
    phase: rnd() * TAU,
  }));
  let sky;
  return function draw(ctx, w, h, t) {
    const cx = w * 0.5,
      cy = h * (small ? 0.5 : 0.484),
      rx = w * (small ? 0.41 : w < 600 ? 0.354 : 0.365),
      ry = h * (small ? 0.41 : 0.295);
    const scale = Math.min(rx, ry * 1.36);
    const selection = view.hover || view.selected;
    if (!sky || sky.width !== w || sky.height !== h) sky = starField(w, h, small);
    ctx.drawImage(sky, 0, 0);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(view.zoom, view.zoom);
    const tilt = view.tilt - 0.12;
    const axes = (ring) => {
      const f = rings === 1 ? 0.91 : 0.69 + (ring * 0.38) / (rings - 1);
      return [rx * f, ry * f, tilt + (ring - (rings - 1) * 0.5) * 0.085];
    };
    const phase = view.spin + t * 0.019;
    for (const p of positions) {
      const [a, b, angle] = axes(p.ring);
      const u = p.angle + phase;
      const x = Math.cos(u) * a,
        y = Math.sin(u) * b;
      p.x = x * Math.cos(angle) - y * Math.sin(angle);
      p.y = x * Math.sin(angle) + y * Math.cos(angle);
      p.z = 0.78 + 0.22 * Math.sin(u);
      p.label = null;
      p.hitX = cx + p.x * view.zoom;
      p.hitY = cy + p.y * view.zoom;
    }
    // Concentric, tilted guide rings are distinct from real account edges.
    ctx.lineWidth = 0.7;
    for (let i = -2; i < rings + 3; i++) {
      const [a, b, angle] = axes(clamp(i, 0, rings - 1));
      const k = i < 0 ? 1 + i * 0.09 : i >= rings ? 1 + (i - rings + 1) * 0.068 : 1;
      ctx.strokeStyle = i >= 0 && i < rings ? "#fffee740" : "#d6cafa24";
      ctx.setLineDash(i < 0 || i >= rings ? [2, 6] : []);
      ctx.beginPath();
      ctx.ellipse(0, 0, a * k, b * k, angle, 0, TAU);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const friends = new Set();
    for (const { a, b, edge } of links) {
      const lit = selection && (selection === a.node.id || selection === b.node.id);
      if (lit) {
        friends.add(a);
        friends.add(b);
      }
      const mx = (a.x + b.x) * 0.64,
        my = (a.y + b.y) * 0.64;
      ctx.lineWidth = lit ? 1.5 : 0.65;
      ctx.strokeStyle = a.color + (lit ? "d0" : selection ? "0b" : edge.strength > 5 ? "51" : "25");
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      if (lit || (!selection && edge.strength > 4)) {
        const k = (t * 0.11 + Math.abs(a.angle * b.angle)) % 1,
          q = 1 - k;
        const x = q * q * a.x + 2 * q * k * mx + k * k * b.x,
          y = q * q * a.y + 2 * q * k * my + k * k * b.y;
        ctx.fillStyle = lit ? "#fff" : a.color;
        ctx.fillRect(x, y, lit ? 3 : 1.6, lit ? 3 : 1.6);
      }
    }
    const size = Math.min(w * (small ? 0.53 : 0.54), h * 0.58);
    glow(ctx, 0, 0, size * 0.5, "#050309db");
    for (const f of shards) {
      const a = f.a + t * f.drift,
        z = 0.4 + 0.7 * f.z;
      const x = Math.cos(a) * size * f.r * z,
        y = Math.sin(a) * size * f.r * z * 0.72 - x * 0.24;
      const s = (0.005 + 0.033 * f.n) * size * (0.6 + f.z);
      ctx.globalAlpha = 0.22 + 0.65 * f.z;
      if (f.n < 0.045) spark(ctx, x, y, s * 2.1, f.color);
      else {
        const p = t * 0.7 + f.phase;
        face(
          ctx,
          [
            [x + s * Math.cos(p), y + s * Math.sin(p)],
            [x - s * 0.45, y + s * 0.4],
            [x + s * 0.6, y - s * 0.47],
          ],
          f.color,
        );
      }
    }
    ctx.globalAlpha = 1;
    glow(ctx, 0, 0, size * 0.37, "#fedc9130");
    crane(
      ctx,
      0,
      Math.sin(t * 1.22) * size * 0.023,
      size * 0.84,
      Math.sin(t * 1.38),
      Math.sin(t * 0.6) * 0.045,
    );
    const labels = [];
    const ordered = [...positions].sort(
      (p, q) =>
        Number(q.node.id === selection) - Number(p.node.id === selection) ||
        Number(friends.has(q)) - Number(friends.has(p)) ||
        q.node.activity_score - p.node.activity_score,
    );
    for (const p of ordered) {
      const focus = selection === p.node.id;
      const active = !selection || focus || friends.has(p);
      const r = (small ? 6.5 : clamp(scale * 0.052, 8, 16)) * p.z * (focus ? 1.52 : 1);
      ctx.globalAlpha = active ? 1 : 0.33;
      glow(ctx, p.x, p.y, r * 3.2, p.color + (focus ? "9c" : "55"));
      crystal(ctx, p.x, p.y, r, t * 0.32 + p.angle, p.color);
      if (p.node.is_current || focus) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.5, 0, TAU);
        ctx.stroke();
      }
      if (!active || (small && !focus)) continue;
      const name = p.node.username || p.node.display_name || "Account";
      const label = name.length > 15 ? name.slice(0, 14) + "…" : name;
      ctx.font = (focus ? "700 " : "500 ") + (small ? 10 : w < 600 ? 11 : 12) + "px system-ui";
      const tw = ctx.measureText(label).width + 12;
      const x = clamp(p.x, -cx / view.zoom + tw / 2 + 5, cx / view.zoom - tw / 2 - 5);
      const y = p.y + (p.y > 0 ? 1 : -1) * (r + 13);
      if (
        !focus &&
        (Math.abs(y) > cy / view.zoom - 11 ||
          labels.some((l) => Math.abs(l.x - x) < (l.tw + tw) * 0.5 + 7 && Math.abs(l.y - y) < 24))
      )
        continue;
      labels.push({ x, y, tw, label, p, focus, font: ctx.font });
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const { x, y, tw, label, p, focus, font } of labels) {
      ctx.font = font;
      ctx.fillStyle = focus ? p.color : "#09080ecc";
      ctx.fillRect(x - tw / 2, y - 10, tw, 20);
      ctx.fillStyle = focus ? "#09080e" : "#f6f3fa";
      ctx.fillText(label, x, y);
      p.label = { x: cx + x * view.zoom, y: cy + y * view.zoom, width: tw * view.zoom };
    }
    ctx.restore();
  };
}

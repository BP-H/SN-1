import { seed, clamp, randomSeries } from "./folds.mjs";

const themes = {
  solar: [
    "Solar canyon",
    "#13091d",
    "#ff5479",
    "#fff9a0",
    "#ff2875",
    "#ff9942",
    "#50154d",
    "#240e39",
    "#48ffda",
  ],
  ice: ["Glacier", "#071427", "#5dafff", "#efffff", "#2ffcdf", "#b8fff5", "#185fa3", "#0f204e", "#fc69ea"],
  forest: [
    "Glass forest",
    "#05191a",
    "#1ea78f",
    "#ffffb2",
    "#d2ff35",
    "#52ffbe",
    "#047b77",
    "#082643",
    "#ff50a3",
  ],
  pink: [
    "Neon garden",
    "#170b27",
    "#eb49a5",
    "#fff1b1",
    "#ff3190",
    "#ffa47c",
    "#6e3aba",
    "#23124e",
    "#a7ff41",
  ],
  gold: [
    "Golden hour",
    "#271024",
    "#ff8e48",
    "#fff9a6",
    "#ffd23d",
    "#faff65",
    "#ae364c",
    "#451840",
    "#17ffd0",
  ],
  moon: [
    "Moonrise",
    "#0b0816",
    "#7159ca",
    "#fff8fa",
    "#b390ff",
    "#f1efff",
    "#3c377b",
    "#1f173a",
    "#6bffdf",
  ],
};

// Explicit colors take precedence over terrain hints ("gold ocean").
const palettes = [
  [/\b(gold|golden|yellow|sunset|dawn)\b|노을|금빛/i, "gold"],
  [/\b(pink|rose|neon)\b|분홍/i, "pink"],
  [/\b(green|mint)\b|초록/i, "forest"],
  [/\b(blue|cyan)\b|파란/i, "ice"],
  [/\b(red|fire|lava|volcano|sunrise)\b|불꽃/i, "solar"],
  [/\b(night|moon|purple|space|orbit|stars?|galax(?:y|ies)|cosmos|nebula)\b|우주|은하|밤|달/i, "moon"],
  [/\b(ice|snow|winter|glacier|ocean)\b|바다|눈|얼음/i, "ice"],
  [/\b(forest|jungle|trees?)\b|숲/i, "forest"],
  [/\b(bloom|flowers?)\b|벚꽃|꽃/i, "pink"],
  [/\bdesert\b|사막/i, "gold"],
];
const regions = [
  [/\b(ocean|sea|water|lake|waves?)\b|바다|파도/i, "sea"],
  [/\b(towers?|city|skyline|crystals?|forest)\b|도시|숲/i, "spires"],
  [/\b(space|orbit|stars?|galax(?:y|ies)|cosmos|nebula)\b|우주|은하|별/i, "orbit"],
  [/\b(peaks?|alpine|mountains?|canyon|ice)\b|산|협곡/i, "peaks"],
];

export function lineage(tree, id) {
  const chain = [];
  const seen = new Set();
  while (id) {
    const item = tree.forks.find((f) => f.id === id);
    if (!item || seen.has(id)) return [tree.root];
    seen.add(id);
    chain.unshift(item);
    id = item.parent;
  }
  return [tree.root, ...chain];
}

// Layers add to the seed and inherit the last explicit terrain and palette.
export function sceneFor(source, prompts) {
  const value = seed(JSON.stringify([source, ...prompts.map((p) => p.trim())]));
  let theme = "solar",
    terrain = "peaks",
    speed = 1;
  for (const text of [source, ...prompts]) {
    theme = palettes.find(([re]) => re.test(text))?.[1] || theme;
    terrain = regions.find(([re]) => re.test(text))?.[1] || terrain;
    if (/calm|slow|quiet|고요/i.test(text)) speed = 0.55;
    if (/storm|speed|fast|폭풍/i.test(text)) speed = 1.65;
  }
  const [name, sky, horizon, sun, hot, light, mid, shadow, accent] = themes[theme];
  return { value, name, sky, horizon, sun, hot, light, mid, shadow, accent, terrain, speed };
}

export function gridFromPixels(data, w, h) {
  const hex = (n) => n.toString(16).padStart(2, "0");
  const grid = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const off = 4 * (y * w + x);
      const [r, g, b, a] = data.subarray(off, off + 4);
      row.push({
        color: a < 85 ? null : "#" + hex(r) + hex(g) + hex(b),
        luma: a < 85 ? 0 : (r * 3 + g * 6 + b) / 2550,
      });
    }
    grid.push(row);
  }
  return grid;
}

export function terrainFor(scene, grid) {
  const rand = randomSeries(scene.value);
  const rows = 88;
  return Array.from({ length: rows }, (_, j) => {
    const curve = Math.sin((j * Math.PI * 4) / rows + (scene.value % 36)) * 1.6;
    return Array.from({ length: 21 }, (_, i) => {
      const x = i - 10,
        v = rand();
      const sample = grid?.[j % grid.length]?.[Math.floor((i * grid[0].length) / 21)];
      const ridge = clamp((Math.abs(x) - 1.8) / 3, 0, 1);
      const high =
        scene.terrain === "spires"
          ? v > 0.64
            ? 4 + v * 3
            : 0.6
          : scene.terrain === "sea"
            ? 1.3 * v
            : scene.terrain === "orbit"
              ? -2 + v
              : 1.2 + v ** 2 * 4.7;
      return {
        x: x * 2 + (rand() - 0.5) * 1.26 + curve,
        y: -3.8 + ridge * (high + (sample?.luma || 0) * 3.4) + v * 0.42,
        color: sample?.color,
        tone: rand(),
        ridge,
      };
    });
  });
}

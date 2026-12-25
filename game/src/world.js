// Tarnaka Isles — the world itself: five islands, four landmarks, the home
// village, docks, and everything scattered on the land. The map overlay and
// the minimap both read this one definition, so the map always matches the
// world the player walks in.
import { WORLD_W, WORLD_H } from './config.js';
import { mulberry32, makeNoise } from './random.js';

export const ISLANDS = [
  { id: 'tarnaka', name: 'Pulau Tarnaka', cx: 1150, cy: 2350, rx: 760, ry: 560, home: true },
  { id: 'lentera', name: 'Pulau Lentera', cx: 1050, cy: 750, rx: 640, ry: 520 },
  { id: 'angin', name: 'Pulau Angin', cx: 3300, cy: 700, rx: 700, ry: 540 },
  { id: 'kristal', name: 'Pulau Kristal', cx: 2450, cy: 3100, rx: 720, ry: 520 },
  { id: 'bintang', name: 'Pulau Bintang', cx: 4300, cy: 2400, rx: 680, ry: 600 },
];

export const LANDMARKS = [
  {
    id: 'village', kind: 'village', island: 'tarnaka',
    x: 1150, y: 2350, name: 'Desa Pelabuhan', short: 'Desa',
    blurb: 'Rumah Raka. Perahu layar menunggu di dermaga.',
  },
  {
    id: 'lighthouse', kind: 'lighthouse', island: 'lentera',
    x: 1050, y: 640, name: 'Mercusuar Lentera', short: 'Mercusuar',
    blurb: 'Menara cahaya tertua di Tarnaka. Beacon-nya padam.',
  },
  {
    id: 'windmill', kind: 'windmill', island: 'angin',
    x: 3300, y: 620, name: 'Kincir Angin', short: 'Kincir',
    blurb: 'Kincir raksasa yang menggiling gandum pulau.',
  },
  {
    id: 'ruins', kind: 'ruins', island: 'kristal',
    x: 2450, y: 3050, name: 'Reruntuhan Kristal', short: 'Reruntuhan',
    blurb: 'Kristal cahaya tumbuh dari batu kuno.',
  },
  {
    id: 'observatory', kind: 'observatory', island: 'bintang',
    x: 4300, y: 2320, name: 'Observatorium Bintang', short: 'Observatorium',
    blurb: 'Kubah tembaga yang memetakan langit malam.',
  },
];

export const DOCKS = [
  { id: 'dock-tarnaka', island: 'tarnaka', x: 1750, y: 2650, name: 'Dermaga Tarnaka' },
  { id: 'dock-lentera', island: 'lentera', x: 1560, y: 980, name: 'Dermaga Lentera' },
  { id: 'dock-angin', island: 'angin', x: 2830, y: 1060, name: 'Dermaga Angin' },
  { id: 'dock-kristal', island: 'kristal', x: 3060, y: 3300, name: 'Dermaga Kristal' },
  { id: 'dock-bintang', island: 'bintang', x: 3820, y: 2760, name: 'Dermaga Bintang' },
];

const noise = makeNoise(20261224);

function islandAt(x, y, grow) {
  for (const isl of ISLANDS) {
    const wob = 1 + noise(x, y) * 0.08;
    const dx = (x - isl.cx) / (isl.rx * wob + grow);
    const dy = (y - isl.cy) / (isl.ry * wob + grow);
    if (dx * dx + dy * dy <= 1) return isl;
  }
  return null;
}

/** True on dry land (grass). */
export function isLand(x, y) {
  return islandAt(x, y, 0) !== null;
}

/** True on the beach ring (sand) — walkable, but slower than grass. */
export function isSand(x, y) {
  return !isLand(x, y) && islandAt(x, y, 46) !== null;
}

export function isWalkable(x, y) {
  return x > 40 && y > 40 && x < WORLD_W - 40 && y < WORLD_H - 40 && (isLand(x, y) || isSand(x, y));
}

export function islandOf(x, y) {
  return islandAt(x, y, 0);
}

export function landmarkById(id) {
  return LANDMARKS.find((l) => l.id === id);
}

function nearThing(x, y, things, r) {
  return things.some((t) => Math.hypot(t.x - x, t.y - y) < r);
}

// --- scattered decoration, placed once from the seed -----------------------
const rand = mulberry32(777);
export const TREES = [];
export const ROCKS = [];
export const FLOWERS = [];
export const CRYSTALS = [];
export const PALMS = [];

for (let i = 0; i < 900; i++) {
  const x = 80 + rand() * (WORLD_W - 160);
  const y = 80 + rand() * (WORLD_H - 160);
  if (!isLand(x, y)) continue;
  if (nearThing(x, y, LANDMARKS, 170) || nearThing(x, y, DOCKS, 130)) continue;
  const roll = rand();
  if (roll < 0.42) TREES.push({ x, y, s: 0.8 + rand() * 0.5, hue: rand() });
  else if (roll < 0.55) ROCKS.push({ x, y, s: 0.7 + rand() * 0.9 });
  else if (roll < 0.8) FLOWERS.push({ x, y, c: ['#ff8fb3', '#ffd94d', '#c99aff', '#ff9d5c'][Math.floor(rand() * 4)] });
  else if (isSand(x, y)) PALMS.push({ x, y, s: 0.9 + rand() * 0.4, lean: (rand() - 0.5) * 0.5 });
}
// Wild crystals only grow on the crystal island.
for (let i = 0; i < 46; i++) {
  const isl = ISLANDS[3];
  const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.85;
  const x = isl.cx + Math.cos(a) * isl.rx * r;
  const y = isl.cy + Math.sin(a) * isl.ry * r;
  if (!isLand(x, y) || nearThing(x, y, LANDMARKS, 150)) continue;
  CRYSTALS.push({ x, y, s: 0.6 + rand() * 0.9, phase: rand() * Math.PI * 2 });
}

// Dirt paths joining each island's landmark to its dock.
export const PATHS = LANDMARKS.map((lm) => {
  const dock = DOCKS.find((d) => d.island === lm.island);
  return dock ? { x1: lm.x, y1: lm.y, x2: dock.x, y2: dock.y } : null;
}).filter(Boolean);

/** The dotted route the map draws between two world points, via the docks. */
export function routeBetween(ax, ay, bx, by) {
  return [{ x: ax, y: ay }, { x: bx, y: by }];
}

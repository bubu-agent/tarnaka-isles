// Jaksel Nights — the city itself: a grid of Jakarta Selatan avenues and
// streets, seven districts, six landmarks, parked cars you can drive, and
// traffic that never stops. The map overlay and the minimap both read this
// one definition, so the map always matches the world the player walks in.
import { WORLD_W, WORLD_H } from './config.js';
import { mulberry32 } from './random.js';

// --- street grid ------------------------------------------------------------
// Avenues run north-south, streets east-west. Road centre lines:
export const AVENUES = [650, 1450, 2250, 3050, 3850, 4650];
export const STREETS = [550, 1150, 1750, 2350, 2950, 3450];
export const ROAD_W = 130;

export function isRoad(x, y) {
  for (const ax of AVENUES) if (Math.abs(x - ax) < ROAD_W / 2) return true;
  for (const sy of STREETS) if (Math.abs(y - sy) < ROAD_W / 2) return true;
  return false;
}

// --- districts (for the location label under the minimap) --------------------
const DISTRICTS = [
  { name: 'Melawai', x1: 0, y1: 0, x2: 1450, y2: 1150 },
  { name: 'Pelataran Terminal', x1: 1450, y1: 0, x2: 2250, y2: 1150 },
  { name: 'Senayan', x1: 3050, y1: 0, x2: 3850, y2: 1150 },
  { name: 'Pasaraya Blok M', x1: 0, y1: 1150, x2: 1450, y2: 2350 },
  { name: 'Kemang', x1: 2250, y1: 2350, x2: 3050, y2: 2950 },
  { name: 'Tebet', x1: 3850, y1: 2350, x2: 4650, y2: 2950 },
  { name: 'Kebayoran Baru', x1: 3050, y1: 2950, x2: 3850, y2: 3800 },
];

export function zoneOf(x, y) {
  for (const d of DISTRICTS) {
    if (x >= d.x1 && x < d.x2 && y >= d.y1 && y < d.y2) return d.name;
  }
  return 'Jakarta Selatan';
}

// --- landmarks ----------------------------------------------------------------
export const LANDMARKS = [
  {
    id: 'blokm', kind: 'mall', x: 1050, y: 850,
    name: 'Blok M Square', short: 'Blok M Square',
    blurb: 'Mal legendaris Blok M — neon merahnya kelihatan dari ujung jalan.',
    solid: { hw: 170, hd: 110 }, door: { x: 1050, y: 1010 },
  },
  {
    id: 'terminal', kind: 'terminal', x: 1850, y: 850,
    name: 'Terminal Blok M', short: 'Terminal',
    blurb: 'Terminal bus tersibuk di Jakarta Selatan.',
    solid: { hw: 130, hd: 90 }, door: { x: 1850, y: 990 },
  },
  {
    id: 'bakso', kind: 'stall', x: 1050, y: 2050,
    name: 'Warung Bakso Solo', short: 'Bakso Solo',
    blurb: 'Bakso Solo paling ramai — antreannya sampai ke trotoar.',
    solid: { hw: 42, hd: 28 }, door: { x: 1050, y: 2112 },
  },
  {
    id: 'sate', kind: 'stall', x: 2650, y: 2050,
    name: 'Warung Sate Ayam', short: 'Sate Ayam',
    blurb: 'Sate ayam Madura, asapnya wangi sampai seberang jalan.',
    solid: { hw: 42, hd: 28 }, door: { x: 2650, y: 2112 },
  },
  {
    id: 'senayan', kind: 'stadium', x: 3450, y: 850,
    name: 'Stadion Senayan', short: 'Stadion',
    blurb: 'Stadion kebanggaan — lampu sorotnya menyala tiap malam minggu.',
    solid: { hw: 150, hd: 120 }, door: { x: 3450, y: 1010 },
  },
  {
    id: 'taman', kind: 'park', x: 2650, y: 2650,
    name: 'Taman Kemang', short: 'Taman',
    blurb: 'Taman rindang di tengah Kemang — tempat nongkrong sore hari.',
    solid: null, door: { x: 2650, y: 2650 },
  },
];

/** The point the player stands at to use a landmark (its front door). */
export function doorOf(lm) {
  return lm.door || { x: lm.x, y: lm.y };
}

export function landmarkById(id) {
  return LANDMARKS.find((l) => l.id === id);
}

// --- buildings: seeded per city block, never on roads or landmarks -----------
const rand = mulberry32(20261226);
export const BUILDINGS = [];
// Block x/y spans between the roads (road width 130, so blocks are inset).
const BLOCK_X = [[80, 520], [780, 1320], [1580, 2120], [2380, 2920], [3180, 3720], [3980, 4520], [4780, 5120]];
const BLOCK_Y = [[80, 420], [680, 1020], [1280, 1620], [1880, 2220], [2480, 2820], [3080, 3320], [3580, 3720]];

function nearLandmark(x, y, r) {
  return LANDMARKS.some((l) => Math.hypot(l.x - x, l.y - y) < r);
}

for (const [bx1, bx2] of BLOCK_X) {
  for (const [by1, by2] of BLOCK_Y) {
    const n = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) {
      const w = 110 + rand() * 150;
      const d = 100 + rand() * 140;
      const x = bx1 + w / 2 + rand() * Math.max(1, (bx2 - bx1) - w);
      const y = by1 + d / 2 + rand() * Math.max(1, (by2 - by1) - d);
      if (nearLandmark(x, y, 260)) continue;
      if (BUILDINGS.some((b) => Math.hypot(b.x - x, b.y - y) < (b.w + w) / 2 + 30)) continue;
      const tall = rand() < 0.18;
      BUILDINGS.push({
        x, y, w, d,
        h: tall ? 200 + rand() * 130 : 55 + rand() * 110,
        hue: rand(),
        tint: ['#8a8f9a', '#7d8290', '#9aa0ab', '#6f7480', '#a8a29a'][Math.floor(rand() * 5)],
      });
    }
  }
}

// --- street props, placed once from the seed ----------------------------------
export const LAMPS = [];
export const POLES = [];
export const TREES = [];
export const CARTS = [
  { x: 900, y: 1200, kind: 'gorengan' },
  { x: 2100, y: 1450, kind: 'kopi' },
  { x: 3200, y: 2100, kind: 'gorengan' },
  { x: 1500, y: 3100, kind: 'kopi' },
  { x: 4100, y: 1450, kind: 'gorengan' },
];
// Shops along the Blok M street front (south side of street 1150, just off
// the road). Their signs face north, toward the street and the mall.
export const SHOPS = [
  { id: 'phone', x: 800, y: 1240, hw: 45, hd: 25, name: 'Blok M Phone Store', sub: '', color: 0x2b7fd4 },
  { id: 'vintage', x: 1050, y: 1240, hw: 45, hd: 25, name: 'Koleksi Kemeja Vintage', sub: 'Original Era 80-90an', color: 0x8a5a33 },
  { id: 'roti', x: 1300, y: 1240, hw: 45, hd: 25, name: 'Roti & Kopi', sub: 'Blok M PASTRY', color: 0xe2603f },
  { id: 'apotek', x: 1700, y: 1240, hw: 45, hd: 25, name: 'Apotek', sub: '', color: 0x3fae8a },
];
// Lamps along every avenue and street, alternating sides.
for (const ax of AVENUES) {
  for (let y = 300; y < WORLD_H - 200; y += 620) {
    LAMPS.push({ x: ax + 78, y });
    LAMPS.push({ x: ax - 78, y: y + 310 });
  }
}
for (const sy of STREETS) {
  for (let x = 350; x < WORLD_W - 200; x += 680) {
    LAMPS.push({ x, y: sy + 78 });
  }
}
// Power poles along the main avenue (Blok M road).
for (let y = 250; y < WORLD_H - 200; y += 420) {
  POLES.push({ x: 650 - 95, y });
}
// Trees in the park block and along sidewalks.
for (let i = 0; i < 90; i++) {
  const x = 80 + rand() * (WORLD_W - 160);
  const y = 80 + rand() * (WORLD_H - 160);
  if (isRoad(x, y)) continue;
  if (nearLandmark(x, y, 200)) continue;
  if (BUILDINGS.some((b) => Math.abs(b.x - x) < b.w / 2 + 24 && Math.abs(b.y - y) < b.d / 2 + 24)) continue;
  TREES.push({ x, y, s: 0.8 + rand() * 0.6 });
}

/** True anywhere a person or a car may go: inside the city, outside buildings. */
export function isWalkable(x, y) {
  if (x < 50 || y < 50 || x > WORLD_W - 50 || y > WORLD_H - 50) return false;
  for (const b of BUILDINGS) {
    if (Math.abs(b.x - x) < b.w / 2 + 16 && Math.abs(b.y - y) < b.d / 2 + 16) return false;
  }
  for (const lm of LANDMARKS) {
    // Landmark footprints are solid rectangles; the door (just outside the
    // footprint) is where the player stands to press E.
    if (!lm.solid) continue;
    if (Math.abs(lm.x - x) < lm.solid.hw + 16 && Math.abs(lm.y - y) < lm.solid.hd + 16) return false;
  }
  for (const s of SHOPS) {
    if (Math.abs(s.x - x) < s.hw + 16 && Math.abs(s.y - y) < s.hd + 16) return false;
  }
  return true;
}

/** The dotted route the map draws between two world points. */
export function routeBetween(ax, ay, bx, by) {
  return [{ x: ax, y: ay }, { x: bx, y: by }];
}

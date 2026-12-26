// Pulau Rantau — the island itself. Builds the terrain grid, the dirt
// paths, every tree, rock, fence, hut and ruin, and answers one
// question for the rest of the game: "can something stand here?"
//
// Everything is placed from a fixed seed, so the island is identical
// on every load and every screenshot.

import {
  TILE, WORLD_TILES_W, WORLD_TILES_H, ISLAND, PLACES,
  CRYSTAL_SPOTS, SLIME_SPAWNS,
} from './config.js';
import { mulberry32, range, rangeInt, tileCenter, clamp } from './util.js';

export const T_SEA = 0;
export const T_SAND = 1;
export const T_GRASS = 2;
export const T_PATH = 3;

// Dirt roads, as tile-space waypoints. The builder stamps path tiles
// along each leg so the village, the ruins and the beaches connect.
const ROADS = [
  // village -> ancient ruins
  [[14, 20], [20, 19], [27, 18], [33, 16], [37, 16]],
  // village -> south beach
  [[14, 22], [16, 26], [19, 30]],
  // village -> farm
  [[13, 21], [11, 23], [10, 24]],
  // ruins -> north beach
  [[39, 12], [41, 9], [42, 6]],
  // village -> west forest
  [[12, 19], [8, 17], [5, 14]],
  // ruins -> east rocks
  [[41, 14], [44, 17], [45, 19]],
];

function hashNoise(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 974634) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 10000) / 10000;
}

function smoothNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hashNoise(ix, iy, seed);
  const b = hashNoise(ix + 1, iy, seed);
  const c = hashNoise(ix, iy + 1, seed);
  const d = hashNoise(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function stampPath(tiles, ax, ay, bx, by) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2) + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = ax + (bx - ax) * t;
    const cy = ay + (by - ay) * t;
    for (let dx = -1; dx <= 0; dx++) {
      for (let dy = -1; dy <= 0; dy++) {
        const tx = Math.round(cx) + dx;
        const ty = Math.round(cy) + dy;
        if (tx < 0 || ty < 0 || tx >= WORLD_TILES_W || ty >= WORLD_TILES_H) continue;
        const at = tiles[ty * WORLD_TILES_W + tx];
        if (at === T_GRASS || at === T_SAND) tiles[ty * WORLD_TILES_W + tx] = T_PATH;
      }
    }
  }
}

// One point on the island's smooth shore: binary-search the radius
// where the same ellipse+noise formula as the tile grid crosses a
// threshold. Thresholds are a touch generous (1.05 / 0.91 vs the
// grid's 1.02 / 0.88) so no walkable tile pokes out of the drawing.
function islandEdgePoint(angle, threshold) {
  let lo = 0.5;
  let hi = 1.35;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const tx = ISLAND.cx + Math.cos(angle) * ISLAND.rx * mid;
    const ty = ISLAND.cy + Math.sin(angle) * ISLAND.ry * mid;
    const wob = (smoothNoise(tx * 0.22, ty * 0.22, 7) - 0.5) * ISLAND.wobble;
    const dx = (tx - ISLAND.cx) / ISLAND.rx;
    const dy = (ty - ISLAND.cy) / ISLAND.ry;
    const d = dx * dx + dy * dy + wob * 0.08;
    if (d < threshold) lo = mid;
    else hi = mid;
  }
  const s = (lo + hi) / 2;
  const tx = ISLAND.cx + Math.cos(angle) * ISLAND.rx * s;
  const ty = ISLAND.cy + Math.sin(angle) * ISLAND.ry * s;
  return { x: tx * TILE, y: ty * TILE };
}

function islandOutline() {
  const n = 96;
  const sand = [];
  const grass = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    sand.push(islandEdgePoint(a, 1.05));
    grass.push(islandEdgePoint(a, 0.91));
  }
  return { sand, grass };
}

export function buildWorld() {
  const rng = mulberry32(20261227);
  const tiles = new Uint8Array(WORLD_TILES_W * WORLD_TILES_H);

  // Base terrain: wobbly ellipse island, sand ring, grass heart.
  for (let ty = 0; ty < WORLD_TILES_H; ty++) {
    for (let tx = 0; tx < WORLD_TILES_W; tx++) {
      const wob = (smoothNoise(tx * 0.22, ty * 0.22, 7) - 0.5) * ISLAND.wobble;
      const dx = (tx - ISLAND.cx) / ISLAND.rx;
      const dy = (ty - ISLAND.cy) / ISLAND.ry;
      const d = dx * dx + dy * dy + wob * 0.08;
      let t = T_SEA;
      if (d <= 1.02) t = T_SAND;
      if (d <= 0.88) t = T_GRASS;
      tiles[ty * WORLD_TILES_W + tx] = t;
    }
  }
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      stampPath(tiles, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]);
    }
  }

  // Smooth rendering data: the island shore as organic blobs (same
  // formula as the tile grid, so drawing and walking agree), the
  // roads as pixel polylines for curvy strokes, and soft ground
  // decoration (ellipses and blades, never squares).
  const outline = islandOutline();
  const roads = ROADS.map((r) => r.map(([tx, ty]) => tileCenter(tx, ty, TILE)));

  const at = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= WORLD_TILES_W || ty >= WORLD_TILES_H) return T_SEA;
    return tiles[ty * WORLD_TILES_W + tx];
  };
  const nearAnchor = (tx, ty, radius) => {
    const anchors = [
      PLACES.village, PLACES.ruins, PLACES.farm, PLACES.campfire,
      PLACES.hutA, PLACES.hutB, PLACES.signRuins, PLACES.spawn,
      ...CRYSTAL_SPOTS, ...SLIME_SPAWNS,
    ];
    for (const a of anchors) {
      const dx = tx - a.x;
      const dy = ty - a.y;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
    return false;
  };

  const trees = [];
  const palms = [];
  const rocks = [];
  const flowers = [];
  const shells = [];

  // Round leafy trees on grass, clear of roads and anchors.
  let guard = 0;
  while (trees.length < 85 && guard++ < 3000) {
    const tx = rangeInt(rng, 1, WORLD_TILES_W - 2);
    const ty = rangeInt(rng, 1, WORLD_TILES_H - 2);
    if (at(tx, ty) !== T_GRASS) continue;
    if (nearAnchor(tx, ty, 2.4)) continue;
    const p = tileCenter(tx + range(rng, -0.25, 0.25), ty + range(rng, -0.25, 0.25), TILE);
    if (trees.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 78)) continue;
    if (palms.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 78)) continue;
    trees.push({ x: p.x, y: p.y, s: range(rng, 0.85, 1.25), hue: range(rng, -8, 8) });
  }
  // Palms hug the sand.
  guard = 0;
  while (palms.length < 26 && guard++ < 3000) {
    const tx = rangeInt(rng, 1, WORLD_TILES_W - 2);
    const ty = rangeInt(rng, 1, WORLD_TILES_H - 2);
    if (at(tx, ty) !== T_SAND) continue;
    if (nearAnchor(tx, ty, 2.2)) continue;
    const p = tileCenter(tx, ty, TILE);
    if (palms.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 95)) continue;
    if (trees.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 95)) continue;
    palms.push({ x: p.x, y: p.y, s: range(rng, 0.9, 1.2), lean: range(rng, -0.35, 0.35) });
  }
  guard = 0;
  while (rocks.length < 30 && guard++ < 2000) {
    const tx = rangeInt(rng, 1, WORLD_TILES_W - 2);
    const ty = rangeInt(rng, 1, WORLD_TILES_H - 2);
    const t = at(tx, ty);
    if (t !== T_GRASS && t !== T_SAND) continue;
    if (nearAnchor(tx, ty, 2.0)) continue;
    const p = tileCenter(tx, ty, TILE);
    rocks.push({ x: p.x, y: p.y, s: range(rng, 0.6, 1.3) });
  }
  guard = 0;
  while (flowers.length < 90 && guard++ < 2000) {
    const tx = rangeInt(rng, 1, WORLD_TILES_W - 2);
    const ty = rangeInt(rng, 1, WORLD_TILES_H - 2);
    if (at(tx, ty) !== T_GRASS) continue;
    if (nearAnchor(tx, ty, 1.6)) continue;
    const p = tileCenter(tx + range(rng, -0.3, 0.3), ty + range(rng, -0.3, 0.3), TILE);
    flowers.push({ x: p.x, y: p.y, color: ['#ffd93b', '#ff8fb3', '#ffffff', '#c9a0ff'][rangeInt(rng, 0, 3)] });
  }
  guard = 0;
  while (shells.length < 16 && guard++ < 1500) {
    const tx = rangeInt(rng, 1, WORLD_TILES_W - 2);
    const ty = rangeInt(rng, 1, WORLD_TILES_H - 2);
    if (at(tx, ty) !== T_SAND) continue;
    if (nearAnchor(tx, ty, 1.6)) continue;
    const p = tileCenter(tx, ty, TILE);
    shells.push({ x: p.x, y: p.y, kind: rng() < 0.5 ? 'shell' : 'star', rot: range(rng, 0, Math.PI * 2) });
  }

  // Soft ground decoration: mottled grass patches, grass blades and
  // sand speckles. All ellipses / short strokes at scattered pixel
  // positions — nothing tile-aligned, nothing square. Separate rng
  // so nothing else in the world shifts.
  const decor = { patches: [], blades: [], specks: [] };
  const drng = mulberry32(20261228);
  guard = 0;
  while (decor.patches.length < 260 && guard++ < 5000) {
    const x = range(drng, 0, WORLD_TILES_W * TILE);
    const y = range(drng, 0, WORLD_TILES_H * TILE);
    if (at(Math.floor(x / TILE), Math.floor(y / TILE)) !== T_GRASS) continue;
    decor.patches.push({
      x, y,
      rx: range(drng, 14, 36),
      ry: range(drng, 10, 24),
      dark: drng() < 0.5,
      a: range(drng, 0.06, 0.14),
    });
  }
  guard = 0;
  while (decor.blades.length < 220 && guard++ < 4000) {
    const x = range(drng, 0, WORLD_TILES_W * TILE);
    const y = range(drng, 0, WORLD_TILES_H * TILE);
    if (at(Math.floor(x / TILE), Math.floor(y / TILE)) !== T_GRASS) continue;
    decor.blades.push({ x, y, len: range(drng, 5, 9), ang: range(drng, -0.5, 0.5) });
  }
  guard = 0;
  while (decor.specks.length < 140 && guard++ < 3000) {
    const x = range(drng, 0, WORLD_TILES_W * TILE);
    const y = range(drng, 0, WORLD_TILES_H * TILE);
    if (at(Math.floor(x / TILE), Math.floor(y / TILE)) !== T_SAND) continue;
    decor.specks.push({ x, y, r: range(drng, 1.5, 3) });
  }

  // ---- structures -------------------------------------------------------
  const hut = (tile, w, h) => {
    const c = tileCenter(tile.x, tile.y, TILE);
    return { x: c.x, y: c.y, w: w * TILE, h: h * TILE };
  };
  const huts = [hut(PLACES.hutA, 3.2, 2.6), hut(PLACES.hutB, 3.0, 2.4)];

  // Wooden fences as short wall segments (pixel coords, axis aligned).
  const fence = (x1, y1, x2, y2) => ({ x1: x1 * TILE, y1: y1 * TILE, x2: x2 * TILE, y2: y2 * TILE });
  const fences = [
    fence(8.4, 15.2, 8.4, 19.4),
    fence(8.4, 19.4, 11.5, 19.4),
    fence(17.6, 13.2, 17.6, 16.4),
    fence(17.6, 13.2, 20.4, 13.2),
    // Farm enclosure: west and south sides, north left open as the gate.
    fence(6.8, 23.8, 6.8, 26.2),
    fence(6.8, 26.2, 11.2, 26.2),
    fence(11.2, 23.8, 11.2, 25.0),
  ];

  const farmC = tileCenter(PLACES.farm.x, PLACES.farm.y, TILE);
  const farm = { x: farmC.x - 2 * TILE, y: farmC.y - TILE, w: 4 * TILE, h: 2 * TILE, rows: 2, cols: 5 };

  const camp = tileCenter(PLACES.campfire.x, PLACES.campfire.y, TILE);
  const campfire = { x: camp.x, y: camp.y };

  // Ancient ruins: a stone platform with pillars and a crystal
  // pedestal. The platform floor is walkable; pillars and the
  // pedestal block. A low back wall closes the north side.
  const ruinsC = tileCenter(PLACES.ruins.x, PLACES.ruins.y, TILE);
  const ruins = {
    x: ruinsC.x - 3.1 * TILE,
    y: ruinsC.y - 2.1 * TILE,
    w: 6.2 * TILE,
    h: 4.2 * TILE,
    cx: ruinsC.x,
    cy: ruinsC.y,
    pillars: [
      { x: ruinsC.x - 2.5 * TILE, y: ruinsC.y - 1.5 * TILE },
      { x: ruinsC.x - 2.5 * TILE, y: ruinsC.y + 1.5 * TILE },
      { x: ruinsC.x + 2.5 * TILE, y: ruinsC.y - 1.5 * TILE },
      { x: ruinsC.x + 2.5 * TILE, y: ruinsC.y + 1.5 * TILE },
      { x: ruinsC.x - 0.9 * TILE, y: ruinsC.y - 1.7 * TILE },
      { x: ruinsC.x + 0.9 * TILE, y: ruinsC.y - 1.7 * TILE },
    ],
  };
  const signC = tileCenter(PLACES.signRuins.x, PLACES.signRuins.y, TILE);
  const sign = { x: signC.x, y: signC.y };

  const barrels = [
    { x: (PLACES.hutA.x + 2.1) * TILE, y: (PLACES.hutA.y + 1.2) * TILE },
    { x: (PLACES.hutA.x + 2.1) * TILE, y: (PLACES.hutA.y + 1.9) * TILE },
    { x: (PLACES.hutB.x - 2.0) * TILE, y: (PLACES.hutB.y + 1.0) * TILE },
  ];

  // ---- collision --------------------------------------------------------
  const circles = [];
  const rects = [];
  for (const t of trees) circles.push({ x: t.x, y: t.y + 8, r: 11 });
  for (const t of palms) circles.push({ x: t.x, y: t.y + 6, r: 9 });
  for (const r of rocks) circles.push({ x: r.x, y: r.y, r: 13 * r.s });
  for (const h of huts) rects.push({ x: h.x - h.w / 2, y: h.y - h.h / 2, w: h.w, h: h.h });
  for (const f of fences) {
    if (f.x1 === f.x2) rects.push({ x: f.x1 - 5, y: Math.min(f.y1, f.y2), w: 10, h: Math.abs(f.y2 - f.y1) });
    else rects.push({ x: Math.min(f.x1, f.x2), y: f.y1 - 5, w: Math.abs(f.x2 - f.x1), h: 10 });
  }
  rects.push({ x: farm.x, y: farm.y, w: farm.w, h: farm.h });
  circles.push({ x: campfire.x, y: campfire.y, r: 16 });
  for (const p of ruins.pillars) circles.push({ x: p.x, y: p.y, r: 13 });
  circles.push({ x: ruins.cx, y: ruins.cy, r: 20 }); // crystal pedestal
  rects.push({ x: ruins.x, y: ruins.y, w: ruins.w, h: 12 }); // back wall
  for (const b of barrels) circles.push({ x: b.x, y: b.y, r: 12 });

  const tileAtPx = (x, y) => at(Math.floor(x / TILE), Math.floor(y / TILE));

  function terrainBlocked(x, y, r) {
    // Sample the circle's edge: sea is the only terrain that blocks.
    const pts = [[x, y - r], [x, y + r], [x - r, y], [x + r, y], [x, y]];
    for (const [px, py] of pts) {
      if (tileAtPx(px, py) === T_SEA) return true;
    }
    return false;
  }

  function collides(x, y, r) {
    if (terrainBlocked(x, y, r)) return true;
    for (const c of circles) {
      const dx = x - c.x;
      const dy = y - c.y;
      const rr = r + c.r;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    for (const rc of rects) {
      const nx = clamp(x, rc.x, rc.x + rc.w);
      const ny = clamp(y, rc.y, rc.y + rc.h);
      const dx = x - nx;
      const dy = y - ny;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  const crystals = CRYSTAL_SPOTS.map((s) => {
    const p = tileCenter(s.x, s.y, TILE);
    return { x: p.x, y: p.y, label: s.label, taken: false, bob: range(rng, 0, Math.PI * 2) };
  });
  const slimeSpawns = SLIME_SPAWNS.map((s) => tileCenter(s.x, s.y, TILE));
  const spawn = tileCenter(PLACES.spawn.x, PLACES.spawn.y, TILE);

  return {
    tiles, at, tileAtPx, collides,
    outline, roads, decor,
    trees, palms, rocks, flowers, shells,
    huts, fences, farm, campfire, ruins, sign, barrels,
    crystals, slimeSpawns, spawn,
  };
}

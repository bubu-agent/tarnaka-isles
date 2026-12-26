// Pulau Rantau — tuning and palette. One place for every number the
// game balances on, so a tweak never means hunting through the code.

export const TILE = 48;
export const WORLD_TILES_W = 50;
export const WORLD_TILES_H = 34;
export const WORLD_W = WORLD_TILES_W * TILE;
export const WORLD_H = WORLD_TILES_H * TILE;

export const VIEW_W = 1280;
export const VIEW_H = 800;

// The island is an ellipse with a wobbly edge, in tile space.
export const ISLAND = { cx: 25, cy: 17, rx: 23.5, ry: 15.5, wobble: 1.6 };

export const COLORS = {
  seaDeep: '#1d7fb8',
  sea: '#2fa3d8',
  seaLight: '#7fd0e8',
  sand: '#f2dd9e',
  sandDark: '#e3c67e',
  grass: '#79c25a',
  grassDark: '#6db653',
  grassLight: '#86cb68',
  path: '#d9b978',
  pathDark: '#c4a05e',
  pathLight: '#e6cc8f',
  leaf: '#3f9e4d',
  leafDark: '#2e7d3a',
  leafLight: '#5cb85f',
  trunk: '#8a5a33',
  trunkDark: '#6e4525',
  rock: '#9aa0a8',
  rockDark: '#7b818a',
  wood: '#a4713e',
  woodDark: '#7d5327',
  thatch: '#e8c96a',
  thatchDark: '#c9a94e',
  stone: '#8f96a3',
  stoneDark: '#6f7683',
  crystal: '#7fe3ff',
  crystalDeep: '#2aa8e0',
  slime: '#ef5350',
  slimeDark: '#c62828',
  gold: '#ffc93c',
  panel: 'rgba(12, 30, 46, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.14)',
  ink: '#ffffff',
  inkDim: '#cfe3ee',
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 175,
  sprintSpeed: 265,
  maxHp: 100,
  maxStm: 80,
  sprintDrain: 22,
  stmRegen: 14,
  attackRange: 62,
  attackArc: 1.9,
  attackCooldown: 0.42,
  attackDamage: 15,
  hurtCooldown: 0.9,
  startCoins: 150,
};

export const SLIME = {
  radius: 17,
  maxHp: 30,
  speed: 42,
  touchDamage: 8,
  coinDropMin: 10,
  coinDropMax: 22,
  respawnSeconds: 30,
};

export const TIME = {
  startMinutes: 8 * 60 + 45, // 08:45 AM, like the reference frame
  minutesPerSecond: 0.5, // one game hour every two real minutes
  dayLengthMinutes: 24 * 60,
};

export const CRYSTAL_TOTAL = 5;
export const QUEST_TARGET_CRYSTALS = 3;

export const HOTBAR = [
  { id: 'sword', name: 'Pedang', count: null, key: '1' },
  { id: 'berry', name: 'Berry', count: 8, key: '2' },
  { id: 'potion', name: 'Potion', count: 2, key: '3' },
  { id: 'torch', name: 'Obor', count: 1, key: '4' },
  { id: 'campfire', name: 'Api Unggun', count: 1, key: '5' },
];

// Fixed anchor points, in tile coordinates. The world builder turns
// these into pixel positions; nothing else hard-codes a location.
export const PLACES = {
  village: { x: 14, y: 20 },
  ruins: { x: 38, y: 13 },
  farm: { x: 9, y: 25 },
  campfire: { x: 14, y: 22.5 },
  hutA: { x: 11, y: 17 },
  hutB: { x: 16, y: 15 },
  signRuins: { x: 34.5, y: 17 },
  spawn: { x: 14, y: 20 },
};

export const CRYSTAL_SPOTS = [
  { x: 38, y: 13, label: 'ruins' },
  { x: 42, y: 5, label: 'north beach' },
  { x: 5, y: 10, label: 'west forest' },
  { x: 24, y: 31, label: 'south shore' },
  { x: 45, y: 20, label: 'east rocks' },
];

export const SLIME_SPAWNS = [
  { x: 32, y: 18 },
  { x: 30, y: 22 },
  { x: 36, y: 20 },
  { x: 26, y: 26 },
  { x: 42, y: 17 },
  { x: 20, y: 12 },
];

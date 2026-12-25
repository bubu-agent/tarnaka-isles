// Tarnaka Isles — shared tuning constants.
// One place for every number the rest of the game agrees on: world size,
// movement speeds, day length, colours. No other file hard-codes these.
export const WORLD_W = 5200;
export const WORLD_H = 3800;

export const WALK_SPEED = 235;      // px per second on foot
export const SPRINT_SPEED = 335;    // px per second while Shift is held
export const SPRINT_DRAIN = 26;     // stamina per second while sprinting
export const SPRINT_REGEN = 16;     // stamina per second otherwise
export const BOAT_SPEED = 330;      // px per second at full sail
export const BOAT_TURN = 2.6;       // radians per second of steering

export const DAY_LENGTH = 240;      // seconds for one full day/night cycle
export const INTERACT_RADIUS = 90;  // px: how close you must stand to use a thing
export const DOCK_RADIUS = 110;     // px: how close to a dock to board the boat

export const VIEW_W = 1280;         // logical viewport the screenshots are taken at
export const VIEW_H = 800;

// Palette: bright tropical archipelago, readable at a distance.
export const COLORS = {
  deepWater: '#1d6fb8',
  shallowWater: '#2f8fd0',
  foam: '#bfe6f2',
  sand: '#f2d79b',
  grass: '#79c25e',
  grassDark: '#5da844',
  forest: '#3e8f3a',
  path: '#d9b380',
  rock: '#8d97a3',
  crystal: '#7fe3ff',
  crystalGlow: '#c9f6ff',
  wood: '#8a5a33',
  roof: '#e2603f',
  wall: '#f7ead0',
  beacon: '#ffd94d',
};

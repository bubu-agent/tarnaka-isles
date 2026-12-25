// Jaksel Nights — shared tuning constants.
// One place for every number the rest of the game agrees on: city size,
// movement speeds, day length, colours. No other file hard-codes these.
export const WORLD_W = 5200;
export const WORLD_H = 3800;

export const WALK_SPEED = 235;      // px per second on foot
export const SPRINT_SPEED = 335;    // px per second while Shift is held
export const SPRINT_DRAIN = 26;     // stamina per second while sprinting
export const SPRINT_REGEN = 16;     // stamina per second otherwise
export const CAR_SPEED = 780;       // px per second at full throttle
export const CAR_TURN = 2.4;        // radians per second of steering
export const CAR_ACCEL = 1.6;       // lerp rate toward target speed

export const DAY_LENGTH = 240;      // seconds for one full day/night cycle
export const INTERACT_RADIUS = 150; // px: how close you must stand to use a thing
export const CAR_RADIUS = 140;      // px: how close to a parked car to enter it

export const VIEW_W = 1280;         // logical viewport the screenshots are taken at
export const VIEW_H = 800;

// Palette: warm Jakarta dusk — asphalt, concrete, neon, sodium lamps.
export const COLORS = {
  asphalt: '#26272c',
  asphaltLight: '#33343a',
  concrete: '#55565c',
  sidewalk: '#6e6f75',
  laneYellow: '#e8c33c',
  laneWhite: '#e8e8e0',
  zebra: '#d8d8d0',
  neonRed: '#ff2e2e',
  neonPink: '#ff5fa2',
  sodium: '#ffb14d',
  building: '#8a8f9a',
  glass: '#2b3a55',
  grass: '#4d8f4a',
  parkDark: '#3e7a3a',
  tree: '#2f7d32',
  wood: '#8a5a33',
  roof: '#e2603f',
  wall: '#f7ead0',
  gold: '#ffd94d',
};

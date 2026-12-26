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

// Palette: bright NJ41 daytime — pastel walls, white lane lines, blue sky.
export const COLORS = {
  asphalt: '#2a2320',
  asphaltLight: '#33343a',
  concrete: '#8f97b5',
  sidewalk: '#dcdcd4',
  laneYellow: '#e8c33c',
  laneWhite: '#f2f2ea',
  zebra: '#e8e8e0',
  neonRed: '#ff2e2e',
  neonPink: '#ff5fa2',
  sodium: '#ffb14d',
  building: '#f2a988',
  glass: '#3d5a78',
  grass: '#58a34f',
  parkDark: '#3e7a3a',
  tree: '#43a047',
  wood: '#8a5a33',
  roof: '#c94f3d',
  wall: '#f7ead0',
  gold: '#ffd94d',
};

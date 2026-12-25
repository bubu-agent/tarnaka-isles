// Jaksel Nights — Dika, on foot in Jakarta Selatan.
// Walks the streets and sidewalks, sprints on Shift while stamina lasts, is
// blocked by buildings, and can throw a punch (E). Facing and walk-cycle
// phase live here so the renderer can draw a walk that has weight.
import { WALK_SPEED, SPRINT_SPEED, SPRINT_DRAIN, SPRINT_REGEN } from './config.js';
import { isWalkable } from './world.js';
import { held, hit } from './input.js';

export function newPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, dir: 1, facing: 'down',
    heading: Math.PI / 2, // 2D angle convention: atan2(my, mx); PI/2 = south
    stamina: 100, moving: false, sprinting: false,
    walkPhase: 0, speed: 0, inCar: false,
    punchT: 0, // seconds left of the punch swing; 0 = not punching
    arrested: 0, // seconds left standing hands-up while arrested
  };
}

const SOLID = [
  // x, y, radius — tree trunks and landmark bases the player walks around.
  // (Filled in by the world at start; see registerSolids.)
];
export const solids = SOLID;

export function registerSolids(list) {
  SOLID.length = 0;
  for (const s of list) SOLID.push(s);
}

function blocked(x, y) {
  if (!isWalkable(x, y)) return true;
  for (const s of SOLID) {
    if (Math.hypot(s.x - x, s.y - y) < s.r + 14) return true;
  }
  return false;
}

export function updatePlayer(p, dt) {
  // Arrested: hands up, no movement until the police lets you go.
  if (p.arrested > 0) {
    p.arrested -= dt;
    p.speed = 0;
    p.moving = false;
    if (p.punchT > 0) p.punchT -= dt;
    return;
  }
  let mx = 0, my = 0;
  if (held('KeyW', 'ArrowUp')) my -= 1;
  if (held('KeyS', 'ArrowDown')) my += 1;
  if (held('KeyA', 'ArrowLeft')) mx -= 1;
  if (held('KeyD', 'ArrowRight')) mx += 1;
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;

  // Punch: E starts a 0.35s swing (like the video: E Pukul); you plant
  // your feet while swinging.
  if (hit('KeyE') && p.punchT <= 0) p.punchT = 0.35;
  if (p.punchT > 0) {
    p.punchT -= dt;
    mx = 0; my = 0;
  }

  const wantSprint = held('ShiftLeft', 'ShiftRight') && p.stamina > 1 && (mx !== 0 || my !== 0);
  p.sprinting = wantSprint;
  const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
  p.speed = (mx !== 0 || my !== 0) ? speed : 0;
  p.moving = p.speed > 0;

  if (wantSprint) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(100, p.stamina + SPRINT_REGEN * dt);

  const nx = p.x + mx * speed * dt;
  const ny = p.y + my * speed * dt;
  // Slide along walls: try each axis on its own.
  if (!blocked(nx, p.y)) p.x = nx;
  if (!blocked(p.x, ny)) p.y = ny;

  if (my < 0) p.facing = 'up';
  else if (my > 0) p.facing = 'down';
  else if (mx < 0) { p.facing = 'left'; p.dir = -1; }
  else if (mx > 0) { p.facing = 'right'; p.dir = 1; }

  // Smooth heading for the 3D camera and character facing.
  if (p.moving) {
    const target = Math.atan2(my, mx);
    let diff = target - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += diff * Math.min(1, dt * 10);
  }

  if (p.moving) p.walkPhase += dt * (wantSprint ? 13 : 9);
  else p.walkPhase = Math.round(p.walkPhase / Math.PI) * Math.PI;
}

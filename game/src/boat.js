// Tarnaka Isles — the sailboat "Layang".
// Board at any dock (E), sail the open water with momentum and steering,
// disembark (E) when the hull touches a shore. On water the boat is fast;
// on land it cannot move at all, so routes matter.
import { BOAT_SPEED, BOAT_TURN, DOCK_RADIUS } from './config.js';
import { isLand, isSand, DOCKS } from './world.js';
import { held } from './input.js';

export function newBoat(x, y) {
  return { x, y, angle: -Math.PI / 2, speed: 0, sailing: false, wake: 0 };
}

export function nearestDock(x, y, maxDist = DOCK_RADIUS) {
  let best = null, bestD = maxDist;
  for (const d of DOCKS) {
    const dist = Math.hypot(d.x - x, d.y - y);
    if (dist < bestD) { best = d; bestD = dist; }
  }
  return best;
}

/** Can the boat leave the water here — hull touching sand or a dock? */
export function nearShore(b) {
  if (nearestDock(b.x, b.y, 150)) return true;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const px = b.x + Math.cos(a) * 46, py = b.y + Math.sin(a) * 46;
    if (isLand(px, py) || isSand(px, py)) return true;
  }
  return false;
}

export function updateBoat(b, dt) {
  let steer = 0;
  if (held('KeyA', 'ArrowLeft')) steer -= 1;
  if (held('KeyD', 'ArrowRight')) steer += 1;
  let throttle = 0;
  if (held('KeyW', 'ArrowUp')) throttle += 1;
  if (held('KeyS', 'ArrowDown')) throttle -= 0.55;

  const target = BOAT_SPEED * throttle;
  b.speed += (target - b.speed) * Math.min(1, dt * 1.4);
  b.angle += steer * BOAT_TURN * dt * Math.max(0.25, Math.abs(b.speed) / BOAT_SPEED);

  const nx = b.x + Math.cos(b.angle) * b.speed * dt;
  const ny = b.y + Math.sin(b.angle) * b.speed * dt;
  // The hull may not cross dry land: stop dead instead of beaching.
  if (!isLand(nx, ny) && !isSand(nx, ny)) {
    b.x = nx; b.y = ny;
  } else {
    b.speed *= 0.2;
  }
  b.sailing = Math.abs(b.speed) > 20;
  b.wake += dt * Math.abs(b.speed) * 0.02;
}

// Jaksel Nights — cars: three parked cars you can drive (F) and the
// traffic that flows along the avenues and streets. A driven car has
// momentum and steering; it stops dead against buildings, never through them.
import { CAR_SPEED, CAR_TURN, CAR_ACCEL, CAR_RADIUS, WORLD_W, WORLD_H } from './config.js';
import { isWalkable, AVENUES, STREETS } from './world.js';
import { held } from './input.js';

// Parked, drivable cars (blue Avanza-style on the Blok M avenue, white
// near the terminal, red near Kemang). They sit on the road so you can
// drive straight out. Traffic cars are never enterable.
export const PARKED_CARS = [
  { id: 'avanza', x: 1450, y: 1000, angle: -Math.PI / 2, color: 0xf58220, name: 'Sedan Oranye' },
  { id: 'putih', x: 1450, y: 1500, angle: Math.PI / 2, color: 0xe8e8e0, name: 'Mobil Putih' },
  { id: 'merah', x: 3050, y: 2450, angle: 0, color: 0xd94f3d, name: 'Mobil Merah' },
];

export function newCar() {
  return { x: 0, y: 0, angle: 0, speed: 0, driving: false, carId: null };
}

export function nearestParkedCar(x, y, maxDist = CAR_RADIUS) {
  let best = null, bestD = maxDist;
  for (const c of PARKED_CARS) {
    const dist = Math.hypot(c.x - x, c.y - y);
    if (dist < bestD) { best = c; bestD = dist; }
  }
  return best;
}

export function updateCar(car, dt) {
  let steer = 0;
  if (held('KeyA', 'ArrowLeft')) steer -= 1;
  if (held('KeyD', 'ArrowRight')) steer += 1;
  let throttle = 0;
  if (held('KeyW', 'ArrowUp')) throttle += 1;
  if (held('KeyS', 'ArrowDown')) throttle -= 0.6;

  const target = CAR_SPEED * throttle;
  car.speed += (target - car.speed) * Math.min(1, dt * CAR_ACCEL);
  car.angle += steer * CAR_TURN * dt * Math.max(0.3, Math.abs(car.speed) / CAR_SPEED);

  const nx = car.x + Math.cos(car.angle) * car.speed * dt;
  const ny = car.y + Math.sin(car.angle) * car.speed * dt;
  // The car may not cross buildings: stop dead instead of clipping through.
  if (isWalkable(nx, ny)) {
    car.x = nx; car.y = ny;
  } else {
    car.speed *= 0.15;
  }
  car.driving = Math.abs(car.speed) > 20;
}

// --- traffic: cars that loop along one road, ping-pong at the ends ----------
// v11 — busy streets: 3 cars per road (was 1), so the avenues read full,
// not empty. Same-lane pairs keep near-equal speeds and far-apart starts
// so they rarely catch each other. Lanes follow right-hand traffic:
// northbound/eastbound on the +33 lane, southbound/westbound on -33.
// v13 — was ±28: the cars grew to ~63 wide (2.5x Dika) and opposite
// cars overlapped by up to 7 units when passing; at ±33 the widest
// pair clears by ~3 and the outer edge (64.6) stays inside the road
// half-width (65). Motors keep the centreline (Jakarta lane-splitting).
const TRAFFIC_COLORS = [0x2b7fd4, 0xe8e8e0, 0xc0c0c8, 0xd94f3d, 0xe8c33c, 0xf58220, 0x1c1c1c, 0x4a5a3a];
export const TRAFFIC = [];
{
  let i = 0;
  const addTrafficCar = (x, y, angle, speed, vertical, min, max, motor = false) => {
    TRAFFIC.push({
      x, y, angle, speed, vertical, min, max,
      color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
      ...(motor ? { motor: true } : {}),
    });
    i++;
  };
  for (const ax of AVENUES) {
    for (let k = 0; k < 3; k++) {
      const north = k % 2 === 0;
      const start = 350 + ((i * 977 + k * 1400) % 2900);
      addTrafficCar(
        ax + (north ? 33 : -33), start,
        north ? -Math.PI / 2 : Math.PI / 2,
        190 + ((i * 13 + k * 7) % 30), true, 300, WORLD_H - 300,
      );
    }
  }
  for (const sy of STREETS) {
    for (let k = 0; k < 3; k++) {
      const east = k % 2 === 0;
      const start = 350 + ((i * 977 + k * 1400) % 4300);
      addTrafficCar(
        start, sy + (east ? 33 : -33),
        east ? 0 : Math.PI,
        185 + ((i * 13 + k * 7) % 30), false, 300, WORLD_W - 300,
      );
    }
  }
  // Four motorbikes in the traffic flow (red and dark), like the video.
  addTrafficCar(2250, 900, -Math.PI / 2, 300, true, 300, WORLD_H - 300, true);
  addTrafficCar(900, 1750, 0, 320, false, 300, WORLD_W - 300, true);
  addTrafficCar(3050, 1150, -Math.PI / 2, 310, true, 300, WORLD_H - 300, true);
  addTrafficCar(4650, 2350, Math.PI, 330, false, 300, WORLD_W - 300, true);
}

export function updateTraffic(dt) {
  for (const t of TRAFFIC) {
    if (t.vertical) {
      t.y += Math.sin(t.angle) * t.speed * dt;
      if (t.y > t.max) { t.y = t.max; t.angle = -Math.PI / 2; }
      else if (t.y < t.min) { t.y = t.min; t.angle = Math.PI / 2; }
    } else {
      t.x += Math.cos(t.angle) * t.speed * dt;
      if (t.x > t.max) { t.x = t.max; t.angle = Math.PI; }
      else if (t.x < t.min) { t.x = t.min; t.angle = 0; }
    }
  }
}

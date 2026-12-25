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
  { id: 'avanza', x: 1450, y: 1000, angle: -Math.PI / 2, color: 0x2b7fd4, name: 'Avanza Biru' },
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
const TRAFFIC_COLORS = [0x2b7fd4, 0xe8e8e0, 0xc0c0c8, 0xd94f3d, 0xe8c33c, 0x3a3f4a, 0x7a5fd0, 0x2f8f5a];
export const TRAFFIC = [];
{
  let i = 0;
  for (const ax of AVENUES) {
    TRAFFIC.push({
      x: ax + (i % 2 ? -28 : 28), y: 400 + i * 420, angle: i % 2 ? Math.PI / 2 : -Math.PI / 2,
      speed: 190 + (i * 23) % 90, vertical: true, min: 300, max: WORLD_H - 300,
      color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
    });
    i++;
  }
  for (const sy of STREETS) {
    TRAFFIC.push({
      x: 400 + i * 380, y: sy + (i % 2 ? -28 : 28), angle: i % 2 ? Math.PI : 0,
      speed: 180 + (i * 29) % 90, vertical: false, min: 300, max: WORLD_W - 300,
      color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
    });
    i++;
  }
  // Two motorbikes in the traffic flow (red and dark), like the video.
  TRAFFIC.push({
    x: 2250, y: 900, angle: -Math.PI / 2, speed: 300, vertical: true,
    min: 300, max: WORLD_H - 300, color: 0xd94f3d, motor: true,
  });
  TRAFFIC.push({
    x: 900, y: 1750, angle: 0, speed: 320, vertical: false,
    min: 300, max: WORLD_W - 300, color: 0x2b2f38, motor: true,
  });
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

// Pulau Rantau — the red slimes. They wobble around their home turf,
// bump the player for a little damage, and pop into coins when the
// sword finds them. A popped slime grows back after a while so the
// island never runs out of trouble.

import { SLIME } from './config.js';
import { playerHurt } from './player.js';
import { mulberry32, range, clamp } from './util.js';

export function createSlimes(spawns) {
  const rng = mulberry32(4242);
  return spawns.map((s, i) => ({
    x: s.x,
    y: s.y,
    homeX: s.x,
    homeY: s.y,
    hp: SLIME.maxHp,
    maxHp: SLIME.maxHp,
    dir: range(rng, 0, Math.PI * 2),
    wanderTimer: range(rng, 1, 3),
    hopPhase: range(rng, 0, Math.PI * 2),
    hurtFlash: 0,
    dead: false,
    respawnTimer: 0,
    touchCooldown: 0,
    seed: i * 1.7,
  }));
}

export function slimeUpdate(s, dt, world, player) {
  if (s.dead) {
    s.respawnTimer -= dt;
    if (s.respawnTimer <= 0) {
      s.dead = false;
      s.hp = s.maxHp;
      s.x = s.homeX;
      s.y = s.homeY;
    }
    return;
  }
  s.hurtFlash = Math.max(0, s.hurtFlash - dt);
  s.touchCooldown = Math.max(0, s.touchCooldown - dt);
  s.hopPhase += dt * 6;

  // Wander: drift, turn now and then, never stray far from home.
  s.wanderTimer -= dt;
  if (s.wanderTimer <= 0) {
    s.wanderTimer = range(Math.random, 1.5, 3.5);
    s.dir = range(Math.random, 0, Math.PI * 2);
  }
  const away = Math.hypot(s.x - s.homeX, s.y - s.homeY);
  if (away > 150) s.dir = Math.atan2(s.homeY - s.y, s.homeX - s.x);
  const nx = s.x + Math.cos(s.dir) * SLIME.speed * dt;
  const ny = s.y + Math.sin(s.dir) * SLIME.speed * dt;
  if (!world.collides(nx, s.y, SLIME.radius * 0.8)) s.x = nx;
  if (!world.collides(s.x, ny, SLIME.radius * 0.8)) s.y = ny;

  // Bumping the player hurts, once a second at most.
  if (player && !player.dead && s.touchCooldown <= 0) {
    const d = Math.hypot(player.x - s.x, player.y - s.y);
    if (d < SLIME.radius + 15) {
      s.touchCooldown = 1.0;
      const push = 26;
      const a = Math.atan2(player.y - s.y, player.x - s.x);
      const px = player.x + Math.cos(a) * push;
      const py = player.y + Math.sin(a) * push;
      if (!world.collides(px, player.y, 15)) player.x = px;
      if (!world.collides(player.x, py, 15)) player.y = py;
      playerHurt(player, SLIME.touchDamage);
    }
  }
}

// Sword damage. Returns the coins dropped, or 0 when it survives.
export function slimeDamage(s, dmg, fromAngle) {
  if (s.dead) return 0;
  s.hp -= dmg;
  s.hurtFlash = 0.18;
  const kb = 26;
  const nx = s.x + Math.cos(fromAngle) * kb;
  const ny = s.y + Math.sin(fromAngle) * kb;
  s.x = nx;
  s.y = ny;
  if (s.hp > 0) return 0;
  s.dead = true;
  s.respawnTimer = SLIME.respawnSeconds;
  return Math.round(SLIME.coinDropMin + Math.random() * (SLIME.coinDropMax - SLIME.coinDropMin));
}

export function slimeAliveCount(slimes) {
  return slimes.filter((s) => !s.dead).length;
}

export function clampSlime(s) {
  s.x = clamp(s.x, 40, 2360);
  s.y = clamp(s.y, 40, 1592);
}

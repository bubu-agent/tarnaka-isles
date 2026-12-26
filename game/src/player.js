// Pulau Rantau — the player. Movement, sprint and stamina, the sword
// swing, and the five hotbar items. The player knows nothing about
// slimes or quests; the main loop asks it what happened and acts.

import { PLAYER, HOTBAR } from './config.js';
import { clamp } from './util.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    faceX: 1,
    faceY: 0,
    moving: false,
    sprinting: false,
    hp: PLAYER.maxHp,
    maxHp: PLAYER.maxHp,
    stm: PLAYER.maxStm,
    maxStm: PLAYER.maxStm,
    coins: PLAYER.startCoins,
    crystals: 0,
    walkPhase: 0,
    swingTimer: 0, // >0 while the sword is mid-swing
    swingHitDone: true,
    attackCooldown: 0,
    hurtTimer: 0,
    selected: 0,
    counts: { berry: 8, potion: 2, torch: 1, campfire: 1 },
    torchLit: false,
    torchTimer: 0,
    dead: false,
  };
}

export function playerUpdate(p, dt, input, world) {
  if (p.dead) return;
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);

  let ax = 0;
  let ay = 0;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  const len = Math.hypot(ax, ay);
  p.moving = len > 0;
  if (p.moving) {
    ax /= len;
    ay /= len;
    p.faceX = ax;
    p.faceY = ay;
    p.walkPhase += dt * 11;
  }

  const wantSprint = input.sprint && p.moving && p.stm > 1;
  p.sprinting = wantSprint;
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (wantSprint) {
    p.stm = Math.max(0, p.stm - PLAYER.sprintDrain * dt);
  } else {
    p.stm = Math.min(p.maxStm, p.stm + PLAYER.stmRegen * dt);
  }

  // Axis-separated movement so the player slides along walls instead
  // of sticking to them.
  const nx = p.x + ax * speed * dt;
  if (!world.collides(nx, p.y, PLAYER.radius)) p.x = nx;
  const ny = p.y + ay * speed * dt;
  if (!world.collides(p.x, ny, PLAYER.radius)) p.y = ny;

  if (p.torchLit) {
    p.torchTimer -= dt;
    if (p.torchTimer <= 0) p.torchLit = false;
  }

  if (input.attackPressed && p.attackCooldown <= 0) {
    p.swingTimer = 0.24;
    p.swingHitDone = false;
    p.attackCooldown = PLAYER.attackCooldown;
    input.attackPressed = false;
  }
}

export function playerHurt(p, dmg) {
  if (p.hurtTimer > 0 || p.dead) return false;
  p.hp = Math.max(0, p.hp - dmg);
  p.hurtTimer = PLAYER.hurtCooldown;
  if (p.hp <= 0) p.dead = true;
  return true;
}

export function playerHeal(p, amount) {
  if (p.dead) return 0;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  return p.hp - before;
}

// Uses the selected hotbar slot. Returns an action the main loop
// should carry out (for the campfire, which places a prop), or null.
export function playerUseSelected(p) {
  const slot = HOTBAR[p.selected];
  if (!slot || p.dead) return null;
  if (slot.id === 'sword') return null;
  if (slot.id === 'berry') {
    if (p.counts.berry <= 0 || p.hp >= p.maxHp) return null;
    p.counts.berry--;
    const healed = playerHeal(p, 20);
    return { kind: 'heal', amount: healed };
  }
  if (slot.id === 'potion') {
    if (p.counts.potion <= 0 || p.hp >= p.maxHp) return null;
    p.counts.potion--;
    const healed = playerHeal(p, 50);
    return { kind: 'heal', amount: healed };
  }
  if (slot.id === 'torch') {
    if (p.counts.torch <= 0 && !p.torchLit) return null;
    if (p.torchLit) {
      p.torchLit = false;
      return { kind: 'torch', on: false };
    }
    p.counts.torch--;
    p.torchLit = true;
    p.torchTimer = 60;
    return { kind: 'torch', on: true };
  }
  if (slot.id === 'campfire') {
    if (p.counts.campfire <= 0) return null;
    p.counts.campfire--;
    return { kind: 'campfire', x: p.x, y: p.y + 26 };
  }
  return null;
}

export function playerSelectSlot(p, index) {
  p.selected = clamp(index, 0, HOTBAR.length - 1);
}

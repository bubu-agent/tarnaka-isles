// Pulau Rantau — the game loop. Builds the world, wires input to the
// player, resolves sword hits and crystal pickups, keeps the quest
// honest, and paints the world plus the HUD every frame.
//
// URL query "?shot=cover|map|combat|quest" stages the opening frame
// for screenshots: the game itself always starts at the village.

import {
  VIEW_W, VIEW_H, TILE, WORLD_W, WORLD_H, TIME, PLAYER, SLIME,
} from './config.js';
import { buildWorld } from './world.js';
import {
  createPlayer, playerUpdate, playerHurt, playerHeal,
  playerUseSelected, playerSelectSlot,
} from './player.js';
import { createNpcs, nearestNpc } from './npc.js';
import { createSlimes, slimeUpdate, slimeDamage, slimeAliveCount } from './enemy.js';
import { createQuest, questUpdate, questDoneCount } from './quest.js';
import { drawWorld } from './render.js';
import { drawHud } from './hud.js';
import { createInput, attachInput, clearEdgeFlags } from './input.js';
import { createAudio } from './audio.js';
import { clamp, lerp, angleTo, angleDiff, tileCenter } from './util.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const world = buildWorld();
const player = createPlayer(world.spawn);
const npcs = createNpcs();
const slimes = createSlimes(world.slimeSpawns);
const quest = createQuest();
const input = createInput();
const audio = createAudio();

const g = {
  world,
  player,
  npcs,
  slimes,
  quest,
  input,
  audio,
  timeMinutes: TIME.startMinutes,
  day: 1,
  cam: { x: 0, y: 0 },
  zoom: 1,
  dialogue: null,
  toasts: [],
  showMap: false,
  prompt: null,
  placedFires: [],
  flags: { talkedBudi: false },
  errors: [],
  frames: 0,
  sceneReady: false,
  deadTimer: 0,
  elapsed: 0,
  shot: '',
  version: 'pulau-rantau-2d-1',
};

window.addEventListener('error', (e) => {
  g.errors.push(String((e && e.message) || 'unknown error'));
});
window.addEventListener('unhandledrejection', (e) => {
  g.errors.push(`rejection: ${String((e && e.reason) || 'unknown')}`);
});

attachInput(input, canvas, () => audio.start());

function toast(text) {
  g.toasts.push({ text, life: 3.2 });
  if (g.toasts.length > 4) g.toasts.shift();
}

// ---- screenshot staging -------------------------------------------------
function applyShot(name) {
  g.shot = name;
  if (name === 'cover') {
    g.flags.talkedBudi = true; // quest reads (1/3) on the cover frame
    player.faceX = 1;
    player.faceY = 0.2;
  } else if (name === 'map') {
    g.showMap = true;
  } else if (name === 'combat') {
    const spot = tileCenter(24, 19, TILE);
    player.x = spot.x;
    player.y = spot.y;
    player.faceX = 1;
    player.faceY = 0;
    // Two slimes in sword range, one already half-beaten.
    slimes[0].x = spot.x + 52;
    slimes[0].y = spot.y - 6;
    slimes[0].hp = 15;
    slimes[1].x = spot.x + 74;
    slimes[1].y = spot.y + 34;
    player.swingTimer = 0.2;
    player.swingHitDone = false;
    player.attackCooldown = 0.4;
  } else if (name === 'quest') {
    g.flags.talkedBudi = true;
    player.crystals = 3;
    // The three outlying crystals are already in the pocket.
    for (const idx of [1, 2, 3]) g.world.crystals[idx].taken = true;
    const spot = tileCenter(38, 17.5, TILE);
    player.x = spot.x;
    player.y = spot.y;
    player.faceX = 0;
    player.faceY = -1;
  }
}

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
if (shotParam) applyShot(shotParam);

// ---- combat --------------------------------------------------------------
function resolveSwordHit() {
  const range = PLAYER.attackRange + SLIME.radius;
  const facing = Math.atan2(player.faceY, player.faceX);
  for (const s of slimes) {
    if (s.dead) continue;
    const d = Math.hypot(s.x - player.x, s.y - player.y);
    if (d > range) continue;
    const a = angleTo(player.x, player.y, s.x, s.y);
    if (Math.abs(angleDiff(facing, a)) > PLAYER.attackArc / 2 + 0.35) continue;
    const coins = slimeDamage(s, PLAYER.attackDamage, a);
    if (coins > 0) {
      player.coins += coins;
      toast(`Slime kalah! +${coins} koin`);
      audio.playCoin();
    }
  }
}

function update(dt) {
  g.elapsed += dt;

  // Clock.
  g.timeMinutes += TIME.minutesPerSecond * dt;
  if (g.timeMinutes >= 24 * 60) {
    g.timeMinutes -= 24 * 60;
    g.day += 1;
    toast(`Day ${g.day} — matahari terbit di Pulau Rantau`);
  }

  // Map overlay freezes the world.
  if (input.mapPressed) {
    g.showMap = !g.showMap;
    g.dialogue = null;
  }

  // Dialogue: E (or a click) advances, movement is frozen.
  const frozen = g.dialogue !== null || g.showMap;
  if (g.dialogue && (input.interactPressed || input.clickPressed)) {
    const d = g.dialogue;
    d.index += 1;
    if (d.index >= d.npc.lines.length) {
      g.dialogue = null;
    } else {
      d.text = d.npc.lines[d.index];
    }
    input.interactPressed = false;
    input.clickPressed = false;
  }

  // Mouse click aims the sword at the click point.
  if (input.clickPressed && !g.dialogue && !g.showMap) {
    const wx = g.cam.x + input.clickX / g.zoom;
    const wy = g.cam.y + input.clickY / g.zoom;
    const dx = wx - player.x;
    const dy = wy - player.y;
    const len = Math.hypot(dx, dy);
    if (len > 8) {
      player.faceX = dx / len;
      player.faceY = dy / len;
    }
  }

  // Hotbar selection and use.
  if (input.slotPressed >= 0) playerSelectSlot(player, input.slotPressed);
  if (input.usePressed) {
    const action = playerUseSelected(player);
    if (action) {
      if (action.kind === 'heal') toast(`+${action.amount} HP`);
      if (action.kind === 'torch') toast(action.on ? 'Obor menyala!' : 'Obor padam.');
      if (action.kind === 'campfire') {
        g.placedFires.push({ x: action.x, y: action.y });
        toast('Api unggun dipasang — berdiri dekat untuk pulih.');
      }
    }
  }

  // Movement + sword.
  const moveInput = frozen
    ? { up: false, down: false, left: false, right: false, sprint: false, attackPressed: false }
    : input;
  const wasSwinging = player.swingTimer > 0;
  playerUpdate(player, dt, moveInput, world);
  if (player.swingTimer > 0 && !wasSwinging) audio.playSwing();
  if (player.swingTimer > 0 && !player.swingHitDone && player.swingTimer <= 0.18) {
    player.swingHitDone = true;
    resolveSwordHit();
  }

  // Slimes.
  for (const s of slimes) slimeUpdate(s, dt, world, player);

  // Crystal pickup by walking over.
  for (const c of world.crystals) {
    if (c.taken) continue;
    if (Math.hypot(c.x - player.x, c.y - player.y) < 36) {
      c.taken = true;
      player.crystals += 1;
      player.coins += 5;
      toast(`Kristal ditemukan! (${player.crystals}/5) +5 koin`);
      audio.playPickup();
    }
  }

  // Campfire warmth heals.
  const fires = [world.campfire, ...g.placedFires];
  for (const f of fires) {
    if (Math.hypot(f.x - player.x, f.y - player.y) < 95) {
      playerHeal(player, 2 * dt);
      break;
    }
  }

  // Interaction prompt + talk.
  let prompt = null;
  if (!frozen) {
    const npc = nearestNpc(npcs, player.x, player.y, 90);
    if (npc) {
      prompt = `Tekan E — Bicara dengan ${npc.name}`;
      if (input.interactPressed) {
        g.dialogue = { npc, index: 0, name: npc.name, text: npc.lines[0] };
        if (npc.name === 'Elder Budi') g.flags.talkedBudi = true;
        audio.playTalk();
      }
    } else {
      const crystal = world.crystals.find(
        (c) => !c.taken && Math.hypot(c.x - player.x, c.y - player.y) < 44,
      );
      if (crystal) prompt = 'Tekan E — Ambil kristal';
    }
  }
  g.prompt = prompt;

  // Quest.
  const fresh = questUpdate(quest, g);
  for (const label of fresh) {
    if (label === 'Quest complete!') {
      if (!quest.bonusGiven) {
        quest.bonusGiven = true;
        player.coins += 50;
        toast('Quest selesai! +50 koin');
      }
    } else {
      toast(`✓ ${label}`);
    }
  }

  // Fainted: wake up back at the village.
  if (player.dead) {
    g.deadTimer += dt;
    if (g.deadTimer > 2.5) {
      player.dead = false;
      player.hp = player.maxHp;
      player.x = world.spawn.x;
      player.y = world.spawn.y;
      g.deadTimer = 0;
      toast('Kamu bangun lagi di desa.');
    }
  } else {
    g.deadTimer = 0;
  }

  // Camera follows the player.
  const vw = VIEW_W / g.zoom;
  const vh = VIEW_H / g.zoom;
  const tx = clamp(player.x - vw / 2, 0, WORLD_W - vw);
  const ty = clamp(player.y - vh / 2, 0, WORLD_H - vh);
  const k = Math.min(1, dt * 6);
  g.cam.x = lerp(g.cam.x, tx, k);
  g.cam.y = lerp(g.cam.y, ty, k);

  // Toasts decay.
  for (const t of g.toasts) t.life -= dt;
  g.toasts = g.toasts.filter((t) => t.life > 0);

  audio.update(dt);
  clearEdgeFlags(input);
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2fa3d8';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawWorld(ctx, g);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawHud(ctx, g);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render();
  g.frames += 1;
  if (g.frames === 2) {
    g.sceneReady = true;
    // Center the camera on the player at once for the first frame.
    const vw = VIEW_W / g.zoom;
    const vh = VIEW_H / g.zoom;
    g.cam.x = clamp(player.x - vw / 2, 0, WORLD_W - vw);
    g.cam.y = clamp(player.y - vh / 2, 0, WORLD_H - vh);
  }
  requestAnimationFrame(frame);
}

// Live state for the screenshot / playtest harness.
window.__game = {
  get sceneReady() { return g.sceneReady; },
  get version() { return g.version; },
  get shot() { return g.shot; },
  get errors() { return g.errors; },
  get frames() { return g.frames; },
  get player() {
    return {
      x: Math.round(player.x),
      y: Math.round(player.y),
      hp: Math.round(player.hp),
      stm: Math.round(player.stm),
      coins: player.coins,
      crystals: player.crystals,
      dead: player.dead,
    };
  },
  get quest() {
    return {
      done: questDoneCount(quest),
      total: quest.objectives.length,
      completed: quest.completed,
    };
  },
  get slimesAlive() { return slimeAliveCount(slimes); },
  get dialogue() { return g.dialogue ? g.dialogue.name : null; },
  get time() { return g.timeMinutes; },
};

requestAnimationFrame(frame);

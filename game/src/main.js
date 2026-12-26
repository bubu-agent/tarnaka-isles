// Jaksel Nights — bootstrap and game loop.
// Builds the state, owns the frame loop, and wires input to the systems:
// walk, drive, punch, photo missions, day/night, particles, sound. The
// world, the HUD and the audio each live in their own file; this one only
// connects them. The 3D world renders to #game (WebGL); the HUD draws on
// #hud (2D, on top).
import { VIEW_W, VIEW_H, DAY_LENGTH, WORLD_W, WORLD_H } from './config.js';
import { LANDMARKS, TREES, isWalkable, AVENUES, STREETS } from './world.js';
import { newPlayer, updatePlayer, registerSolids } from './player.js';
import { newCar, updateCar, nearestParkedCar, updateTraffic } from './car.js';
import { newQuestState, currentTarget, currentTargetDoor, tryPhoto } from './quest.js';
import { newParticles, spawn, updateParticles } from './particles.js';
import { newCamera, renderWorld, daylightOf, initRenderer, snapCamera } from './render.js';
import { drawHUD, drawMapOverlay, drawTitle, drawWin } from './hud.js';
import { installInput, hit, endFrame } from './input.js';
import { startAudio, setMuted, playPickup, playDoor, playPunch, playShutter, playBeacon, maybeHorn } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
initRenderer(canvas);
const hudCanvas = document.getElementById('hud');
hudCanvas.width = VIEW_W;
hudCanvas.height = VIEW_H;
const hud = hudCanvas.getContext('2d');
installInput(canvas);

const PEDESTRIANS = [
  { x: 900, y: 1150, shirt: 0x4d8fd1, pants: 0x3a3f4a },
  { x: 1500, y: 1150, shirt: 0x7a5fd0, pants: 0x2b2f38 },
  { x: 1900, y: 1750, shirt: 0xd14d8f, pants: 0x3a3f4a },
  { x: 2300, y: 1150, shirt: 0x3fae8a, pants: 0x2b2f38 },
  { x: 2700, y: 2350, shirt: 0xe2603f, pants: 0x3a3f4a },
  { x: 3300, y: 1750, shirt: 0xe8b13c, pants: 0x2b2f38 },
  // Anak skena: kaus putih bertuliskan BLOK M + kaus hitam.
  { x: 900, y: 1750, shirt: 0xf5f5f5, pants: 0x2b2f38, shirtText: 'BLOK M' },
  { x: 2100, y: 1150, shirt: 0x1a1a1a, pants: 0x3a3f4a },
  // v11 — crowd: 20 extra walkers so the streets read busy, not empty.
  // v13 — they are the same Mixamo Remy model as Dika now (baked walk
  // pose, no mixer — see render.js pedGroups), not the mc.glb courier.
  // (the 2-jalan shot) and around the mall + terminal so the camera
  // sees people at once.
  { x: 2220, y: 1800, shirt: 0x2b7fd4, pants: 0x3a3f4a, crowd: true },
  { x: 2280, y: 1900, shirt: 0xd14d8f, pants: 0x2b2f38, crowd: true },
  { x: 2180, y: 1750, shirt: 0x5a8a3a, pants: 0x3a3f4a, crowd: true },
  { x: 2320, y: 1750, shirt: 0xe8b13c, pants: 0x2b2f38, crowd: true },
  { x: 2250, y: 1650, shirt: 0xf5f5f5, pants: 0x2b2f38, crowd: true },
  { x: 2250, y: 2100, shirt: 0x8a5a33, pants: 0x3a3f4a, crowd: true },
  { x: 2180, y: 2050, shirt: 0x3fae8a, pants: 0x2b2f38, crowd: true },
  { x: 2320, y: 2150, shirt: 0x9a3a3a, pants: 0x3a3f4a, crowd: true },
  { x: 1050, y: 1150, shirt: 0x3a6a9a, pants: 0x2b2f38, crowd: true },
  { x: 1500, y: 1150, shirt: 0xd4a03c, pants: 0x3a3f4a, crowd: true },
  { x: 1850, y: 1150, shirt: 0x6a4a8a, pants: 0x2b2f38, crowd: true },
  { x: 1850, y: 1750, shirt: 0x4a8a6a, pants: 0x3a3f4a, crowd: true },
  { x: 1050, y: 1750, shirt: 0xa03a5a, pants: 0x2b2f38, crowd: true },
  { x: 650, y: 1150, shirt: 0x2a5a3a, pants: 0x3a3f4a, crowd: true },
  { x: 650, y: 2350, shirt: 0xe88a2a, pants: 0x2b2f38, crowd: true },
  { x: 1450, y: 2350, shirt: 0x4d8fd1, pants: 0x3a3f4a, crowd: true },
  { x: 3050, y: 1150, shirt: 0x7a5fd0, pants: 0x2b2f38, crowd: true },
  { x: 3850, y: 1750, shirt: 0xc0c0c8, pants: 0x3a3f4a, crowd: true },
  { x: 4650, y: 2350, shirt: 0xe2603f, pants: 0x2b2f38, crowd: true },
  { x: 3050, y: 2950, shirt: 0x3fae8a, pants: 0x3a3f4a, crowd: true },
];

function newPedestrians() {
  return PEDESTRIANS.map((p, i) => ({
    ...p,
    heading: (i * 1.1) % (Math.PI * 2),
    walkPhase: i * 1.3,
    moving: true,
    flinch: 0,
    tx: p.x, ty: p.y,
    vx: 0, vy: 0,
  }));
}

function newState() {
  return {
    phase: 'title',           // title | playing | won
    player: newPlayer(1250, 1080),
    car: newCar(),
    quests: newQuestState(),
    particles: newParticles(),
    pedestrians: newPedestrians(),
    cam: newCamera(),
    camOverride: null,      // title screen: fixed cinematic camera {pos, look}
    dayT: 0.12,               // 0 = sunrise, 0.25 = noon, 0.5 = sunset
    time: 0,
    toast: '',
    toastT: 0,
    prompt: null,
    mapOpen: false,
    muted: false,
    questTarget: null,
    shot: '',
    flashT: 0,
    police: null,         // {x, y, heading, mode: chase|arrest|leave, ...}
  };
}

const state = newState();
// Trees are solid: Dika walks around them.
registerSolids(TREES.map((t) => ({ x: t.x, y: t.y, r: 10 })));

// Screenshot staging: ?shot=cover|map|car|quest starts straight in the game.
const shotName = applyShot(state, location.search);
if (shotName) {
  // Snap the 3D camera to the staged player on the first rendered frame.
  snapCamera(state);
}

function showToast(msg) {
  state.toast = msg;
  state.toastT = 4;
}

/** Find a walkable spot next to the car so Dika can step out. */
function findExitSpot(bx, by) {
  for (let r = 50; r <= 140; r += 14) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = bx + Math.cos(a) * r, y = by + Math.sin(a) * r;
      if (isWalkable(x, y)) return { x, y };
    }
  }
  return null;
}

function tryCar() {
  const { player, car } = state;
  if (player.inCar) {
    const spot = findExitSpot(car.x, car.y);
    if (!spot) { showToast('Tidak ada tempat turun di sini.'); return; }
    player.inCar = false;
    player.x = spot.x; player.y = spot.y;
    player.heading = car.angle;
    car.carId = null;
    playDoor();
    showToast('Turun dari mobil.');
    return;
  }
  const parked = nearestParkedCar(player.x, player.y);
  if (!parked) return;
  player.inCar = true;
  car.x = parked.x; car.y = parked.y;
  car.angle = parked.angle;
  car.speed = 0;
  car.carId = parked.id;
  player.x = car.x; player.y = car.y;
  playDoor();
  showToast(`Naik ${parked.name}. WASD untuk nyetir, F untuk turun!`);
}

function computePrompt() {
  const { player, car, quests } = state;
  if (player.inCar) {
    state.prompt = 'F — Turun dari Mobil';
    return;
  }
  if (nearestParkedCar(player.x, player.y)) {
    state.prompt = 'F — Naik Mobil';
    return;
  }
  const door = currentTargetDoor(quests);
  if (door) {
    const d = Math.hypot(door.x - player.x, door.y - player.y);
    if (d < 320) {
      const t = currentTarget(quests);
      state.prompt = `📷 Dekati ${t ? t.name : ''} untuk foto`;
      return;
    }
  }
  state.prompt = null;
}

function updatePedestrians(dt) {
  for (const p of state.pedestrians) {
    if (p.flinch > 0) {
      p.flinch -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.moving = true;
      p.walkPhase += dt * 12;
      continue;
    }
    const d = Math.hypot(p.tx - p.x, p.ty - p.y);
    if (d < 24) {
      // Pick a new stroll target on a random road.
      if (Math.random() < 0.5) {
        p.tx = AVENUES[Math.floor(Math.random() * AVENUES.length)] + (Math.random() - 0.5) * 60;
        p.ty = 200 + Math.random() * 3400;
      } else {
        p.tx = 200 + Math.random() * 4800;
        p.ty = STREETS[Math.floor(Math.random() * STREETS.length)] + (Math.random() - 0.5) * 60;
      }
    }
    const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
    let diff = ang - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += diff * Math.min(1, dt * 4);
    const sp = 55;
    const nx = p.x + Math.cos(p.heading) * sp * dt;
    const ny = p.y + Math.sin(p.heading) * sp * dt;
    if (isWalkable(nx, ny)) { p.x = nx; p.y = ny; p.moving = true; }
    else { p.tx = p.x; p.ty = p.y; p.moving = false; }
    if (p.moving) p.walkPhase += dt * 7;
  }
}

function tryPunch() {
  // E starts the swing in updatePlayer; the hit lands here, same frame.
  // No punching from inside the car, and none while arrested.
  if (state.player.inCar) return;
  if (state.player.arrested > 0) return;
  if (!hit('KeyE')) return;
  playPunch();
  const { player, pedestrians } = state;
  const fx = player.x + Math.cos(player.heading) * 55;
  const fy = player.y + Math.sin(player.heading) * 55;
  let hitSomeone = false;
  for (const p of pedestrians) {
    if (Math.hypot(p.x - fx, p.y - fy) < 70) {
      const a = Math.atan2(p.y - player.y, p.x - player.x);
      p.vx = Math.cos(a) * 320;
      p.vy = Math.sin(a) * 320;
      p.flinch = 0.6;
      hitSomeone = true;
      spawn(state.particles, 'dust', p.x, p.y, 4);
    }
  }
  if (hitSomeone) {
    showToast('Buk! Pejalan kaki itu kaget.');
    spawnPolice();
  }
}

// --- police ------------------------------------------------------------------
// Punch an NPC and a dark-blue uniformed officer comes for you: he runs
// faster than walking but slower than sprinting. If he catches you, you
// stand hands-up while he stands behind you ("Diam! Tangan ke belakang!"),
// then he lets you go. Run far enough and he loses your trail. No wanted
// stars, no health bar — like the video.
function spawnPolice() {
  if (state.police) return;
  const { player } = state;
  const ax = AVENUES[Math.floor(Math.random() * AVENUES.length)];
  const sy = STREETS[Math.floor(Math.random() * STREETS.length)];
  let px, py;
  if (Math.random() < 0.5) {
    px = ax;
    py = Math.max(100, Math.min(WORLD_H - 100, player.y + (Math.random() < 0.5 ? -350 : 350)));
  } else {
    px = Math.max(100, Math.min(WORLD_W - 100, player.x + (Math.random() < 0.5 ? -350 : 350)));
    py = sy;
  }
  state.police = {
    x: px, y: py, heading: 0, mode: 'chase', timer: 0,
    walkPhase: 0, moving: true, escapeT: 0,
  };
  showToast('Polisi datang! Lari (Shift) atau diam.');
}

function updatePolice(dt) {
  const pol = state.police;
  if (!pol) return;
  const { player } = state;
  if (pol.mode === 'chase') {
    const d = Math.hypot(player.x - pol.x, player.y - pol.y);
    if (d < 55 && !player.inCar) {
      pol.mode = 'arrest';
      pol.timer = 4;
      player.arrested = 4;
      pol.x = player.x - Math.cos(player.heading) * 36;
      pol.y = player.y - Math.sin(player.heading) * 36;
      pol.heading = player.heading;
      pol.moving = false;
      showToast('Diam! Tangan ke belakang!');
      return;
    }
    if (d > 700) {
      pol.escapeT += dt;
      if (pol.escapeT > 3) { state.police = null; showToast('Polisi kehilangan jejakmu.'); return; }
    } else pol.escapeT = 0;
    const ang = Math.atan2(player.y - pol.y, player.x - pol.x);
    let diff = ang - pol.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pol.heading += diff * Math.min(1, dt * 6);
    const nx = pol.x + Math.cos(pol.heading) * 290 * dt;
    const ny = pol.y + Math.sin(pol.heading) * 290 * dt;
    if (isWalkable(nx, ny)) { pol.x = nx; pol.y = ny; pol.moving = true; }
    else pol.moving = false;
    pol.walkPhase += dt * 11;
  } else if (pol.mode === 'arrest') {
    pol.timer -= dt;
    pol.x = player.x - Math.cos(player.heading) * 36;
    pol.y = player.y - Math.sin(player.heading) * 36;
    pol.heading = player.heading;
    if (pol.timer <= 0) {
      pol.mode = 'leave';
      pol.timer = 3;
      showToast('Polisi melepaskanmu. Jangan pukul orang lagi!');
    }
  } else if (pol.mode === 'leave') {
    pol.timer -= dt;
    pol.heading = Math.atan2(pol.y - player.y, pol.x - player.x);
    pol.x += Math.cos(pol.heading) * 120 * dt;
    pol.y += Math.sin(pol.heading) * 120 * dt;
    pol.moving = true;
    pol.walkPhase += dt * 8;
    if (pol.timer <= 0) state.police = null;
  }
}

let spawnAcc = 0;
function spawnAmbient(dt) {
  spawnAcc += dt;
  if (spawnAcc < 0.25) return;
  spawnAcc = 0;
  const { player, car, quests, particles } = state;
  const door = currentTargetDoor(quests);
  if (door) spawn(particles, 'sparkle', door.x + (Math.random() - 0.5) * 90, door.y + (Math.random() - 0.5) * 60, 2);
  if (player.inCar && car.driving && Math.random() < 0.5) {
    const bx = car.x - Math.cos(car.angle) * 40;
    const by = car.y - Math.sin(car.angle) * 40;
    spawn(particles, 'smoke', bx, by, 1);
  }
  const night = 1 - daylightOf(state.dayT);
  if (night > 0.5 && Math.random() < 0.5) {
    const fx = player.x + (Math.random() - 0.5) * 700;
    const fy = player.y + (Math.random() - 0.5) * 500;
    if (isWalkable(fx, fy)) spawn(particles, 'firefly', fx, fy, 1);
  }
  if (Math.random() < 0.25) {
    const px = player.x + (Math.random() - 0.5) * 600;
    const py = player.y + (Math.random() - 0.5) * 400;
    if (isWalkable(px, py)) spawn(particles, 'petal', px, py, 1);
  }
}

let last = performance.now();
let lastRaw = last;
function frame(now) {
  // Clamp dt to [0, 0.05]: rAF timestamps can run behind performance.now()
  // under software rendering, and a negative dt would rewind the clock and
  // make the car's speed lerp explode away from its target.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  // Unclamped real delta: the photo flash must fade in real time, or under
  // slow software rendering it would white-out screenshots for seconds.
  const rawDt = Math.max(0, Math.min(1, (now - lastRaw) / 1000));
  lastRaw = now;
  state.time += dt;

  // First gesture starts the procedural audio (browser autoplay policy).
  if (hit('Enter', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Mouse0')) startAudio();
  if (hit('KeyP')) { state.muted = !state.muted; setMuted(state.muted); }
  if (hit('KeyL')) {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch { /* fullscreen unavailable (headless) — ignore */ }
  }

  if (state.phase === 'title') {
    // Slow cinematic drift over Blok M Square behind the title.
    const cx = 1050 + Math.sin(state.time * 0.05) * 200;
    const cz = 850 + Math.cos(state.time * 0.04) * 160;
    state.camOverride = {
      pos: [cx + 300, 300, cz + 480],
      look: [1050, 60, 850],
    };
    if (hit('Enter', 'Space', 'Mouse0')) {
      state.phase = 'playing';
      state.camOverride = null;
      startAudio();
      showToast('Selamat datang di Jakarta Selatan! Ikuti garis kuning ke Blok M Square.');
    }
  } else if (state.phase === 'won') {
    if (hit('Enter', 'Space', 'Mouse0')) {
      Object.assign(state, newState());
      state.phase = 'playing';
      showToast('Jalan-jalan lagi! Foto 5 landmark dan lengkapi album.');
    }
  } else {
    state.dayT = (state.dayT + dt / DAY_LENGTH) % 1;
    if (hit('KeyM')) state.mapOpen = !state.mapOpen;
    if (!state.mapOpen) {
      if (state.player.inCar) {
        updateCar(state.car, dt);
        state.player.x = state.car.x;
        state.player.y = state.car.y;
        state.player.heading = state.car.angle;
      } else {
        updatePlayer(state.player, dt);
      }
      if (hit('KeyF')) tryCar();
      tryPunch();
      // Photo missions fire automatically when close to the target door.
      const msg = tryPhoto(state.quests, state.player.x, state.player.y);
      if (msg) {
        state.flashT = 0.35;
        playShutter();
        if (state.quests.won) { playBeacon(); state.phase = 'won'; }
        showToast(msg);
      }
    }
    updatePedestrians(dt);
    updatePolice(dt);
    updateTraffic(dt);
    state.questTarget = currentTarget(state.quests);
    computePrompt();
    spawnAmbient(dt);
    maybeHorn(dt, state.player.inCar);
  }

  updateParticles(state.particles, dt);
  if (state.toastT > 0) state.toastT -= dt;
  if (state.flashT > 0) state.flashT -= rawDt;

  renderWorld(state, state.time, dt);
  if (state.phase === 'playing') {
    drawHUD(hud, state);
    if (state.mapOpen) drawMapOverlay(hud, state);
  } else if (state.phase === 'title') {
    drawTitle(hud, state);
  } else if (state.phase === 'won') {
    drawWin(hud, state);
  }

  endFrame();
  requestAnimationFrame(frame);
}

// Test hook: the play-test drives the game through this, never the DOM.
window.__game = state;
window.__jaksel = {
  state,
  start: () => { state.phase = 'playing'; },
  questIndex: () => state.quests.index,
  questDone: () => state.quests.done,
  rupiah: () => state.quests.rupiah,
  teleport: (x, y) => { state.player.x = x; state.player.y = y; state.player.inCar = false; },
  enterCar: (id) => {
    const pc = state.car;
    const parked = { x: 1450, y: 1000, angle: -Math.PI / 2 };
    pc.x = parked.x; pc.y = parked.y; pc.angle = parked.angle; pc.speed = 0; pc.carId = id || 'avanza';
    state.player.inCar = true;
    state.player.x = pc.x; state.player.y = pc.y;
  },
  punch: () => { state.player.punchT = 0.35; },
  spawnPolice: () => spawnPolice(),
  arrestNow: () => {
    if (!state.police) spawnPolice();
    const pol = state.police;
    pol.x = state.player.x - Math.cos(state.player.heading) * 40;
    pol.y = state.player.y - Math.sin(state.player.heading) * 40;
    pol.mode = 'chase';
  },
};
window.__tarnaka = window.__jaksel;

requestAnimationFrame(frame);

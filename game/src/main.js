// Tarnaka Isles — bootstrap and game loop (3D version).
// Builds the state, owns the frame loop, and wires input to the systems:
// walk, sail, quests, day/night, particles, sound. The world, the HUD and
// the audio each live in their own file; this one only connects them.
// The 3D world renders to #game (WebGL); the HUD draws on #hud (2D, on top).
import { VIEW_W, VIEW_H, DAY_LENGTH } from './config.js';
import { LANDMARKS, DOCKS, TREES, isWalkable, isLand } from './world.js';
import { newPlayer, updatePlayer, registerSolids } from './player.js';
import { newBoat, updateBoat, nearestDock, nearShore } from './boat.js';
import { newQuestState, currentTarget, interact } from './quest.js';
import { newParticles, spawn, updateParticles } from './particles.js';
import { newCamera, renderWorld, daylightOf, initRenderer, snapCamera } from './render.js';
import { drawHUD, drawMapOverlay, drawTitle, drawWin } from './hud.js';
import { installInput, hit, endFrame } from './input.js';
import { startAudio, setMuted, playPickup, playDeliver, playBoard, playSplash, playBeacon, maybeGull } from './audio.js';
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

const VILLAGERS = [
  { x: 1080, y: 2430, phase: 0, facing: 'down', shirt: '#4d8fd1', cap: '#e8b13c' },
  { x: 1240, y: 2290, phase: 1.4, facing: 'left', shirt: '#7a5fd0', cap: '#3e8f3a' },
  { x: 990, y: 2280, phase: 2.6, facing: 'right', shirt: '#d14d8f', cap: '#e2603f' },
  { x: 1560, y: 1000, phase: 0.8, facing: 'down', shirt: '#3fae8a', cap: '#2f6fb8' },
];

function newState() {
  const boat = newBoat(1930, 2650); // in the strait off Dermaga Tarnaka
  boat.angle = -0.6;                // bow pointing north-east, out to sea
  return {
    phase: 'title',           // title | playing | won
    player: newPlayer(1150, 2450),
    boat,
    quests: newQuestState(),
    particles: newParticles(),
    villagers: VILLAGERS,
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
  };
}

const state = newState();
// Trees and landmark bases are solid: the courier walks around them.
registerSolids([
  ...TREES.map((t) => ({ x: t.x, y: t.y, r: 10 })),
  ...LANDMARKS.map((l) => ({ x: l.x, y: l.y, r: l.kind === 'village' ? 30 : 42 })),
]);

// Screenshot staging: ?shot=cover|map|boat|quest starts straight in the game.
const shotName = applyShot(state, location.search);
if (shotName) {
  // Snap the 3D camera to the staged player on the first rendered frame.
  snapCamera(state);
}

function showToast(msg) {
  state.toast = msg;
  state.toastT = 4;
}

/** Find a walkable spot near the boat so Raka can step ashore. */
function findLanding(bx, by) {
  for (let r = 46; r <= 130; r += 14) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
      const x = bx + Math.cos(a) * r, y = by + Math.sin(a) * r;
      if (isWalkable(x, y)) return { x, y };
    }
  }
  return null;
}

function tryInteract() {
  const { player, boat, quests } = state;
  if (player.onBoat) {
    if (nearShore(boat)) {
      const spot = findLanding(boat.x, boat.y);
      if (spot) {
        player.onBoat = false;
        player.x = spot.x; player.y = spot.y;
        playSplash();
        showToast('Turun ke pantai.');
      }
    }
    return;
  }
  const dock = nearestDock(player.x, player.y);
  if (dock) {
    if (Math.hypot(boat.x - player.x, boat.y - player.y) > 260) {
      showToast('Perahu Layang tidak di sini — ia menunggu di dermaga terakhir.');
      return;
    }
    player.onBoat = true;
    player.x = boat.x; player.y = boat.y;
    playBoard();
    showToast(`Naik perahu Layang di ${dock.name}. WASD untuk berlayar!`);
    return;
  }
  const msg = interact(quests, player.x, player.y);
  if (msg) {
    if (quests.won) { playBeacon(); state.phase = 'won'; }
    else if (quests.phase === 'deliver') playPickup();
    else playDeliver();
    showToast(msg);
  }
}

function computePrompt() {
  const { player, boat, quests } = state;
  if (player.onBoat) {
    state.prompt = nearShore(boat) ? 'E — Turun ke Pantai' : null;
    return;
  }
  if (nearestDock(player.x, player.y)) {
    state.prompt = 'E — Naik Perahu Layang';
    return;
  }
  const target = currentTarget(quests);
  if (target && Math.hypot(target.x - player.x, target.y - player.y) < 150) {
    if (quests.index >= 5) {
      state.prompt = 'E — Nyalakan Beacon Terakhir!';
    } else if (quests.phase === 'pickup') {
      const names = ['Kristal Cahaya', 'Surat Angin', 'Benih Karang', 'Lensa Prisma', 'Peta Bintang'];
      state.prompt = `E — Ambil ${names[quests.index]}`;
    } else {
      state.prompt = 'E — Serahkan Kiriman';
    }
    return;
  }
  state.prompt = null;
}

let spawnAcc = 0;
function spawnAmbient(dt) {
  spawnAcc += dt;
  if (spawnAcc < 0.25) return;
  spawnAcc = 0;
  const { player, boat, quests, particles } = state;
  const target = currentTarget(quests);
  if (target) spawn(particles, 'sparkle', target.x + (Math.random() - 0.5) * 90, target.y - 40 + (Math.random() - 0.5) * 60, 2);
  if (player.onBoat && boat.sailing) {
    const bx = boat.x - Math.cos(boat.angle) * 30;
    const by = boat.y - Math.sin(boat.angle) * 30;
    spawn(particles, 'spray', bx, by, 2);
  }
  const night = 1 - daylightOf(state.dayT);
  if (night > 0.5 && Math.random() < 0.5) {
    const fx = player.x + (Math.random() - 0.5) * 700;
    const fy = player.y + (Math.random() - 0.5) * 500;
    if (isLand(fx, fy)) spawn(particles, 'firefly', fx, fy, 1);
  }
  if (Math.random() < 0.25) {
    const px = player.x + (Math.random() - 0.5) * 600;
    const py = player.y + (Math.random() - 0.5) * 400;
    if (isLand(px, py)) spawn(particles, 'petal', px, py, 1);
  }
}

let last = performance.now();
function frame(now) {
  // Clamp dt to [0, 0.05]: rAF timestamps can run behind performance.now()
  // under software rendering, and a negative dt would rewind the clock and
  // make the boat's speed lerp explode away from its target.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  state.time += dt;

  // First gesture starts the procedural audio (browser autoplay policy).
  if (hit('Enter', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Mouse0')) startAudio();
  if (hit('KeyP')) { state.muted = !state.muted; setMuted(state.muted); }

  if (state.phase === 'title') {
    // Slow cinematic drift over the home island behind the title.
    const cx = 1150 + Math.sin(state.time * 0.05) * 260;
    const cz = 2350 + Math.cos(state.time * 0.04) * 200;
    state.camOverride = {
      pos: [cx + 260, 320, cz + 420],
      look: [1150, 30, 2350],
    };
    if (hit('Enter', 'Space', 'Mouse0')) {
      state.phase = 'playing';
      state.camOverride = null;
      startAudio();
      showToast('Selamat datang di Tarnaka Isles! Ikuti garis kuning ke Mercusuar.');
    }
  } else if (state.phase === 'won') {
    if (hit('Enter', 'Space', 'Mouse0')) {
      Object.assign(state, newState());
      state.phase = 'playing';
      showToast('Berlayar lagi! Antar 5 kiriman dan nyalakan beacon.');
    }
  } else {
    state.dayT = (state.dayT + dt / DAY_LENGTH) % 1;
    if (hit('KeyM')) state.mapOpen = !state.mapOpen;
    if (!state.mapOpen) {
      if (state.player.onBoat) updateBoat(state.boat, dt);
      else updatePlayer(state.player, dt);
      if (hit('KeyE')) tryInteract();
    }
    state.questTarget = currentTarget(state.quests);
    computePrompt();
    spawnAmbient(dt);
    maybeGull(dt, state.player.onBoat);
  }

  updateParticles(state.particles, dt);
  if (state.toastT > 0) state.toastT -= dt;

  renderWorld(state, state.time);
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
window.__tarnaka = {
  state,
  start: () => { state.phase = 'playing'; },
  questIndex: () => state.quests.index,
  questDone: () => state.quests.done,
  teleport: (x, y) => { state.player.x = x; state.player.y = y; state.player.onBoat = false; },
  boardBoat: () => { state.player.onBoat = true; state.player.x = state.boat.x; state.player.y = state.boat.y; },
};

requestAnimationFrame(frame);

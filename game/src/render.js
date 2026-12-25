// Tarnaka Isles — world rendering: water, islands, landmarks, boat, Raka,
// villagers, particles and the day/night sky. Draws only what the camera
// sees. The HUD lives in hud.js; this file draws the world itself.
import { WORLD_W, WORLD_H, COLORS, VIEW_W, VIEW_H } from './config.js';
import {
  ISLANDS, LANDMARKS, DOCKS, TREES, ROCKS, FLOWERS, CRYSTALS, PALMS, PATHS,
  isLand, isSand,
} from './world.js';
import { currentTarget } from './quest.js';
import { drawParticles } from './particles.js';

export function newCamera() {
  return { x: 0, y: 0 };
}

export function updateCamera(cam, focusX, focusY, dt) {
  const tx = Math.max(0, Math.min(WORLD_W - VIEW_W, focusX - VIEW_W / 2));
  const ty = Math.max(0, Math.min(WORLD_H - VIEW_H, focusY - VIEW_H / 2));
  const k = Math.min(1, dt * 4);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
}

function inView(cam, x, y, m = 120) {
  return x > cam.x - m && x < cam.x + VIEW_W + m && y > cam.y - m && y < cam.y + VIEW_H + m;
}

// --- terrain ---------------------------------------------------------------
function drawWater(ctx, cam, time) {
  ctx.fillStyle = COLORS.deepWater;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Shallow tint near shores is drawn per island below; here: moving swell.
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  const step = 90;
  for (let gy = Math.floor(cam.y / step) * step; gy < cam.y + VIEW_H + step; gy += step) {
    for (let gx = Math.floor(cam.x / step) * step; gx < cam.x + VIEW_W + step; gx += step) {
      const ph = time * 0.7 + gx * 0.011 + gy * 0.017;
      const sx = gx - cam.x + Math.sin(ph) * 10;
      const sy = gy - cam.y + Math.cos(ph * 0.8) * 8;
      ctx.beginPath();
      ctx.moveTo(sx - 14, sy);
      ctx.quadraticCurveTo(sx, sy - 6, sx + 14, sy);
      ctx.stroke();
    }
  }
}

function drawIsland(ctx, cam, isl, time) {
  const cx = isl.cx - cam.x, cy = isl.cy - cam.y;
  if (!inView(cam, isl.cx, isl.cy, Math.max(isl.rx, isl.ry) + 80)) return;
  // Beach ring.
  ctx.fillStyle = COLORS.sand;
  ctx.beginPath();
  ctx.ellipse(cx, cy, isl.rx + 46, isl.ry + 46, 0, 0, Math.PI * 2);
  ctx.fill();
  // Foam edge, breathing with the waves.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3 + Math.sin(time * 1.4 + isl.cx) * 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, isl.rx + 30, isl.ry + 30, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Grass.
  ctx.fillStyle = COLORS.grass;
  ctx.beginPath();
  ctx.ellipse(cx, cy, isl.rx, isl.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // Darker grass patches for texture.
  ctx.fillStyle = 'rgba(93,168,68,0.45)';
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + isl.cx;
    const px = cx + Math.cos(a) * isl.rx * 0.45;
    const py = cy + Math.sin(a * 1.3) * isl.ry * 0.45;
    ctx.beginPath();
    ctx.ellipse(px, py, isl.rx * 0.16, isl.ry * 0.11, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Island name, readable from the air.
  ctx.fillStyle = 'rgba(20,60,30,0.75)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isl.name, cx, cy - isl.ry * 0.62);
}

function drawPaths(ctx, cam) {
  ctx.strokeStyle = COLORS.path;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  for (const p of PATHS) {
    if (!inView(cam, (p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2, 500)) continue;
    ctx.beginPath();
    ctx.moveTo(p.x1 - cam.x, p.y1 - cam.y);
    ctx.lineTo(p.x2 - cam.x, p.y2 - cam.y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(160,120,60,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  for (const p of PATHS) {
    ctx.beginPath();
    ctx.moveTo(p.x1 - cam.x, p.y1 - cam.y);
    ctx.lineTo(p.x2 - cam.x, p.y2 - cam.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

// --- decoration ------------------------------------------------------------
function drawTree(ctx, cam, t) {
  const sx = t.x - cam.x, sy = t.y - cam.y;
  if (!inView(cam, t.x, t.y, 40)) return;
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(sx - 2.5, sy - 4, 5, 12);
  ctx.fillStyle = t.hue > 0.5 ? '#2f7d32' : '#3e8f3a';
  ctx.beginPath();
  ctx.arc(sx, sy - 12, 13 * t.s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(sx - 4, sy - 16, 5 * t.s, 0, Math.PI * 2);
  ctx.fill();
}

function drawPalm(ctx, cam, p, time) {
  const sx = p.x - cam.x, sy = p.y - cam.y;
  if (!inView(cam, p.x, p.y, 50)) return;
  const sway = Math.sin(time * 0.9 + p.x * 0.01) * 0.08;
  ctx.strokeStyle = '#7a4a26';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(sx + p.lean * 30, sy - 18, sx + p.lean * 44, sy - 34);
  ctx.stroke();
  ctx.strokeStyle = '#2e8b3a';
  ctx.lineWidth = 4;
  const tx = sx + p.lean * 44, ty = sy - 34;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.55 + sway;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * 16, ty + Math.sin(a) * 14, tx + Math.cos(a) * 28, ty + Math.sin(a) * 26 + 8);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4423';
  ctx.beginPath();
  ctx.arc(tx - 4, ty + 2, 3.5, 0, Math.PI * 2);
  ctx.arc(tx + 4, ty + 2, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrystal(ctx, cam, c, time) {
  const sx = c.x - cam.x, sy = c.y - cam.y;
  if (!inView(cam, c.x, c.y, 40)) return;
  const glow = 0.55 + 0.35 * Math.sin(time * 2 + c.phase);
  ctx.globalAlpha = glow * 0.35;
  ctx.fillStyle = COLORS.crystalGlow;
  ctx.beginPath();
  ctx.arc(sx, sy - 10, 26 * c.s, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.crystal;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 26 * c.s);
  ctx.lineTo(sx + 8 * c.s, sy);
  ctx.lineTo(sx - 8 * c.s, sy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#eafcff';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 26 * c.s);
  ctx.lineTo(sx + 3 * c.s, sy - 4);
  ctx.lineTo(sx - 3 * c.s, sy - 4);
  ctx.closePath();
  ctx.fill();
}

// --- landmarks ---------------------------------------------------------------
function drawVillage(ctx, cam, lm, time) {
  const sx = lm.x - cam.x, sy = lm.y - cam.y;
  const huts = [[-90, 40], [-30, 78], [55, 55], [110, -10], [-110, -55]];
  for (const [dx, dy] of huts) {
    const hx = sx + dx, hy = sy + dy;
    ctx.fillStyle = COLORS.wall;
    ctx.fillRect(hx - 20, hy - 14, 40, 28);
    ctx.fillStyle = COLORS.roof;
    ctx.beginPath();
    ctx.moveTo(hx - 24, hy - 14);
    ctx.lineTo(hx, hy - 34);
    ctx.lineTo(hx + 24, hy - 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(hx - 5, hy + 2, 10, 12);
    if (Math.sin(time * 2 + dx) > 0.2) {
      ctx.fillStyle = '#ffe9a3';
      ctx.fillRect(hx - 14, hy - 8, 7, 7);
      ctx.fillRect(hx + 7, hy - 8, 7, 7);
    }
  }
  // Market stall with striped awning.
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(sx - 8, sy + 96, 4, 18);
  ctx.fillRect(sx + 32, sy + 96, 4, 18);
  ctx.fillStyle = '#e2603f';
  ctx.fillRect(sx - 12, sy + 84, 48, 12);
  ctx.fillStyle = '#f7ead0';
  ctx.fillRect(sx - 12, sy + 84, 12, 12);
  ctx.fillRect(sx + 12, sy + 84, 12, 12);
}

function drawLighthouse(ctx, cam, lm, time, night) {
  const sx = lm.x - cam.x, sy = lm.y - cam.y;
  // Rotating beam at night.
  if (night > 0.25) {
    const ang = time * 0.5;
    ctx.save();
    ctx.globalAlpha = 0.28 * night;
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 96);
    ctx.arc(sx, sy - 96, 420, ang - 0.09, ang + 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#f4f1e6';
  ctx.beginPath();
  ctx.moveTo(sx - 22, sy + 10);
  ctx.lineTo(sx - 14, sy - 78);
  ctx.lineTo(sx + 14, sy - 78);
  ctx.lineTo(sx + 22, sy + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2603f';
  ctx.fillRect(sx - 19, sy - 52, 38, 12);
  ctx.fillRect(sx - 16, sy - 22, 32, 12);
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(sx - 13, sy - 96, 26, 20);
  const glow = 0.6 + 0.4 * Math.sin(time * 3);
  ctx.globalAlpha = glow;
  ctx.fillStyle = '#ffe98a';
  ctx.beginPath();
  ctx.arc(sx, sy - 86, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#3a3f4a';
  ctx.beginPath();
  ctx.moveTo(sx - 16, sy - 96);
  ctx.lineTo(sx, sy - 112);
  ctx.lineTo(sx + 16, sy - 96);
  ctx.closePath();
  ctx.fill();
}

function drawWindmill(ctx, cam, lm, time) {
  const sx = lm.x - cam.x, sy = lm.y - cam.y;
  ctx.fillStyle = '#efe3c8';
  ctx.beginPath();
  ctx.moveTo(sx - 26, sy + 20);
  ctx.lineTo(sx - 16, sy - 64);
  ctx.lineTo(sx + 16, sy - 64);
  ctx.lineTo(sx + 26, sy + 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.roof;
  ctx.beginPath();
  ctx.moveTo(sx - 19, sy - 64);
  ctx.lineTo(sx, sy - 88);
  ctx.lineTo(sx + 19, sy - 64);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(sx - 6, sy + 2, 12, 18);
  // Four blades, turning in the sea wind.
  const cx = sx, cy = sy - 52;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 0.9);
  ctx.fillStyle = '#f7ead0';
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(7, -14);
    ctx.lineTo(10, -52);
    ctx.lineTo(0, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawRuins(ctx, cam, lm, time) {
  const sx = lm.x - cam.x, sy = lm.y - cam.y;
  ctx.fillStyle = '#9aa3ad';
  const stones = [[-46, 18, 0.2], [-18, 30, -0.1], [22, 28, 0.15], [52, 8, 0.3], [-58, -14, -0.25]];
  for (const [dx, dy, r] of stones) {
    ctx.save();
    ctx.translate(sx + dx, sy + dy);
    ctx.rotate(r);
    ctx.fillRect(-13, -9, 26, 18);
    ctx.restore();
  }
  // A broken ring of standing stones around the great crystal.
  ctx.strokeStyle = '#7d8894';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sx, sy, 62, 0.3, Math.PI * 1.5);
  ctx.stroke();
  drawCrystal(ctx, cam, { x: lm.x, y: lm.y + 6, s: 2.1, phase: 0 }, time);
}

function drawObservatory(ctx, cam, lm, time) {
  const sx = lm.x - cam.x, sy = lm.y - cam.y;
  ctx.fillStyle = COLORS.wall;
  ctx.fillRect(sx - 34, sy - 6, 68, 34);
  ctx.fillStyle = '#b87333';
  ctx.beginPath();
  ctx.arc(sx, sy - 6, 34, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.arc(sx, sy - 6, 34, Math.PI, 0);
  ctx.lineTo(sx + 10, sy - 6);
  ctx.lineTo(sx + 10, sy - 34);
  ctx.lineTo(sx - 10, sy - 34);
  ctx.lineTo(sx - 10, sy - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b3a55';
  ctx.fillRect(sx - 8, sy - 34, 16, 12);
  ctx.fillStyle = '#ffe9a3';
  ctx.fillRect(sx - 26, sy + 6, 8, 8);
  ctx.fillRect(sx + 18, sy + 6, 8, 8);
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(sx - 5, sy + 12, 10, 16);
  // Telescope peeking from the slit, tracking the sky.
  ctx.strokeStyle = '#dfe6ee';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 30);
  ctx.lineTo(sx + 14 + Math.sin(time * 0.3) * 4, sy - 62);
  ctx.stroke();
}

function drawDock(ctx, cam, d) {
  const sx = d.x - cam.x, sy = d.y - cam.y;
  if (!inView(cam, d.x, d.y, 80)) return;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(sx - 8, sy - 34, 16, 68);
  ctx.fillStyle = '#9c6b3f';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(sx - 14, sy - 30 + i * 18, 28, 8);
  }
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath();
  ctx.arc(sx, sy - 36, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawLandmark(ctx, cam, lm, time, night, beaconLit) {
  const sx = lm.x - cam.x, sy = lm.y - cam.y;
  if (!inView(cam, lm.x, lm.y, 160)) return;
  // Name plate under each landmark.
  ctx.fillStyle = 'rgba(20,60,30,0.8)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (lm.kind === 'lighthouse') drawLighthouse(ctx, cam, lm, time, night);
  else if (lm.kind === 'windmill') drawWindmill(ctx, cam, lm, time);
  else if (lm.kind === 'ruins') drawRuins(ctx, cam, lm, time);
  else if (lm.kind === 'observatory') drawObservatory(ctx, cam, lm, time);
  else drawVillage(ctx, cam, lm, time);
  const labelY = lm.kind === 'lighthouse' ? sy + 34 : sy + 52;
  ctx.fillText(lm.name, sx, labelY);
  if (lm.kind === 'lighthouse' && beaconLit) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 4);
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath();
    ctx.arc(sx, sy - 86, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// --- actors ------------------------------------------------------------------
function drawPerson(ctx, sx, sy, opts) {
  const { walkPhase = 0, moving = false, facing = 'down', dir = 1, scale = 1, shirt = '#e2603f', skin = '#f2c184', cap = '#2f6fb8' } = opts;
  const bob = moving ? Math.sin(walkPhase) * 2 : Math.sin(Date.now() * 0.001) * 0.6;
  const legSwing = moving ? Math.sin(walkPhase) * 6 : 0;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(scale, scale);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(-legSwing * 0.7, 2);
  ctx.moveTo(0, -8);
  ctx.lineTo(legSwing * 0.7, 2);
  ctx.stroke();
  // Body + satchel.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(-8, -24 + bob * 0.4, 16, 17, 6);
  ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(dir > 0 ? 6 : -13, -20 + bob * 0.4, 7, 9);
  // Head + cap.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -30 + bob * 0.4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.arc(0, -32 + bob * 0.4, 8, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(dir > 0 ? 0 : -10, -33 + bob * 0.4, 10, 3);
  if (facing === 'up') {
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(-6, -31 + bob * 0.4, 3, 3);
    ctx.fillRect(3, -31 + bob * 0.4, 3, 3);
  }
  ctx.restore();
}

function drawBoat(ctx, cam, boat, time) {
  const sx = boat.x - cam.x, sy = boat.y - cam.y;
  if (!inView(cam, boat.x, boat.y, 120)) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(boat.angle + Math.PI / 2);
  const rock = Math.sin(time * 1.6) * 0.03;
  ctx.rotate(rock);
  // Hull.
  ctx.fillStyle = '#7a4a26';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(16, -12, 13, 22);
  ctx.quadraticCurveTo(0, 30, -13, 22);
  ctx.quadraticCurveTo(-16, -12, 0, -34);
  ctx.fill();
  ctx.fillStyle = '#a06a35';
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.quadraticCurveTo(11, -12, 9, 18);
  ctx.quadraticCurveTo(0, 24, -9, 18);
  ctx.quadraticCurveTo(-11, -12, 0, -30);
  ctx.fill();
  // Mast + sail.
  ctx.strokeStyle = '#5a3a22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(0, -26);
  ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(20, -10, 2, 8);
  ctx.lineTo(0, -26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(0, 8);
  ctx.lineTo(-16, -6);
  ctx.closePath();
  ctx.fill();
  // Flag.
  ctx.fillStyle = '#e2603f';
  ctx.fillRect(0, -34, 12 + Math.sin(time * 6) * 2, 7);
  ctx.restore();
}

function drawRoute(ctx, cam, player, target) {
  if (!target) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 14]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(player.x - cam.x, player.y - cam.y);
  ctx.lineTo(target.x - cam.x, target.y - cam.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Bobbing objective diamond.
  const bobY = Math.sin(performance.now() * 0.004) * 6;
  const tx = target.x - cam.x, ty = target.y - cam.y - 130 + bobY;
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 2;
  ctx.fillRect(-9, -9, 18, 18);
  ctx.strokeRect(-9, -9, 18, 18);
  ctx.restore();
  ctx.fillStyle = '#8a5a33';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', tx, ty + 4);
}

// --- day / night ---------------------------------------------------------------
export function daylightOf(dayT) {
  return 0.5 + 0.5 * Math.cos((dayT - 0.25) * Math.PI * 2);
}

function drawSkyTint(ctx, dayT) {
  const dl = daylightOf(dayT);
  const night = 1 - dl;
  if (night > 0.03) {
    ctx.fillStyle = `rgba(10,18,54,${(night * 0.42).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Golden hour wash near sunrise (dayT 0) and sunset (dayT 0.5).
  const golden = Math.max(0, 1 - Math.abs(dayT) * 14) + Math.max(0, 1 - Math.abs(dayT - 0.5) * 14);
  if (golden > 0) {
    ctx.fillStyle = `rgba(255,150,60,${(Math.min(1, golden) * 0.10).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawStars(ctx, cam, dayT, time) {
  const dl = daylightOf(dayT);
  if (dl > 0.55) return;
  ctx.fillStyle = `rgba(255,255,255,${((0.55 - dl) * 1.4).toFixed(2)})`;
  for (let i = 0; i < 60; i++) {
    const x = ((i * 173 + 41) % VIEW_W);
    const y = ((i * 97 + 23) % (VIEW_H * 0.6));
    const tw = 0.6 + 0.4 * Math.sin(time * 2 + i);
    ctx.globalAlpha = tw;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}

// --- main entry ------------------------------------------------------------------
export function drawWorld(ctx, state, time) {
  const { cam, player, boat, quests, particles, villagers, dayT } = state;
  const night = 1 - daylightOf(dayT);
  drawWater(ctx, cam, time);
  for (const isl of ISLANDS) drawIsland(ctx, cam, isl, time);
  drawPaths(ctx, cam);
  for (const c of CRYSTALS) drawCrystal(ctx, cam, c, time);
  for (const f of FLOWERS) {
    const sx = f.x - cam.x, sy = f.y - cam.y;
    if (!inView(cam, f.x, f.y, 10)) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const r of ROCKS) {
    const sx = r.x - cam.x, sy = r.y - cam.y;
    if (!inView(cam, r.x, r.y, 20)) continue;
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 11 * r.s, 8 * r.s, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of DOCKS) drawDock(ctx, cam, d);
  for (const lm of LANDMARKS) drawLandmark(ctx, cam, lm, time, night, quests.beaconLit);
  // Villagers idle near their homes.
  for (const v of villagers) {
    if (!inView(cam, v.x, v.y, 40)) continue;
    drawPerson(ctx, v.x - cam.x, v.y - cam.y, {
      walkPhase: v.phase, moving: false, facing: v.facing,
      shirt: v.shirt, cap: v.cap, scale: 0.92,
    });
  }
  drawBoat(ctx, cam, boat, time);
  // Dotted route to the current objective.
  const target = currentTarget(quests);
  if (!player.onBoat) drawRoute(ctx, cam, player, target);
  else if (target) drawRoute(ctx, cam, boat, target);
  drawParticles(ctx, particles, cam.x, cam.y);
  // Raka, on foot or at the helm.
  if (player.onBoat) {
    drawPerson(ctx, boat.x - cam.x, boat.y - cam.y, {
      walkPhase: 0, moving: false, facing: 'up', shirt: '#e2603f', cap: '#2f6fb8',
    });
  } else {
    drawPerson(ctx, player.x - cam.x, player.y - cam.y, player);
  }
  drawStars(ctx, cam, dayT, time);
  drawSkyTint(ctx, dayT);
}

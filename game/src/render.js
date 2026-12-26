// Pulau Rantau — everything drawn in world space: sea and sand, the
// grass, the huts and the ruins, the villagers, the slimes and the
// player. The camera transform is applied by the caller; this file
// only paints what the camera can see.

import { TILE, COLORS, PLAYER, SLIME, VIEW_W, VIEW_H, ISLAND } from './config.js';
import { smoothClosedPath, smoothOpenPath } from './util.js';

function inView(cam, zoom, x, y, pad) {
  return x > cam.x - pad && x < cam.x + VIEW_W / zoom + pad
    && y > cam.y - pad && y < cam.y + VIEW_H / zoom + pad;
}

function drawGround(ctx, g, cam, zoom) {
  const time = g.elapsed;
  const { outline, roads, decor } = g.world;
  const vx0 = cam.x - 40;
  const vy0 = cam.y - 40;
  const vx1 = cam.x + VIEW_W / zoom + 40;
  const vy1 = cam.y + VIEW_H / zoom + 40;

  // Sea base for the whole visible area.
  ctx.fillStyle = COLORS.sea;
  ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);

  // Slow drifting wave arcs out in the open sea, on a ring around
  // the island — soft white curves, never straight lines.
  const icx = ISLAND.cx * TILE;
  const icy = ISLAND.cy * TILE;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.4;
    const rr = 1.22 + 0.05 * Math.sin(i * 2.3);
    const wx = icx + Math.cos(a) * ISLAND.rx * TILE * rr;
    const wy = icy + Math.sin(a) * ISLAND.ry * TILE * rr;
    if (!inView(cam, zoom, wx, wy, 120)) continue;
    const drift = Math.sin(time * 0.25 + i * 1.7) * 7;
    const tang = a + Math.PI / 2;
    const dx = Math.cos(tang);
    const dy = Math.sin(tang);
    ctx.beginPath();
    ctx.moveTo(wx - dx * 70 + dy * drift, wy - dy * 70 - dx * drift);
    ctx.quadraticCurveTo(wx + dy * drift * 2, wy - dx * drift * 2, wx + dx * 70 + dy * drift, wy + dy * 70 - dx * drift);
    ctx.stroke();
  }

  // The island itself: one smooth sand blob, one smooth grass blob.
  // No tiles, no checkerboard — the shore is a bezier loop.
  ctx.fillStyle = COLORS.sand;
  smoothClosedPath(ctx, outline.sand);
  ctx.fill();
  ctx.fillStyle = COLORS.grass;
  smoothClosedPath(ctx, outline.grass);
  ctx.fill();

  // Soft mottled grass: low-alpha ellipses scattered organically.
  for (const p of decor.patches) {
    if (!inView(cam, zoom, p.x, p.y, 40)) continue;
    ctx.fillStyle = p.dark
      ? `rgba(90, 170, 70, ${p.a})`
      : `rgba(150, 210, 110, ${p.a})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass blades: short strokes at scattered positions.
  ctx.strokeStyle = 'rgba(40, 110, 40, 0.5)';
  ctx.lineWidth = 1.5;
  for (const b of decor.blades) {
    if (!inView(cam, zoom, b.x, b.y, 12)) continue;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + Math.sin(b.ang) * 2, b.y - b.len);
    ctx.stroke();
  }
  // Sand speckles.
  ctx.fillStyle = 'rgba(190, 150, 80, 0.5)';
  for (const s of decor.specks) {
    if (!inView(cam, zoom, s.x, s.y, 8)) continue;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dirt roads: thick smooth strokes with round caps, a lighter
  // centre line, and speckles sampled along the curve.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of roads) {
    ctx.strokeStyle = COLORS.path;
    ctx.lineWidth = 84;
    smoothOpenPath(ctx, road);
    ctx.stroke();
    ctx.strokeStyle = COLORS.pathLight;
    ctx.lineWidth = 44;
    smoothOpenPath(ctx, road);
    ctx.stroke();
    // Speckles along each leg.
    ctx.fillStyle = 'rgba(140, 105, 55, 0.4)';
    for (let i = 0; i < road.length - 1; i++) {
      const ax = road[i].x;
      const ay = road[i].y;
      const bx = road[i + 1].x;
      const by = road[i + 1].y;
      const len = Math.hypot(bx - ax, by - ay);
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      const steps = Math.max(2, Math.round(len / 34));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const off = (Math.sin(i * 12.9 + k * 7.7) * 0.5) * 30;
        const px = ax + (bx - ax) * t + nx * off;
        const py = ay + (by - ay) * t + ny * off;
        if (!inView(cam, zoom, px, py, 8)) continue;
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.lineCap = 'butt';

  // Soft beach rim: a darker sand stroke just inside the shore.
  ctx.strokeStyle = 'rgba(227, 198, 126, 0.7)';
  ctx.lineWidth = 10;
  smoothClosedPath(ctx, outline.sand);
  ctx.stroke();

  // Animated foam where the sand meets the sea: a soft white stroke
  // along the shore plus pulsing foam bubbles just offshore.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 5;
  smoothClosedPath(ctx, outline.sand);
  ctx.stroke();
  const pts = outline.sand;
  for (let i = 0; i < pts.length; i += 3) {
    const p = pts[i];
    const ox = p.x - icx;
    const oy = p.y - icy;
    const ol = Math.hypot(ox, oy) || 1;
    const fx = p.x + (ox / ol) * 10;
    const fy = p.y + (oy / ol) * 10;
    if (!inView(cam, zoom, fx, fy, 16)) continue;
    const pulse = 0.22 + 0.16 * Math.sin(time * 1.4 + i * 0.9);
    ctx.fillStyle = `rgba(255,255,255,${pulse.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 7, 4.5, Math.atan2(oy, ox), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, t) {
  drawShadow(ctx, t.x, t.y + 14, 20 * t.s, 7 * t.s);
  ctx.fillStyle = COLORS.trunk;
  ctx.beginPath();
  ctx.roundRect(t.x - 4 * t.s, t.y - 6, 8 * t.s, 22 * t.s, 3 * t.s);
  ctx.fill();
  const leaf = t.hue > 0 ? COLORS.leafLight : COLORS.leaf;
  ctx.fillStyle = COLORS.leafDark;
  ctx.beginPath();
  ctx.arc(t.x - 12 * t.s, t.y - 12 * t.s, 15 * t.s, 0, Math.PI * 2);
  ctx.arc(t.x + 12 * t.s, t.y - 12 * t.s, 15 * t.s, 0, Math.PI * 2);
  ctx.arc(t.x, t.y - 26 * t.s, 17 * t.s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = leaf;
  ctx.beginPath();
  ctx.arc(t.x - 10 * t.s, t.y - 16 * t.s, 13 * t.s, 0, Math.PI * 2);
  ctx.arc(t.x + 10 * t.s, t.y - 16 * t.s, 13 * t.s, 0, Math.PI * 2);
  ctx.arc(t.x, t.y - 30 * t.s, 14 * t.s, 0, Math.PI * 2);
  ctx.fill();
}

function drawPalm(ctx, p) {
  drawShadow(ctx, p.x, p.y + 10, 16 * p.s, 6 * p.s);
  ctx.strokeStyle = COLORS.trunkDark;
  ctx.lineWidth = 7 * p.s;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + 10);
  ctx.quadraticCurveTo(p.x + p.lean * 30, p.y - 14, p.x + p.lean * 44, p.y - 30);
  ctx.stroke();
  const topX = p.x + p.lean * 44;
  const topY = p.y - 30;
  ctx.strokeStyle = COLORS.leaf;
  ctx.lineWidth = 5 * p.s;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.15 - (i / 5) * Math.PI * 0.7 + p.lean * 0.4;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(a) * 22 * p.s,
      topY + Math.sin(a) * 12 * p.s - 6,
      topX + Math.cos(a) * 36 * p.s,
      topY + Math.sin(a) * 22 * p.s + 8,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath();
  ctx.arc(topX - 6, topY + 4, 4, 0, Math.PI * 2);
  ctx.arc(topX + 6, topY + 6, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'butt';
}

function drawHut(ctx, h) {
  const x = h.x - h.w / 2;
  const y = h.y - h.h / 2;
  drawShadow(ctx, h.x, y + h.h + 4, h.w * 0.55, 9);
  // Wood walls, corners softened.
  ctx.fillStyle = COLORS.wood;
  ctx.beginPath();
  ctx.roundRect(x + 8, y + h.h * 0.42, h.w - 16, h.h * 0.58, 5);
  ctx.fill();
  ctx.strokeStyle = COLORS.woodDark;
  ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 8 + (i * (h.w - 16)) / 5, y + h.h * 0.42);
    ctx.lineTo(x + 8 + (i * (h.w - 16)) / 5, y + h.h);
    ctx.stroke();
  }
  // Door, rounded top.
  ctx.fillStyle = '#5b3a1e';
  ctx.beginPath();
  ctx.roundRect(h.x - 13, y + h.h * 0.62, 26, h.h * 0.38, [8, 8, 2, 2]);
  ctx.fill();
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath();
  ctx.arc(h.x + 8, y + h.h * 0.8, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Thatch roof: curved slopes that bow outward, soft ridge.
  ctx.fillStyle = COLORS.thatchDark;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + h.h * 0.48);
  ctx.quadraticCurveTo(x + h.w * 0.28, y - h.h * 0.24, h.x, y - 8);
  ctx.quadraticCurveTo(x + h.w * 0.72, y - h.h * 0.24, x + h.w + 10, y + h.h * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.thatch;
  ctx.beginPath();
  ctx.moveTo(x - 6, y + h.h * 0.46);
  ctx.quadraticCurveTo(x + h.w * 0.3, y - h.h * 0.18, h.x, y - 2);
  ctx.quadraticCurveTo(x + h.w * 0.7, y - h.h * 0.18, x + h.w + 6, y + h.h * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 120, 50, 0.6)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(x + (h.w * t) / 2 + 4, y + h.h * 0.46 - t * (h.h * 0.46 + 2));
    ctx.lineTo(x + h.w - (h.w * t) / 2 - 4, y + h.h * 0.46 - t * (h.h * 0.46 + 2));
    ctx.stroke();
  }
}

function drawFence(ctx, f) {
  ctx.strokeStyle = COLORS.woodDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(f.x1, f.y1);
  ctx.lineTo(f.x2, f.y2);
  ctx.stroke();
  ctx.strokeStyle = COLORS.wood;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(f.x1, f.y1 - 4);
  ctx.lineTo(f.x2, f.y2 - 4);
  ctx.stroke();
  const len = Math.hypot(f.x2 - f.x1, f.y2 - f.y1);
  const n = Math.max(2, Math.round(len / 44));
  ctx.fillStyle = COLORS.woodDark;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const px = f.x1 + (f.x2 - f.x1) * t;
    const py = f.y1 + (f.y2 - f.y1) * t;
    ctx.beginPath();
    ctx.arc(px, py - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFarm(ctx, farm, time) {
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.roundRect(farm.x, farm.y, farm.w, farm.h, 14);
  ctx.fill();
  ctx.fillStyle = '#8f6538';
  for (let r = 0; r < farm.rows; r++) {
    for (let c = 0; c < farm.cols; c++) {
      const cx = farm.x + ((c + 0.5) * farm.w) / farm.cols;
      const cy = farm.y + ((r + 0.5) * farm.h) / farm.rows;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 15, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // Carrots and cabbages, swaying a little.
      const sway = Math.sin(time * 1.2 + c * 1.3 + r * 2.1) * 1.5;
      ctx.fillStyle = c % 2 === 0 ? '#ff8c42' : '#7ec850';
      ctx.beginPath();
      ctx.arc(cx + sway, cy - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3f9e4d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + sway, cy - 6);
      ctx.lineTo(cx + sway - 4, cy - 13);
      ctx.moveTo(cx + sway, cy - 6);
      ctx.lineTo(cx + sway + 4, cy - 13);
      ctx.stroke();
      ctx.fillStyle = '#8f6538';
    }
  }
}

function drawFlame(ctx, x, y, s, time) {
  const f = 1 + Math.sin(time * 9 + x) * 0.12;
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 * s * f);
  ctx.quadraticCurveTo(x + 12 * s, y - 6 * s, x + 5 * s, y + 4 * s);
  ctx.quadraticCurveTo(x, y + 9 * s, x - 5 * s, y + 4 * s);
  ctx.quadraticCurveTo(x - 12 * s, y - 6 * s, x, y - 26 * s * f);
  ctx.fill();
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath();
  ctx.moveTo(x, y - 16 * s * f);
  ctx.quadraticCurveTo(x + 7 * s, y - 4 * s, x + 3 * s, y + 3 * s);
  ctx.quadraticCurveTo(x, y + 6 * s, x - 3 * s, y + 3 * s);
  ctx.quadraticCurveTo(x - 7 * s, y - 4 * s, x, y - 16 * s * f);
  ctx.fill();
}

function drawCampfire(ctx, fire, time, big) {
  drawShadow(ctx, fire.x, fire.y + 12, 26, 8);
  ctx.fillStyle = COLORS.rockDark;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(fire.x - 14, fire.y + 6);
  ctx.lineTo(fire.x + 14, fire.y - 2);
  ctx.moveTo(fire.x + 14, fire.y + 6);
  ctx.lineTo(fire.x - 14, fire.y - 2);
  ctx.stroke();
  drawFlame(ctx, fire.x, fire.y - 2, big ? 1.25 : 1, time);
  // Smoke.
  ctx.fillStyle = 'rgba(220, 220, 220, 0.35)';
  const puff = (time * 0.5) % 1;
  ctx.beginPath();
  ctx.arc(fire.x + Math.sin(time * 2) * 4, fire.y - 34 - puff * 26, 4 + puff * 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawRuins(ctx, ruins, time) {
  const { x, y, w, h } = ruins;
  // Weathered stone platform: a hand-cut, slightly chipped outline
  // instead of a hard rectangle. Perimeter points jittered by a
  // fixed hash so the shape is stable on every frame.
  const hash = (i) => {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const per = [];
  const edgePts = 4;
  for (let i = 0; i < edgePts; i++) { // top edge, left -> right
    const t = (i + 0.5) / edgePts;
    per.push({ x: x + w * t + (hash(i) - 0.5) * 8, y: y + (hash(i + 40) - 0.5) * 8 });
  }
  for (let i = 0; i < edgePts; i++) { // right edge, top -> bottom
    const t = (i + 0.5) / edgePts;
    per.push({ x: x + w + (hash(i + 80) - 0.5) * 8, y: y + h * t + (hash(i + 120) - 0.5) * 8 });
  }
  for (let i = 0; i < edgePts; i++) { // bottom edge, right -> left
    const t = (i + 0.5) / edgePts;
    per.push({ x: x + w * (1 - t) + (hash(i + 160) - 0.5) * 8, y: y + h + (hash(i + 200) - 0.5) * 8 });
  }
  for (let i = 0; i < edgePts; i++) { // left edge, bottom -> top
    const t = (i + 0.5) / edgePts;
    per.push({ x: x + (hash(i + 240) - 0.5) * 8, y: y + h * (1 - t) + (hash(i + 280) - 0.5) * 8 });
  }
  // Dark rim: same outline stroked thick, then the stone fill on top
  // leaves a 4px dark edge around the weathered platform.
  ctx.fillStyle = COLORS.stoneDark;
  smoothClosedPath(ctx, per);
  ctx.fill();
  ctx.strokeStyle = COLORS.stoneDark;
  ctx.lineWidth = 8;
  smoothClosedPath(ctx, per);
  ctx.stroke();
  ctx.fillStyle = COLORS.stone;
  smoothClosedPath(ctx, per);
  ctx.fill();
  // Slab seams: slightly wobbly, uneven lines — not a ruler grid.
  ctx.strokeStyle = 'rgba(60, 66, 76, 0.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const jx = (hash(i + 300) - 0.5) * 10;
    ctx.beginPath();
    ctx.moveTo(x + w * t + jx, y + 4);
    ctx.quadraticCurveTo(x + w * t - jx, y + h / 2, x + w * t + jx * 0.5, y + h - 4);
    ctx.stroke();
  }
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    const jy = (hash(i + 340) - 0.5) * 10;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + h * t + jy);
    ctx.quadraticCurveTo(x + w / 2, y + h * t - jy, x + w - 4, y + h * t + jy * 0.5);
    ctx.stroke();
  }
  // Moss patches.
  ctx.fillStyle = 'rgba(90, 160, 80, 0.55)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.2, y + h * 0.75, 26, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(x + w * 0.8, y + h * 0.3, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pillars.
  for (const p of ruins.pillars) {
    drawShadow(ctx, p.x, p.y + 8, 14, 5);
    ctx.fillStyle = '#b9bec7';
    ctx.beginPath();
    ctx.roundRect(p.x - 9, p.y - 46, 18, 52, 3);
    ctx.fill();
    ctx.fillStyle = COLORS.stoneDark;
    ctx.beginPath();
    ctx.roundRect(p.x - 12, p.y - 52, 24, 8, 3);
    ctx.roundRect(p.x - 12, p.y + 2, 24, 7, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.roundRect(p.x - 9, p.y - 46, 4, 52, 2);
    ctx.fill();
  }
  // Crystal pedestal + the glowing crystal.
  const pulse = 0.75 + Math.sin(time * 2.4) * 0.25;
  ctx.fillStyle = '#aab0bb';
  ctx.beginPath();
  ctx.ellipse(ruins.cx, ruins.cy + 10, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9ced6';
  ctx.fillRect(ruins.cx - 14, ruins.cy - 8, 28, 16);
  const glow = ctx.createRadialGradient(ruins.cx, ruins.cy - 26, 4, ruins.cx, ruins.cy - 26, 64 * pulse);
  glow.addColorStop(0, 'rgba(127, 227, 255, 0.85)');
  glow.addColorStop(1, 'rgba(127, 227, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ruins.cx, ruins.cy - 26, 64 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(ruins.cx, ruins.cy - 30);
  ctx.fillStyle = COLORS.crystal;
  ctx.strokeStyle = COLORS.crystalDeep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(13, -4);
  ctx.lineTo(8, 16);
  ctx.lineTo(-8, 16);
  ctx.lineTo(-13, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(6, -6);
  ctx.lineTo(-4, -8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSign(ctx, sign) {
  ctx.fillStyle = COLORS.trunkDark;
  ctx.fillRect(sign.x - 3, sign.y - 6, 6, 26);
  ctx.fillStyle = COLORS.wood;
  ctx.strokeStyle = COLORS.woodDark;
  ctx.lineWidth = 2;
  const w = 128;
  ctx.beginPath();
  ctx.roundRect(sign.x - w / 2, sign.y - 26, w, 24, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3a2a1a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ANCIENT RUINS', sign.x, sign.y - 13);
}

function drawCrystalProp(ctx, c, time) {
  const bob = Math.sin(time * 2 + c.bob) * 4;
  const y = c.y - 14 + bob;
  const glow = ctx.createRadialGradient(c.x, y, 2, c.x, y, 34);
  glow.addColorStop(0, 'rgba(127, 227, 255, 0.7)');
  glow.addColorStop(1, 'rgba(127, 227, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.crystal;
  ctx.strokeStyle = COLORS.crystalDeep;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c.x, y - 13);
  ctx.lineTo(c.x + 8, y - 2);
  ctx.lineTo(c.x + 5, y + 10);
  ctx.lineTo(c.x - 5, y + 10);
  ctx.lineTo(c.x - 8, y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawShadow(ctx, c.x, c.y + 8, 10, 3);
}

function drawChibi(ctx, x, y, opts, time, walkPhase, moving) {
  const bob = moving ? Math.sin(walkPhase) * 2 : Math.sin(time * 2 + x) * 1;
  const legSwing = moving ? Math.sin(walkPhase) * 5 : 0;
  drawShadow(ctx, x, y + 16, 14, 5);
  // Legs.
  ctx.fillStyle = opts.pants;
  ctx.fillRect(x - 9 + legSwing * 0.4, y + 6, 7, 11);
  ctx.fillRect(x + 2 - legSwing * 0.4, y + 6, 7, 11);
  // Body.
  ctx.fillStyle = opts.shirt;
  ctx.beginPath();
  ctx.roundRect(x - 12, y - 8 + bob * 0.4, 24, 17, 6);
  ctx.fill();
  // Arms.
  ctx.fillStyle = opts.skin;
  ctx.beginPath();
  ctx.arc(x - 13, y + bob * 0.4, 4.5, 0, Math.PI * 2);
  ctx.arc(x + 13, y + bob * 0.4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Head.
  const hy = y - 18 + bob * 0.4;
  ctx.fillStyle = opts.skin;
  ctx.beginPath();
  ctx.arc(x, hy, 11, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(x - 4, hy, 1.6, 0, Math.PI * 2);
  ctx.arc(x + 4, hy, 1.6, 0, Math.PI * 2);
  ctx.fill();
  return hy;
}

function drawPlayer(ctx, p, time) {
  const flip = p.faceX < 0 ? -1 : 1;
  const hy = drawChibi(ctx, p.x, p.y, {
    skin: '#f0c49a', shirt: '#3b82c4', pants: '#2f4a6b',
  }, time, p.walkPhase, p.moving);
  // Blue hair: cap + fringe + back tuft.
  ctx.fillStyle = '#2f6fd0';
  ctx.beginPath();
  ctx.arc(p.x, hy - 2, 11.5, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x - 11, hy - 2, 4, 0, Math.PI * 2);
  ctx.arc(p.x + 11, hy - 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(p.x - 11, hy - 4);
  ctx.quadraticCurveTo(p.x - 6, hy + 2, p.x - 2, hy - 5);
  ctx.quadraticCurveTo(p.x + 2, hy + 2, p.x + 6, hy - 5);
  ctx.quadraticCurveTo(p.x + 10, hy + 1, p.x + 11, hy - 4);
  ctx.closePath();
  ctx.fill();
  // Sword: rests at the side, sweeps in an arc while attacking.
  const swordAngle = p.swingTimer > 0
    ? (Math.atan2(p.faceY, p.faceX) - 1.6 + (1 - p.swingTimer / 0.24) * 3.2)
    : Math.atan2(p.faceY, p.faceX) + 0.7 * flip;
  const hx = p.x + 13 * flip;
  const hy2 = p.y + 2;
  ctx.save();
  ctx.translate(hx, hy2);
  ctx.rotate(swordAngle);
  ctx.fillStyle = '#dfe6ee';
  ctx.strokeStyle = '#8b98a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-2.5, 0);
  ctx.lineTo(2.5, 0);
  ctx.lineTo(0, -30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-6, 0, 12, 4);
  ctx.restore();
  // Swing swoosh.
  if (p.swingTimer > 0) {
    const a0 = Math.atan2(p.faceY, p.faceX) - 1.2;
    const a1 = a0 + (1 - p.swingTimer / 0.24) * 2.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 44, a0, a1);
    ctx.stroke();
  }
  // Hurt flash.
  if (p.hurtTimer > 0.65) {
    ctx.fillStyle = 'rgba(255, 60, 60, 0.3)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  // Label + arrow, like the reference frame.
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  ctx.moveTo(p.x, hy - 34);
  ctx.lineTo(p.x - 6, hy - 44);
  ctx.lineTo(p.x + 6, hy - 44);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7a5c00';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeText('Player', p.x, hy - 48);
  ctx.fillText('Player', p.x, hy - 48);
}

function drawNpc(ctx, n, time) {
  const hy = drawChibi(ctx, n.x, n.y, n, time, 0, false);
  // Hair styles.
  if (n.hairStyle === 'old') {
    ctx.fillStyle = n.hair;
    ctx.beginPath();
    ctx.arc(n.x, hy - 3, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.ellipse(n.x, hy + 7, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.hairStyle === 'bun') {
    ctx.fillStyle = n.hair;
    ctx.beginPath();
    ctx.arc(n.x, hy - 2, 11.5, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(n.x, hy - 13, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.hairStyle === 'hat') {
    ctx.fillStyle = '#e8c96a';
    ctx.beginPath();
    ctx.ellipse(n.x, hy - 6, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(n.x, hy - 8, 7, Math.PI, 0);
    ctx.fill();
  }
  // Tools.
  if (n.tool === 'staff') {
    ctx.strokeStyle = '#7d5327';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(n.x + 14, n.y + 14);
    ctx.lineTo(n.x + 16, n.y - 26);
    ctx.stroke();
    ctx.fillStyle = '#7fe3ff';
    ctx.beginPath();
    ctx.arc(n.x + 16, n.y - 28, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.tool === 'hoe') {
    ctx.strokeStyle = '#7d5327';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(n.x - 14, n.y + 12);
    ctx.lineTo(n.x - 20, n.y - 14);
    ctx.stroke();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(n.x - 20, n.y - 14);
    ctx.lineTo(n.x - 12, n.y - 18);
    ctx.lineTo(n.x - 14, n.y - 8);
    ctx.closePath();
    ctx.fill();
  }
  // Name label.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeText(n.name, n.x, hy - 26);
  ctx.fillText(n.name, n.x, hy - 26);
}

function drawSlime(ctx, s, time) {
  const squash = 1 + Math.sin(s.hopPhase) * 0.12;
  const y = s.y - Math.max(0, Math.sin(s.hopPhase)) * 5;
  drawShadow(ctx, s.x, s.y + 12, 16, 5);
  ctx.fillStyle = s.hurtFlash > 0 ? '#ff8a80' : COLORS.slime;
  ctx.beginPath();
  ctx.ellipse(s.x, y, 18 * squash, 15 / squash, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(s.x - 6, y - 6, 6, 4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes + mouth.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(s.x - 6, y - 3, 3.5, 0, Math.PI * 2);
  ctx.arc(s.x + 6, y - 3, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(s.x - 6, y - 3, 1.7, 0, Math.PI * 2);
  ctx.arc(s.x + 6, y - 3, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a1512';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(s.x, y + 3, 4, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // HP bar.
  const w = 36;
  const ratio = s.hp / s.maxHp;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(s.x - w / 2, y - 30, w, 5);
  ctx.fillStyle = ratio > 0.5 ? '#7ed957' : ratio > 0.25 ? '#ffc93c' : '#e5484d';
  ctx.fillRect(s.x - w / 2 + 1, y - 29, (w - 2) * ratio, 3);
}

export function drawWorld(ctx, g) {
  const cam = g.cam;
  const zoom = g.zoom;
  const time = g.elapsed;

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGround(ctx, g, cam, zoom);

  // Small ground props.
  for (const s of g.world.shells) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    if (s.kind === 'shell') {
      ctx.fillStyle = '#ffd9ec';
      ctx.beginPath();
      ctx.arc(0, 0, 6, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#e8a0c0';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
        const a2 = a + Math.PI / 5;
        ctx.lineTo(Math.cos(a2) * 3.5, Math.sin(a2) * 3.5);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  for (const f of g.world.flowers) {
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd93b';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const r of g.world.rocks) {
    drawShadow(ctx, r.x, r.y + 6 * r.s, 12 * r.s, 4 * r.s);
    ctx.fillStyle = COLORS.rockDark;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 13 * r.s, 10 * r.s, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.ellipse(r.x - 2, r.y - 3, 10 * r.s, 7 * r.s, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of g.world.fences) drawFence(ctx, f);
  drawFarm(ctx, g.world.farm, time);
  for (const h of g.world.huts) drawHut(ctx, h);
  drawRuins(ctx, g.world.ruins, time);
  drawSign(ctx, g.world.sign);
  for (const b of g.world.barrels) {
    drawShadow(ctx, b.x, b.y + 8, 10, 3);
    ctx.fillStyle = COLORS.woodDark;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.wood;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y - 2, 8, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trees and palms: behind the player when they are above them.
  const nearTrees = g.world.trees.filter((t) => t.y < g.player.y + 40);
  const farTrees = g.world.trees.filter((t) => t.y >= g.player.y + 40);
  const nearPalms = g.world.palms.filter((t) => t.y < g.player.y + 40);
  const farPalms = g.world.palms.filter((t) => t.y >= g.player.y + 40);
  for (const t of nearTrees) drawTree(ctx, t);
  for (const p of nearPalms) drawPalm(ctx, p);

  drawCampfire(ctx, g.world.campfire, time, false);
  for (const f of g.placedFires) drawCampfire(ctx, f, time, true);

  for (const c of g.world.crystals) {
    if (!c.taken) drawCrystalProp(ctx, c, time);
  }

  // Entities in y order so closer ones overlap farther ones.
  const actors = [];
  for (const n of g.npcs) actors.push({ y: n.y, draw: () => drawNpc(ctx, n, time) });
  for (const s of g.slimes) {
    if (!s.dead) actors.push({ y: s.y, draw: () => drawSlime(ctx, s, time) });
  }
  actors.push({ y: g.player.y, draw: () => drawPlayer(ctx, g.player, time) });
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw();

  for (const t of farTrees) drawTree(ctx, t);
  for (const p of farPalms) drawPalm(ctx, p);

  // Torch light around the player.
  if (g.player.torchLit) {
    const grad = ctx.createRadialGradient(g.player.x, g.player.y - 8, 20, g.player.x, g.player.y - 8, 190);
    grad.addColorStop(0, 'rgba(255, 210, 120, 0.28)');
    grad.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(g.player.x, g.player.y - 8, 190, 0, Math.PI * 2);
    ctx.fill();
  }

  // Night tint.
  const mins = Math.floor(g.timeMinutes) % (24 * 60);
  if (mins < 360 || mins >= 1080) {
    ctx.fillStyle = 'rgba(10, 20, 60, 0.28)';
    ctx.fillRect(cam.x, cam.y, VIEW_W / zoom, VIEW_H / zoom);
  }

  ctx.restore();
}

export { SLIME, PLAYER };

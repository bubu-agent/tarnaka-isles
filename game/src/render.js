// Pulau Rantau — everything drawn in world space: sea and sand, the
// grass, the huts and the ruins, the villagers, the slimes and the
// player. The camera transform is applied by the caller; this file
// only paints what the camera can see.

import { TILE, COLORS, PLAYER, SLIME, VIEW_W, VIEW_H } from './config.js';
import { T_SEA, T_SAND, T_GRASS, T_PATH } from './world.js';

function tileShade(tx, ty) {
  // Stable per-tile variation from a tiny integer hash.
  let h = (tx * 374761393 + ty * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 1000) / 1000;
}

function drawGround(ctx, g, cam, zoom) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(49, Math.ceil((cam.x + VIEW_W / zoom) / TILE) + 1);
  const y1 = Math.min(33, Math.ceil((cam.y + VIEW_H / zoom) / TILE) + 1);

  // Sea base for the whole visible area.
  ctx.fillStyle = COLORS.sea;
  ctx.fillRect(cam.x - 8, cam.y - 8, VIEW_W / zoom + 16, VIEW_H / zoom + 16);

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = g.world.tiles[ty * 50 + tx];
      const px = tx * TILE;
      const py = ty * TILE;
      const sh = tileShade(tx, ty);
      if (t === T_SAND) {
        ctx.fillStyle = sh < 0.5 ? COLORS.sand : COLORS.sandDark;
        ctx.fillRect(px, py, TILE, TILE);
        if (sh > 0.72) {
          ctx.fillStyle = 'rgba(190, 150, 80, 0.5)';
          ctx.beginPath();
          ctx.arc(px + 12 + sh * 20, py + 14 + sh * 16, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (t === T_GRASS) {
        ctx.fillStyle = sh < 0.33 ? COLORS.grassDark : sh < 0.66 ? COLORS.grass : COLORS.grassLight;
        ctx.fillRect(px, py, TILE, TILE);
        // A few grass blades.
        ctx.strokeStyle = 'rgba(40, 110, 40, 0.5)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 3; i++) {
          const gx = px + 8 + ((sh * 37 + i * 13) % 32);
          const gy = py + 10 + ((sh * 53 + i * 17) % 28);
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + 2, gy - 6);
          ctx.stroke();
        }
      } else if (t === T_PATH) {
        ctx.fillStyle = sh < 0.5 ? COLORS.path : COLORS.pathDark;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(140, 105, 55, 0.45)';
        ctx.beginPath();
        ctx.arc(px + 10 + sh * 24, py + 12 + sh * 20, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Animated foam where the sand meets the sea.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2.5;
  const wob = Math.sin(g.elapsed * 1.4) * 3;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (g.world.tiles[ty * 50 + tx] !== T_SAND) continue;
      const seaBelow = ty + 1 < 34 && g.world.tiles[(ty + 1) * 50 + tx] === T_SEA;
      const seaAbove = ty - 1 >= 0 && g.world.tiles[(ty - 1) * 50 + tx] === T_SEA;
      const seaLeft = tx - 1 >= 0 && g.world.tiles[ty * 50 + tx - 1] === T_SEA;
      const seaRight = tx + 1 < 50 && g.world.tiles[ty * 50 + tx + 1] === T_SEA;
      ctx.beginPath();
      if (seaBelow) {
        ctx.moveTo(tx * TILE + 6, (ty + 1) * TILE - 6 + wob);
        ctx.quadraticCurveTo(tx * TILE + 24, (ty + 1) * TILE - 10 + wob, tx * TILE + 42, (ty + 1) * TILE - 6 + wob);
      }
      if (seaAbove) {
        ctx.moveTo(tx * TILE + 6, ty * TILE + 6 - wob);
        ctx.quadraticCurveTo(tx * TILE + 24, ty * TILE + 10 - wob, tx * TILE + 42, ty * TILE + 6 - wob);
      }
      if (seaLeft) {
        ctx.moveTo(tx * TILE + 6 - wob, ty * TILE + 6);
        ctx.quadraticCurveTo(tx * TILE + 10 - wob, ty * TILE + 24, tx * TILE + 6 - wob, ty * TILE + 42);
      }
      if (seaRight) {
        ctx.moveTo((tx + 1) * TILE - 6 + wob, ty * TILE + 6);
        ctx.quadraticCurveTo((tx + 1) * TILE - 10 + wob, ty * TILE + 24, (tx + 1) * TILE - 6 + wob, ty * TILE + 42);
      }
      ctx.stroke();
    }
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
  ctx.fillRect(t.x - 4 * t.s, t.y - 6, 8 * t.s, 22 * t.s);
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
  // Wood walls.
  ctx.fillStyle = COLORS.wood;
  ctx.fillRect(x + 8, y + h.h * 0.42, h.w - 16, h.h * 0.58);
  ctx.strokeStyle = COLORS.woodDark;
  ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 8 + (i * (h.w - 16)) / 5, y + h.h * 0.42);
    ctx.lineTo(x + 8 + (i * (h.w - 16)) / 5, y + h.h);
    ctx.stroke();
  }
  // Door.
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(h.x - 13, y + h.h * 0.62, 26, h.h * 0.38);
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath();
  ctx.arc(h.x + 8, y + h.h * 0.8, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Thatch roof.
  ctx.fillStyle = COLORS.thatchDark;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + h.h * 0.48);
  ctx.lineTo(h.x, y - 8);
  ctx.lineTo(x + h.w + 10, y + h.h * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.thatch;
  ctx.beginPath();
  ctx.moveTo(x - 6, y + h.h * 0.46);
  ctx.lineTo(h.x, y - 2);
  ctx.lineTo(x + h.w + 6, y + h.h * 0.46);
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
  ctx.fillRect(farm.x, farm.y, farm.w, farm.h);
  ctx.fillStyle = '#8f6538';
  for (let r = 0; r < farm.rows; r++) {
    for (let c = 0; c < farm.cols; c++) {
      const cx = farm.x + ((c + 0.5) * farm.w) / farm.cols;
      const cy = farm.y + ((r + 0.5) * farm.h) / farm.rows;
      ctx.fillRect(cx - 14, cy - 8, 28, 16);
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
  // Stone platform.
  ctx.fillStyle = COLORS.stoneDark;
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = COLORS.stone;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(60, 66, 76, 0.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (i * w) / 6, y);
    ctx.lineTo(x + (i * w) / 6, y + h);
    ctx.stroke();
  }
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + (i * h) / 4);
    ctx.lineTo(x + w, y + (i * h) / 4);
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
    ctx.fillRect(p.x - 9, p.y - 46, 18, 52);
    ctx.fillStyle = COLORS.stoneDark;
    ctx.fillRect(p.x - 12, p.y - 52, 24, 8);
    ctx.fillRect(p.x - 12, p.y + 2, 24, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(p.x - 9, p.y - 46, 4, 52);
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
  ctx.fillRect(sign.x - w / 2, sign.y - 26, w, 24);
  ctx.strokeRect(sign.x - w / 2, sign.y - 26, w, 24);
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

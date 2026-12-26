// Pulau Rantau — everything drawn in screen space: the status panel,
// the quest bar, the minimap, the hotbar, dialogue, toasts and the big
// map overlay. Nothing here knows about the camera; render.js handles
// the world.

import { VIEW_W, VIEW_H, COLORS, HOTBAR, CRYSTAL_TOTAL } from './config.js';
import { questDoneCount, questNextLabel } from './quest.js';
import { formatClock, smoothClosedPath, smoothOpenPath } from './util.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function bar(ctx, x, y, w, h, ratio, fill, label) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  if (ratio > 0) {
    rr(ctx, x + 1.5, y + 1.5, Math.max(h - 3, (w - 3) * ratio), h - 3, (h - 3) / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
}

function drawSun(ctx, x, y, r, time) {
  const mins = Math.floor(time) % (24 * 60);
  const isDay = mins >= 360 && mins < 1080;
  ctx.save();
  ctx.translate(x, y);
  if (isDay) {
    ctx.fillStyle = '#ffd93b';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd93b';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2));
      ctx.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6));
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d3b8';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.2, r * 0.28, 0, Math.PI * 2);
    ctx.arc(r * 0.35, r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCoin(ctx, x, y, r) {
  ctx.fillStyle = '#ffc93c';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c98f1b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#c98f1b';
  ctx.font = `bold ${Math.round(r * 1.1)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('C', x, y + 0.5);
}

function drawCrystalIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#7fe3ff';
  ctx.strokeStyle = '#2aa8e0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.6, -s * 0.1);
  ctx.lineTo(s * 0.4, s * 0.8);
  ctx.lineTo(-s * 0.4, s * 0.8);
  ctx.lineTo(-s * 0.6, -s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawItemIcon(ctx, id, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = 2;
  if (id === 'sword') {
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#dfe6ee';
    ctx.strokeStyle = '#8b98a8';
    ctx.beginPath();
    ctx.moveTo(-3, -s * 0.9);
    ctx.lineTo(3, -s * 0.9);
    ctx.lineTo(0, -s * 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-3, -s * 0.9, 6, s * 1.1);
    ctx.strokeRect(-3, -s * 0.9, 6, s * 1.1);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-6, s * 0.2, 12, 4);
    ctx.fillRect(-2.5, s * 0.2, 5, s * 0.45);
  } else if (id === 'berry') {
    ctx.fillStyle = '#e14b7a';
    ctx.beginPath();
    ctx.arc(-s * 0.35, s * 0.1, s * 0.42, 0, Math.PI * 2);
    ctx.arc(s * 0.35, s * 0.15, s * 0.42, 0, Math.PI * 2);
    ctx.arc(0, -s * 0.3, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f9e4d';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.75, s * 0.4, s * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'potion') {
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.5);
    ctx.lineTo(s * 0.3, -s * 0.5);
    ctx.lineTo(s * 0.55, s * 0.2);
    ctx.quadraticCurveTo(s * 0.55, s * 0.7, 0, s * 0.7);
    ctx.quadraticCurveTo(-s * 0.55, s * 0.7, -s * 0.55, s * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-s * 0.3, -s * 0.8, s * 0.6, s * 0.3);
  } else if (id === 'torch') {
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-2.5, -s * 0.2, 5, s * 0.9);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.1);
    ctx.quadraticCurveTo(s * 0.45, -s * 0.5, s * 0.15, -s * 0.1);
    ctx.quadraticCurveTo(0, s * 0.15, -s * 0.15, -s * 0.1);
    ctx.quadraticCurveTo(-s * 0.45, -s * 0.5, 0, -s * 1.1);
    ctx.fill();
  } else if (id === 'campfire') {
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, s * 0.5);
    ctx.lineTo(s * 0.5, s * 0.2);
    ctx.moveTo(s * 0.5, s * 0.5);
    ctx.lineTo(-s * 0.5, s * 0.2);
    ctx.stroke();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.9);
    ctx.quadraticCurveTo(s * 0.4, -s * 0.3, 0, s * 0.1);
    ctx.quadraticCurveTo(-s * 0.4, -s * 0.3, 0, -s * 0.9);
    ctx.fill();
  }
  ctx.restore();
}

function drawMinimap(ctx, g, x, y, size, showLabel = true) {
  ctx.save();
  rr(ctx, x - 6, y - 6, size + 12, size + 12, 10);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.beginPath();
  rr(ctx, x, y, size, size, 6);
  ctx.clip();
  ctx.fillStyle = COLORS.sea;
  ctx.fillRect(x, y, size, size);
  // Smooth island: the same organic blobs as the world view, scaled
  // down — no stepped pixel circle.
  const { outline, roads } = g.world;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 2400, size / 1632);
  ctx.fillStyle = COLORS.sand;
  smoothClosedPath(ctx, outline.sand);
  ctx.fill();
  ctx.fillStyle = COLORS.grass;
  smoothClosedPath(ctx, outline.grass);
  ctx.fill();
  ctx.strokeStyle = COLORS.path;
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of roads) {
    smoothOpenPath(ctx, road);
    ctx.stroke();
  }
  ctx.restore();
  // Ruins marker.
  const rx = x + (g.world.ruins.cx / 2400) * size;
  const ry = y + (g.world.ruins.cy / 1632) * size;
  ctx.fillStyle = '#7fe3ff';
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-4, -4, 8, 8);
  ctx.restore();
  // Crystals left on the island.
  for (const c of g.world.crystals) {
    if (c.taken) continue;
    ctx.fillStyle = '#bff0ff';
    ctx.beginPath();
    ctx.arc(x + (c.x / 2400) * size, y + (c.y / 1632) * size, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Slimes.
  ctx.fillStyle = '#ef5350';
  for (const s of g.slimes) {
    if (s.dead) continue;
    ctx.beginPath();
    ctx.arc(x + (s.x / 2400) * size, y + (s.y / 1632) * size, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Player dot.
  ctx.fillStyle = '#ffe14d';
  ctx.strokeStyle = '#7a5c00';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x + (g.player.x / 2400) * size, y + (g.player.y / 1632) * size, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (!showLabel) return;
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MINIMAP', x + size / 2, y + size + 18);
}

export function drawHud(ctx, g) {
  const p = g.player;
  const q = g.quest;

  // ---- top-left status panel -------------------------------------------
  const px = 16;
  const py = 14;
  const pw = 268;
  const ph = 128;
  rr(ctx, px, py, pw, ph, 12);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`PULAU RANTAU - Day ${g.day}`, px + 14, py + 26);

  bar(ctx, px + 14, py + 36, pw - 28, 18, p.hp / p.maxHp, '#e5484d', `${Math.ceil(p.hp)}/${p.maxHp}`);
  bar(ctx, px + 14, py + 60, pw - 28, 18, p.stm / p.maxStm, '#f5c542', `${Math.ceil(p.stm)}/${p.maxStm}`);

  drawSun(ctx, px + 26, py + 100, 9, g.timeMinutes);
  ctx.fillStyle = COLORS.inkDim;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatClock(g.timeMinutes), px + 42, py + 100);

  drawCoin(ctx, px + 132, py + 100, 9);
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(String(p.coins), px + 146, py + 100);

  drawCrystalIcon(ctx, px + 192, py + 100, 9);
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(`${p.crystals} / ${CRYSTAL_TOTAL}`, px + 204, py + 100);

  // ---- quest bar, top center -------------------------------------------
  const qText = q.completed
    ? 'Quest Complete! The ruins are yours.'
    : `Quest: ${q.title} (${questDoneCount(q)}/3)`;
  ctx.font = 'bold 15px system-ui, sans-serif';
  const qw = ctx.measureText(qText).width + 36;
  const qx = (VIEW_W - qw) / 2;
  rr(ctx, qx, 14, qw, 34, 17);
  ctx.fillStyle = q.completed ? 'rgba(20, 90, 50, 0.88)' : COLORS.panel;
  ctx.fill();
  ctx.strokeStyle = q.completed ? '#7fd8a4' : COLORS.panelEdge;
  ctx.stroke();
  ctx.fillStyle = q.completed ? '#c9f5d8' : '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(qText, VIEW_W / 2, 31);

  // ---- minimap, top right ----------------------------------------------
  drawMinimap(ctx, g, VIEW_W - 16 - 176, 16, 176);

  // ---- hotbar, bottom center -------------------------------------------
  const slot = 62;
  const gap = 8;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const hx = (VIEW_W - total) / 2;
  const hy = VIEW_H - slot - 16;
  HOTBAR.forEach((item, i) => {
    const x = hx + i * (slot + gap);
    const sel = i === p.selected;
    rr(ctx, x, hy, slot, slot, 10);
    ctx.fillStyle = sel ? 'rgba(255, 201, 60, 0.28)' : COLORS.panel;
    ctx.fill();
    ctx.strokeStyle = sel ? '#ffc93c' : COLORS.panelEdge;
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.stroke();
    drawItemIcon(ctx, item.id, x + slot / 2, hy + slot / 2 + 2, 15);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(i + 1), x + 6, hy + 15);
    if (item.id !== 'sword') {
      const count = p.counts[item.id];
      ctx.fillStyle = count > 0 ? '#ffffff' : '#ff9a9a';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`x${count}`, x + slot - 6, hy + slot - 7);
    }
  });

  // ---- "press E" prompt -------------------------------------------------
  if (g.prompt) {
    ctx.font = 'bold 14px system-ui, sans-serif';
    const w = ctx.measureText(g.prompt).width + 28;
    rr(ctx, (VIEW_W - w) / 2, hy - 44, w, 30, 15);
    ctx.fillStyle = COLORS.panel;
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.prompt, VIEW_W / 2, hy - 28);
  }

  // ---- dialogue ---------------------------------------------------------
  if (g.dialogue) {
    const dw = 640;
    const dh = 86;
    const dx = (VIEW_W - dw) / 2;
    const dy = VIEW_H - dh - 108;
    rr(ctx, dx, dy, dw, dh, 12);
    ctx.fillStyle = 'rgba(10, 24, 38, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ffc93c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffc93c';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(g.dialogue.name, dx + 18, dy + 26);
    ctx.fillStyle = COLORS.ink;
    ctx.font = '15px system-ui, sans-serif';
    wrapText(ctx, g.dialogue.text, dx + 18, dy + 48, dw - 36, 19);
    ctx.fillStyle = COLORS.inkDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('E ▸ lanjut', dx + dw - 14, dy + dh - 10);
  }

  // ---- toasts -----------------------------------------------------------
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  g.toasts.forEach((t, i) => {
    const alpha = Math.min(1, t.life / 0.6);
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 15px system-ui, sans-serif';
    const w = ctx.measureText(t.text).width + 30;
    const y = VIEW_H - 190 - i * 34;
    rr(ctx, (VIEW_W - w) / 2, y - 15, w, 30, 15);
    ctx.fillStyle = 'rgba(20, 60, 40, 0.9)';
    ctx.fill();
    ctx.fillStyle = '#d8f5d8';
    ctx.fillText(t.text, VIEW_W / 2, y);
    ctx.globalAlpha = 1;
  });

  // ---- fainted overlay --------------------------------------------------
  if (p.dead) {
    ctx.fillStyle = 'rgba(20, 0, 0, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Kamu pingsan...', VIEW_W / 2, VIEW_H / 2 - 16);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.inkDim;
    ctx.fillText('Bangun lagi di desa sebentar lagi.', VIEW_W / 2, VIEW_H / 2 + 20);
  }

  // ---- big map overlay --------------------------------------------------
  if (g.showMap) drawBigMap(ctx, g);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function drawBigMap(ctx, g) {
  ctx.fillStyle = 'rgba(6, 18, 30, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const size = 560;
  const x = (VIEW_W - size) / 2 - 40;
  const y = (VIEW_H - size) / 2;
  ctx.save();
  rr(ctx, x - 14, y - 14, size + 28, size + 28, 14);
  ctx.fillStyle = 'rgba(10, 30, 46, 0.95)';
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.stroke();
  drawMinimap(ctx, g, x, y, size, false);
  ctx.restore();

  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('PULAU RANTAU', x + size + 34, y + 40);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  const lines = [
    'Village — Elder Budi, Siti, Rian',
    'Ancient Ruins — glowing crystal gate',
    'North Beach — a crystal in the sand',
    'South Shore — shells and one crystal',
    'West Forest — quiet trees, one crystal',
    '',
    `Next: ${questNextLabel(g.quest)}`,
    '',
    'M — close map',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, x + size + 34, y + 76 + i * 26);
  });
}

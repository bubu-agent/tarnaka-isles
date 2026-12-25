// Tarnaka Isles — everything drawn over the world: the quest tracker, the
// minimap, stamina and speed, the clock, toasts, prompts, the full map
// overlay (M), and the title / victory screens. Reads the same state the
// world renderer draws; it never changes game state.
import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, COLORS } from './config.js';
import { ISLANDS, LANDMARKS, DOCKS, landmarkById } from './world.js';
import { currentTitle, currentInstruction, QUESTS } from './quest.js';

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(12,32,44,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, state) {
  const mw = 216, mh = 158;
  const x = VIEW_W - mw - 14, y = 14;
  panel(ctx, x, y, mw, mh, 0.78);
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, mw, mh, 10);
  ctx.clip();
  ctx.fillStyle = '#1d6fb8';
  ctx.fillRect(x, y, mw, mh);
  for (const isl of ISLANDS) {
    ctx.fillStyle = '#79c25e';
    ctx.beginPath();
    ctx.ellipse(x + isl.cx * sx, y + isl.cy * sy, isl.rx * sx, isl.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Route: dotted line from the player to the objective.
  const target = state.questTarget;
  const px = x + state.player.x * sx, py = y + state.player.y * sy;
  if (target) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x + target.x * sx, y + target.y * sy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(x + target.x * sx, y + target.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PETA — tekan M', x + 8, y + mh - 8);
}

function drawTracker(ctx, state) {
  const { quests } = state;
  const w = 330;
  panel(ctx, 14, 14, w, 108);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(quests.won ? 'TARNAKA BERSINAR!' : `TUGAS ${Math.min(quests.done + 1, 5)}/5 — ${currentTitle(quests)}`, 28, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(currentInstruction(quests), 28, 60);
  ctx.fillStyle = '#bfe6f2';
  ctx.font = '12px system-ui, sans-serif';
  const carry = quests.carrying ? `Membawa: ${quests.carrying}` : 'Tas kosong — ambil kirimanmu';
  ctx.fillText(carry, 28, 80);
  // Progress pips.
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < quests.done ? '#ffd94d' : 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(30 + i * 18, 100, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(quests.done >= 5 ? 'Beacon terakhir!' : `${quests.done}/5 antar selesai`, 130, 104);
}

function drawStatusBar(ctx, state) {
  const { player, boat } = state;
  const y = VIEW_H - 44;
  panel(ctx, 14, y, 300, 30, 0.78);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  if (player.onBoat) {
    const knots = Math.abs(boat.speed) * 0.045;
    ctx.fillText(`⛵ Layar ${knots.toFixed(1)} knot`, 26, y + 19);
  } else {
    const kmh = player.speed * 0.032;
    ctx.fillText(`🚶 ${player.sprinting ? 'Lari' : 'Jalan'} ${kmh.toFixed(1)} km/j`, 26, y + 19);
  }
  // Stamina bar.
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Stamina', 148, y + 19);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.roundRect(196, y + 8, 96, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.stamina > 30 ? '#7fe3a0' : '#ffb14d';
  ctx.beginPath();
  ctx.roundRect(196, y + 8, 96 * (player.stamina / 100), 12, 6);
  ctx.fill();
}

function drawClock(ctx, state) {
  // dayT 0 = sunrise 06:00, 0.25 = noon, 0.5 = sunset 18:00, 0.75 = midnight.
  const totalMin = Math.floor((((state.dayT + 0.25) % 1) * 24 * 60));
  const hour = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  const label = hour < 5 || hour >= 19 ? '🌙 Malam' : hour < 10 ? '🌅 Pagi' : hour < 15 ? '☀️ Siang' : hour < 18 ? '🌇 Sore' : '🌆 Senja';
  const w = 150;
  panel(ctx, VIEW_W / 2 - w / 2, 14, w, 30, 0.78);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${label} ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`, VIEW_W / 2, 34);
}

function drawPrompt(ctx, state) {
  if (!state.prompt) return;
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = ctx.measureText(state.prompt).width + 34;
  panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 96, w, 36, 0.88);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(state.prompt, VIEW_W / 2, VIEW_H - 72);
}

function drawToast(ctx, state) {
  if (!state.toast || state.toastT <= 0) return;
  ctx.globalAlpha = Math.min(1, state.toastT);
  ctx.font = 'bold 16px system-ui, sans-serif';
  const w = Math.min(VIEW_W - 60, ctx.measureText(state.toast).width + 40);
  panel(ctx, VIEW_W / 2 - w / 2, 64, w, 40, 0.9);
  ctx.fillStyle = '#ffe98a';
  ctx.textAlign = 'center';
  ctx.fillText(state.toast, VIEW_W / 2, 90);
  ctx.globalAlpha = 1;
}

function drawControlsHint(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD jalan · Shift lari · E pakai/naik · M peta · P suara', VIEW_W - 16, VIEW_H - 16);
}

export function drawHUD(ctx, state) {
  drawTracker(ctx, state);
  drawMinimap(ctx, state);
  drawClock(ctx, state);
  drawStatusBar(ctx, state);
  drawPrompt(ctx, state);
  drawToast(ctx, state);
  drawControlsHint(ctx);
}

// --- full map overlay --------------------------------------------------------
export function drawMapOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(6,18,30,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const mw = 860, mh = 620;
  const x = (VIEW_W - mw) / 2, y = (VIEW_H - mh) / 2;
  panel(ctx, x, y, mw, mh, 0.96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PETA TARNAKA ISLES', x + 24, y + 38);
  ctx.fillStyle = '#bfe6f2';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Lima pulau, satu kurir. Garis kuning = rutenya Raka sekarang.', x + 24, y + 60);

  const mapX = x + 24, mapY = y + 76, mapW = 560, mapH = 520;
  const sx = mapW / WORLD_W, sy = mapH / WORLD_H;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapY, mapW, mapH);
  ctx.clip();
  ctx.fillStyle = '#1d6fb8';
  ctx.fillRect(mapX, mapY, mapW, mapH);
  for (const isl of ISLANDS) {
    ctx.fillStyle = '#79c25e';
    ctx.beginPath();
    ctx.ellipse(mapX + isl.cx * sx, mapY + isl.cy * sy, isl.rx * sx, isl.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d79b';
    ctx.beginPath();
    ctx.ellipse(mapX + isl.cx * sx, mapY + isl.cy * sy, isl.rx * sx + 5, isl.ry * sy + 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,60,30,0.85)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isl.name, mapX + isl.cx * sx, mapY + (isl.cy - isl.ry * 0.62) * sy);
  }
  // Docks.
  for (const d of DOCKS) {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(mapX + d.x * sx - 3, mapY + d.y * sy - 3, 6, 6);
  }
  // Route from player to target.
  const target = state.questTarget;
  const px = mapX + state.player.x * sx, py = mapY + state.player.y * sy;
  if (target) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(mapX + target.x * sx, mapY + target.y * sy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Landmarks.
  for (const lm of LANDMARKS) {
    const lx = mapX + lm.x * sx, ly = mapY + lm.y * sy;
    ctx.fillStyle = '#e2603f';
    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(lm.name, lx + 10, ly + 4);
  }
  // Player + boat.
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('RAKA', px + 9, py - 6);
  ctx.restore();

  // Quest list on the right.
  const qx = x + 612, qy = y + 76;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('DAFTAR ANTAR', qx, qy);
  ctx.font = '13px system-ui, sans-serif';
  QUESTS.forEach((q, i) => {
    const done = i < state.quests.done;
    const active = i === state.quests.index && !state.quests.won;
    ctx.fillStyle = done ? '#7fe3a0' : active ? '#ffd94d' : 'rgba(255,255,255,0.65)';
    const yy = qy + 26 + i * 44;
    ctx.fillText(`${done ? '✓' : active ? '►' : '·'} ${q.title}`, qx, yy);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`${q.item} — ${landmarkById(q.from).short} → ${landmarkById(q.to).short}`, qx + 16, yy + 15);
    ctx.font = '13px system-ui, sans-serif';
  });
  const by = qy + 26 + 5 * 44 + 8;
  ctx.fillStyle = state.quests.beaconLit ? '#7fe3a0' : '#ffd94d';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(state.quests.beaconLit ? '✓ Beacon Terakhir menyala' : '★ Beacon Terakhir — Mercusuar', qx, by);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Kendaraan: perahu layar "Layang"', qx, by + 24);
  ctx.fillText('di setiap dermaga — tekan E.', qx, by + 42);
  ctx.fillText('Tekan M untuk menutup peta.', qx, by + 66);
}

// --- screens -------------------------------------------------------------------
function bigTitle(ctx, title, sub, lines, accent) {
  ctx.fillStyle = 'rgba(6,20,34,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, VIEW_W / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(sub, VIEW_W / 2, 292);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#d8ecf5';
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 350 + i * 28));
}

export function drawTitle(ctx, state) {
  bigTitle(ctx, 'TARNAKA ISLES', 'Kurir cahaya antar lima pulau', [
    'Jalan kaki menyusuri pulau, berlayar antar dermaga, antar 5 kiriman,',
    'dan nyalakan beacon terakhir di Mercusuar Lentera.',
    '',
    'WASD / panah — jalan    Shift — lari    E — ambil / antar / naik perahu    M — peta',
    '',
    'Tekan ENTER untuk mulai',
  ], '#ffd94d');
}

export function drawWin(ctx, state) {
  bigTitle(ctx, 'TARNAKA BERSINAR!', 'Semua kiriman sampai. Beacon terakhir menyala.', [
    `Raka menyelesaikan ${state.quests.done} antar dalam satu hari di Tarnaka Isles.`,
    'Cahaya mercusuar kini memandu setiap perahu pulang.',
    '',
    'Tekan ENTER untuk berlayar lagi',
  ], '#7fe3a0');
}

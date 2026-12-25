// Jaksel Nights — everything drawn over the world: the mission tracker,
// the round minimap, location label, money, stamina and speed, the clock,
// toasts, prompts, control chips, the full map overlay (M), and the title /
// victory screens. Reads the same state the world renderer draws; it never
// changes game state.
import { WORLD_W, WORLD_H, VIEW_W, VIEW_H } from './config.js';
import { LANDMARKS, AVENUES, STREETS, landmarkById, zoneOf } from './world.js';
import { currentTitle, currentInstruction, QUESTS, targetDistanceM, formatRupiah } from './quest.js';

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(12,16,24,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// --- round minimap, bottom-right (like the video) ------------------------------
function drawMinimap(ctx, state) {
  const cx = VIEW_W - 104, cy = VIEW_H - 104, r = 88;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#202126';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const sx = (r * 2) / WORLD_W, sy = (r * 2) / WORLD_H;
  const ox = cx - r, oy = cy - r;
  // Roads.
  ctx.strokeStyle = '#4a4b52';
  ctx.lineWidth = 5;
  for (const ax of AVENUES) {
    ctx.beginPath(); ctx.moveTo(ox + ax * sx, oy); ctx.lineTo(ox + ax * sx, oy + r * 2); ctx.stroke();
  }
  for (const s of STREETS) {
    ctx.beginPath(); ctx.moveTo(ox, oy + s * sy); ctx.lineTo(ox + r * 2, oy + s * sy); ctx.stroke();
  }
  // Landmarks.
  for (const lm of LANDMARKS) {
    ctx.fillStyle = lm.kind === 'mall' ? '#ff2e2e' : '#e2603f';
    ctx.beginPath(); ctx.arc(ox + lm.x * sx, oy + lm.y * sy, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // Route: dotted line from the player to the photo target.
  const target = state.questTarget;
  const px = ox + state.player.x * sx, py = oy + state.player.y * sy;
  if (target) {
    const door = target.door || target;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(ox + door.x * sx, oy + door.y * sy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(ox + door.x * sx, oy + door.y * sy, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  // Player arrow (gold dot + arrow), rotated by heading.
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.player.heading);
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(8, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  // Ring, north marker, and location label to the left of the circle.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r + 18);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('JAKARTA SELATAN', cx - r - 12, cy - 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(zoneOf(state.player.x, state.player.y), cx - r - 12, cy + 14);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('PETA — tekan M', cx - r - 12, cy + 32);
}

function drawTracker(ctx, state) {
  const { quests } = state;
  const w = 360;
  panel(ctx, 14, 14, w, 140);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('+62 BLOK M', 28, 36);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(quests.won ? 'ALBUM LENGKAP!' : `${currentTitle(quests)} — ${quests.done}/5`, 28, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px system-ui, sans-serif';
  let line = currentInstruction(quests);
  if (!quests.won) {
    const dist = targetDistanceM(quests, state.player.x, state.player.y);
    line += ` — ${dist} m`;
  }
  ctx.fillText(line, 28, 80);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(formatRupiah(quests.rupiah), 28, 104);
  ctx.fillStyle = '#bfe6f2';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Kamera siap — dekati landmarknya', 130, 104);
  // Progress pips.
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < quests.done ? '#ffd94d' : 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(30 + i * 18, 128, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(quests.done >= 5 ? 'Foto terakhir di Taman!' : `${quests.done}/5 foto selesai`, 130, 132);
}

function drawStatusBar(ctx, state) {
  const { player, car } = state;
  const y = VIEW_H - 44;
  panel(ctx, VIEW_W / 2 - 170, y, 340, 30, 0.78);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  if (player.inCar) {
    const kmh = Math.abs(car.speed) * 0.09;
    ctx.fillText(`🚗 Nyetir ${kmh.toFixed(0)} km/j`, VIEW_W / 2 - 158, y + 19);
  } else {
    const kmh = player.speed * 0.032;
    ctx.fillText(`🚶 ${player.sprinting ? 'Lari' : 'Jalan'} ${kmh.toFixed(1)} km/j`, VIEW_W / 2 - 158, y + 19);
  }
  // Stamina bar.
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Stamina', VIEW_W / 2 + 72, y + 19);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.roundRect(VIEW_W / 2 + 118, y + 8, 46, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.stamina > 30 ? '#7fe3a0' : '#ffb14d';
  ctx.beginPath();
  ctx.roundRect(VIEW_W / 2 + 118, y + 8, 46 * (player.stamina / 100), 12, 6);
  ctx.fill();
}

function drawClock(ctx, state) {
  // Top-right, like the video: the money, then the game clock "19.38 WIB".
  // dayT 0 = sunrise 06:00, 0.25 = noon, 0.5 = sunset 18:00, 0.75 = midnight.
  const totalMin = Math.floor((((state.dayT + 0.25) % 1) * 24 * 60));
  const hour = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  const icon = hour < 5 || hour >= 19 ? '🌙' : hour < 10 ? '🌅' : hour < 15 ? '☀️' : hour < 18 ? '🌇' : '🌆';
  const text = `${formatRupiah(state.quests.rupiah)}  ·  ${icon} ${String(hour).padStart(2, '0')}.${String(min).padStart(2, '0')} WIB`;
  ctx.font = 'bold 13px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  panel(ctx, VIEW_W - 14 - w, 14, w, 30, 0.78);
  ctx.fillStyle = '#ffd94d';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W - 14 - w / 2, 34);
}

/** Top-centre hint banner, like the video's control banner. */
function drawHintBanner(ctx, state) {
  ctx.font = '12px system-ui, sans-serif';
  const text = 'Shift lari  ·  E pukul  ·  F naik kendaraan';
  const w = ctx.measureText(text).width + 28;
  panel(ctx, VIEW_W / 2 - w / 2, 14, w, 28, 0.7);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, 32);
}

/** The arrest speech bubble: white bubble, police behind, hands up. */
function drawArrestBubble(ctx, state) {
  if (!state.police || state.police.mode !== 'arrest') return;
  ctx.font = 'bold 19px system-ui, sans-serif';
  const text = 'Diam! Tangan ke belakang!';
  const w = ctx.measureText(text).width + 44;
  const x = VIEW_W / 2 - w / 2, y = 120;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 44, 12);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 10, y + 44);
  ctx.lineTo(VIEW_W / 2 + 10, y + 44);
  ctx.lineTo(VIEW_W / 2, y + 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, y + 29);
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

function drawFlash(ctx, state) {
  if (!state.flashT || state.flashT <= 0) return;
  ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, state.flashT * 3)})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function chipWidth(ctx, key, label) {
  ctx.font = 'bold 12px system-ui, sans-serif';
  const kw = ctx.measureText(key).width + 14;
  ctx.font = '12px system-ui, sans-serif';
  return kw + ctx.measureText(label).width + 16;
}

function drawChip(ctx, x, y, key, label) {
  const w = chipWidth(ctx, key, label);
  panel(ctx, x, y, w, 28, 0.85);
  ctx.font = 'bold 12px system-ui, sans-serif';
  const kw = ctx.measureText(key).width + 14;
  ctx.fillStyle = '#ffd94d';
  ctx.textAlign = 'left';
  ctx.fillText(key, x + 8, y + 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(label, x + 8 + kw + 4, y + 18);
  return w;
}

function drawControlsHint(ctx) {
  // Bottom-left, two rows (the minimap now sits bottom-right, like the video).
  const y1 = VIEW_H - 66, y2 = VIEW_H - 32;
  let x = 16;
  drawChip(ctx, x, y2, 'M', 'Peta & misi');
  const chips = [['WASD', 'Jalan'], ['F', 'Kendaraan'], ['E', 'Pukul'], ['Layar penuh', '']];
  for (const [key, label] of chips) {
    const w = drawChip(ctx, x, y1, key, label);
    x += w + 8;
  }
}

export function drawHUD(ctx, state) {
  // Clear every frame: the 2D canvas keeps its previous content otherwise,
  // so a one-frame effect (like the photo flash) would paint over the
  // screen forever.
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawTracker(ctx, state);
  drawMinimap(ctx, state);
  drawClock(ctx, state);
  drawHintBanner(ctx, state);
  drawStatusBar(ctx, state);
  drawPrompt(ctx, state);
  drawToast(ctx, state);
  drawArrestBubble(ctx, state);
  drawFlash(ctx, state);
  drawControlsHint(ctx);
}

// --- full map overlay --------------------------------------------------------
export function drawMapOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(6,12,20,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const mw = 860, mh = 620;
  const x = (VIEW_W - mw) / 2, y = (VIEW_H - mh) / 2;
  panel(ctx, x, y, mw, mh, 0.96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PETA JAKARTA SELATAN', x + 24, y + 38);
  ctx.fillStyle = '#bfe6f2';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Blok M, Melawai, Senayan sampai Kemang. Garis kuning = rute Dika sekarang.', x + 24, y + 60);

  const mapX = x + 24, mapY = y + 76, mapW = 560, mapH = 520;
  const sx = mapW / WORLD_W, sy = mapH / WORLD_H;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapY, mapW, mapH);
  ctx.clip();
  ctx.fillStyle = '#2b2c31';
  ctx.fillRect(mapX, mapY, mapW, mapH);
  // Roads.
  ctx.strokeStyle = '#55565c';
  ctx.lineWidth = 5;
  for (const ax of AVENUES) {
    ctx.beginPath(); ctx.moveTo(mapX + ax * sx, mapY); ctx.lineTo(mapX + ax * sx, mapY + mapH); ctx.stroke();
  }
  for (const s of STREETS) {
    ctx.beginPath(); ctx.moveTo(mapX, mapY + s * sy); ctx.lineTo(mapX + mapW, mapY + s * sy); ctx.stroke();
  }
  // Route from player to target.
  const target = state.questTarget;
  const px = mapX + state.player.x * sx, py = mapY + state.player.y * sy;
  if (target) {
    const door = target.door || target;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(mapX + door.x * sx, mapY + door.y * sy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Landmarks.
  for (const lm of LANDMARKS) {
    const lx = mapX + lm.x * sx, ly = mapY + lm.y * sy;
    ctx.fillStyle = '#ff2e2e';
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
  // Player.
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('DIKA', px + 9, py - 6);
  ctx.restore();

  // Mission list on the right.
  const qx = x + 612, qy = y + 76;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('DAFTAR FOTO', qx, qy);
  ctx.font = '13px system-ui, sans-serif';
  QUESTS.forEach((q, i) => {
    const done = i < state.quests.done;
    const active = i === state.quests.index && !state.quests.won;
    ctx.fillStyle = done ? '#7fe3a0' : active ? '#ffd94d' : 'rgba(255,255,255,0.65)';
    const yy = qy + 26 + i * 44;
    ctx.fillText(`${done ? '✓' : active ? '►' : '·'} ${q.title}`, qx, yy);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`${done ? 'Sudah difoto' : 'Rp45.000'} — ${landmarkById(q.target).short}`, qx + 16, yy + 15);
    ctx.font = '13px system-ui, sans-serif';
  });
  const by = qy + 26 + 5 * 44 + 8;
  ctx.fillStyle = state.quests.won ? '#7fe3a0' : '#ffd94d';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(state.quests.won ? '✓ Album lengkap!' : '★ Foto terakhir — Taman Kemang', qx, by);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Kendaraan: mobil biru di Blok M — tekan F.', qx, by + 24);
  ctx.fillText('E pukul · M tutup peta · P suara.', qx, by + 42);
  ctx.fillText(`Uang: ${formatRupiah(state.quests.rupiah)}`, qx, by + 66);
}

// --- screens -------------------------------------------------------------------
function bigTitle(ctx, title, sub, lines, accent) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(6,12,20,0.55)';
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
  bigTitle(ctx, '+62 BLOK M', 'MENYIAPKAN SIANG', [
    'JAKSEL NIGHTS — Sore di Melawai: foto 5 landmark Jakarta Selatan,',
    'jalan kaki menyusuri Blok M, naik mobil antar distrik, lengkapi albumnya.',
    'Total hadiah foto: Rp225.000. Hati-hati: pukul orang, polisi datang!',
    '',
    'WASD — jalan    Shift — lari    F — naik/turun mobil    E — pukul    M — peta',
    '',
    'Tekan ENTER untuk mulai',
  ], '#ff2e2e');
}

export function drawWin(ctx, state) {
  bigTitle(ctx, 'ALBUM LENGKAP!', 'Semua foto Sore di Melawai sudah diambil.', [
    `Dika memotret 5 landmark dan mengumpulkan ${formatRupiah(state.quests.rupiah)}.`,
    'Blok M Square, Terminal, Bakso Solo, Sate Ayam, Stadion — semua ada.',
    '',
    'Tekan ENTER untuk jalan-jalan lagi',
  ], '#7fe3a0');
}

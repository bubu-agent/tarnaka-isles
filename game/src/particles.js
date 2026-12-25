// Jaksel Nights — particles: photo sparkles, exhaust smoke, dust from a
// punch, leaves on the wind, and the golden flash of a taken photo. One
// list, one update, one draw; the world spawns them, this file owns their life.
export function newParticles() {
  return [];
}

export function spawn(list, kind, x, y, n = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 12 + Math.random() * 46;
    list.push({
      kind, x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'sparkle' ? 22 : 0),
      life: 0, max: 0.7 + Math.random() * 0.9,
      size: 2 + Math.random() * 3.5,
      hue: Math.random(),
    });
  }
  if (list.length > 420) list.splice(0, list.length - 420);
}

export function updateParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.max) { list.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'sparkle') p.vy -= 14 * dt;
    if (p.kind === 'petal') { p.vx += Math.sin(p.life * 5 + p.hue * 9) * 12 * dt; p.vy += 8 * dt; }
    if (p.kind === 'firefly') {
      p.vx += Math.sin(p.life * 3 + p.hue * 20) * 26 * dt;
      p.vy += Math.cos(p.life * 2.4 + p.hue * 14) * 26 * dt;
    }
  }
}

export function drawParticles(ctx, list, camX, camY) {
  for (const p of list) {
    const t = 1 - p.life / p.max;
    const sx = p.x - camX, sy = p.y - camY;
    if (p.kind === 'sparkle') {
      ctx.globalAlpha = t;
      ctx.fillStyle = '#c9f6ff';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * t + 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.4 * t, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spray') {
      ctx.globalAlpha = t * 0.8;
      ctx.fillStyle = '#dff4fb';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * t, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'petal') {
      ctx.globalAlpha = t * 0.9;
      ctx.fillStyle = '#ff9ec4';
      ctx.beginPath();
      ctx.ellipse(sx, sy, p.size, p.size * 0.55, p.life * 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'firefly') {
      ctx.globalAlpha = t * (0.5 + 0.5 * Math.sin(p.life * 9 + p.hue * 30));
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'beam') {
      ctx.globalAlpha = t * 0.9;
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * (1 + p.life), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust' || p.kind === 'smoke') {
      ctx.globalAlpha = t * 0.55;
      ctx.fillStyle = p.kind === 'dust' ? '#c9b896' : '#55565c';
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * (1 + p.life * 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

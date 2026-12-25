// Jaksel Nights — 3D city rendering (three.js, low-poly Jakarta dusk).
// The world logic (streets, districts, missions, movement, collision) lives
// in world.js: world (x, y) maps to three (x, height, y), so "north" is -z.
// The HUD stays a 2D canvas on top; this file only draws the 3D world.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD_W, WORLD_H, VIEW_W, VIEW_H } from './config.js';
import {
  AVENUES, STREETS, ROAD_W, LANDMARKS, BUILDINGS, LAMPS, POLES, TREES, CARTS, SHOPS,
} from './world.js';
import { PARKED_CARS, TRAFFIC } from './car.js';
import { currentTarget } from './quest.js';

export function daylightOf(dayT) {
  return 0.5 + 0.5 * Math.cos((dayT - 0.25) * Math.PI * 2);
}

let renderer = null;
let scene = null;
let camera = null;
let sun = null;
let hemi = null;
let stars = null;
let marker = null;
let markerBeam = null;
let albumGlow = null;
let carGroups = {};
let trafficGroups = [];
let rakaGroup = null;
let rakaParts = null;
let policeGroup = null;
let policeParts = null;
let pedGroups = [];
let lampBulbs = null;
let camInit = false;
let particleSystems = {};

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _euler = new THREE.Euler();

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, flatShading: true, ...opts });
}
function basic(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, ...opts });
}

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  return m;
}
function cone(r, h, color, x = 0, y = 0, z = 0, seg = 6, opts) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color, opts));
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 10, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
  m.position.set(x, y, z);
  return m;
}

// --- canvas textures ----------------------------------------------------------
function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A sign board: big text on a coloured panel, emissive at night. The font
 * shrinks to fit, so long shop names ("Koleksi Kemeja Vintage") stay on
 * the board instead of clipping. */
function makeSignTexture(text, bg, fg, sub = '') {
  const tex = canvasTexture(512, 128, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 128);
    c.strokeStyle = fg;
    c.lineWidth = 6;
    c.strokeRect(4, 4, 504, 120);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 64;
    c.font = `bold ${size}px system-ui, sans-serif`;
    while (size > 20 && c.measureText(text).width > 496) {
      size -= 4;
      c.font = `bold ${size}px system-ui, sans-serif`;
    }
    c.fillText(text, 256, sub ? 52 : 66);
    if (sub) {
      let subSize = 30;
      c.font = `bold ${subSize}px system-ui, sans-serif`;
      while (subSize > 16 && c.measureText(sub).width > 496) {
        subSize -= 2;
        c.font = `bold ${subSize}px system-ui, sans-serif`;
      }
      c.fillText(sub, 256, 102);
    }
  });
  return tex;
}

/** Building facade: dark concrete with a grid of windows, some lit. */
function makeFacadeTexture(base, litRatio, seed) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return canvasTexture(128, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 128, 256);
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 4; col++) {
        const lit = rnd() < litRatio;
        c.fillStyle = lit ? '#ffd94d' : '#20242e';
        c.fillRect(10 + col * 30, 10 + row * 24, 18, 14);
      }
    }
  });
}

/** Red-white checker, like the Blok M Square tower in the video. */
function makeCheckerTexture(c1, c2) {
  const tex = canvasTexture(128, 128, (c) => {
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        c.fillStyle = (row + col) % 2 ? c1 : c2;
        c.fillRect(col * 32, row * 32, 32, 32);
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

// --- people -------------------------------------------------------------------
// Dika: black jacket, dark pants, short black hair, brown crossbody bag.
// Arms pivot at the shoulder so a punch (E) can swing the right arm
// forward — and both can rise when the police arrest you.
function makePerson(shirt, pants, scale = 1, opts = {}) {
  const g = new THREE.Group();
  const skin = 0xf2c184;
  // Shadow.
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(13, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.6;
  g.add(sh);
  // Legs (pivot at the hip: geometry translated down so rotation swings).
  const legGeo = new THREE.BoxGeometry(5.5, 15, 5.5);
  legGeo.translate(0, -7.5, 0);
  const legL = new THREE.Mesh(legGeo, mat(pants));
  legL.position.set(-4, 15, 0);
  const legR = new THREE.Mesh(legGeo, mat(pants));
  legR.position.set(4, 15, 0);
  g.add(legL, legR);
  // Body (jacket) + arms.
  const body = box(17, 18, 10, shirt, 0, 24, 0);
  g.add(body);
  const armGeo = new THREE.BoxGeometry(4.5, 15, 4.5);
  armGeo.translate(0, -7.5, 0);
  const armL = new THREE.Mesh(armGeo, mat(shirt));
  armL.position.set(-11, 32, 0);
  const armR = new THREE.Mesh(armGeo, mat(shirt));
  armR.position.set(11, 32, 0);
  g.add(armL, armR);
  // Head + hair.
  const head = new THREE.Mesh(new THREE.SphereGeometry(8.5, 10, 8), mat(skin));
  head.position.set(0, 40, 0);
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(8.8, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(0x1c1c1c));
  hair.position.set(0, 42, 0);
  g.add(hair);
  if (opts.bag) {
    // Brown crossbody bag: pouch on the left hip + a strap over the chest.
    const pouch = box(9, 11, 4, 0x8a5a33, -11, 20, 2);
    g.add(pouch);
    const strap = box(2, 22, 1, 0x6b4423, 2, 28, 5.5);
    strap.rotation.z = 0.55;
    g.add(strap);
  }
  if (opts.cap) {
    // Police cap: dark-blue crown + a short brim at the front.
    const crown = cyl(9, 9.5, 5, opts.cap, 0, 48, 0, 10);
    g.add(crown);
    const brim = box(12, 1.5, 7, 0x101418, 0, 45.5, 8);
    g.add(brim);
  }
  if (opts.shirtText) {
    // Printed tee (anak skena): the words sit on the chest.
    const tex = canvasTexture(256, 64, (c) => {
      c.fillStyle = '#141414';
      c.font = 'bold 40px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(opts.shirtText, 128, 34);
    });
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3.5),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    label.position.set(0, 26, 5.3);
    g.add(label);
  }
  g.scale.setScalar(scale);
  return { group: g, legL, legR, body, head, armL, armR };
}

// --- cars ---------------------------------------------------------------------
function makeCarMesh(color) {
  const g = new THREE.Group();
  // Body along +x (front at +x), low MPV shape like an Avanza.
  g.add(box(72, 14, 34, color, 0, 10, 0));
  g.add(box(40, 13, 30, 0x2b3a55, -4, 22, 0));
  g.add(box(30, 3, 32, color, -2, 30, 0));
  for (const [wx, wz] of [[-24, -17], [24, -17], [-24, 17], [24, 17]]) {
    const wheel = cyl(7, 7, 5, 0x1c1c1c, wx, 7, wz, 8);
    wheel.rotation.x = Math.PI / 2;
    g.add(wheel);
  }
  // Headlights + taillights (emissive so they glow at night).
  const hl = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 8), mat(0xfff6c0, { emissive: 0xfff6c0, emissiveIntensity: 1.4 }));
  hl.position.set(37, 10, -10);
  g.add(hl);
  const hl2 = hl.clone();
  hl2.position.z = 10;
  g.add(hl2);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 8), mat(0xff2e2e, { emissive: 0xff2e2e, emissiveIntensity: 1.2 }));
  tl.position.set(-37, 10, -10);
  g.add(tl);
  const tl2 = tl.clone();
  tl2.position.z = 10;
  g.add(tl2);
  // Shadow.
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(36, 14),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.scale.set(1.4, 1, 1);
  sh.position.y = 0.5;
  g.add(sh);
  return g;
}

/** A motorbike: slim body, two wheels, a small headlight. */
function makeMotorMesh(color) {
  const g = new THREE.Group();
  g.add(box(44, 8, 10, color, 0, 12, 0));
  g.add(box(16, 10, 9, 0x2b3a55, 2, 20, 0));
  for (const [wx] of [[-16], [16]]) {
    const wheel = cyl(7, 7, 3, 0x1c1c1c, wx, 7, 0, 8);
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);
  }
  const hl = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 5), mat(0xfff6c0, { emissive: 0xfff6c0, emissiveIntensity: 1.4 }));
  hl.position.set(23, 12, 0);
  g.add(hl);
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(20, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.scale.set(1.6, 1, 1);
  sh.position.y = 0.5;
  g.add(sh);
  return g;
}

/** A street-front shop: box, awning, and a sign facing the street. */
function makeShop(shop) {
  const g = new THREE.Group();
  g.add(box(shop.hw * 2, 56, shop.hd * 2, 0x8a8f9a, 0, 28, 0));
  g.add(box(shop.hw * 2 + 6, 4, shop.hd * 2 + 6, shop.color, 0, 58, 0));
  const signTex = makeSignTexture(shop.name, '#101418', '#ffffff', shop.sub);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(110, 28), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 42, -shop.hd - 1);
  sign.rotation.y = Math.PI;
  g.add(sign);
  return g;
}

// --- landmarks ------------------------------------------------------------------
function makeMall() {
  const g = new THREE.Group();
  // Main block: 340 wide, 170 tall, 220 deep — the red-white checkered
  // tower from the video.
  const checker = makeCheckerTexture('#d92b2b', '#f2ede4');
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(340, 170, 220),
    new THREE.MeshStandardMaterial({ map: checker, roughness: 0.9, metalness: 0.05 }),
  );
  block.position.set(0, 85, 0);
  g.add(block);
  const glass = box(300, 90, 6, 0x2b3a55, 0, 60, 112, { roughness: 0.2, metalness: 0.4 });
  g.add(glass);
  const roofSlab = box(350, 8, 230, 0x6f7480, 0, 174, 0);
  g.add(roofSlab);
  // Red neon sign: BLOK M SQUARE, front face.
  const signTex = makeSignTexture('BLOK M SQUARE', '#1c0a0a', '#ff2e2e');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 75),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  sign.position.set(0, 140, 114);
  g.add(sign);
  // Roof sign: BLOK M.
  const topTex = makeSignTexture('BLOK M', '#1c0a0a', '#ff5fa2');
  const top = new THREE.Mesh(new THREE.PlaneGeometry(180, 45), new THREE.MeshBasicMaterial({ map: topTex }));
  top.position.set(0, 205, 0);
  top.rotation.x = 0;
  g.add(top);
  // Entrance canopy + plaza.
  g.add(box(120, 6, 40, 0x3a3f4a, 0, 26, 130));
  for (const [dx] of [[-50], [50]]) {
    g.add(cyl(2, 2, 26, 0x3a3f4a, dx, 13, 148, 6));
  }
  return g;
}

function makeTerminal() {
  const g = new THREE.Group();
  g.add(box(260, 46, 180, 0x8a8f9a, 0, 23, 0));
  const roofSlab = box(270, 6, 190, 0x5a5e68, 0, 49, 0);
  g.add(roofSlab);
  const signTex = makeSignTexture('TERMINAL BLOK M', '#101418', '#ffd94d');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(220, 55), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 78, 92);
  g.add(sign);
  // Two parked buses.
  for (const [dx, color] of [[-70, 0x2b7fd4], [70, 0x3fae8a]]) {
    const bus = new THREE.Group();
    bus.add(box(90, 26, 30, color, 0, 16, 0));
    bus.add(box(70, 12, 28, 0x2b3a55, -4, 34, 0));
    for (const [wx, wz] of [[-30, -15], [30, -15], [-30, 15], [30, 15]]) {
      const wheel = cyl(7, 7, 4, 0x1c1c1c, wx, 7, wz, 8);
      wheel.rotation.x = Math.PI / 2;
      bus.add(wheel);
    }
    bus.position.set(dx, 0.4, 130);
    g.add(bus);
  }
  return g;
}

function makeStall(name, bg, fg) {
  const g = new THREE.Group();
  // Counter + striped awning.
  g.add(box(64, 26, 40, 0x8a5a33, 0, 13, 0));
  g.add(box(70, 4, 46, 0xf7ead0, 0, 30, 0));
  for (let i = 0; i < 5; i++) {
    g.add(box(14, 4.5, 46, i % 2 ? 0xe2603f : 0xf7ead0, -28 + i * 14, 30, 0));
  }
  for (const [dx] of [[-30], [30]]) {
    g.add(cyl(2, 2, 30, 0x5a3a22, dx, 15, -18, 6));
  }
  // Sign board.
  const signTex = makeSignTexture(name, bg, fg);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(120, 30), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 52, 0);
  g.add(sign);
  // Steamer pots.
  g.add(cyl(8, 8, 10, 0xb8bcc4, -16, 35, 0, 10));
  g.add(cyl(8, 8, 10, 0x9aa0ab, 14, 35, 0, 10));
  return g;
}

function makeStadium() {
  const g = new THREE.Group();
  // Oval bowl: scaled cylinder, open top with a field.
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(150, 160, 90, 24),
    mat(0xcfd4da, { roughness: 0.9 }),
  );
  bowl.position.y = 45;
  bowl.scale.set(1.25, 1, 1);
  g.add(bowl);
  const field = new THREE.Mesh(new THREE.CircleGeometry(120, 24), mat(0x4d8f4a));
  field.rotation.x = -Math.PI / 2;
  field.scale.set(1.25, 1, 1);
  field.position.y = 92;
  g.add(field);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(150, 4, 8, 32), mat(0xff2e2e));
  ring.rotation.x = Math.PI / 2;
  ring.scale.set(1.25, 1, 1);
  ring.position.y = 92;
  g.add(ring);
  // Floodlight poles.
  for (const [dx, dz] of [[-170, -130], [170, -130], [-170, 130], [170, 130]]) {
    const pole = new THREE.Group();
    pole.add(cyl(3, 4, 150, 0x3a3f4a, 0, 75, 0, 6));
    const head = box(30, 14, 6, 0x2b2f38, 0, 155, 0);
    pole.add(head);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(26, 10, 2),
      mat(0xfff6c0, { emissive: 0xfff6c0, emissiveIntensity: 1.6 }),
    );
    lamp.position.set(0, 155, 4);
    pole.add(lamp);
    pole.position.set(dx, 0.4, dz);
    g.add(pole);
  }
  return g;
}

function makePark() {
  const g = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.CircleGeometry(190, 24), mat(0x4d8f4a));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = 0.6;
  g.add(grass);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(46, 16), mat(0x1d6fb8));
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(60, 0.8, -40);
  g.add(pond);
  for (const [dx, dz] of [[-90, 60], [90, 80], [-60, -90], [110, -60]]) {
    const bench = new THREE.Group();
    bench.add(box(40, 4, 14, 0x8a5a33, 0, 8, 0));
    bench.add(box(40, 12, 3, 0x8a5a33, 0, 16, -6));
    bench.position.set(dx, 0.4, dz);
    g.add(bench);
  }
  return g;
}

// --- instanced scatter -------------------------------------------------------
function instanced(geo, material, items, place) {
  const im = new THREE.InstancedMesh(geo, material, items.length);
  const col = new THREE.Color();
  items.forEach((it, i) => {
    place(it, _v, _q, _s, col, i);
    _m.compose(_v, _q, _s);
    im.setMatrixAt(i, _m);
    if (col) im.setColorAt(i, col);
  });
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  return im;
}

// --- scene build ---------------------------------------------------------------
function buildScene(state) {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7fb8e8);
  scene.fog = new THREE.Fog(0x7fb8e8, 1200, 4200);

  hemi = new THREE.HemisphereLight(0xbfd9ff, 0x3f3a36, 0.95);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
  sun.position.set(800, 900, 400);
  scene.add(sun);
  scene.add(sun.target);

  // Ground: concrete base for the whole city.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W + 600, WORLD_H + 600),
    mat(0x55565c, { roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  scene.add(ground);

  // Roads: dark asphalt planes.
  for (const ax of AVENUES) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, WORLD_H), mat(0x26272c, { roughness: 1 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(ax, 0.3, WORLD_H / 2);
    scene.add(road);
  }
  for (const sy of STREETS) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W, ROAD_W), mat(0x26272c, { roughness: 1 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(WORLD_W / 2, 0.3, sy);
    scene.add(road);
  }
  // Dashed centre lines (yellow) along every road.
  const dashTex = canvasTexture(64, 8, (c) => {
    c.fillStyle = '#e8c33c';
    c.fillRect(0, 0, 36, 8);
  });
  dashTex.wrapS = THREE.RepeatWrapping;
  for (const ax of AVENUES) {
    const t = dashTex.clone();
    t.needsUpdate = true;
    t.repeat.set(1, WORLD_H / 90);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(5, WORLD_H),
      new THREE.MeshBasicMaterial({ map: t }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(ax, 0.45, WORLD_H / 2);
    scene.add(line);
  }
  for (const sy of STREETS) {
    const t = dashTex.clone();
    t.needsUpdate = true;
    t.repeat.set(WORLD_W / 90, 1);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_W, 5),
      new THREE.MeshBasicMaterial({ map: t }),
    );
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.PI / 2;
    line.position.set(WORLD_W / 2, 0.45, sy);
    scene.add(line);
  }
  // Zebra crossings at every intersection.
  const zebraTex = canvasTexture(128, 64, (c) => {
    c.fillStyle = '#d8d8d0';
    for (let i = 0; i < 6; i++) c.fillRect(6 + i * 21, 0, 11, 64);
  });
  for (const ax of AVENUES) {
    for (const sy of STREETS) {
      const z = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_W, 46),
        new THREE.MeshBasicMaterial({ map: zebraTex, transparent: true }),
      );
      z.rotation.x = -Math.PI / 2;
      z.position.set(ax, 0.5, sy - ROAD_W / 2 - 26);
      scene.add(z);
    }
  }

  // Buildings with window facades.
  const facades = [
    makeFacadeTexture('#8a8f9a', 0.35, 11),
    makeFacadeTexture('#7d8290', 0.5, 23),
    makeFacadeTexture('#9aa0ab', 0.25, 37),
  ];
  for (const b of BUILDINGS) {
    const tex = facades[Math.floor(b.hue * facades.length) % facades.length];
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.05 }),
    );
    mesh.position.set(b.x, b.h / 2, b.y);
    scene.add(mesh);
    const roof = box(b.w + 6, 6, b.d + 6, 0x5a5e68, b.x, b.h + 3, b.y);
    scene.add(roof);
  }

  // Landmarks.
  for (const lm of LANDMARKS) {
    let g;
    if (lm.kind === 'mall') g = makeMall();
    else if (lm.kind === 'terminal') g = makeTerminal();
    else if (lm.kind === 'stall') g = makeStall(lm.id === 'bakso' ? 'BAKSO SOLO' : 'SATE AYAM', lm.id === 'bakso' ? '#7a1010' : '#3a2a10', '#ffffff');
    else if (lm.kind === 'stadium') g = makeStadium();
    else g = makePark();
    g.position.set(lm.x, 0.4, lm.y);
    scene.add(g);
    const label = makeTextSprite(lm.name);
    label.position.set(lm.x, lm.kind === 'mall' ? 260 : lm.kind === 'stadium' ? 220 : 120, lm.y);
    scene.add(label);
  }

  // Food carts.
  for (const cart of CARTS) {
    const g = new THREE.Group();
    g.add(box(30, 16, 20, cart.kind === 'kopi' ? 0x3a2a1a : 0x8a5a33, 0, 8, 0));
    g.add(box(34, 3, 24, 0xe2603f, 0, 18, 0));
    g.add(cyl(2, 2, 20, 0x5a3a22, -14, 10, 0, 6));
    g.add(cyl(2, 2, 20, 0x5a3a22, 14, 10, 0, 6));
    g.position.set(cart.x, 0.4, cart.y);
    scene.add(g);
  }

  // Street-front shops along the Blok M street (Phone Store, Vintage,
  // Roti & Kopi PASTRY, Apotek).
  for (const shop of SHOPS) {
    const g = makeShop(shop);
    g.position.set(shop.x, 0.4, shop.y);
    scene.add(g);
  }

  // Street lamps (instanced poles + bulbs).
  const poleGeo = new THREE.CylinderGeometry(1.5, 2, 46, 6);
  const poleMat = mat(0x3a3f4a);
  scene.add(instanced(poleGeo, poleMat, LAMPS, (l, v, q, s) => { v.set(l.x, 23, l.y); q.identity(); s.set(1, 1, 1); }));
  const bulbGeo = new THREE.SphereGeometry(5, 8, 6);
  const bulbMat = mat(0xffe9a3, { emissive: 0xffe9a3, emissiveIntensity: 1.2 });
  lampBulbs = instanced(bulbGeo, bulbMat, LAMPS, (l, v, q, s) => { v.set(l.x, 48, l.y); q.identity(); s.set(1, 1, 1); });
  scene.add(lampBulbs);
  // Power poles along the main avenue.
  scene.add(instanced(
    new THREE.CylinderGeometry(2.5, 3.5, 90, 6), mat(0x5a3a22),
    POLES, (p, v, q, s) => { v.set(p.x, 45, p.y); q.identity(); s.set(1, 1, 1); },
  ));
  scene.add(instanced(
    new THREE.BoxGeometry(52, 4, 4), mat(0x5a3a22),
    POLES, (p, v, q, s) => { v.set(p.x, 82, p.y); q.identity(); s.set(1, 1, 1); },
  ));

  // Trees (instanced trunks + canopies).
  scene.add(instanced(
    new THREE.CylinderGeometry(2.5, 4, 14, 5), mat(0xffffff),
    TREES, (t, v, q, s, c) => { v.set(t.x, 7.4, t.y); q.identity(); s.set(t.s, t.s, t.s); c.set(0x6b4423); },
  ));
  scene.add(instanced(
    new THREE.SphereGeometry(14, 8, 6), mat(0xffffff),
    TREES, (t, v, q, s, c) => { v.set(t.x, 22 * t.s, t.y); q.identity(); s.set(t.s, t.s, t.s); c.set(0x2f7d32); },
  ));

  // Objective marker: golden diamond + light column over the target door.
  marker = new THREE.Group();
  const dia = new THREE.Mesh(new THREE.OctahedronGeometry(16), mat(0xffd94d, { emissive: 0xffd94d, emissiveIntensity: 1 }));
  marker.add(dia);
  markerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 7, 180, 8, 1, true),
    basic(0xffd94d, { transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  markerBeam.position.y = 30;
  marker.add(markerBeam);
  scene.add(marker);
  // Golden glow at Blok M Square when the album is complete.
  albumGlow = new THREE.Mesh(
    new THREE.SphereGeometry(60, 12, 10),
    basic(0xffe98a, { transparent: true, opacity: 0 }),
  );
  const bm = LANDMARKS.find((l) => l.id === 'blokm');
  albumGlow.position.set(bm.x, 130, bm.y);
  scene.add(albumGlow);

  // Cars: parked (drivable) + traffic.
  carGroups = {};
  for (const pc of PARKED_CARS) {
    const g = makeCarMesh(pc.color);
    g.position.set(pc.x, 0.4, pc.y);
    g.rotation.y = -pc.angle;
    scene.add(g);
    carGroups[pc.id] = g;
  }
  trafficGroups = TRAFFIC.map((t) => {
    const g = t.motor ? makeMotorMesh(t.color) : makeCarMesh(t.color);
    g.position.set(t.x, 0.4, t.y);
    g.rotation.y = -t.angle;
    scene.add(g);
    return g;
  });
  // A parked motorbike by the terminal, like the ones in the video.
  const parkedMotor = makeMotorMesh(0xd94f3d);
  parkedMotor.position.set(1980, 0.4, 1075);
  parkedMotor.rotation.y = -Math.PI / 2;
  scene.add(parkedMotor);

  // Dika: black jacket, dark pants, brown crossbody bag.
  const dika = makePerson(0x141414, 0x2b2f38, 1.15, { bag: true });
  rakaGroup = dika.group;
  rakaParts = dika;
  scene.add(rakaGroup);
  pedGroups = state.pedestrians.map((v) => {
    const p = makePerson(v.shirt, v.pants, 0.95, v.shirtText ? { shirtText: v.shirtText } : {});
    p.group.position.set(v.x, 0.4, v.y);
    scene.add(p.group);
    return { ...p, v };
  });
  // Police officer (dark-blue uniform, cap): hidden until a punch draws him.
  const cop = makePerson(0x1e3a5f, 0x1e2a3a, 1.05, { cap: 0x1e3a5f });
  policeGroup = cop.group;
  policeParts = cop;
  policeGroup.visible = false;
  scene.add(policeGroup);

  // Stars (visible at night).
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 1500 + (i * 37) % 1200;
    starPos[i * 3] = WORLD_W / 2 + Math.cos(a) * r;
    starPos[i * 3 + 1] = 500 + ((i * 53) % 900);
    starPos[i * 3 + 2] = WORLD_H / 2 + Math.sin(a) * r;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 4, transparent: true, opacity: 0, sizeAttenuation: false }));
  scene.add(stars);

  // 3D particles: one Points cloud per kind.
  particleSystems = {};
  const defs = {
    sparkle: { color: 0xffd94d, size: 7 },
    dust: { color: 0xc9b896, size: 8 },
    smoke: { color: 0x777777, size: 9 },
    petal: { color: 0xff9ec4, size: 5 },
    firefly: { color: 0xffe27a, size: 6 },
  };
  for (const [kind, d] of Object.entries(defs)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(420 * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: d.color, size: d.size, transparent: true, opacity: 0.9, sizeAttenuation: true }));
    pts.frustumCulled = false;
    scene.add(pts);
    particleSystems[kind] = { pts, geo, cap: 420 };
  }
}

// Flat text label drawn on a canvas, shown as a billboard sprite.
function makeTextSprite(text) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 64;
  const c = cv.getContext('2d');
  c.font = 'bold 34px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(12,16,24,0.55)';
  const w = c.measureText(text).width + 24;
  c.beginPath();
  c.roundRect((512 - w) / 2, 8, w, 48, 12);
  c.fill();
  c.fillStyle = '#ffffff';
  c.fillText(text, 256, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(180, 22.5, 1);
  return sp;
}

// --- public API ---------------------------------------------------------------
export function newCamera() {
  return { pos: new THREE.Vector3(0, 200, 400), look: new THREE.Vector3(0, 0, 0), snapped: false };
}

export function initRenderer(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(VIEW_W, VIEW_H, false);
  renderer.setPixelRatio(1);
  camera = new THREE.PerspectiveCamera(55, VIEW_W / VIEW_H, 1, 7000);
  return renderer;
}

function followTarget(state, out) {
  const { player, car } = state;
  if (player.inCar) {
    // Three-quarter chase view behind the car.
    out.x = car.x; out.z = car.y; out.heading = car.angle; out.dist = 260; out.height = 170; out.side = 70;
  } else {
    out.x = player.x; out.z = player.y; out.heading = player.heading; out.dist = 185; out.height = 135; out.side = 0;
  }
  return out;
}

export function updateCamera(cam, focusX, focusY, dt, state) {
  if (!camera || !camInit) return;
  // Title screen / screenshot presets may pin the camera outright.
  if (state.camOverride) {
    camera.position.set(...state.camOverride.pos);
    camera.lookAt(_v.set(...state.camOverride.look));
    cam.pos.copy(camera.position);
    cam.look.copy(_v);
    return;
  }
  const t = followTarget(state, { x: 0, z: 0, heading: 0, dist: 185, height: 135, side: 0 });
  const fx = Math.cos(t.heading), fz = Math.sin(t.heading);
  // Right vector (starboard) in three space: (-sin h, 0, cos h).
  const rx = -Math.sin(t.heading), rz = Math.cos(t.heading);
  _v.set(t.x - fx * t.dist + rx * t.side, t.height, t.z - fz * t.dist + rz * t.side);
  _v2.set(t.x + fx * 60, 30, t.z + fz * 60);
  const k = Math.min(1, dt * 3.2);
  cam.pos.lerp(_v, k);
  cam.look.lerp(_v2, k);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
}

export function snapCamera(state) {
  if (!camera) return;
  const cam = state.cam;
  const t = followTarget(state, { x: 0, z: 0, heading: 0, dist: 185, height: 135, side: 0 });
  const fx = Math.cos(t.heading), fz = Math.sin(t.heading);
  const rx = -Math.sin(t.heading), rz = Math.cos(t.heading);
  cam.pos.set(t.x - fx * t.dist + rx * t.side, t.height, t.z - fz * t.dist + rz * t.side);
  cam.look.set(t.x + fx * 60, 30, t.z + fz * 60);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  camInit = true;
}

function updateParticles3D(list) {
  const counts = { sparkle: 0, dust: 0, smoke: 0, petal: 0, firefly: 0 };
  for (const p of list) {
    const sys = particleSystems[p.kind];
    if (!sys) continue;
    const i = counts[p.kind]++;
    if (i >= sys.cap) continue;
    const arr = sys.geo.attributes.position.array;
    let h = 30;
    if (p.kind === 'dust') h = 8 + p.life * 10;
    else if (p.kind === 'smoke') h = 30 + p.life * 40;
    else if (p.kind === 'petal') h = 46 - p.life * 8;
    else if (p.kind === 'firefly') h = 28 + Math.sin(p.life * 5 + p.hue * 20) * 6;
    else if (p.kind === 'sparkle') h = 34 + p.life * 26;
    arr[i * 3] = p.x;
    arr[i * 3 + 1] = h;
    arr[i * 3 + 2] = p.y;
  }
  for (const [kind, sys] of Object.entries(particleSystems)) {
    const n = counts[kind];
    const arr = sys.geo.attributes.position.array;
    for (let i = n; i < sys.cap; i++) { arr[i * 3 + 1] = -1000; }
    sys.geo.attributes.position.needsUpdate = true;
    sys.geo.setDrawRange(0, Math.max(n, 1));
  }
}

const SKY_DAY = new THREE.Color(0x7fb8e8);
const SKY_SUNSET = new THREE.Color(0xff7a26);
const SKY_NIGHT = new THREE.Color(0x0b1338);
const SUN_DAY = new THREE.Color(0xfff2dd);
const SUN_SET = new THREE.Color(0xff8c2e);
const _sky = new THREE.Color();
const _sunCol = new THREE.Color();

export function renderWorld(state, time) {
  if (!renderer) return;
  if (!scene) {
    buildScene(state);
    // First frame: snap the camera so screenshots start framed.
    snapCamera(state);
  }
  const { player, car, quests, particles, pedestrians, dayT } = state;
  const dl = daylightOf(dayT);
  const night = 1 - dl;
  const golden = Math.max(0, 1 - Math.abs(dayT) * 14) + Math.max(0, 1 - Math.abs(dayT - 0.5) * 14);

  // Sky, fog, sun.
  _sky.copy(SKY_DAY).lerp(SKY_NIGHT, night * 0.9);
  if (golden > 0) _sky.lerp(SKY_SUNSET, Math.min(1, golden) * 0.8);
  scene.background.copy(_sky);
  scene.fog.color.copy(_sky);
  _sunCol.copy(SUN_DAY).lerp(SUN_SET, Math.min(1, golden) * 0.8);
  sun.color.copy(_sunCol);
  sun.intensity = 0.25 + dl * 1.5;
  const sunAng = dayT * Math.PI * 2;
  const sunElev = Math.sin(sunAng) * 0.9 + 0.25;
  const fx = player.inCar ? car.x : player.x;
  const fz = player.inCar ? car.y : player.y;
  sun.position.set(fx + Math.cos(sunAng) * 1200, Math.max(120, sunElev * 1200), fz + Math.sin(sunAng) * 1200);
  sun.target.position.set(fx, 0, fz);
  hemi.intensity = 0.35 + dl * 0.65;
  stars.material.opacity = Math.max(0, night - 0.35) * 0.9;
  if (lampBulbs) lampBulbs.material.emissiveIntensity = 0.3 + night * 1.6;

  // Objective marker bobs over the current target door.
  const target = currentTarget(quests);
  if (target && !quests.won) {
    const door = target.door || target;
    marker.visible = true;
    marker.position.set(door.x, 120 + Math.sin(time * 2) * 8, door.y);
    marker.rotation.y = time * 1.2;
    markerBeam.material.opacity = 0.16 + 0.08 * Math.sin(time * 2);
  } else {
    marker.visible = false;
  }
  albumGlow.material.opacity = quests.won ? 0.5 + 0.2 * Math.sin(time * 4) : 0;

  // Cars: parked ones stay put unless driven; traffic keeps flowing.
  for (const pc of PARKED_CARS) {
    const g = carGroups[pc.id];
    if (player.inCar && car.carId === pc.id) {
      g.position.set(car.x, 0.4, car.y);
      g.rotation.y = -car.angle;
    } else {
      g.position.set(pc.x, 0.4, pc.y);
      g.rotation.y = -pc.angle;
    }
  }
  TRAFFIC.forEach((t, i) => {
    trafficGroups[i].position.set(t.x, 0.4, t.y);
    trafficGroups[i].rotation.y = -t.angle;
  });

  // Dika: on foot (walk + punch) or hidden inside the car.
  if (player.inCar) {
    rakaGroup.visible = false;
  } else {
    rakaGroup.visible = true;
    rakaGroup.position.set(player.x, 0.4, player.y);
    rakaGroup.rotation.y = -player.heading;
    const swing = player.moving ? Math.sin(player.walkPhase) * 0.55 : 0;
    rakaParts.legL.rotation.x = swing;
    rakaParts.legR.rotation.x = -swing;
    rakaParts.body.position.y = 24 + (player.moving ? Math.abs(Math.sin(player.walkPhase)) * 1.5 : Math.sin(time * 1.2) * 0.5);
    rakaParts.head.position.y = 40 + (player.moving ? Math.abs(Math.sin(player.walkPhase)) * 1.5 : Math.sin(time * 1.2) * 0.5);
    // Arrested: both hands up, legs still.
    if (player.arrested > 0) {
      rakaParts.armL.rotation.x = -2.6;
      rakaParts.armR.rotation.x = -2.6;
      rakaParts.legL.rotation.x = 0;
      rakaParts.legR.rotation.x = 0;
    } else {
      // Punch: right arm swings forward and back over the 0.35s swing.
      const punch = player.punchT > 0 ? Math.sin((1 - player.punchT / 0.35) * Math.PI) : 0;
      rakaParts.armR.rotation.x = -1.5 * punch;
      rakaParts.armL.rotation.x = swing * 0.5;
    }
  }
  // Police: chases, stands behind you during the arrest, walks away after.
  if (state.police) {
    policeGroup.visible = true;
    policeGroup.position.set(state.police.x, 0.4, state.police.y);
    policeGroup.rotation.y = -state.police.heading;
    const pswing = state.police.moving ? Math.sin(state.police.walkPhase) * 0.5 : 0;
    policeParts.legL.rotation.x = pswing;
    policeParts.legR.rotation.x = -pswing;
    policeParts.armL.rotation.x = 0;
    policeParts.armR.rotation.x = 0;
  } else {
    policeGroup.visible = false;
  }
  // Pedestrians: walk their routes, flinch when punched.
  for (const pg of pedGroups) {
    pg.group.position.set(pg.v.x, 0.4, pg.v.y);
    pg.group.rotation.y = -pg.v.heading;
    const swing = pg.v.moving ? Math.sin(pg.v.walkPhase) * 0.5 : 0;
    pg.legL.rotation.x = swing;
    pg.legR.rotation.x = -swing;
    pg.group.rotation.x = pg.v.flinch > 0 ? -0.25 * (pg.v.flinch / 0.6) : 0;
  }

  updateParticles3D(particles);
  updateCamera(state.cam, 0, 0, 1 / 60, state);
  renderer.render(scene, camera);
}

// Keep the old 2D export name used by the HUD-free paths (unused in 3D).
export function drawWorld() {
  // No-op: the 3D renderer draws through renderWorld().
}

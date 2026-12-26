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
import { loadModels, makePersonGLB, makeCarGLB, SEDAN_SCALE_F, HATCH_SCALE_F, loadMixamo, makePersonMixamo, makePersonMixamoPosed, loadSedanReal, makeSedanReal } from './models.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from '../vendor/addons/postprocessing/SMAAPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';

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
let sceneBuilding = false;
let sceneReady = false;
let particleSystems = {};
let skyDome = null;
let skyUniforms = null;
let composer = null; // v7 post-processing chain (null = direct render fallback)
let pbr = null; // v7 loaded PBR sets { asphalt, concrete } or null (procedural fallback)

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _euler = new THREE.Euler();

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, flatShading: true, ...opts });
}

// v7 — real photo PBR textures (ambientCG, CC0, in game/textures/). Loaded
// in buildScene; any failure falls back to the procedural canvas textures.
function loadPBRSet(base) {
  const loader = new THREE.TextureLoader();
  const load = (file) => new Promise((resolve, reject) => {
    loader.load(`../textures/${file}`, resolve, undefined, reject);
  });
  return Promise.all([
    load(`${base}_Color.jpg`),
    load(`${base}_NormalGL.jpg`),
    load(`${base}_Roughness.jpg`),
  ]).then(([map, normal, rough]) => {
    map.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, normal, rough]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
    }
    return { map, normal, rough };
  });
}

// Clone a PBR set with a repeat for one mesh — same pattern as the
// procedural textures (each mesh gets its own texture instance).
function pbrClone(set, rx, ry) {
  const map = set.map.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
  const normal = set.normal.clone(); normal.needsUpdate = true; normal.repeat.set(rx, ry);
  const rough = set.rough.clone(); rough.needsUpdate = true; rough.repeat.set(rx, ry);
  return { map, normalMap: normal, roughnessMap: rough, roughness: 1 };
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

// --- procedural detail -------------------------------------------------------
// Seeded speckle / cracks for realistic surfaces (asphalt, plaster, paving).
function makeNoise(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
function speckle(c, w, h, n, colors, aMin, aMax, rMin, rMax, seed) {
  const rnd = makeNoise(seed);
  for (let i = 0; i < n; i++) {
    const r = rMin + rnd() * (rMax - rMin);
    c.globalAlpha = aMin + rnd() * (aMax - aMin);
    c.fillStyle = colors[Math.floor(rnd() * colors.length)];
    c.beginPath();
    c.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}
function cracks(c, w, h, n, seed) {
  const rnd = makeNoise(seed);
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    let x = rnd() * w, y = rnd() * h;
    c.beginPath(); c.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.5) * 30; c.lineTo(x, y); }
    c.stroke();
  }
}
/** Asphalt: near-black with speckle, repair patches, hairline cracks. */
function makeAsphaltTexture(seed) {
  const tex = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#2a2320';
    c.fillRect(0, 0, 256, 256);
    speckle(c, 256, 256, 900, ['#3a332e', '#1c1713', '#4a4238'], 0.08, 0.25, 0.5, 2.2, seed);
    const rnd = makeNoise(seed + 7);
    for (let i = 0; i < 5; i++) {
      c.globalAlpha = 0.16;
      c.fillStyle = '#17120f';
      c.fillRect(rnd() * 200, rnd() * 200, 30 + rnd() * 50, 20 + rnd() * 40);
    }
    c.globalAlpha = 1;
    cracks(c, 256, 256, 6, seed + 13);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
/** Sidewalk: pale paving tiles with joints, speckle and stains. */
function makeSidewalkTexture(seed) {
  const tex = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#dcdcd4';
    c.fillRect(0, 0, 256, 256);
    speckle(c, 256, 256, 500, ['#c9c9bf', '#e8e8de', '#b5b5aa'], 0.1, 0.3, 0.5, 2, seed);
    c.strokeStyle = 'rgba(90,90,80,0.5)';
    c.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 256); c.stroke();
      c.beginPath(); c.moveTo(0, i * 64); c.lineTo(256, i * 64); c.stroke();
    }
    const rnd = makeNoise(seed + 3);
    for (let i = 0; i < 8; i++) {
      c.globalAlpha = 0.08;
      c.fillStyle = '#6a6258';
      c.beginPath(); c.arc(rnd() * 256, rnd() * 256, 8 + rnd() * 18, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
/** v10 — road wear overlay: repair patches, hairline cracks, oil stains
 *  and wheel-track polish bands (transparent elsewhere, so the asphalt
 *  PBR shows through). One tile = 130 x 512 world units; the bands run
 *  along the road, so the wear reads as traffic, not wallpaper. */
function makeRoadWearTexture(seed) {
  const tex = canvasTexture(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512);
    const rnd = makeNoise(seed);
    // Wheel-track polish: darker worn bands where tyres run (4 lanes).
    for (const bx of [96, 160, 352, 416]) {
      const g = c.createLinearGradient(bx - 26, 0, bx + 26, 0);
      g.addColorStop(0, 'rgba(12,10,8,0)');
      g.addColorStop(0.5, 'rgba(12,10,8,0.28)');
      g.addColorStop(1, 'rgba(12,10,8,0)');
      c.fillStyle = g;
      c.fillRect(bx - 26, 0, 52, 512);
    }
    // Repair patches: dark rectangles with a darker seam.
    for (let i = 0; i < 7; i++) {
      const x = rnd() * 440, y = rnd() * 440, w = 30 + rnd() * 60, h = 20 + rnd() * 50;
      c.globalAlpha = 0.22 + rnd() * 0.18;
      c.fillStyle = '#14100d';
      c.fillRect(x, y, w, h);
      c.globalAlpha = 0.35;
      c.strokeStyle = '#000';
      c.lineWidth = 1.5;
      c.strokeRect(x, y, w, h);
    }
    // Oil stains: soft dark blobs.
    for (let i = 0; i < 10; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 8 + rnd() * 26;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(8,7,6,0.4)');
      g.addColorStop(1, 'rgba(8,7,6,0)');
      c.globalAlpha = 1;
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // Hairline cracks.
    c.globalAlpha = 0.5;
    cracks(c, 512, 512, 10, seed + 5);
    c.globalAlpha = 1;
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
/** v10 — sidewalk joint overlay: paving grid + per-slab tone + stains
 *  (transparent elsewhere). One tile = 36 x 64 world units, slabs
 *  9 x 8 units — joints finally visible instead of flat grey. */
function makeJointOverlayTexture(seed) {
  const tex = canvasTexture(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256);
    const rnd = makeNoise(seed);
    // Faint per-slab tone variation.
    for (let i = 0; i < 32; i++) {
      c.globalAlpha = 0.05 + rnd() * 0.06;
      c.fillStyle = rnd() > 0.5 ? '#5a5548' : '#8a8578';
      c.fillRect((i % 4) * 64, Math.floor(i / 4) * 32, 64, 32);
    }
    // Paving joints: vertical every 64px, horizontal every 32px.
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(70,66,58,0.8)';
    c.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 256); c.stroke();
    }
    for (let j = 0; j <= 8; j++) {
      c.beginPath(); c.moveTo(0, j * 32); c.lineTo(256, j * 32); c.stroke();
    }
    // Stains.
    for (let i = 0; i < 6; i++) {
      c.globalAlpha = 0.12;
      c.fillStyle = '#4a4238';
      c.beginPath(); c.arc(rnd() * 256, rnd() * 256, 10 + rnd() * 20, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
/** v10 — tactile paving (faded yellow warning dots) near crossings. */
function makeTactileTexture() {
  return canvasTexture(128, 64, (c) => {
    c.fillStyle = '#b99a35';
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#8a7426';
    for (let x = 10; x < 128; x += 21) {
      for (let y = 10; y < 64; y += 21) {
        c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill();
      }
    }
  });
}
/** v10 — worn direction arrow (straight ahead). Canvas "up" = north (-z)
 *  once the plane is laid flat; instance rotation turns it per lane. */
function makeArrowTexture(seed) {
  return canvasTexture(64, 96, (c) => {
    c.clearRect(0, 0, 64, 96);
    c.fillStyle = '#d9d2b8';
    c.fillRect(26, 34, 12, 56);
    c.beginPath();
    c.moveTo(32, 4); c.lineTo(56, 36); c.lineTo(40, 36);
    c.lineTo(40, 34); c.lineTo(24, 34); c.lineTo(24, 36); c.lineTo(8, 36);
    c.closePath(); c.fill();
    // Wear: speckle paint off.
    const rnd = makeNoise(seed);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = 0.5;
      c.beginPath(); c.arc(rnd() * 64, rnd() * 96, 1 + rnd() * 2.5, 0, Math.PI * 2); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  });
}
/** Roof tiles: horizontal courses over a base colour. */
function makeRoofTexture(base) {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < 128; y += 12) c.fillRect(0, y, 128, 2);
    c.fillStyle = 'rgba(255,255,255,0.07)';
    for (let y = 6; y < 128; y += 12) c.fillRect(0, y, 128, 1);
  });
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

/** Building facade, realistic: plaster or brick with grain, window frames
 * with recessed glass (blue-grey day glass, dark, or warmly lit), a
 * mullion cross, sills, a darker ground floor, and grime near the bottom. */
function makeFacadeTexture(base, litRatio, seed) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const brick = rnd() < 0.35;
  return canvasTexture(128, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 128, 256);
    if (brick) {
      c.fillStyle = 'rgba(0,0,0,0.14)';
      for (let y = 0; y < 256; y += 10) c.fillRect(0, y, 128, 1);
      for (let y = 0; y < 256; y += 20) {
        for (let x = (y % 40 ? 0 : 12); x < 128; x += 24) c.fillRect(x, y, 1, 10);
      }
    }
    speckle(c, 128, 256, 260, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.08)'], 0.5, 1, 0.5, 1.6, seed);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        const wx = 12 + col * 38, wy = 14 + row * 46;
        c.fillStyle = '#2e2a26';
        c.fillRect(wx - 2, wy - 2, 28, 34);
        const r = rnd();
        if (r < 0.55) {
          const g = c.createLinearGradient(wx, wy, wx, wy + 30);
          g.addColorStop(0, '#7fa3c4');
          g.addColorStop(1, '#33506e');
          c.fillStyle = g;
        } else if (r < 0.75) c.fillStyle = '#3a2f2a';
        else c.fillStyle = '#ffd94d';
        c.fillRect(wx, wy, 24, 30);
        c.fillStyle = 'rgba(20,18,16,0.55)';
        c.fillRect(wx + 11, wy, 2, 30);
        c.fillRect(wx, wy + 14, 24, 2);
        c.fillStyle = '#cfc8ba';
        c.fillRect(wx - 2, wy + 32, 28, 3);
      }
    }
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.fillRect(0, 232, 128, 24);
    const gr = c.createLinearGradient(0, 200, 0, 256);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.28)');
    c.fillStyle = gr;
    c.fillRect(0, 200, 128, 56);
  });
}

/** v8 — BoxGeometry whose UVs are scaled per face so one shared brick
 * material tiles at a fixed world size (~30 units per tile) on every
 * building, whatever its footprint. No per-building texture clones, so
 * the brick relief is real without blowing up GPU memory. */
function brickBoxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const S = 30;
  for (let i = 0; i < 24; i++) {
    const face = (i / 4) | 0;
    const u = uv.getX(i), v = uv.getY(i);
    if (face === 0 || face === 1) uv.setXY(i, u * d / S, v * h / S);
    else if (face === 4 || face === 5) uv.setXY(i, u * w / S, v * h / S);
    else uv.setXY(i, u * w / S, v * d / S);
  }
  return g;
}

/** v8 — window glass with a mullion cross painted in, so the glass reads
 * as a real window even at a glance. Warm = lit from inside at night. */
function makeGlassTexture(warm) {
  return canvasTexture(64, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    if (warm) { g.addColorStop(0, '#ffe9a3'); g.addColorStop(1, '#c98a2e'); }
    else { g.addColorStop(0, '#8fb8d8'); g.addColorStop(1, '#2c4a68'); }
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.fillRect(0, 0, 64, 10);
    c.fillStyle = 'rgba(10,12,14,0.8)';
    c.fillRect(30, 0, 4, 64);
    c.fillRect(0, 30, 64, 4);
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
  // Legs: capsules (pivot at the hip: geometry translated down so the
  // rotation swings) — rounded like the NJ41 courier, never flat boxes.
  const legGeo = new THREE.CapsuleGeometry(3.2, 9, 4, 10);
  legGeo.translate(0, -7.7, 0);
  const legL = new THREE.Mesh(legGeo, mat(pants));
  legL.position.set(-4, 15, 0);
  const legR = new THREE.Mesh(legGeo, mat(pants));
  legR.position.set(4, 15, 0);
  g.add(legL, legR);
  // Body: a rounded capsule torso, squashed front-to-back — the NJ41
  // courier silhouette. No flat box chest.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(8, 6, 4, 12), mat(shirt));
  body.scale.set(1, 1, 0.62);
  body.position.set(0, 24, 0);
  g.add(body);
  // Zipper line down the chest.
  g.add(box(1.5, 12, 0.8, 0x1c1c1c, 0, 26, 5.5));
  const armGeo = new THREE.CapsuleGeometry(2.6, 10, 4, 10);
  armGeo.translate(0, -7.6, 0);
  const armL = new THREE.Mesh(armGeo, mat(shirt));
  armL.position.set(-11, 32, 0);
  const armR = new THREE.Mesh(armGeo, mat(shirt));
  armR.position.set(11, 32, 0);
  g.add(armL, armR);
  // Hands: skin spheres as children of the arms, so they follow the swing.
  const handGeo = new THREE.SphereGeometry(2.6, 8, 6);
  const handL = new THREE.Mesh(handGeo, mat(skin));
  handL.position.set(0, -15, 0);
  armL.add(handL);
  const handR = new THREE.Mesh(handGeo, mat(skin));
  handR.position.set(0, -15, 0);
  armR.add(handR);
  // Shoes: dark boxes as children of the legs.
  const shoeGeo = new THREE.BoxGeometry(6, 3, 8);
  const shoeL = new THREE.Mesh(shoeGeo, mat(0x1c1c1c));
  shoeL.position.set(0, -15, 1);
  legL.add(shoeL);
  const shoeR = new THREE.Mesh(shoeGeo, mat(0x1c1c1c));
  shoeR.position.set(0, -15, 1);
  legR.add(shoeR);
  // Neck + head (smaller, proportional) + hair.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 4, 10), mat(skin));
  neck.position.set(0, 34, 0);
  g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(7.5, 10, 8), mat(skin));
  head.position.set(0, 40, 0);
  g.add(head);
  // Hair — skipped when a cap is worn (the cap covers it).
  if (!opts.cap) {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(7.8, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(0x1c1c1c));
    hair.position.set(0, 42, 0);
    g.add(hair);
  }
  if (opts.bag) {
    // Brown crossbody bag: pouch on the left hip + a strap over the chest.
    const pouch = box(9, 11, 4, 0x8a5a33, -11, 20, 2);
    g.add(pouch);
    const flap = box(9, 3, 1, 0x6b4423, -11, 24, 4.2);
    g.add(flap);
    const strap = box(2, 22, 1, 0x6b4423, 2, 28, 5.5);
    strap.rotation.z = 0.55;
    g.add(strap);
  }
  if (opts.cap) {
    // Cap: a flat wide disc (the NJ41 courier's flat green cap) + a short
    // brim at the front.
    const crown = cyl(9.5, 10, 2.5, opts.cap, 0, 47, 0, 10);
    g.add(crown);
    const brim = box(11, 1.5, 6, 0x101418, 0, 45.5, 8);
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
    label.position.set(0, 26, 5.6);
    g.add(label);
  }
  g.scale.setScalar(scale);
  return { group: g, legL, legR, body, head, armL, armR };
}

// Brown crossbody bag on a .glb person (Dika): the model is ~57 tall and
// ~22 wide with the chest front at z ~7, so the pouch sits on the left
// hip and the strap crosses the chest just proud of it. Added to the
// outer (unscaled) group, in game units.
function addBagGLB(group) {
  group.add(box(9, 11, 4, 0x8a5a33, -10, 24, 5));
  group.add(box(9, 3, 1, 0x6b4423, -10, 28, 7.2));
  const strap = box(2, 22, 1, 0x6b4423, 2, 30, 7.5);
  strap.rotation.z = 0.55;
  group.add(strap);
}

// Printed tee on a .glb person (anak skena): the words sit on the chest,
// just proud of it.
function addShirtLabelGLB(group, text) {
  // Opaque (like the shop signs, which render) — the transparent variant
  // never showed on the Mixamo chest, so the label carries its own white
  // background like a real printed shirt.
  const tex = canvasTexture(256, 64, (c) => {
    c.fillStyle = '#f5f5f5'; c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#141414';
    c.font = 'bold 40px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 34);
  });
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.5),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
  );
  label.position.set(0, 34, 7.2);
  group.add(label);
}

// --- cars ---------------------------------------------------------------------
function makeCarMesh(color) {
  const g = new THREE.Group();
  // Body along +x (front at +x): a smooth NJ41 sedan — one continuous arc
  // from the nose over the roof to the tail, with a fat bevel so no side
  // is ever a flat slab. The cabin (dark glass) is a separate, narrower
  // extrusion so the windshield reads through the roof.
  const profile = new THREE.Shape();
  profile.moveTo(-36, 3);
  profile.lineTo(28, 3);
  profile.quadraticCurveTo(38, 4, 38, 9);
  profile.quadraticCurveTo(38, 13, 30, 14);
  profile.lineTo(16, 15);
  profile.quadraticCurveTo(10, 22, 2, 23);
  profile.quadraticCurveTo(-12, 24, -20, 20);
  profile.quadraticCurveTo(-30, 17, -34, 13);
  profile.quadraticCurveTo(-37, 9, -36, 3);
  profile.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 32, bevelEnabled: true, bevelThickness: 2, bevelSize: 3, bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -16);
  g.add(new THREE.Mesh(bodyGeo, mat(color)));
  // Glass: a dark windshield slab on the front slope, side windows, and a
  // rear window — flat panels sitting just proud of the rounded body so
  // they can never be swallowed by the bevel.
  const glassMat = mat(0x18242f, { roughness: 0.15, metalness: 0.5 });
  const shield = new THREE.Mesh(new THREE.BoxGeometry(2, 16, 26), glassMat);
  shield.position.set(19, 18, 0);
  shield.rotation.z = -0.35;
  g.add(shield);
  for (const sz of [-18.5, 18.5]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 1), glassMat);
    side.position.set(-4, 22, sz);
    g.add(side);
  }
  const rear = new THREE.Mesh(new THREE.BoxGeometry(2, 12, 24), glassMat);
  rear.position.set(-27, 17, 0);
  rear.rotation.z = 0.47;
  g.add(rear);
  for (const [wx, wz] of [[-24, -18], [24, -18], [-24, 18], [24, 18]]) {
    const wheel = cyl(8, 8, 5, 0x1c1c1c, wx, 8, wz, 10);
    wheel.rotation.x = Math.PI / 2;
    g.add(wheel);
    const hub = cyl(4, 4, 5.5, 0xc8c8c8, wx, 8, wz, 10);
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
  }
  // Thin dark grille + light bumpers front and back.
  g.add(box(2, 4, 20, 0x1c1c1c, 40.5, 8, 0));
  g.add(box(3, 3, 32, 0xd8d8d0, 39.5, 4, 0));
  g.add(box(3, 3, 32, 0xd8d8d0, -39.5, 4, 0));
  // Side mirrors.
  for (const mz of [-18.5, 18.5]) {
    g.add(box(5, 3, 2.5, 0x1c1c1c, 10, 20, mz));
  }
  // Number plates, front and back.
  const plateTex = canvasTexture(64, 16, (c) => {
    c.fillStyle = '#f2f2ea'; c.fillRect(0, 0, 64, 16);
    c.fillStyle = '#141414'; c.font = 'bold 11px system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('B 1234 CD', 32, 9);
  });
  const plateF = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ map: plateTex }));
  plateF.position.set(41.5, 6, 0);
  plateF.rotation.y = Math.PI / 2;
  g.add(plateF);
  const plateR = plateF.clone();
  plateR.position.set(-40.5, 6, 0);
  plateR.rotation.y = -Math.PI / 2;
  g.add(plateR);
  // Headlights + taillights (emissive so they glow at night).
  const hl = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 8), mat(0xfff6c0, { emissive: 0xfff6c0, emissiveIntensity: 1.4 }));
  hl.position.set(40.5, 10, -10);
  g.add(hl);
  const hl2 = hl.clone();
  hl2.position.z = 10;
  g.add(hl2);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 8), mat(0xff2e2e, { emissive: 0xff2e2e, emissiveIntensity: 1.2 }));
  tl.position.set(-40.5, 10, -10);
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
  // v12 — the procedural car was built ~82 long (CAR_SCALE 16 era);
  // scale the whole car 1.5x so it matches the GLB cars (~123 long,
  // 2.5x person height) instead of reading as a toy next to people.
  // v13 — length 1.73x (~142 long, 2.51x Dika) but width/height stay
  // 1.5x (~57 wide): a uniform 1.73x would make two cars passing in
  // opposite lanes (±28) overlap by ~10 units; the 15% wheel squash
  // from the non-uniform scale is invisible at road distance.
  // v16 — atap sedan beneran ~1,45 m = ~48 unit = 0,85x Dika (di
  // bawah kepala). Raw height ~27 -> Y 1,78 = ~48. Panjang (X 1,78,
  // ~147, 2,60x) dan lebar (Z 1,55) TIDAK diubah. Fallback only
  // (GLB loads in the live game).
  g.scale.set(1.78, 1.78, 1.55);
  return g;
}

/** A motorbike: slim body, two wheels, a small headlight. */
function makeMotorMesh(color) {
  const g = new THREE.Group();
  g.add(box(44, 8, 10, color, 0, 12, 0));
  // Rounded fuel tank (a squashed sphere) + a low seat.
  const tank = new THREE.Mesh(new THREE.SphereGeometry(8, 10, 8), mat(0x2b3a55));
  tank.scale.set(1.3, 0.7, 0.6);
  tank.position.set(4, 20, 0);
  g.add(tank);
  g.add(box(18, 5, 9, 0x1c1c1c, -10, 18, 0));
  for (const [wx] of [[-16], [16]]) {
    const wheel = cyl(8, 8, 4, 0x1c1c1c, wx, 8, 0, 10);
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
  // v16 — ukuran dunia nyata: motor beneran ~2,0 m panjang = ~67
  // unit (1,18x Dika), tinggi ~1,1 m = ~37 unit (0,65x Dika).
  // Raw: ~46 long, tangki tertinggi ~25,6. Scalar 1,46 -> panjang
  // 46*1,46 = 67,2 (1,19x), tinggi 25,6*1,46 = 37,4 (0,66x Dika).
  // Roda (r=8, pusat y=8) ikut skala seragam -> tetap bulat dan
  // menapak tanah.
  g.scale.setScalar(1.46);
  return g;
}

/** A street-front shop: box, awning, and a sign facing the street. */
function makeShop(shop) {
  const g = new THREE.Group();
  g.add(box(shop.hw * 2, 56, shop.hd * 2, 0xf7ead0, 0, 28, 0));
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
  const glass = box(300, 90, 6, 0x3d5a78, 0, 60, 112, { roughness: 0.2, metalness: 0.4 });
  g.add(glass);
  const roofSlab = box(350, 8, 230, 0x8a8f9a, 0, 174, 0);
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
  g.add(box(260, 46, 180, 0xc8ccd4, 0, 23, 0));
  const roofSlab = box(270, 6, 190, 0x7d8290, 0, 49, 0);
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
  const field = new THREE.Mesh(new THREE.CircleGeometry(120, 24), mat(0x58a34f));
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
  const grass = new THREE.Mesh(new THREE.CircleGeometry(190, 24), mat(0x58a34f));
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
// The real NJ41 .glb models, loaded once per scene build. Null when the
// load fails — the scene then falls back to the procedural builders, so
// the game still runs.
let glbModels = null;
let mixamoModels = null;
let sedanReal = null;

async function buildScene(state) {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7fb8e8);
  scene.fog = new THREE.Fog(0x7fb8e8, 1200, 4200);

  // Environment map (PMREM): a procedural sky + sun + ground that the PBR
  // materials reflect. Without it the metal paint and glass look flat;
  // with it they pick up the sky and read as modern instead of retro
  // flat plastic. Static day sky — the reflection source, not the sky.
  {
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(100, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x8ec4ea, side: THREE.BackSide })
    );
    envScene.add(envSky);
    const envSun = new THREE.Mesh(
      new THREE.CircleGeometry(18, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff6d8 })
    );
    envSun.position.set(60, 55, -60);
    envSun.lookAt(0, 0, 0);
    envScene.add(envSun);
    const envGround = new THREE.Mesh(
      new THREE.CircleGeometry(90, 24),
      new THREE.MeshBasicMaterial({ color: 0x5a5a52 })
    );
    envGround.rotation.x = -Math.PI / 2;
    envGround.position.y = -18;
    envScene.add(envGround);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();
  }

  // Load the .glb models first; a failure falls back to procedural.
  try {
    glbModels = await loadModels();
  } catch (e) {
    console.warn('GLB models failed to load, using procedural builders:', e);
    glbModels = null;
  }

  // v7 — Mixamo character (Remy + walk/run/idle) and the realistic
  // sedan. Any failure falls back to the .glb people / NJ41 cars, so
  // the game still runs.
  try {
    mixamoModels = await loadMixamo();
  } catch (e) {
    console.warn('Mixamo models failed to load, using .glb people:', e);
    mixamoModels = null;
  }
  try {
    sedanReal = await loadSedanReal();
  } catch (e) {
    console.warn('Realistic sedan failed to load, using NJ41 cars:', e);
    sedanReal = null;
  }

  // v7 — real photo PBR textures (asphalt + concrete). Any failure falls
  // back to the procedural canvas textures below.
  try {
    const [asphalt, concrete, bricks] = await Promise.all([
      loadPBRSet('Asphalt033_1K-JPG'),
      loadPBRSet('Concrete049_1K-JPG'),
      loadPBRSet('Bricks097_1K-JPG'),
    ]);
    pbr = { asphalt, concrete, bricks };
  } catch (e) {
    console.warn('PBR textures failed to load, using procedural textures:', e);
    pbr = null;
  }

  hemi = new THREE.HemisphereLight(0xbfd9ff, 0x3f3a36, 1.15);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
  sun.position.set(800, 900, 400);
  scene.add(sun);
  scene.add(sun.target);
  // Real-time shadows from the sun, following the player (the light and
  // its target both move with the focus, so the frustum follows).
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -450;
  sun.shadow.camera.right = 450;
  sun.shadow.camera.top = 450;
  sun.shadow.camera.bottom = -450;
  sun.shadow.camera.near = 100;
  sun.shadow.camera.far = 4000;
  sun.shadow.bias = -0.0005;

  // Sky: a shader dome — gradient + sun glow + procedural clouds, so the
  // sky reads as a real sky instead of a flat colour. One dome, three
  // moods driven by uniforms from renderWorld.
  skyUniforms = {
    topColor: { value: new THREE.Color('#6fb1e8') },
    horizonColor: { value: new THREE.Color('#ffd9a0') },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color('#fff3c0') },
    nightFactor: { value: 0 },
    cloudCover: { value: 0.55 },
  };
  skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(3200, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float nightFactor;
        uniform float cloudCover;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float fbm(vec2 p) {
          return noise(p) * 0.6 + noise(p * 2.3) * 0.3 + noise(p * 5.1) * 0.1;
        }
        void main() {
          float h = clamp(vDir.y, -0.05, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.55));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 350.0) * 1.2 + pow(s, 8.0) * 0.35);
          if (vDir.y > 0.03) {
            vec2 uv = vDir.xz / (vDir.y + 0.12) * 1.4;
            float n = fbm(uv + vec2(0.7, 0.3));
            float cl = smoothstep(1.0 - cloudCover, 1.0 - cloudCover + 0.12, n);
            vec3 cloudCol = mix(vec3(1.0), vec3(0.85, 0.87, 0.92), n * 0.5);
            col = mix(col, cloudCol, cl * 0.85 * (1.0 - nightFactor * 0.85));
          }
          col = mix(col, vec3(0.03, 0.05, 0.13), nightFactor * 0.85);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  skyDome.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  scene.add(skyDome);

  // Ground: concrete PBR when loaded, else the periwinkle base (NJ41).
  const groundMat = pbr
    ? new THREE.MeshStandardMaterial(pbrClone(pbr.concrete, (WORLD_W + 600) / 128, (WORLD_H + 600) / 128))
    : mat(0x8f97b5, { roughness: 1 });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W + 600, WORLD_H + 600),
    groundMat,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  scene.add(ground);

  // Roads: textured asphalt planes + raised concrete curbs + wear.
  // v10: the v9 road read as flat olive carpet — grain 2x bigger
  // (repeat 64), normal scale up, tone darkened and de-greened.
  const asphaltTex = pbr ? null : makeAsphaltTexture(42);
  const roadRepeat = pbr ? 64 : 256;
  const roadMat = (rx, ry) => {
    if (pbr) {
      const m = new THREE.MeshStandardMaterial(pbrClone(pbr.asphalt, rx, ry));
      m.normalScale.set(2.2, 2.2); // grain finally visible at street level
      m.color.set(0x9a979c); // darker + cooler: kills the olive-green cast
      return m;
    }
    const t = asphaltTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  };
  // v10 — helper: one InstancedMesh from flat-baked geometry + matrices.
  const placeMat = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  const instancedMats = (geo, material, mats) => {
    const im = new THREE.InstancedMesh(geo, material, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
    return im;
  };
  // v10 — road wear overlay (patches, cracks, oil, wheel tracks).
  const wearTex = makeRoadWearTexture(7);
  const addWear = (w, h, x, z, rx, ry) => {
    const t = wearTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, depthWrite: false }),
    );
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.38, z);
    scene.add(p);
  };
  // v10 — raised concrete curbs (real geometry, not a white strip):
  // 8 wide, 4 tall, concrete PBR, darker than the old 0xb9b9ae plastic.
  const curbMat = (rx, ry) => (pbr
    ? new THREE.MeshStandardMaterial(pbrClone(pbr.concrete, rx, ry))
    : mat(0x8f8b82));
  const gutterMat = mat(0x2e2a26); // dark drain channel along the curb
  for (const ax of AVENUES) {
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_W, WORLD_H),
      roadMat(1, WORLD_H / roadRepeat),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(ax, 0.3, WORLD_H / 2);
    scene.add(road);
    addWear(ROAD_W, WORLD_H, ax, WORLD_H / 2, 1, WORLD_H / 512);
    for (const dx of [-1, 1]) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(8, 4, WORLD_H),
        curbMat(1, WORLD_H / 64),
      );
      curb.position.set(ax + dx * (ROAD_W / 2 + 4), 2, WORLD_H / 2);
      scene.add(curb);
      const gutter = new THREE.Mesh(new THREE.PlaneGeometry(8, WORLD_H), gutterMat);
      gutter.rotation.x = -Math.PI / 2;
      gutter.position.set(ax + dx * (ROAD_W / 2 - 5), 0.34, WORLD_H / 2);
      scene.add(gutter);
    }
  }
  for (const sy of STREETS) {
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_W, ROAD_W),
      roadMat(WORLD_W / roadRepeat, 1),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(WORLD_W / 2, 0.3, sy);
    scene.add(road);
    addWear(WORLD_W, ROAD_W, WORLD_W / 2, sy, WORLD_W / 512, 1);
    for (const dy of [-1, 1]) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(WORLD_W, 4, 8),
        curbMat(WORLD_W / 64, 1),
      );
      curb.position.set(WORLD_W / 2, 2, sy + dy * (ROAD_W / 2 + 4));
      scene.add(curb);
      const gutter = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W, 8), gutterMat);
      gutter.rotation.x = -Math.PI / 2;
      gutter.position.set(WORLD_W / 2, 0.34, sy + dy * (ROAD_W / 2 - 5));
      scene.add(gutter);
    }
  }
  // Sidewalks: tiled paving strips along both sides of every road.
  // v10: a joint overlay (paving grid + stains) on top, so the sidewalk
  // finally shows slabs instead of flat grey.
  const walkTex = pbr ? null : makeSidewalkTexture(99);
  const walkRepeat = pbr ? 64 : 36;
  const walkMat = (rx, ry) => {
    if (pbr) return new THREE.MeshStandardMaterial(pbrClone(pbr.concrete, rx, ry));
    const t = walkTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  };
  const jointTex = makeJointOverlayTexture(31);
  const addJoints = (w, h, x, z, rx, ry) => {
    const t = jointTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, depthWrite: false }),
    );
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.22, z);
    scene.add(p);
  };
  for (const ax of AVENUES) {
    for (const dx of [-1, 1]) {
      const walk = new THREE.Mesh(
        new THREE.PlaneGeometry(36, WORLD_H),
        walkMat(1, WORLD_H / walkRepeat),
      );
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(ax + dx * (ROAD_W / 2 + 18), 0.15, WORLD_H / 2);
      scene.add(walk);
      addJoints(36, WORLD_H, ax + dx * (ROAD_W / 2 + 18), WORLD_H / 2, 1, WORLD_H / 64);
    }
  }
  for (const sy of STREETS) {
    for (const dy of [-1, 1]) {
      const walk = new THREE.Mesh(
        new THREE.PlaneGeometry(WORLD_W, 36),
        walkMat(WORLD_W / walkRepeat, 1),
      );
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(WORLD_W / 2, 0.15, sy + dy * (ROAD_W / 2 + 18));
      scene.add(walk);
      addJoints(WORLD_W, 36, WORLD_W / 2, sy + dy * (ROAD_W / 2 + 18), WORLD_W / 64, 1);
    }
  }
  // Dashed centre lines, worn faded yellow-white (not pure-white plastic).
  // v10: the v9 avenue line was accidentally CONTINUOUS (dash drawn along
  // the wrong texture axis) and its unpainted half rendered black — two
  // separate textures now, one per orientation, both transparent.
  const wornPaint = (c, w, h, n, seed) => {
    const rnd = makeNoise(seed);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.6;
      c.beginPath(); c.arc(rnd() * w, rnd() * h, 0.5 + rnd() * 1.5, 0, Math.PI * 2); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  };
  const dashTexV = canvasTexture(8, 64, (c) => { // avenues: dash along v
    c.fillStyle = '#d9d2b8';
    c.fillRect(0, 0, 8, 36);
    wornPaint(c, 8, 64, 40, 5);
  });
  dashTexV.wrapS = THREE.RepeatWrapping;
  dashTexV.wrapT = THREE.RepeatWrapping;
  const dashTexH = canvasTexture(64, 8, (c) => { // streets: dash along u
    c.fillStyle = '#d9d2b8';
    c.fillRect(0, 0, 36, 8);
    wornPaint(c, 64, 8, 40, 6);
  });
  dashTexH.wrapS = THREE.RepeatWrapping;
  dashTexH.wrapT = THREE.RepeatWrapping;
  for (const ax of AVENUES) {
    const t = dashTexV.clone();
    t.needsUpdate = true;
    t.repeat.set(1, WORLD_H / 60);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(7, WORLD_H),
      new THREE.MeshBasicMaterial({ map: t, transparent: true }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(ax, 0.46, WORLD_H / 2);
    scene.add(line);
  }
  for (const sy of STREETS) {
    const t = dashTexH.clone();
    t.needsUpdate = true;
    t.repeat.set(WORLD_W / 60, 1);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_W, 7),
      new THREE.MeshBasicMaterial({ map: t, transparent: true }),
    );
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.PI / 2;
    line.position.set(WORLD_W / 2, 0.46, sy);
    scene.add(line);
  }
  // v10 — solid edge lines (worn) along both sides of every road.
  const edgeTex = canvasTexture(8, 64, (c) => {
    c.fillStyle = '#d9d2b8';
    c.fillRect(0, 0, 8, 64);
    wornPaint(c, 8, 64, 60, 9);
  });
  edgeTex.wrapS = THREE.RepeatWrapping;
  edgeTex.wrapT = THREE.RepeatWrapping;
  for (const ax of AVENUES) {
    for (const dx of [-1, 1]) {
      const t = edgeTex.clone();
      t.needsUpdate = true;
      t.repeat.set(1, WORLD_H / 64);
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(3, WORLD_H),
        new THREE.MeshBasicMaterial({ map: t, transparent: true }),
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(ax + dx * (ROAD_W / 2 - 12), 0.46, WORLD_H / 2);
      scene.add(line);
    }
  }
  for (const sy of STREETS) {
    for (const dy of [-1, 1]) {
      const t = edgeTex.clone();
      t.needsUpdate = true;
      t.repeat.set(WORLD_W / 64, 1);
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(WORLD_W, 3),
        new THREE.MeshBasicMaterial({ map: t, transparent: true }),
      );
      line.rotation.x = -Math.PI / 2;
      line.rotation.z = Math.PI / 2;
      line.position.set(WORLD_W / 2, 0.46, sy + dy * (ROAD_W / 2 - 12));
      scene.add(line);
    }
  }
  // Zebra crossings at every intersection, both sides — one InstancedMesh.
  // v10: 7 wider stripes (12u), longer (56u), worn off-white.
  const zebraTex = canvasTexture(128, 64, (c) => {
    c.fillStyle = '#d5cfb8';
    for (let i = 0; i < 7; i++) c.fillRect(4 + i * 18, 0, 12, 64);
    wornPaint(c, 128, 64, 120, 12);
  });
  const zebraGeo = new THREE.PlaneGeometry(ROAD_W, 56);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraMats = [];
  for (const ax of AVENUES) {
    for (const sy of STREETS) {
      zebraMats.push(placeMat(ax, 0.52, sy - ROAD_W / 2 - 26));
      zebraMats.push(placeMat(ax, 0.52, sy + ROAD_W / 2 + 26));
    }
  }
  instancedMats(zebraGeo, new THREE.MeshBasicMaterial({ map: zebraTex, transparent: true }), zebraMats);
  // v10 — stop lines before each zebra (avenue approaches, left-hand traffic).
  const stopGeo = new THREE.PlaneGeometry(56, 6);
  stopGeo.rotateX(-Math.PI / 2);
  const stopMats = [];
  for (const ax of AVENUES) {
    for (const sy of STREETS) {
      stopMats.push(placeMat(ax + 32, 0.49, sy - ROAD_W / 2 - 33)); // southbound
      stopMats.push(placeMat(ax - 32, 0.49, sy + ROAD_W / 2 + 33)); // northbound
    }
  }
  instancedMats(stopGeo, new THREE.MeshBasicMaterial({ color: 0xd9d2b8 }), stopMats);
  // v10 — direction arrows on the main roads (avenue 2250 + street 1750).
  const arrowTex = makeArrowTexture(21);
  const arrowGeo = new THREE.PlaneGeometry(16, 26);
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMats = [];
  for (const y of [850, 1450, 2050]) {
    arrowMats.push(placeMat(2250 - 32, 0.47, y, 0)); // northbound
    arrowMats.push(placeMat(2250 + 32, 0.47, y, Math.PI)); // southbound
  }
  for (const x of [1050, 1850, 2650]) {
    arrowMats.push(placeMat(x, 0.47, 1750 + 32, -Math.PI / 2)); // eastbound
    arrowMats.push(placeMat(x, 0.47, 1750 - 32, Math.PI / 2)); // westbound
  }
  instancedMats(arrowGeo, new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false }), arrowMats);
  // v10 — tactile paving strips on the sidewalk at every crossing approach.
  const tactGeo = new THREE.PlaneGeometry(30, 12);
  tactGeo.rotateX(-Math.PI / 2);
  const tactMats = [];
  for (const ax of AVENUES) {
    for (const sy of STREETS) {
      for (const dx of [-1, 1]) {
        tactMats.push(placeMat(ax + dx * (ROAD_W / 2 + 18), 0.26, sy - ROAD_W / 2 - 35));
        tactMats.push(placeMat(ax + dx * (ROAD_W / 2 + 18), 0.26, sy + ROAD_W / 2 + 35));
      }
    }
  }
  instancedMats(tactGeo, new THREE.MeshStandardMaterial({ map: makeTactileTexture(), roughness: 1 }), tactMats);
  // v10 — manhole covers in the lanes + drain grates along the curbs.
  const mhGeo = new THREE.CylinderGeometry(7, 7, 0.5, 16);
  const mhMats = [];
  {
    const rnd = makeNoise(11);
    for (const ax of AVENUES) {
      for (const dx of [-30, 30]) {
        for (const y of [300, 900, 1500, 2100, 2700, 3300]) {
          mhMats.push(placeMat(ax + dx, 0.32, y + (rnd() - 0.5) * 100));
        }
      }
    }
    for (const sy of STREETS) {
      for (const dy of [-30, 30]) {
        for (const x of [350, 1050, 1850, 2650, 3450, 4250, 4950]) {
          mhMats.push(placeMat(x + (rnd() - 0.5) * 100, 0.32, sy + dy));
        }
      }
    }
  }
  instancedMats(mhGeo, mat(0x24211e, { roughness: 0.9 }), mhMats);
  const drainGeo = new THREE.BoxGeometry(10, 0.5, 4);
  const drainMats = [];
  for (const ax of AVENUES) {
    for (const dx of [-60, 60]) {
      for (const y of [150, 750, 1350, 1950, 2550, 3150, 3750]) {
        drainMats.push(placeMat(ax + dx, 0.32, y, Math.PI / 2));
      }
    }
  }
  for (const sy of STREETS) {
    for (const dy of [-60, 60]) {
      for (const x of [250, 850, 1450, 2050, 2650, 3250, 3850, 4450, 5050]) {
        drainMats.push(placeMat(x, 0.32, sy + dy, 0));
      }
    }
  }
  instancedMats(drainGeo, mat(0x1f1c19, { roughness: 0.9 }), drainMats);

  // Buildings v8: real brick PBR facades (Bricks097, one shared material
  // per tint — UVs scaled per building so bricks stay one size), real 3D
  // windows (instanced frame rails + recessed glass + sills, so the facade
  // has depth instead of painted rectangles), varied heights, roof clutter.
  const UP_Y = new THREE.Vector3(0, 1, 0);
  const roofColors = [0x5a4a42, 0x4a5058, 0x7d5a48]; // muted: dark brown-grey, dark slate, muted terracotta
  // Shared brick materials, one per facade tint (the tint multiplies the
  // brick map, so districts keep their colour while the brick relief is real).
  const brickMats = {};
  const tintOf = (t) => {
    if (!brickMats[t]) {
      brickMats[t] = pbr && pbr.bricks
        ? new THREE.MeshStandardMaterial({
          map: pbr.bricks.map, normalMap: pbr.bricks.normal,
          roughnessMap: pbr.bricks.rough, roughness: 1, metalness: 0.02, color: t,
        })
        : null;
    }
    return brickMats[t];
  };
  const darkMat = mat(0x3a3630);
  // Window placements, collected per building then built as instanced
  // meshes — one draw call per part for the whole city.
  const winRails = [];   // {x,y,z,ry,sx,sy,sz}
  const winGlassDay = [];
  const winGlassLit = [];
  const winSills = [];
  const glassDayTex = makeGlassTexture(false);
  const glassLitTex = makeGlassTexture(true);
  const frameMat = mat(0xd8d2c4, { flatShading: false });
  const glassDayMat = new THREE.MeshStandardMaterial({
    map: glassDayTex, metalness: 0.85, roughness: 0.15, envMapIntensity: 1.6,
  });
  const glassLitMat = new THREE.MeshStandardMaterial({
    map: glassLitTex, metalness: 0.4, roughness: 0.3,
    emissive: 0xffb84d, emissiveIntensity: 1.1, emissiveMap: glassLitTex,
  });
  for (const b of BUILDINGS) {
    // Deterministic height jitter so the skyline is not a row of equal
    // boxes. Footprint is untouched, so collision (2D) is unaffected.
    const bh = Math.round(b.h * (0.9 + ((((b.x * 7 + b.y * 13) % 10) + 10) % 10) / 10 * 0.2));
    const brickMat = tintOf(b.tint);
    if (brickMat) {
      const mesh = new THREE.Mesh(
        brickBoxGeo(b.w, bh, b.d),
        [brickMat, brickMat, darkMat, darkMat, brickMat, brickMat],
      );
      mesh.position.set(b.x, bh / 2, b.y);
      scene.add(mesh);
    } else {
      const tex = makeFacadeTexture(b.tint, 0.3, Math.floor(b.x + b.y));
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, bh, b.d),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.05 }),
      );
      mesh.position.set(b.x, bh / 2, b.y);
      scene.add(mesh);
    }
    // Ground-floor plinth: a dark band so the building sits on the street.
    scene.add(box(b.w + 3, 9, b.d + 3, 0x4a4238, b.x, 4.5, b.y));
    // Real 3D windows on all four faces: glass recessed 1 unit behind
    // the frame rails, with a sill ledge below.
    {
      const wrnd = makeNoise(Math.floor(b.x + b.y) + 7);
      const floors = Math.max(4, Math.min(32, Math.round(bh / 34))); // v14: clamp raised 20 -> 32 for the 28–32-floor towers
      const faces = [
        { fw: b.w, nx: 0, nz: 1, ax: 1, az: 0, ry: 0, bx: b.x, bz: b.y + b.d / 2 },
        { fw: b.w, nx: 0, nz: -1, ax: 1, az: 0, ry: Math.PI, bx: b.x, bz: b.y - b.d / 2 },
        { fw: b.d, nx: 1, nz: 0, ax: 0, az: 1, ry: Math.PI / 2, bx: b.x + b.w / 2, bz: b.y },
        { fw: b.d, nx: -1, nz: 0, ax: 0, az: 1, ry: -Math.PI / 2, bx: b.x - b.w / 2, bz: b.y },
      ];
      for (const f of faces) {
        const cols = Math.max(2, Math.min(8, Math.round(f.fw / 34)));
        const winW = (f.fw / cols) * 0.52;
        const winH = 15;
        for (let row = 0; row < floors; row++) {
          const wy = (bh / floors) * (row + 0.55);
          for (let col = 0; col < cols; col++) {
            const along = -f.fw / 2 + (f.fw / cols) * (col + 0.5);
            const wx = f.bx + f.ax * along;
            const wz = f.bz + f.az * along;
            const gx = wx + f.nx * 0.5, gz = wz + f.nz * 0.5;
            const rx = wx + f.nx * 1, rz = wz + f.nz * 1;
            const lit = wrnd() < 0.25;
            (lit ? winGlassLit : winGlassDay).push({ x: gx, y: wy, z: gz, ry: f.ry, sx: winW, sy: winH, sz: 1 });
            const half = winW / 2 + 1.25;
            winRails.push({ x: rx, y: wy + winH / 2 + 1.25, z: rz, ry: f.ry, sx: winW + 4, sy: 2.5, sz: 2 });
            winRails.push({ x: rx, y: wy - winH / 2 - 1.25, z: rz, ry: f.ry, sx: winW + 4, sy: 2.5, sz: 2 });
            winRails.push({ x: rx - f.ax * half, y: wy, z: rz - f.az * half, ry: f.ry, sx: 2.5, sy: winH, sz: 2 });
            winRails.push({ x: rx + f.ax * half, y: wy, z: rz + f.az * half, ry: f.ry, sx: 2.5, sy: winH, sz: 2 });
            winSills.push({ x: wx + f.nx * 1.2, y: wy - winH / 2 - 2.5, z: wz + f.nz * 1.2, ry: f.ry, sx: winW + 7, sy: 2, sz: 3.5 });
          }
        }
      }
    }
    const roofCol = roofColors[Math.floor(b.hue * 3) % 3];
    const roofHex = '#' + roofCol.toString(16).padStart(6, '0');
    if (bh < 200) {
      // Gable roof: triangular prism from a 3-sided cylinder, tiled.
      const rise = 0.55 * (b.d / 2);
      const geo = new THREE.CylinderGeometry(1, 1, b.w + 8, 3);
      geo.rotateZ(Math.PI / 2);
      geo.rotateX(-Math.PI / 2);
      const roof = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ map: makeRoofTexture(roofHex), roughness: 0.9 }),
      );
      roof.scale.set(1, rise / 1.5, (b.d + 8) / 1.732);
      roof.position.set(b.x, bh + 0.5 * (rise / 1.5), b.y);
      scene.add(roof);
      // TV antenna on the ridge.
      if (b.hue < 0.6) {
        const ant = new THREE.Group();
        ant.add(cyl(1, 1, 26, 0x3a3f4a, 0, 13, 0, 5));
        ant.add(box(16, 1, 1, 0x3a3f4a, 0, 22, 0));
        ant.add(box(10, 1, 1, 0x3a3f4a, 0, 18, 0));
        ant.position.set(b.x, bh + rise, b.y);
        scene.add(ant);
      }
      // Roof AC unit on low blocks.
      if (b.hue < 0.4) scene.add(box(14, 8, 10, 0xd8d8d0, b.x + b.w / 4, bh + rise + 2, b.y - b.d / 4));
    } else {
      const roof = box(b.w + 6, 6, b.d + 6, 0xa8adb8, b.x, bh + 3, b.y);
      scene.add(roof);
      // Parapet around the flat roof edge.
      scene.add(box(b.w + 6, 4, 3, 0x8a8f9a, b.x, bh + 8, b.y + b.d / 2 + 1.5));
      scene.add(box(b.w + 6, 4, 3, 0x8a8f9a, b.x, bh + 8, b.y - b.d / 2 - 1.5));
      scene.add(box(3, 4, b.d + 6, 0x8a8f9a, b.x + b.w / 2 + 1.5, bh + 8, b.y));
      scene.add(box(3, 4, b.d + 6, 0x8a8f9a, b.x - b.w / 2 - 1.5, bh + 8, b.y));
      // Water tank on the flat roof.
      scene.add(cyl(10, 10, 16, 0x2f6f4f, b.x - b.w / 4, bh + 14, b.y, 10));
      scene.add(cone(11, 6, 0x2f6f4f, b.x - b.w / 4, bh + 25, b.y, 10));
      // Mid-height setback ledge on high-rises: a horizontal band that
      // breaks the flat facade so the tower reads as stepped tiers.
      if (bh >= 350) {
        scene.add(box(b.w + 4, 4, b.d + 4, 0x6a655c, b.x, Math.round(bh * 0.6), b.y));
      }
      // Rooftop penthouse (setback top floor) + roof AC + antenna mast.
      // On high-rises the penthouse is a real 2-storey tier, not a 14-unit cap.
      const phH = bh >= 350 ? 46 : 14;
      const phW = bh >= 350 ? 0.55 : 0.45;
      scene.add(box(b.w * phW, phH, b.d * phW, b.tint, b.x, bh + 6 + phH / 2, b.y));
      if (bh >= 350) scene.add(box(b.w * phW + 4, 4, b.d * phW + 4, 0xa8adb8, b.x, bh + 6 + phH + 2, b.y));
      scene.add(box(14, 8, 10, 0xd8d8d0, b.x + b.w / 4, bh + 10, b.y + b.d / 4));
      const mast = new THREE.Group();
      mast.add(cyl(1, 1, 30, 0x3a3f4a, 0, 15, 0, 5));
      mast.add(box(18, 1, 1, 0x3a3f4a, 0, 26, 0));
      mast.position.set(b.x - b.w / 4, bh + 6, b.y - b.d / 4);
      scene.add(mast);
    }
    // AC units on the south face.
    const acN = b.hue < 0.5 ? 2 : 1;
    for (let i = 0; i < acN; i++) {
      const ax = b.x - b.w / 4 + (i * b.w) / 2;
      const ay = 30 + (i * 37) % Math.max(20, bh - 60);
      scene.add(box(12, 8, 6, 0xd8d8d0, ax, ay, b.y + b.d / 2 + 3));
      scene.add(box(10, 1, 1, 0x3a3f4a, ax, ay - 3, b.y + b.d / 2 + 6));
    }
  }
  // v8 — one draw call per window part for the whole city.
  if (winRails.length) {
    const placeWin = (it, v, q, s, c) => {
      v.set(it.x, it.y, it.z);
      q.setFromAxisAngle(UP_Y, it.ry);
      s.set(it.sx, it.sy, it.sz);
      c.set(0xffffff);
    };
    scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), frameMat, winRails, placeWin));
    if (winGlassDay.length) scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), glassDayMat, winGlassDay, placeWin));
    if (winGlassLit.length) scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), glassLitMat, winGlassLit, placeWin));
    scene.add(instanced(new THREE.BoxGeometry(1, 1, 1), frameMat, winSills, placeWin));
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
  // Power lines: sagging wires between the avenue poles (very Jakarta).
  {
    const seg = [];
    for (let i = 0; i < POLES.length - 1; i++) {
      const a = POLES[i], b = POLES[i + 1];
      if (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 500) continue;
      for (const [wy, off] of [[82, -2], [78, 2]]) {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(a.x, wy, a.y),
          new THREE.Vector3((a.x + b.x) / 2 + off, wy - 14, (a.y + b.y) / 2),
          new THREE.Vector3(b.x, wy, b.y),
        );
        const pts = curve.getPoints(10);
        for (let k = 0; k < pts.length - 1; k++) seg.push(pts[k], pts[k + 1]);
      }
    }
    scene.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(seg),
      new THREE.LineBasicMaterial({ color: 0x1c1c1c }),
    ));
  }
  // Street props: bins, a hydrant, and two billboards near the mall.
  for (const [bx, by, col] of [[980, 1080, 0x2f6f4f], [1180, 1080, 0x3a3f4a], [2050, 1240, 0x2f6f4f]]) {
    const bin = new THREE.Group();
    bin.add(box(12, 18, 12, col, 0, 9, 0));
    bin.add(box(13, 2, 13, 0x1c1c1c, 0, 19, 0));
    bin.position.set(bx, 0.4, by);
    scene.add(bin);
  }
  {
    const hyd = new THREE.Group();
    hyd.add(cyl(5, 6, 16, 0xd94f3d, 0, 8, 0, 8));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(5, 8, 6), mat(0xd94f3d));
    cap.position.set(0, 17, 0);
    hyd.add(cap);
    hyd.add(box(14, 3, 3, 0xd94f3d, 0, 12, 0));
    hyd.position.set(1250, 0.4, 1080);
    scene.add(hyd);
  }
  for (const [bx, by, text, bg] of [[728, 2600, 'KOPI KAPAL', '#3a2a10'], [1528, 2600, 'BLOK M SQUARE', '#7a1010']]) {
    const bb = new THREE.Group();
    bb.add(box(4, 60, 4, 0x3a3f4a, 0, 30, 0));
    const tex = makeSignTexture(text, bg, '#ffffff');
    const board = new THREE.Mesh(new THREE.PlaneGeometry(120, 30), new THREE.MeshBasicMaterial({ map: tex }));
    board.position.set(0, 68, 0);
    bb.add(board);
    bb.position.set(bx, 0.4, by);
    scene.add(bb);
  }

  // Trees (instanced trunks + canopies) — v8: five puffs per tree at
  // wider offsets with a varied green palette and smooth shading, so
  // the crown reads as foliage, not one green ball on a stick.
  scene.add(instanced(
    new THREE.CylinderGeometry(2.5, 4, 14, 5), mat(0xffffff),
    TREES, (t, v, q, s, c) => { v.set(t.x, 7.4, t.y); q.identity(); s.set(t.s, t.s, t.s); c.set(0x6b4423); },
  ));
  const canopy = (r, dx, dy, dz, col) => scene.add(instanced(
    new THREE.SphereGeometry(r, 10, 8), mat(0xffffff, { flatShading: false }),
    TREES, (t, v, q, s, c) => { v.set(t.x + dx * t.s, dy * t.s, t.y + dz * t.s); q.identity(); s.set(t.s, t.s, t.s); c.set(col); c.offsetHSL(0, 0, ((t.x * 7 + t.y * 13) % 5 - 2) * 0.02); },
  ));
  canopy(16, 0, 24, 0, 0x2f7d32);
  canopy(11, 13, 26, 3, 0x43a047);
  canopy(10, -12, 29, 4, 0x388e3c);
  canopy(9, 0, 32, -11, 0x66bb6a);
  canopy(7, 8, 33, -5, 0x7cb342);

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

  // Cars: parked (drivable) + traffic — the real NJ41 .glb sedan and
  // hatchback when they loaded, procedural otherwise. The hero car is
  // the orange sedan; the white parked car is the hatchback; traffic
  // alternates sedan / hatchback in its colours.
  carGroups = {};
  PARKED_CARS.forEach((pc, i) => {
    let g;
    // The player car ('avanza', orange) is the realistic Sketchfab sedan.
    if (pc.id === 'avanza' && sedanReal) g = makeSedanReal(sedanReal, pc.color).group;
    else if (glbModels) g = makeCarGLB(pc.id === 'putih' ? glbModels.hatchback : glbModels.sedan, pc.color, pc.id === 'putih' ? HATCH_SCALE_F : SEDAN_SCALE_F).group;
    else g = makeCarMesh(pc.color);
    g.position.set(pc.x, 0.4, pc.y);
    g.rotation.y = -pc.angle;
    scene.add(g);
    carGroups[pc.id] = g;
  });
  // v11 — the realistic sedan is 124 meshes: cap it at 6 traffic cars
  // total (was "every other slot", which would be 18 of 36 now).
  let realSedanUsedV11 = 0;
  trafficGroups = TRAFFIC.map((t, i) => {
    let g;
    if (t.motor) g = makeMotorMesh(t.color);
    // The realistic sedan is 124 meshes — v8 uses it on every other
    // traffic slot (6 sedans); the rest stay NJ41 so the draw-call
    // count stays sane.
    else if ((i % 2 === 0) && sedanReal && realSedanUsedV11 < 6) { g = makeSedanReal(sedanReal, t.color).group; realSedanUsedV11++; }
    else if (glbModels) g = makeCarGLB(i % 2 === 0 ? glbModels.sedan : glbModels.hatchback, t.color, i % 2 === 0 ? SEDAN_SCALE_F : HATCH_SCALE_F).group;
    else g = makeCarMesh(t.color);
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

  // Dika: the real Mixamo character (Remy), recolored to his own look —
  // black jacket, black hair, dark pants, brown crossbody bag. Falls back
  // to the mc.glb courier, then to the procedural person.
  const dika = mixamoModels
    ? makePersonMixamo(mixamoModels.remy, mixamoModels.clips, { scale: 1.15 })
    : glbModels
      ? makePersonGLB(glbModels.mc, { scale: 1.15, colors: { shirt: 0x141414, cap: 0x141414, pants: 0x2b2f38 } })
      : makePerson(0x141414, 0x2b2f38, 1.15, { bag: true });
  rakaGroup = dika.group;
  rakaParts = dika;
  if (dika.glb || dika.mixamo) addBagGLB(dika.group);
  scene.add(rakaGroup);
  // v13 — ALL NPCs are the same Mixamo Remy model as Dika (febri:
  // "NPC nya sama in kaya Dika semua"). The 20 crowd walkers were the
  // mc.glb courier in v12; now they are Remy too — but with the walk
  // pose BAKED once (makePersonMixamoPosed, no AnimationMixer per
  // walker), so the per-frame animation cost does not grow: the walk
  // bob + sway ride on the inner group like the .glb path. Heroes keep
  // full Mixamo animation. Every NPC is scale 1.15, exactly Dika's
  // height. Variation: shirt / pants / hair colours cycled so no two
  // neighbours match. Baked phase stays near a legs-together passing
  // pose (0 / 0.5 ± 0.06 jitter — probe: spread 6.2-6.6 there, 23-24
  // at mid-stride) so a walker that stops mid-route does not freeze
  // mid-stride.
  const CROWD_CAPS = [0x1c1c1c, 0x2b7fd4, 0xd94f3d, 0xe8b13c, 0x5a8a3a, 0xf5f5f5, 0x7a5fd0, 0xd14d8f];
  const CROWD_HAIR = [0x141414, 0x6b4423, 0x8a6d3b, 0x3a3a3a, 0xc8b090, 0x5a3a1a, 0x2b2b2b, 0x9a7b4f];
  pedGroups = state.pedestrians.map((v, i) => {
    const p = v.crowd
      ? mixamoModels
        ? makePersonMixamoPosed(mixamoModels.remy, mixamoModels.clips, {
            scale: 1.15,
            phase: (i % 2 === 0 ? 0 : 0.5) + (((i * 0.13) % 0.12) - 0.06),
            colors: { Topmat: v.shirt, Bottommat: v.pants, Hairmat: CROWD_HAIR[i % CROWD_HAIR.length], Shoesmat: 0x1c1c20 },
          })
        : glbModels
          ? makePersonGLB(glbModels.mc, { scale: 1.15, colors: { shirt: v.shirt, pants: v.pants, cap: CROWD_CAPS[i % CROWD_CAPS.length],
              skin: 0x8a5a30 } })
          : makePerson(v.shirt, v.pants, 1.15, v.shirtText ? { shirtText: v.shirtText } : {})
      : mixamoModels
        ? makePersonMixamo(mixamoModels.remy, mixamoModels.clips, { scale: 1.15, colors: { Topmat: v.shirt, Bottommat: v.pants, Hairmat: 0x6b4423 } })
        : glbModels
          ? makePersonGLB(glbModels.person, { scale: 1.15, colors: { shirt: v.shirt, cap: 0x6b4423, pants: v.pants } })
          : makePerson(v.shirt, v.pants, 1.15, v.shirtText ? { shirtText: v.shirtText } : {});
    if ((p.glb || p.mixamo || p.mixamoPosed) && v.shirtText) addShirtLabelGLB(p.group, v.shirtText);
    p.group.position.set(v.x, 0.4, v.y);
    scene.add(p.group);
    return { ...p, v };
  });
  // Police officer: the Mixamo character in navy, as shipped for the
  // .glb person before it.
  const cop = mixamoModels
    ? makePersonMixamo(mixamoModels.remy, mixamoModels.clips, { scale: 1.15, colors: { Topmat: 0x1e3a5f, Bottommat: 0x1e2a3a, Hairmat: 0x141414 } })
    : glbModels
      ? makePersonGLB(glbModels.person, { scale: 1.15 })
      : makePerson(0x1e3a5f, 0x1e2a3a, 1.15, { cap: 0x1e3a5f });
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

  // Shadows: every standard-material mesh casts and receives (the sky dome
  // is a ShaderMaterial and the HUD shadow discs are basic, so both are
  // skipped automatically).
  scene.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  // The scene is only complete here — renderWorld must not touch it
  // before this point (a half-built scene throws on the null uniforms
  // and kills the frame loop, which never reschedules after a throw).
  sceneReady = true;
  // v13 — test hook: measure real body-only bbox sizes in the live
  // scene (scale probe). Same spirit as the existing window.__jaksel
  // test hooks. Blob shadows (NJ41 'Shadow', CircleGeometry discs) and
  // hidden meshes are skipped so the numbers are the bodies, not the
  // ground shadows.
  if (typeof window !== 'undefined' && window.__jaksel) {
    window.__jaksel.measureScale = () => {
      const out = {};
      const box = new THREE.Box3();
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      const tmp = new THREE.Box3();
      const measure = (name, obj) => {
        if (!obj) return;
        obj.updateWorldMatrix(true, true);
        box.makeEmpty();
        obj.traverse((o) => {
          if (!o.isMesh || !o.geometry || o.visible === false || o.name === 'Shadow') return;
          if (o.geometry.type === 'CircleGeometry') return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
          box.union(tmp);
        });
        if (box.isEmpty()) return;
        box.getSize(size);
        box.getCenter(center);
        out[name] = {
          size: [+size.x.toFixed(1), +size.y.toFixed(1), +size.z.toFixed(1)],
          center: [+center.x.toFixed(1), +center.y.toFixed(1), +center.z.toFixed(1)],
        };
      };
      measure('dika', rakaGroup);
      pedGroups.forEach((pg, i) => measure(pg.v.crowd ? `crowd${i}` : `hero${i}`, pg.group));
      Object.entries(carGroups).forEach(([id, g]) => measure(`parked-${id}`, g));
      trafficGroups.forEach((g, i) => measure(`traffic${i}${TRAFFIC[i].motor ? '-motor' : ''}`, g));
      measure('police', policeGroup);
      return out;
    };
    // v14 — staging hook for the review shots: move traffic cars onto a
    // stretch of road (they are real game traffic; the render loop
    // positions their groups from TRAFFIC every frame, so this moves the
    // visible cars). Shot 2 needs cars in frame, and waiting for them
    // to wander in cost v13 an empty frame + two timed-out re-shoots.
    window.__jaksel.stageTraffic = (placements) => {
      for (const { i, x, y, angle } of placements) {
        const t = TRAFFIC[i];
        if (!t) continue;
        t.x = x; t.y = y;
        if (angle !== undefined) t.angle = angle;
      }
    };
  }
  // Exposed for the shot/play-test scripts: they must wait for this
  // before framing, or the first shot catches an empty scene (the
  // Mixamo + sedan loads take seconds under SwiftShader).
  state.sceneReady = true;

  // v7 — post-processing: bloom (neon/lamps/sun glow, subtle) + SMAA (the
  // composer bypasses the renderer's MSAA) + output (tone mapping + sRGB).
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(
      new THREE.Vector2(VIEW_W, VIEW_H), 0.25, 0.5, 0.85,
    ));
    composer.addPass(new SMAAPass(VIEW_W, VIEW_H));
    composer.addPass(new OutputPass());
  } catch (e) {
    console.warn('Post-processing composer failed, using direct render:', e);
    composer = null;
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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  camera = new THREE.PerspectiveCamera(55, VIEW_W / VIEW_H, 1, 7000);
  return renderer;
}

function followTarget(state, out) {
  const { player, car } = state;
  if (player.inCar) {
    // Three-quarter chase view behind the car.
    out.x = car.x; out.z = car.y; out.heading = car.angle; out.dist = 300; out.height = 205; out.side = 70;
  } else {
    out.x = player.x; out.z = player.y; out.heading = player.heading; out.dist = 225; out.height = 175; out.side = 0;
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

// Mixamo people: pick the clip by state (idle / walk / run), crossfade,
// and tick the mixer with the frame dt. The punch lean and flinch still
// ride on inner.rotation.x like the .glb path (the mixer drives the
// bones, not the inner group), and the walk clip carries its own bob, so
// no procedural bob is applied.
function updateMixamoAnim(parts, moving, sprinting, dt) {
  if (!parts.mixer) return;
  const want = moving ? (sprinting ? 'run' : 'walk') : 'idle';
  if (parts.current !== want) {
    const prev = parts.actions[parts.current];
    const next = parts.actions[want];
    if (prev) prev.fadeOut(0.2);
    next.reset().fadeIn(0.2).play();
    parts.current = want;
  }
  parts.mixer.update(dt);
}

export function renderWorld(state, time, dt = 1 / 60) {
  if (!renderer) return;
  if (!sceneReady) {
    // The scene builds async (the .glb models load first); the game loop
    // keeps running and rendering starts once it is ready.
    if (!sceneBuilding) {
      sceneBuilding = true;
      buildScene(state).then(() => { snapCamera(state); }).catch((e) => console.error('buildScene failed', e));
    }
    return;
  }
  const { player, car, quests, particles, pedestrians, dayT } = state;
  const dl = daylightOf(dayT);
  const night = 1 - dl;
  const golden = Math.max(0, 1 - Math.abs(dayT) * 14) + Math.max(0, 1 - Math.abs(dayT - 0.5) * 14);

  // Sky, fog, sun: the shader dome follows the time of day; the flat
  // scene.background colour is kept only as the fog tint.
  _sky.copy(SKY_DAY).lerp(SKY_NIGHT, night * 0.9);
  if (golden > 0) _sky.lerp(SKY_SUNSET, Math.min(1, golden) * 0.8);
  scene.fog.color.copy(_sky);
  skyUniforms.nightFactor.value = night;
  skyUniforms.cloudCover.value = 0.6;
  if (golden > 0.4) {
    skyUniforms.topColor.value.set('#7d6bb0');
    skyUniforms.horizonColor.value.set('#ff7a26');
    skyUniforms.sunColor.value.set('#ff8c2e');
  } else if (night > 0.6) {
    skyUniforms.topColor.value.set('#0b1338');
    skyUniforms.horizonColor.value.set('#1a2340');
    skyUniforms.sunColor.value.set('#fff3c0');
  } else {
    skyUniforms.topColor.value.set('#6fb1e8');
    skyUniforms.horizonColor.value.set('#ffd9a0');
    skyUniforms.sunColor.value.set('#fff3c0');
  }
  _sunCol.copy(SUN_DAY).lerp(SUN_SET, Math.min(1, golden) * 0.8);
  sun.color.copy(_sunCol);
  sun.intensity = 0.35 + dl * 1.9;
  const sunAng = dayT * Math.PI * 2;
  const sunElev = Math.sin(sunAng) * 0.9 + 0.25;
  const fx = player.inCar ? car.x : player.x;
  const fz = player.inCar ? car.y : player.y;
  sun.position.set(fx + Math.cos(sunAng) * 1200, Math.max(120, sunElev * 1200), fz + Math.sin(sunAng) * 1200);
  sun.target.position.set(fx, 0, fz);
  hemi.intensity = 0.45 + dl * 0.7;
  // The shader dome's sun follows the same angle as the directional light.
  skyUniforms.sunDir.value.set(Math.cos(sunAng), Math.max(0.05, sunElev), Math.sin(sunAng)).normalize();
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
    rakaGroup.rotation.y = Math.PI / 2 - player.heading;
    const swing = player.moving ? Math.sin(player.walkPhase) * 0.55 : 0;
    if (rakaParts.mixamo) {
      updateMixamoAnim(rakaParts, player.moving, player.sprinting, dt);
      const punch = player.punchT > 0 ? Math.sin((1 - player.punchT / 0.35) * Math.PI) : 0;
      rakaParts.inner.rotation.x = player.arrested > 0 ? 0 : (punch * 0.18 + (player.moving ? 0.05 : 0));
      rakaParts.inner.rotation.z = 0;
      rakaParts.inner.position.y = 0;
    } else if (rakaParts.glb) {
      // The .glb model has no separate limbs: the whole body bobs, sways
      // and leans instead (punch = a forward lean, arrest = still).
      const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 1.5 : Math.sin(time * 1.2) * 0.5;
      rakaParts.inner.position.y = bob;
      rakaParts.inner.rotation.z = player.moving ? Math.sin(player.walkPhase) * 0.04 : 0;
      const punch = player.punchT > 0 ? Math.sin((1 - player.punchT / 0.35) * Math.PI) : 0;
      rakaParts.inner.rotation.x = player.arrested > 0 ? 0 : (punch * 0.18 + (player.moving ? 0.05 : 0));
    } else {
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
  }
  // Police: chases, stands behind you during the arrest, walks away after.
  if (state.police) {
    policeGroup.visible = true;
    policeGroup.position.set(state.police.x, 0.4, state.police.y);
    policeGroup.rotation.y = Math.PI / 2 - state.police.heading;
    const pswing = state.police.moving ? Math.sin(state.police.walkPhase) * 0.5 : 0;
    if (policeParts.mixamo) {
      updateMixamoAnim(policeParts, state.police.moving, false, dt);
      policeParts.inner.rotation.x = 0;
      policeParts.inner.rotation.z = 0;
      policeParts.inner.position.y = 0;
    } else if (policeParts.glb) {
      policeParts.inner.position.y = state.police.moving ? Math.abs(Math.sin(state.police.walkPhase)) * 1.2 : 0;
      policeParts.inner.rotation.z = state.police.moving ? Math.sin(state.police.walkPhase) * 0.04 : 0;
    } else {
      policeParts.legL.rotation.x = pswing;
      policeParts.legR.rotation.x = -pswing;
      policeParts.armL.rotation.x = 0;
      policeParts.armR.rotation.x = 0;
    }
  } else {
    policeGroup.visible = false;
  }
  // Pedestrians: walk their routes, flinch when punched.
  for (const pg of pedGroups) {
    pg.group.position.set(pg.v.x, 0.4, pg.v.y);
    pg.group.rotation.y = Math.PI / 2 - pg.v.heading;
    const swing = pg.v.moving ? Math.sin(pg.v.walkPhase) * 0.5 : 0;
    if (pg.mixamo) {
      updateMixamoAnim(pg, pg.v.moving, false, dt);
      pg.inner.rotation.x = pg.v.flinch > 0 ? -0.25 * (pg.v.flinch / 0.6) : 0;
      pg.inner.rotation.z = 0;
      pg.inner.position.y = 0;
    } else if (pg.mixamoPosed) {
      // v13 — baked-pose crowd: no mixer to tick; the walk bob + sway
      // ride on the inner group like the .glb path (the stride is baked
      // into the bones, so this bob is the only motion they need).
      pg.inner.position.y = pg.v.moving ? Math.abs(Math.sin(pg.v.walkPhase)) * 1.2 : 0;
      pg.inner.rotation.z = pg.v.moving ? Math.sin(pg.v.walkPhase) * 0.04 : 0;
      pg.inner.rotation.x = pg.v.flinch > 0 ? -0.25 * (pg.v.flinch / 0.6) : 0;
    } else if (pg.glb) {
      pg.inner.position.y = pg.v.moving ? Math.abs(Math.sin(pg.v.walkPhase)) * 1.2 : 0;
      pg.inner.rotation.z = pg.v.moving ? Math.sin(pg.v.walkPhase) * 0.04 : 0;
      pg.inner.rotation.x = pg.v.flinch > 0 ? -0.25 * (pg.v.flinch / 0.6) : 0;
    } else {
      pg.legL.rotation.x = swing;
      pg.legR.rotation.x = -swing;
      pg.group.rotation.x = pg.v.flinch > 0 ? -0.25 * (pg.v.flinch / 0.6) : 0;
    }
  }

  updateParticles3D(particles);
  updateCamera(state.cam, 0, 0, 1 / 60, state);
  if (composer) composer.render();
  else renderer.render(scene, camera);
}

// Keep the old 2D export name used by the HUD-free paths (unused in 3D).
export function drawWorld() {
  // No-op: the 3D renderer draws through renderWorld().
}

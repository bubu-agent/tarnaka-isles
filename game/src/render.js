// Tarnaka Isles — 3D world rendering (three.js, low-poly sunset style).
// The world logic (islands, quests, movement, collision) is unchanged from
// the 2D version: world (x, y) maps to three (x, height, y), so "north" is
// -z. The HUD stays a 2D canvas on top; this file only draws the 3D world.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD_W, WORLD_H, COLORS, VIEW_W, VIEW_H } from './config.js';
import {
  ISLANDS, LANDMARKS, DOCKS, TREES, ROCKS, FLOWERS, CRYSTALS, PALMS, PATHS,
} from './world.js';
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
let beamCone = null;
let windmillBlades = null;
let marker = null;
let markerBeam = null;
let beaconGlow = null;
let boatGroup = null;
let rakaGroup = null;
let rakaParts = null;
let villagerGroups = [];
let foamRings = [];
let particleSystems = {};
let camInit = false;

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

// --- Raka and villagers: low-poly courier, orange shirt, yellow cap -------
function makePerson(shirt, cap, scale = 1) {
  const g = new THREE.Group();
  const skin = 0xf2c184;
  const dark = 0x3a3f4a;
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
  const legL = new THREE.Mesh(legGeo, mat(dark));
  legL.position.set(-4, 15, 0);
  const legR = new THREE.Mesh(legGeo, mat(dark));
  legR.position.set(4, 15, 0);
  g.add(legL, legR);
  // Body (orange shirt) + satchel.
  const body = box(17, 18, 10, shirt, 0, 24, 0);
  g.add(body);
  const satchel = box(7, 9, 4, 0x8a5a33, 10, 22, 0);
  g.add(satchel);
  // Head + yellow cap.
  const head = new THREE.Mesh(new THREE.SphereGeometry(8.5, 10, 8), mat(skin));
  head.position.set(0, 40, 0);
  g.add(head);
  const capTop = cyl(8.8, 8.8, 4.5, cap, 0, 46, 0, 10);
  g.add(capTop);
  const brim = box(11, 2.5, 7, cap, 0, 44.5, 8.5);
  g.add(brim);
  g.scale.setScalar(scale);
  return { group: g, legL, legR, body, head };
}

function makeBoatMesh() {
  const g = new THREE.Group();
  // Hull along +x (bow at +x), wood brown.
  const hull = box(64, 10, 26, 0x7a4a26, 0, 6, 0);
  g.add(hull);
  const deck = box(56, 3, 20, 0xa06a35, 0, 12, 0);
  g.add(deck);
  const bow = cone(13, 22, 0x7a4a26, 40, 6, 0, 4);
  bow.rotation.z = -Math.PI / 2;
  g.add(bow);
  // Mast + sails (white + gold triangles, vertical, along the boat's axis).
  const mast = cyl(2, 2.5, 52, 0x5a3a22, 0, 34, 0, 6);
  g.add(mast);
  const shape = new THREE.Shape();
  shape.moveTo(0, -24); shape.lineTo(0, 10); shape.quadraticCurveTo(20, -8, 2, 8);
  shape.lineTo(0, -24);
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(0xfff6e0, { side: THREE.DoubleSide }));
  sail.position.set(2, 44, 0);
  sail.rotation.y = 0.5; // angled so the sail reads from behind, not edge-on
  g.add(sail);
  const shape2 = new THREE.Shape();
  shape2.moveTo(0, -24); shape2.lineTo(0, 8); shape2.lineTo(-16, -6); shape2.lineTo(0, -24);
  const sail2 = new THREE.Mesh(new THREE.ShapeGeometry(shape2), mat(0xffd94d, { side: THREE.DoubleSide }));
  sail2.position.set(0, 44, 0);
  sail2.rotation.y = 0.5;
  g.add(sail2);
  // Flag.
  const flag = box(13, 7, 1, 0xe2603f, 7, 62, 0);
  g.add(flag);
  // Shadow on the water.
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(34, 14),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16 }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.scale.set(1.5, 1, 1);
  sh.position.y = 0.4;
  g.add(sh);
  return g;
}

// --- landmarks ---------------------------------------------------------------
function makeVillage() {
  const g = new THREE.Group();
  const huts = [[-90, 40], [-30, 78], [55, 55], [110, -10], [-110, -55]];
  for (const [dx, dz] of huts) {
    const hut = new THREE.Group();
    hut.add(box(40, 28, 40, 0xf7ead0, 0, 14, 0));
    const roof = cone(32, 22, 0xe2603f, 0, 39, 0, 4);
    roof.rotation.y = Math.PI / 4;
    hut.add(roof);
    hut.add(box(10, 14, 2, 0x5a3a22, 0, 7, 20.5));
    const win = box(8, 8, 1, 0xffe9a3, -13, 16, 20.5, { emissive: 0xffe9a3, emissiveIntensity: 0.7 });
    hut.add(win);
    hut.position.set(dx, 0.4, dz);
    g.add(hut);
  }
  // Market stall with striped awning.
  const stall = new THREE.Group();
  stall.add(box(4, 18, 4, 0x8a5a33, -18, 9, 0));
  stall.add(box(4, 18, 4, 0x8a5a33, 18, 9, 0));
  stall.add(box(48, 3, 16, 0xe2603f, 0, 19, 0));
  stall.add(box(12, 3.4, 16, 0xf7ead0, -12, 19, 0));
  stall.add(box(12, 3.4, 16, 0xf7ead0, 12, 19, 0));
  stall.position.set(0, 0.4, 96);
  g.add(stall);
  // Extra houses along the main street — the "kota Senja" feel.
  const street = [[-190, -40], [-150, 30], [180, 90], [210, -60], [-210, 110], [150, 140]];
  for (const [dx, dz] of street) {
    const h = new THREE.Group();
    h.add(box(36, 24, 34, 0xf2e3c8, 0, 12, 0));
    const roof = cone(28, 18, 0xd95f43, 0, 33, 0, 4);
    roof.rotation.y = Math.PI / 4;
    h.add(roof);
    h.add(box(9, 12, 2, 0x5a3a22, 0, 6, 17.5));
    h.position.set(dx, 0.4, dz);
    g.add(h);
  }
  // Main street (dirt road through the village).
  const road = new THREE.Mesh(new THREE.PlaneGeometry(46, 420), mat(0xc9a06a, { roughness: 1 }));
  road.rotation.x = -Math.PI / 2;
  road.rotation.z = 0.5;
  road.position.set(0, 0.45, 40);
  g.add(road);
  // Two parked cars (NJ41 flavour) + street lamps.
  for (const [dx, dz, ry] of [[-60, -120, 0.3], [80, -140, -0.4]]) {
    const car = new THREE.Group();
    car.add(box(46, 13, 22, 0xd94f3d, 0, 9, 0));
    car.add(box(24, 11, 20, 0x2b3a55, -2, 20, 0));
    for (const [wx, wz] of [[-15, -11], [15, -11], [-15, 11], [15, 11]]) {
      const wheel = cyl(6, 6, 4, 0x1c1c1c, wx, 6, wz, 8);
      wheel.rotation.x = Math.PI / 2;
      car.add(wheel);
    }
    car.position.set(dx, 0.4, dz);
    car.rotation.y = ry;
    g.add(car);
  }
  for (const [dx, dz] of [[-40, -60], [40, 20], [-30, 130]]) {
    const lamp = new THREE.Group();
    lamp.add(cyl(1.5, 2, 46, 0x3a3f4a, 0, 23, 0, 6));
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(5, 8, 6),
      mat(0xffe9a3, { emissive: 0xffe9a3, emissiveIntensity: 1.2 }),
    );
    bulb.position.set(0, 48, 0);
    lamp.add(bulb);
    lamp.position.set(dx, 0.4, dz);
    g.add(lamp);
  }
  return g;
}

function makeLighthouse() {
  const g = new THREE.Group();
  g.add(cyl(24, 26, 10, 0xf4f1e6, 0, 5, 0, 12));
  g.add(cyl(13, 19, 78, 0xf4f1e6, 0, 49, 0, 12));
  g.add(cyl(15.5, 17, 12, 0xe2603f, 0, 38, 0, 12));
  g.add(cyl(14.5, 15.5, 12, 0xe2603f, 0, 66, 0, 12));
  g.add(cyl(16, 16, 6, 0x3a3f4a, 0, 90, 0, 12));
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(7, 10, 8),
    mat(0xffe98a, { emissive: 0xffe98a, emissiveIntensity: 2 }),
  );
  lamp.position.set(0, 96, 0);
  g.add(lamp);
  const roof = cone(17, 14, 0x3a3f4a, 0, 106, 0, 8);
  g.add(roof);
  // Rotating beam: a long translucent cone, horizontal.
  const beamGeo = new THREE.ConeGeometry(34, 420, 12, 1, true);
  beamGeo.translate(0, 210, 0);
  beamGeo.rotateZ(-Math.PI / 2);
  beamCone = new THREE.Mesh(beamGeo, basic(0xfff3b0, { transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  beamCone.position.set(0, 96, 0);
  g.add(beamCone);
  return g;
}

function makeWindmill() {
  const g = new THREE.Group();
  const tower = cyl(16, 26, 64, 0xefe3c8, 0, 32, 0, 4);
  tower.rotation.y = Math.PI / 4;
  g.add(tower);
  const roof = cone(24, 22, 0xe2603f, 0, 74, 0, 4);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  g.add(box(12, 18, 2, 0x5a3a22, 0, 9, 24));
  const hub = new THREE.Group();
  hub.position.set(0, 56, 24);
  for (let i = 0; i < 4; i++) {
    const blade = box(8, 54, 2, 0xf7ead0, 0, 30, 0);
    const holder = new THREE.Group();
    holder.rotation.z = (i * Math.PI) / 2;
    holder.add(blade);
    hub.add(holder);
  }
  hub.add(new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), mat(0x8a5a33)));
  g.add(hub);
  windmillBlades = hub;
  return g;
}

function makeRuins() {
  const g = new THREE.Group();
  const stones = [[-46, 18, 0.2], [-18, 30, -0.1], [22, 28, 0.15], [52, 8, 0.3], [-58, -14, -0.25]];
  for (const [dx, dz, r] of stones) {
    const s = box(26, 36, 18, 0x9aa3ad, dx, 18, dz);
    s.rotation.y = r;
    g.add(s);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(62, 5, 8, 24), mat(0x7d8894));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 2;
  g.add(ring);
  const big = new THREE.Mesh(
    new THREE.OctahedronGeometry(30),
    mat(0x7fe3ff, { emissive: 0x7fe3ff, emissiveIntensity: 0.9 }),
  );
  big.position.set(0, 30, 6);
  big.scale.y = 1.6;
  g.add(big);
  return g;
}

function makeObservatory() {
  const g = new THREE.Group();
  g.add(box(68, 34, 68, 0xf7ead0, 0, 17, 0));
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(34, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    mat(0xb87333, { metalness: 0.35 }),
  );
  dome.position.set(0, 34, 0);
  g.add(dome);
  g.add(box(20, 26, 4, 0x8a5a2b, 0, 44, 26));
  const scope = cyl(3, 4, 34, 0xdfe6ee, 10, 62, 10, 8);
  scope.rotation.z = -0.6;
  scope.rotation.x = 0.3;
  g.add(scope);
  g.add(box(10, 16, 2, 0x5a3a22, 0, 8, 34.5));
  return g;
}

function makeDock() {
  const g = new THREE.Group();
  g.add(box(16, 4, 68, 0x7a5230, 0, 2, 0));
  for (let i = 0; i < 4; i++) g.add(box(28, 3, 8, 0x9c6b3f, 0, 3, -30 + i * 18));
  g.add(cyl(3, 3, 10, 0x5a3a22, 0, 5, -36, 6));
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
  scene.fog = new THREE.Fog(0x7fb8e8, 1000, 3600);

  hemi = new THREE.HemisphereLight(0xbfd9ff, 0x3f6b3a, 0.95);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
  sun.position.set(800, 900, 400);
  scene.add(sun);
  scene.add(sun.target);

  // Water.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W + 4000, WORLD_H + 4000),
    mat(0x1d6fb8, { roughness: 0.35, metalness: 0.1 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  scene.add(water);

  // Islands: sand ring + grass + dark patches + foam ring.
  for (const isl of ISLANDS) {
    const sand = new THREE.Mesh(new THREE.CircleGeometry(isl.rx + 46, 28), mat(0xf2d79b));
    sand.rotation.x = -Math.PI / 2;
    sand.scale.set(1, (isl.ry + 46) / (isl.rx + 46), 1);
    sand.position.set(isl.cx, 0.18, isl.cy);
    scene.add(sand);
    const grass = new THREE.Mesh(new THREE.CircleGeometry(isl.rx, 28), mat(0x79c25e));
    grass.rotation.x = -Math.PI / 2;
    grass.scale.set(1, isl.ry / isl.rx, 1);
    grass.position.set(isl.cx, 0.4, isl.cy);
    scene.add(grass);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + isl.cx;
      const patch = new THREE.Mesh(new THREE.CircleGeometry(isl.rx * 0.16, 12), mat(0x5da844));
      patch.rotation.x = -Math.PI / 2;
      patch.scale.set(1, 0.7, 1);
      patch.position.set(isl.cx + Math.cos(a) * isl.rx * 0.45, 0.45, isl.cy + Math.sin(a * 1.3) * isl.ry * 0.45);
      scene.add(patch);
    }
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(isl.rx + 24, isl.rx + 34, 28),
      basic(0xffffff, { transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    );
    foam.rotation.x = -Math.PI / 2;
    foam.scale.set(1, isl.ry / isl.rx, 1);
    foam.position.set(isl.cx, 0.25, isl.cy);
    scene.add(foam);
    foamRings.push(foam);
    // Island name, floating above the ground (sprite-like flat text plate).
    const label = makeTextSprite(isl.name);
    label.position.set(isl.cx, 26, isl.cy - isl.ry * 0.62);
    scene.add(label);
  }

  // Dirt paths landmark -> dock.
  for (const p of PATHS) {
    const dx = p.x2 - p.x1, dz = p.y2 - p.y1;
    const len = Math.hypot(dx, dz);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(len, 16), mat(0xd9b380, { roughness: 1 }));
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = -Math.atan2(dz, dx);
    road.position.set((p.x1 + p.x2) / 2, 0.5, (p.y1 + p.y2) / 2);
    scene.add(road);
  }

  // Scatter (instanced): trees, rocks, flowers, crystals, palms.
  const treeTrunks = instanced(
    new THREE.CylinderGeometry(2.5, 4, 14, 5), mat(0xffffff),
    TREES, (t, v, q, s, c) => { v.set(t.x, 7.4, t.y); q.identity(); s.set(t.s, t.s, t.s); c.set(0x6b4423); },
  );
  scene.add(treeTrunks);
  const canopies = instanced(
    new THREE.ConeGeometry(13, 28, 6), mat(0xffffff),
    TREES, (t, v, q, s, c) => { v.set(t.x, 26 * t.s, t.y); q.identity(); s.set(t.s, t.s, t.s); c.set(t.hue > 0.5 ? 0x2f7d32 : 0x3e8f3a); },
  );
  scene.add(canopies);
  scene.add(instanced(
    new THREE.DodecahedronGeometry(9), mat(0xffffff),
    ROCKS, (r, v, q, s, c) => { v.set(r.x, 5, r.y); _euler.set(0, r.x * 0.01, 0); q.setFromEuler(_euler); s.set(r.s, r.s * 0.7, r.s); c.set(0x8d97a3); },
  ));
  scene.add(instanced(
    new THREE.ConeGeometry(3.5, 9, 5), mat(0xffffff),
    FLOWERS, (f, v, q, s, c) => { v.set(f.x, 5, f.y); q.identity(); s.set(1, 1, 1); c.set(f.c); },
  ));
  scene.add(instanced(
    new THREE.OctahedronGeometry(10), mat(0xffffff, { emissive: 0x7fe3ff, emissiveIntensity: 0.8 }),
    CRYSTALS, (cr, v, q, s, c) => { v.set(cr.x, 10, cr.y); _euler.set(0, cr.phase, 0); q.setFromEuler(_euler); s.set(cr.s, cr.s * 1.4, cr.s); c.set(0x7fe3ff); },
  ));
  const palmTrunks = instanced(
    new THREE.CylinderGeometry(2.5, 4, 30, 5), mat(0xffffff),
    PALMS, (p, v, q, s, c) => { v.set(p.x, 15, p.y); _euler.set(0, 0, p.lean); q.setFromEuler(_euler); s.set(p.s, p.s, p.s); c.set(0x7a4a26); },
  );
  scene.add(palmTrunks);
  scene.add(instanced(
    new THREE.ConeGeometry(17, 9, 5), mat(0x2e8b3a),
    PALMS, (p, v, q, s, c) => { v.set(p.x + p.lean * 40, 32, p.y); q.identity(); s.set(p.s, p.s * 0.45, p.s); c.set(0x2e8b3a); },
  ));

  // Landmarks.
  for (const lm of LANDMARKS) {
    let g;
    if (lm.kind === 'lighthouse') g = makeLighthouse();
    else if (lm.kind === 'windmill') g = makeWindmill();
    else if (lm.kind === 'ruins') g = makeRuins();
    else if (lm.kind === 'observatory') g = makeObservatory();
    else g = makeVillage();
    g.position.set(lm.x, 0.4, lm.y);
    scene.add(g);
    const label = makeTextSprite(lm.name);
    label.position.set(lm.x, lm.kind === 'lighthouse' ? 150 : 110, lm.y);
    scene.add(label);
  }
  for (const d of DOCKS) {
    const dock = makeDock();
    dock.position.set(d.x, 0.4, d.y);
    scene.add(dock);
  }

  // Objective marker: golden diamond + light column over the target.
  marker = new THREE.Group();
  const dia = new THREE.Mesh(new THREE.OctahedronGeometry(16), mat(0xffd94d, { emissive: 0xffd94d, emissiveIntensity: 1 }));
  marker.add(dia);
  markerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 7, 260, 8, 1, true),
    basic(0xffd94d, { transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  markerBeam.position.y = 60;
  marker.add(markerBeam);
  scene.add(marker);
  // Beacon glow at the lighthouse when the final beacon is lit.
  beaconGlow = new THREE.Mesh(
    new THREE.SphereGeometry(40, 12, 10),
    basic(0xffe98a, { transparent: true, opacity: 0 }),
  );
  const lh = LANDMARKS.find((l) => l.kind === 'lighthouse');
  beaconGlow.position.set(lh.x, 110, lh.y);
  scene.add(beaconGlow);

  // Boat + Raka + villagers.
  boatGroup = makeBoatMesh();
  scene.add(boatGroup);
  const raka = makePerson(0xe2603f, 0xe8b13c, 1.15);
  rakaGroup = raka.group;
  rakaParts = raka;
  scene.add(rakaGroup);
  villagerGroups = state.villagers.map((v) => {
    const p = makePerson(v.shirt, v.cap, 0.92);
    p.group.position.set(v.x, 0.4, v.y);
    p.group.rotation.y = v.facing === 'left' ? Math.PI / 2 : v.facing === 'right' ? -Math.PI / 2 : v.facing === 'up' ? Math.PI : 0;
    scene.add(p.group);
    return { ...p, v };
  });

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
  const defs = { sparkle: { color: 0xc9f6ff, size: 7 }, spray: { color: 0xdff4fb, size: 6 }, petal: { color: 0xff9ec4, size: 5 }, firefly: { color: 0xffe27a, size: 6 } };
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
  c.fillStyle = 'rgba(12,40,24,0.55)';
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
  const { player, boat } = state;
  if (player.onBoat) {
    // Starboard-quarter view: behind and to the side, so the sail reads.
    out.x = boat.x; out.z = boat.y; out.heading = boat.angle; out.dist = 215; out.height = 145; out.side = 105;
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
  const counts = { sparkle: 0, spray: 0, petal: 0, firefly: 0 };
  for (const p of list) {
    const sys = particleSystems[p.kind];
    if (!sys) continue;
    const i = counts[p.kind]++;
    if (i >= sys.cap) continue;
    const arr = sys.geo.attributes.position.array;
    let h = 30;
    if (p.kind === 'spray') h = 5;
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
  const { player, boat, quests, particles, villagers, dayT } = state;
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
  const fx = player.onBoat ? boat.x : player.x;
  const fz = player.onBoat ? boat.y : player.y;
  sun.position.set(fx + Math.cos(sunAng) * 1200, Math.max(120, sunElev * 1200), fz + Math.sin(sunAng) * 1200);
  sun.target.position.set(fx, 0, fz);
  hemi.intensity = 0.35 + dl * 0.65;
  stars.material.opacity = Math.max(0, night - 0.35) * 0.9;

  // Foam rings breathe.
  for (let i = 0; i < foamRings.length; i++) {
    const s = 1 + Math.sin(time * 1.4 + i * 1.7) * 0.015;
    foamRings[i].scale.set(s, s, 1);
  }
  // Windmill blades turn; lighthouse beam sweeps at night.
  if (windmillBlades) windmillBlades.rotation.z += 0.016;
  if (beamCone) {
    beamCone.material.opacity = night > 0.25 ? 0.28 * night : 0;
    beamCone.rotation.y = time * 0.5;
  }
  // Objective marker bobs over the current target.
  const target = currentTarget(quests);
  if (target && !quests.won) {
    marker.visible = true;
    marker.position.set(target.x, 120 + Math.sin(time * 2) * 8, target.y);
    marker.rotation.y = time * 1.2;
    markerBeam.material.opacity = 0.16 + 0.08 * Math.sin(time * 2);
  } else {
    marker.visible = false;
  }
  beaconGlow.material.opacity = quests.beaconLit ? 0.5 + 0.2 * Math.sin(time * 4) : 0;

  // Boat + Raka.
  boatGroup.position.set(boat.x, 0.4 + Math.sin(time * 1.6) * 1.2, boat.y);
  boatGroup.rotation.y = -boat.angle;
  boatGroup.rotation.z = Math.sin(time * 1.6) * 0.02;
  if (player.onBoat) {
    rakaGroup.position.set(boat.x, 1.5, boat.y);
    rakaGroup.rotation.y = -boat.angle;
    rakaParts.legL.rotation.x = 0;
    rakaParts.legR.rotation.x = 0;
  } else {
    rakaGroup.position.set(player.x, 0.4, player.y);
    rakaGroup.rotation.y = -player.heading;
    const swing = player.moving ? Math.sin(player.walkPhase) * 0.55 : 0;
    rakaParts.legL.rotation.x = swing;
    rakaParts.legR.rotation.x = -swing;
    rakaParts.body.position.y = 24 + (player.moving ? Math.abs(Math.sin(player.walkPhase)) * 1.5 : Math.sin(time * 1.2) * 0.5);
    rakaParts.head.position.y = 40 + (player.moving ? Math.abs(Math.sin(player.walkPhase)) * 1.5 : Math.sin(time * 1.2) * 0.5);
  }
  // Villagers idle.
  for (const vg of villagerGroups) {
    vg.body.position.y = 24 + Math.sin(time * 1.1 + vg.v.phase) * 0.6;
    vg.head.position.y = 40 + Math.sin(time * 1.1 + vg.v.phase) * 0.6;
  }

  updateParticles3D(particles);
  updateCamera(state.cam, 0, 0, 1 / 60, state);
  renderer.render(scene, camera);
}

// Keep the old 2D export name used by the HUD-free paths (unused in 3D).
export function drawWorld() {
  // No-op: the 3D renderer draws through renderWorld().
}

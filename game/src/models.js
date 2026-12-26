// The real NJ41 .glb models (mc, person, sedan, hatchback), loaded with
// the vendored GLTFLoader, cloned + recolored per instance.
//
// The files are the actual models from yesterday's NJ41 package
// (~/workspace/taskmarket-nj41/game/models/). They are static meshes —
// no bones, no animations — so the game animates them as a whole: the
// walk bob + lean lives on the inner group, the way the procedural
// person's leg/arm swing lived on its limbs.
//
// Sizes: the .glb person is 1.90 tall (feet at y=0, faces +z, like the
// procedural person); the NJ41 sedan measures 4.28 long on z, nose at
// +z (probe v13 — the old "4.88" comment was wrong, it must have
// included the shadow plane). PERSON_SCALE 26 -> ~49 units tall;
// CAR_SCALE 33 with v15 factors -> NJ41 sedan ~147 long, 2.60x Dika's
// height (Dika is scale 1.15 -> ~56.5 units).
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { FBXLoader } from '../vendor/addons/loaders/FBXLoader.js';
import { mergeVertices } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';

const PERSON_SCALE = 26;
const CAR_SCALE = 33;

let cache = null;

// Loads all four models once. Throws on failure — the caller falls back
// to the procedural builders so the game still runs.
export async function loadModels() {
  if (cache) return cache;
  const loader = new GLTFLoader();
  const [mc, person, sedan, hatchback] = await Promise.all([
    loader.loadAsync('../models/mc.glb'),
    loader.loadAsync('../models/person.glb'),
    loader.loadAsync('../models/rally_sedan_quindim.glb'),
    loader.loadAsync('../models/street_hatchback_jujuba.glb'),
  ]);
  cache = { mc: mc.scene, person: person.scene, sedan: sedan.scene, hatchback: hatchback.scene };
  return cache;
}

// Smooth shading: the .glb models are low-poly with faceted normals, which
// reads as "retro/blocky". Merging the duplicated facet vertices and
// recomputing normals rounds the surfaces out (head, cap, limbs, torso)
// so the models read as modern smooth 3D instead of flat-shaded retro.
function smoothShading(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position) return;
    const merged = mergeVertices(g, 1e-4);
    merged.computeVertexNormals();
    o.geometry = merged;
  });
}
function cloneMaterials(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    }
  });
}

// Set colours by material name (cap / shirt / pants / skin / boots).
function recolorByMaterial(root, colors) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (colors[m.name] !== undefined) m.color.set(colors[m.name]);
    }
  });
}

// A person from a .glb template. Faces +z, so the game's rotation
// formula (Math.PI/2 - heading) is unchanged. Returns
// { group, inner, glb: true } — the outer group is positioned + rotated
// by the game; the inner group carries the scale and the walk bob/lean.
export function makePersonGLB(template, opts = {}) {
  const inner = template.clone(true);
  cloneMaterials(inner);
  smoothShading(inner);
  if (opts.colors) recolorByMaterial(inner, opts.colors);
  inner.scale.setScalar(PERSON_SCALE * (opts.scale || 1));
  inner.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  const group = new THREE.Group();
  group.add(inner);
  return { group, inner, glb: true };
}

// v16 — febri: "lu gabisa ngira² kah ukuran manusia ama mobil dll
// nya?" Pakai ukuran dunia nyata, bukan kira-kira. Dika = 170 cm =
// 56,6 unit -> 1 unit = 3,0 cm. Sedan beneran: panjang ~4,5 m,
// atap ~1,45 m = ~48 unit = 0,85x Dika — atap HARUS DI BAWAH kepala
// Dika (sekitar dagu/dahi), bukan +2,4 di atas kepala seperti v15
// (tinggi 59 = 1,05x Dika, itu tinggi SUV, bukan sedan).
// Raw NJ41 sedan: 4,28 long, ~1,386 tall (probe v14). len 1,04 ->
// 33*1,04*4,28 = 146,9 (2,60x, TIDAK diubah); hgt 1,06 ->
// 33*1,06*1,386 = 48,5 (0,86x Dika, atap ~8 di bawah kepala).
export const SEDAN_SCALE_F = { wid: 1.05, hgt: 1.06, len: 1.04 };
// Hatchback: panjang ~4,0-4,3 m, atap ~1,50 m = ~50 unit = 0,88x
// Dika. Raw: 3,736 long, ~1,412 tall. len 1,17 -> 144,3 (2,55x,
// TIDAK diubah); hgt 1,07 -> 33*1,07*1,412 = 49,9 (0,88x Dika).
export const HATCH_SCALE_F = { wid: 1.03, hgt: 1.07, len: 1.17 };

// A car from a .glb template. The model is long on z with the nose at
// +z, so the inner group is turned +90 degrees and the outer group then
// behaves exactly like the procedural car (nose +x, rotation.y = -angle).
// Body + Paint are recolored — any texture map is dropped so the colour
// comes out clean — and the blob Shadow mesh is hidden (the game has
// real sun shadows now).
export function makeCarGLB(template, color, scaleF = SEDAN_SCALE_F) {
  const inner = template.clone(true);
  cloneMaterials(inner);
  inner.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'Shadow') { o.visible = false; return; }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.name === 'Body' || m.name === 'Paint') {
        m.map = null;
        m.color.set(color);
        // Modern car paint: metallic flake + clearcoat-like gloss so the
        // body reflects the sky instead of looking flat plastic.
        m.metalness = 0.55;
        m.roughness = 0.32;
        m.envMapIntensity = 1.2;
        m.needsUpdate = true;
      } else if (m.name === 'Glass') {
        m.metalness = 0.9;
        m.roughness = 0.08;
        m.envMapIntensity = 1.5;
        m.needsUpdate = true;
      } else if (m.name === 'Chrome') {
        m.metalness = 1.0;
        m.roughness = 0.15;
        m.envMapIntensity = 1.3;
        m.needsUpdate = true;
      }
    }
    o.castShadow = true;
    o.receiveShadow = true;
  });
  // Non-uniform stretch (local x = width, y = height, z = length; the
  // +90deg rotation comes after the scale, so these are the car's own
  // axes). Wheels are counter-scaled so they stay round and grounded:
  // the Wheel_* nodes have identity rotation and axis-along-x tyre
  // geometry (probe of both .glb files), so a plain inverse scale in
  // the wheel's local frame is exact. v15 — wheels grow 8% (W) instead
  // of v14's 12%: the body is shorter again, so 12% wheels would read
  // oversized against it.
  inner.scale.set(CAR_SCALE * scaleF.wid, CAR_SCALE * scaleF.hgt, CAR_SCALE * scaleF.len);
  inner.rotation.y = Math.PI / 2;
  const group = new THREE.Group();
  group.add(inner);
  const wheels = [];
  inner.traverse((o) => { if (o.isMesh && /^Wheel_/.test(o.name)) wheels.push(o); });
  const W = 1.08;
  for (const w of wheels) {
    w.scale.set(W / scaleF.wid, W / scaleF.hgt, W / scaleF.len);
    w.position.y = (W * w.position.y) / scaleF.hgt;
  }
  return { group, wheels };
}

// ---------------------------------------------------------------------------
// v7 — Mixamo character (Remy.glb + Walking/Running/Idle clips) and the
// realistic Sketchfab sedan. Facts measured 26 Dec (probe, not guesses):
// Remy is a real skinned character — 114 bones, mixamorig* rig, 7 meshes
// (Shoes / Tops / Body / Bottoms / Hair / Eyelashes / Eyes) with embedded
// textures, ~378 units tall in file units (T-pose armspan ~389). The
// three clips are the same rig (53 tracks each: mixamorigHips.position,
// mixamorigSpine.quaternion, ...). The sedan is 124 meshes, 4.98 m long
// on z, nose at +z (headlights z +1.97..+2.37, taillights -2.4..-2.1),
// feet at y=0, paint material 'Car_Paint_-_All_Colors' (black as shipped).
// Credit: "Generic Sedan Car" by MMC Works, Sketchfab, CC BY — credited
// in the game README and here; Mixamo "Remy" + clips are Adobe Mixamo
// assets, royalty-free for games.
// ---------------------------------------------------------------------------

// Remy 378.5 file units -> ~49 game units, the same height as the .glb
// person. Remy ships in a dark tee + cargo shorts + blond hair; Dika
// needs a black jacket + black hair + dark pants, so the clothing
// materials are recolored in code (map dropped, flat colour) — the skin,
// eyes and hair mesh stay as shipped.
const MIXAMO_SCALE = 0.13;
let mixamoCache = null;

export async function loadMixamo() {
  if (mixamoCache) return mixamoCache;
  // Remy ships as Remy.glb (converted from Remy.fbx 28 MB -> 6.3 MB with
  // textures downscaled to max 512px, 27 Dec — gate caps game/ at 48 MiB).
  // GLTFLoader returns { scene, animations }; the clips stay .fbx (small)
  // and ride on the FBX files' .animations arrays as before.
  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();
  const [remyGltf, walk, run, idle] = await Promise.all([
    gltfLoader.loadAsync('../models/mixamo/Remy.glb'),
    fbxLoader.loadAsync('../models/mixamo/Walking.fbx'),
    fbxLoader.loadAsync('../models/mixamo/Running.fbx'),
    fbxLoader.loadAsync('../models/mixamo/Idle.fbx'),
  ]);
  mixamoCache = {
    remy: remyGltf.scene,
    clips: { walk: walk.animations[0], run: run.animations[0], idle: idle.animations[0] },
  };
  return mixamoCache;
}

// A person from the Mixamo template. The template is cloned with
// SkeletonUtils.clone so each instance gets its own skeleton (a plain
// .clone(true) would share the original bones and the animations would
// drive the wrong instance). Returns { group, inner, mixamo: true,
// mixer, actions, current } — the game picks the clip by state (idle /
// walk / run) and ticks the mixer with the frame dt; the punch lean and
// flinch still ride on inner.rotation.x like the .glb path (the mixer
// drives the bones, not the inner group), and the walk clip carries its
// own bob, so no procedural bob is applied.
export function makePersonMixamo(template, clips, opts = {}) {
  const inner = cloneSkinned(template);
  cloneMaterials(inner);
  // Mixamo material names: Topmat (shirt), Bottommat (shorts), Hairmat,
  // Shoesmat, Bodymat (skin), Eyelashmat. Default = Dika's look.
  const colors = {
    Topmat: 0x141414, Bottommat: 0x2b2f38, Hairmat: 0x141414, Shoesmat: 0x1c1c20,
    ...(opts.colors || {}),
  };
  inner.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (colors[m.name] !== undefined) {
        // Drop the diffuse map so the recolor reads clean (the shirt map
        // is dark grey; colour * map would be near-black anyway).
        m.map = null;
        m.color.set(colors[m.name]);
        m.needsUpdate = true;
      }
    }
    o.castShadow = true;
    o.receiveShadow = true;
  });
  inner.scale.setScalar(MIXAMO_SCALE * (opts.scale || 1));
  const group = new THREE.Group();
  group.add(inner);
  const mixer = new THREE.AnimationMixer(inner);
  const actions = {
    idle: mixer.clipAction(clips.idle),
    walk: mixer.clipAction(clips.walk),
    run: mixer.clipAction(clips.run),
  };
  actions.idle.play();
  return { group, inner, mixamo: true, mixer, actions, current: 'idle' };
}

// v13 — a Mixamo person with ONE walk pose baked at build time, no
// AnimationMixer kept. Febri: "NPC nya sama in kaya Dika semua" — the
// 20 crowd walkers must be the same Remy model as Dika, not the mc.glb
// courier. 20 extra live mixers would triple the per-frame animation
// cost, so each crowd walker gets a single walk pose evaluated once by
// a throwaway mixer (then discarded — the bones keep the pose, and the
// renderer keeps it skinned every frame at no JS cost). The walk bob +
// sway ride on the inner group like the .glb path. opts.phase (0..1)
// picks the pose inside the walk cycle; keep it near a legs-together
// passing pose (0 / 0.5) so a walker that stops mid-route does not
// freeze mid-stride. The Hips bone's x/z are restored to bind pose
// after baking so the walk clip's root travel can never shift the
// character off its group origin (the baked y — the bob — is kept).
// Returns { group, inner, mixamoPosed: true }.
export function makePersonMixamoPosed(template, clips, opts = {}) {
  const inner = cloneSkinned(template);
  cloneMaterials(inner);
  const colors = {
    Topmat: 0x141414, Bottommat: 0x2b2f38, Hairmat: 0x141414, Shoesmat: 0x1c1c20,
    ...(opts.colors || {}),
  };
  inner.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (colors[m.name] !== undefined) {
        m.map = null;
        m.color.set(colors[m.name]);
        m.needsUpdate = true;
      }
    }
    o.castShadow = true;
    o.receiveShadow = true;
  });
  inner.scale.setScalar(MIXAMO_SCALE * (opts.scale || 1));
  const group = new THREE.Group();
  group.add(inner);
  // Find the Hips bone the walk clip animates: PropertyBinding
  // resolves 'mixamorigHips' to the FIRST node with that name, and the
  // rig has TWO bones with that name — the animated root is the first,
  // its child sits at local (0,0,0). Restoring the wrong one leaves the
  // clip's root travel in place (probe: hips world z 27.1 at phase 0.5
  // with the child restored). getObjectByName returns the first match,
  // the same node the mixer animates.
  const hips = inner.getObjectByName('mixamorigHips');
  const hipsBind = hips ? hips.position.clone() : null;
  // Bake one walk pose with a throwaway mixer, then drop it — do NOT
  // call mixer.stopAllAction(): that restores the bind pose (verified
  // by probe: phases all measured identical bind pose with it, distinct
  // walk poses without it). Dropping the mixer reference leaves the
  // baked bone transforms in place at zero per-frame cost.
  const mixer = new THREE.AnimationMixer(inner);
  const action = mixer.clipAction(clips.walk);
  action.play();
  mixer.update((opts.phase ?? 0) * clips.walk.duration);
  if (hips && hipsBind) { hips.position.x = hipsBind.x; hips.position.z = hipsBind.z; }
  return { group, inner, mixamoPosed: true };
}

// The realistic sedan: "Generic Sedan Car" by MMC Works (Sketchfab,
// CC BY). 124 meshes per car, so only the player car + the first two
// sedan traffic slots use it; the rest stay NJ41 so the draw-call count
// stays sane. SEDAN_REAL_SCALE 29 with v15 factors -> ~147 game units
// long (4.98 m), 2.60x Dika's height.
const SEDAN_REAL_SCALE = 29;
let sedanRealCache = null;

export async function loadSedanReal() {
  if (sedanRealCache) return sedanRealCache;
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('../models/vehicles/generic_sedan_car.glb');
  sedanRealCache = gltf.scene;
  return sedanRealCache;
}

export function makeSedanReal(template, color) {
  const inner = template.clone(true);
  cloneMaterials(inner);
  inner.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m.name === 'Car_Paint_-_All_Colors') {
        m.map = null;
        m.color.set(color);
        m.metalness = 0.6;
        m.roughness = 0.3;
        m.envMapIntensity = 1.2;
        m.needsUpdate = true;
      } else if (/Glass/.test(m.name)) {
        m.envMapIntensity = 1.5;
        m.needsUpdate = true;
      } else if (/Chrome/.test(m.name)) {
        m.metalness = 1.0;
        m.roughness = 0.15;
        m.envMapIntensity = 1.3;
        m.needsUpdate = true;
      }
    }
    o.castShadow = true;
    o.receiveShadow = true;
  });
  // v16 — atap sedan beneran ~1,45 m = ~48 unit = 0,85x Dika (di
  // bawah kepala), bukan +2,4 di atas kepala seperti v15. Raw sedan:
  // 4,98 long, ~1,508 tall. len 1,02 -> 29*1,02*4,98 = 147,3
  // (2,60x, TIDAK diubah); hgt 1,10 -> 29*1,10*1,508 = 48,1
  // (0,85x Dika). Roda tetap counter-scale seperti v15 (ukurannya di
  // dunia tidak berubah — cuma bodi yang memendek, jadi proporsi roda
  // vs bodi malah makin dekat ke sedan beneran: diameter roda ~0,65 m
  // vs tinggi mobil 1,45 m = 0,45).
  const F = { wid: 1.01, hgt: 1.10, len: 1.02 };
  inner.scale.set(SEDAN_REAL_SCALE * F.wid, SEDAN_REAL_SCALE * F.hgt, SEDAN_REAL_SCALE * F.len);
  inner.rotation.y = Math.PI / 2;
  inner.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().makeScale(1 / F.wid, 1 / F.hgt, 1 / F.len);
  inner.traverse((o) => {
    if (!o.isMesh) return;
    let p = o.parent, isWheel = false;
    while (p && p !== inner) { if (/generic-wheel/i.test(p.name || '')) { isWheel = true; break; } p = p.parent; }
    if (!isWheel) return;
    const chain = new THREE.Matrix4();
    const mats = [];
    let a = o.parent;
    while (a && a !== inner) { mats.unshift(a.matrix); a = a.parent; }
    for (const m of mats) chain.multiply(m);
    const Sw = new THREE.Matrix4().copy(chain).invert().multiply(inv).multiply(chain);
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    Sw.decompose(pos, quat, scl);
    o.position.copy(pos);
    o.quaternion.copy(quat);
    o.scale.copy(scl);
  });
  const group = new THREE.Group();
  group.add(inner);
  return { group };
}

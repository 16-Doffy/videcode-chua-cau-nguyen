// Animals and scenery. Each species listed in models/manifest.json is drawn from its .glb with its own animation;
// the low-poly shape models stand in for a species with no .glb, or when one fails to load.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';
import {
  createRealisticTree, createRealisticRock, createRealisticPerson,
  createAnimatedWaterMaterial, getSharedMats,
} from '../shared/realism.js';

export const waterMaterials = [];
let scenerySeed = 1;

const mats = new Map();
export function mat(color, opts = {}) {
  const key = `${color}-${opts.rough ?? 0.85}-${opts.emissive ?? 0}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.85, metalness: 0, flatShading: true, emissive: opts.emissive ?? 0x000000 }));
  return mats.get(key);
}
const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
const sphere = (r, color, seg = 7) => new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0 + (seg > 7 ? 1 : 0)), mat(color));
const cyl = (rt, rb, h, color, seg = 6) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
const at = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = true; return m; };

// A four-legged body: torso, neck, head, legs that swing when it walks, a tail.
function quadruped({ body, belly, leg, head = body, len = 1.4, height = 1, thick = 0.7, neck = 0.3, neckUp = 0.2, headSize = 0.38, legLen = 0.7, tail = true, extras }) {
  const g = new THREE.Group();
  const torso = at(box(thick, height * 0.6, len, body), 0, legLen + height * 0.3, 0); g.add(torso);
  if (belly) g.add(at(box(thick * 0.8, height * 0.12, len * 0.8, belly), 0, legLen + 0.04, 0));
  const neckM = at(box(thick * 0.45, neck + 0.2, thick * 0.45, body), 0, legLen + height * 0.6 + neckUp, len * 0.45); neckM.rotation.x = -0.35; g.add(neckM);
  const headG = new THREE.Group(); headG.position.set(0, legLen + height * 0.6 + neckUp + neck * 0.6, len * 0.5 + headSize * 0.6); g.add(headG);
  headG.add(at(box(headSize * 1.1, headSize, headSize * 1.5, head), 0, 0, 0));
  headG.add(at(box(0.06, 0.06, 0.06, 0x111111), headSize * 0.4, headSize * 0.18, headSize * 0.5));
  headG.add(at(box(0.06, 0.06, 0.06, 0x111111), -headSize * 0.4, headSize * 0.18, headSize * 0.5));
  const legs = [];
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const pivot = new THREE.Group(); pivot.position.set(x * thick * 0.32, legLen, z * len * 0.36);
    pivot.add(at(box(thick * 0.24, legLen, thick * 0.24, leg), 0, -legLen / 2, 0));
    g.add(pivot); legs.push(pivot);
  }
  let tailM = null;
  if (tail) { tailM = at(box(0.08, 0.08, 0.45, body), 0, legLen + height * 0.45, -len * 0.6); tailM.rotation.x = 0.6; g.add(tailM); }
  if (extras) extras(g, headG, { len, height, legLen, thick });
  return { group: g, legs, head: headG, tail: tailM };
}

function biped({ body, belly, beak, size = 1 }) {
  const g = new THREE.Group();
  g.add(at(sphere(0.32 * size, body), 0, 0.5 * size, 0));
  const front = at(sphere(0.26 * size, belly), 0, 0.48 * size, 0.1 * size); front.scale.set(0.9, 1.1, 0.6); g.add(front);
  const headG = new THREE.Group(); headG.position.set(0, 0.88 * size, 0.02); g.add(headG);
  headG.add(at(sphere(0.18 * size, body), 0, 0, 0));
  headG.add(at(box(0.08 * size, 0.06 * size, 0.18 * size, beak), 0, -0.02, 0.17 * size));
  const legs = [];
  for (const x of [1, -1]) {
    const p = new THREE.Group(); p.position.set(x * 0.12 * size, 0.2 * size, 0.02);
    p.add(at(box(0.12 * size, 0.06 * size, 0.2 * size, beak), 0, -0.17 * size, 0.06 * size));
    g.add(p); legs.push(p);
  }
  for (const x of [1, -1]) { const w = at(box(0.06 * size, 0.36 * size, 0.2 * size, body), x * 0.3 * size, 0.55 * size, -0.02); w.rotation.z = x * 0.25; g.add(w); }
  return { group: g, legs, head: headG, tail: null, waddle: true };
}

const BUILDERS = {
  penguin: () => biped({ body: 0x22262e, belly: 0xf3f3f0, beak: 0xf2a33a }),
  zebra: () => quadruped({ body: 0xf4f2ec, belly: 0xffffff, leg: 0xe8e4da, head: 0xf4f2ec, len: 1.5, height: 0.9, thick: 0.6, legLen: 0.8,
    extras: (g, h, s) => {
      for (let i = -3; i <= 3; i++) g.add(at(box(s.thick + 0.02, s.height * 0.62, 0.07, 0x1c1c1c), 0, s.legLen + s.height * 0.3, i * 0.2));
      h.add(at(box(0.08, 0.2, 0.5, 0x1c1c1c), 0, 0.22, -0.1));
    } }),
  giraffe: () => quadruped({ body: 0xe6b25b, belly: 0xf3dcae, leg: 0xe0a94f, len: 1.3, height: 0.9, thick: 0.6, legLen: 1.3, neck: 1.6, neckUp: 0.7, headSize: 0.34,
    extras: (g, h, s) => {
      for (let i = 0; i < 9; i++) g.add(at(box(0.18, 0.16, 0.02, 0x8a5a24), (i % 2 ? 1 : -1) * (s.thick / 2 + 0.005), s.legLen + 0.2 + (i % 3) * 0.18, -0.5 + i * 0.12));
      h.add(at(cyl(0.03, 0.03, 0.2, 0x6b4518), 0.1, 0.28, -0.1)); h.add(at(cyl(0.03, 0.03, 0.2, 0x6b4518), -0.1, 0.28, -0.1));
    } }),
  lion: () => quadruped({ body: 0xd8a24f, belly: 0xe8c68a, leg: 0xcf9945, len: 1.4, height: 0.75, thick: 0.62, legLen: 0.6, neck: 0.1, neckUp: 0, headSize: 0.42,
    extras: (g, h) => { const mane = at(sphere(0.36, 0x8a4f1d, 8), 0, 0, -0.12); mane.scale.set(1.2, 1.15, 0.8); h.add(mane); } }),
  elephant: () => quadruped({ body: 0x8d8f96, leg: 0x85878e, len: 2.0, height: 1.4, thick: 1.3, legLen: 0.9, neck: 0.1, neckUp: 0, headSize: 0.75,
    extras: (g, h) => {
      const trunk = at(cyl(0.12, 0.08, 0.9, 0x85878e), 0, -0.45, 0.55); trunk.rotation.x = 0.25; h.add(trunk);
      for (const x of [1, -1]) { const ear = at(box(0.08, 0.6, 0.55, 0x9a9ca3), x * 0.5, 0.05, -0.05); ear.rotation.y = x * 0.5; h.add(ear); }
      for (const x of [1, -1]) { const tusk = at(cyl(0.035, 0.02, 0.4, 0xf3efe2), x * 0.18, -0.3, 0.5); tusk.rotation.x = -1.1; h.add(tusk); }
    } }),
  panda: () => quadruped({ body: 0xf5f5f2, belly: 0xf5f5f2, leg: 0x1f1f22, head: 0xf7f7f4, len: 1.2, height: 0.85, thick: 0.85, legLen: 0.45, neck: 0.05, neckUp: 0, headSize: 0.5, tail: false,
    extras: (g, h, s) => {
      g.add(at(box(s.thick + 0.02, 0.32, 0.4, 0x1f1f22), 0, s.legLen + s.height * 0.42, 0.3));
      for (const x of [1, -1]) { h.add(at(box(0.15, 0.15, 0.08, 0x1f1f22), x * 0.15, 0.06, 0.38)); h.add(at(sphere(0.1, 0x1f1f22), x * 0.24, 0.3, -0.05)); }
    } }),
  redpanda: () => quadruped({ body: 0xc4502a, belly: 0x2b1a14, leg: 0x2b1a14, head: 0xd56a3c, len: 0.9, height: 0.45, thick: 0.4, legLen: 0.3, neck: 0.05, neckUp: 0, headSize: 0.3,
    extras: (g, h) => {
      const tail = at(cyl(0.11, 0.08, 0.7, 0xc4502a), 0, 0.5, -0.65); tail.rotation.x = 1.0; g.add(tail);
      for (let i = 0; i < 3; i++) { const r = at(cyl(0.115, 0.115, 0.07, 0xf0e2c8), 0, 0.5 + Math.cos(1.0) * (i * 0.18 - 0.1), -0.65 - Math.sin(1.0) * (i * 0.18 - 0.1)); r.rotation.x = 1.0; g.add(r); }
      for (const x of [1, -1]) h.add(at(box(0.1, 0.1, 0.04, 0xf3f0e8), x * 0.12, 0.17, 0.16));
    } }),
  bear: () => quadruped({ body: 0x6b4527, belly: 0x5a3a20, leg: 0x553620, len: 1.5, height: 0.9, thick: 0.85, legLen: 0.55, neck: 0.05, neckUp: 0, headSize: 0.5, tail: false,
    extras: (g, h) => { h.add(at(box(0.22, 0.16, 0.2, 0xb08a64), 0, -0.08, 0.38)); for (const x of [1, -1]) h.add(at(sphere(0.1, 0x6b4527), x * 0.22, 0.28, -0.08)); } }),
};

// Models that exist as .glb, read once from models/manifest.json. An entry:
//   { "file": "lion.glb", "height": 1.4, "walk": "Walk" | [from, to], "idle": "Idle" | [from, to], "hideMaterial": "ring", "rotY": 0 }
// A clip given as [from, to] is that stretch, in seconds, of the file's first clip (some models pack every move in one).
// With no walk clip the idle keeps playing and the body bobs as it moves; with no idle the walk pauses when it stops.
let manifest = {};
const gltfCache = new Map();
const loader = new GLTFLoader();
export async function loadManifest() {
  try { const r = await fetch('./models/manifest.json', { cache: 'no-cache' }); if (r.ok) manifest = await r.json(); } catch { manifest = {}; }
  return manifest;
}
function loadGltf(id) {
  if (!gltfCache.has(id)) gltfCache.set(id, new Promise((resolve) => loader.load(`./models/${manifest[id].file}`, resolve, undefined, () => resolve(null))));
  return gltfCache.get(id);
}
/** Starts loading these species' models; resolves when they are in (or failed, then the shape model stands in). */
export function preload(ids) { return Promise.all(ids.filter((id) => manifest[id]).map(loadGltf)); }
/** The box around a model as it is posed now, skinned meshes included. */
function poseBox(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
  return new THREE.Box3().setFromObject(obj, true);
}
const sizeOf = (obj) => poseBox(obj).getSize(new THREE.Vector3());
const clipCache = new Map();
function clipFor(id, gltf, want) {
  if (!want) return null;
  const key = `${id}:${Array.isArray(want) ? want.join('-') : want}`;
  if (!clipCache.has(key)) {
    clipCache.set(key, Array.isArray(want)
      ? THREE.AnimationUtils.subclip(gltf.animations[0], key, Math.round(want[0] * 30), Math.round(want[1] * 30), 30)
      : gltf.animations.find((a) => a.name === want) || null);
  }
  return clipCache.get(key);
}

/**
 * An animal ready to place: { group, update(dt, moving) }. A species with a .glb shows it once loaded (at once if
 * preloaded); the shape model is drawn only when there is no .glb or it failed to load.
 */
export function makeAnimal(speciesId, size = 1) {
  const built = BUILDERS[speciesId]();
  const holder = new THREE.Group();
  holder.scale.setScalar(size);
  let phase = Math.random() * 6;
  let real = null; // { model, gait, mixer, actions, currentAction, state }
  const api = {
    group: holder,
    update(dt, state = 'idle') {
      const wantAct = typeof state === 'string' ? state : state ? 'walk' : 'idle';
      phase += dt * (wantAct === 'run' ? 14 : wantAct === 'walk' ? 9 : 2);
      if (real) {
        if (wantAct !== real.state) {
          real.state = wantAct;
          const targetAction = real.actions[wantAct]
            || (wantAct === 'run' ? real.actions.walk : null)
            || ((wantAct === 'walk' || wantAct === 'run') ? (real.actions.walk || real.actions.idle) : (real.actions.idle || real.actions.walk));
          if (targetAction && targetAction !== real.currentAction) {
            targetAction.reset().play();
            if (real.currentAction) real.currentAction.crossFadeTo(targetAction, 0.25, false);
            real.currentAction = targetAction;
          }
        }
        real.mixer?.update(dt);
        const moving = wantAct === 'walk' || wantAct === 'run';
        if (!real.actions.walk) {
          const bob = wantAct === 'run' ? 0.08 : 0.05;
          real.gait.position.y = moving ? Math.abs(Math.sin(phase)) * bob : 0;
          real.gait.rotation.x = moving ? Math.sin(phase) * 0.03 : 0;
        } else {
          real.gait.position.y = 0;
          real.gait.rotation.x = 0;
        }
        return;
      }
      const moving = wantAct === 'walk' || wantAct === 'run';
      const swing = moving ? Math.sin(phase) * 0.55 : 0;
      built.legs.forEach((l, i) => { l.rotation.x = (i % 2 === (i < 2 ? 0 : 1) ? swing : -swing); });
      if (built.waddle) built.group.rotation.z = moving ? Math.sin(phase) * 0.12 : 0;
      if (built.head) built.head.rotation.x = moving ? 0 : (wantAct === 'eat' ? -0.35 : Math.sin(phase * 0.5) * 0.12);
      if (built.tail) built.tail.rotation.y = Math.sin(phase * 1.5) * 0.4;
      built.group.position.y = moving ? Math.abs(Math.sin(phase)) * 0.04 : 0;
    },
  };
  const spec = manifest[speciesId];
  if (!spec) { holder.add(built.group); return api; }
  const useShape = () => { if (!built.group.parent) holder.add(built.group); };
  loadGltf(speciesId).then((gltf) => {
    if (!gltf) { useShape(); return; }
    const model = cloneSkinned(gltf.scene);
    const drop = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (spec.hideMaterial && o.material?.name === spec.hideMaterial) { drop.push(o); return; }
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; // skinned parts move outside their rest bounds
    });
    drop.forEach((o) => o.parent.remove(o));
    model.rotation.y = spec.rotY ?? 0;
    const gait = new THREE.Group(); gait.add(model);
    real = { model, gait, mixer: null, actions: {}, currentAction: null, state: 'idle' };
    if (gltf.animations?.length) {
      real.mixer = new THREE.AnimationMixer(model);
      const actionNames = ['idle', 'walk', 'run', 'eat', 'water', 'play', 'sleep'];
      for (const act of actionNames) {
        const clip = clipFor(speciesId, gltf, spec[act]);
        if (clip) real.actions[act] = real.mixer.clipAction(clip);
      }
      if (!real.actions.walk && spec.walk) {
        const clip = clipFor(speciesId, gltf, spec.walk);
        if (clip) real.actions.walk = real.mixer.clipAction(clip);
      }
      if (!real.actions.idle && spec.idle) {
        const clip = clipFor(speciesId, gltf, spec.idle);
        if (clip) real.actions.idle = real.mixer.clipAction(clip);
      }
      const initial = real.actions.idle || real.actions.walk;
      if (initial) {
        initial.play();
        real.currentAction = initial;
        real.mixer.update(0);
        initial.time = Math.random() * initial.getClip().duration;
      }
    }
    // Fit to the species' height, centred on the spot, feet on the ground. Measured in the clip's pose, not the
    // rest pose: some rigs are scaled by their animation.
    const k = (spec.height ?? sizeOf(built.group).y) / (sizeOf(gait).y || 1);
    model.scale.multiplyScalar(k);
    const fit = poseBox(gait); const c = fit.getCenter(new THREE.Vector3());
    model.position.x -= c.x; model.position.z -= c.z; model.position.y -= fit.min.y;
    holder.add(gait);
  });
  return api;
}

// ---- Realistic Scenery & Park Architecture ----
export function acacia() {
  return createRealisticTree('acacia', 1.05, scenerySeed++);
}
export function bamboo() {
  return createRealisticTree('bamboo', 1.05, scenerySeed++);
}
export function pine() {
  return createRealisticTree('pine', 1.05, scenerySeed++);
}
export function rock(color = 0x8b8f93, s = 1, biome = 'temperate') {
  const b = color === 0xc9d6df ? 'polar' : biome;
  return createRealisticRock(s, b, scenerySeed++);
}
export function iceBlock() {
  return createRealisticRock(1.15, 'polar', scenerySeed++);
}
export function pool(w, d, color) {
  const wMat = createAnimatedWaterMaterial({ color, opacity: 0.90, repeatX: Math.max(2, Math.round(w)), repeatY: Math.max(2, Math.round(d)) });
  waterMaterials.push(wMat);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), wMat);
  m.position.y = 0.08;
  m.receiveShadow = true;
  return m;
}
/** An articulated realistic guest, or (with a cap colour) a member of staff in uniform. */
export function person(color, cap, seed = 1) {
  return createRealisticPerson({ shirt: color, cap: cap || null, seed: seed || (scenerySeed++), backpack: !cap && (seed % 3 === 0) });
}
export function toyBall(color = 0xe94b5b, r = 0.3) { return at(sphere(r, color, 8), 0, r, 0); }

/** A realistic multi-part habitat item, sized to its footprint of w × d cells, centred on its group. */
export function itemModel(type, biome, waterColor, w = 1, d = 1) {
  const M = getSharedMats();
  const g = new THREE.Group();
  if (type === 'pool') {
    const p = pool(w - 0.22, d - 0.22, waterColor);
    g.add(p);
    // Sculpted natural stone basin rim around the pond
    const rimH = 0.14;
    const rimT = 0.18;
    const rimN = new THREE.Mesh(new THREE.BoxGeometry(w, rimH, rimT), M.stone); rimN.position.set(0, rimH / 2, -d / 2 + rimT / 2); rimN.castShadow = true; rimN.receiveShadow = true;
    const rimS = rimN.clone(); rimS.position.z = d / 2 - rimT / 2;
    const rimW = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, d - rimT * 2), M.stone); rimW.position.set(-w / 2 + rimT / 2, rimH / 2, 0); rimW.castShadow = true; rimW.receiveShadow = true;
    const rimE = rimW.clone(); rimE.position.x = w / 2 - rimT / 2;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.05, d - 0.1), mat(0x52656e, { rough: 0.9 })); bed.position.y = 0.025;
    g.add(bed, rimN, rimS, rimW, rimE);
    // Decorative corner boulders for natural oasis feel
    for (const [rx, rz] of [[-w * 0.42, -d * 0.4], [w * 0.4, d * 0.38]]) {
      const b = createRealisticRock(0.42, biome === 'polar' ? 'polar' : 'temperate', scenerySeed++);
      b.position.set(rx, 0.04, rz);
      g.add(b);
    }
  }
  if (type === 'trough_water') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.46, d), M.stone); base.position.y = 0.23; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const wMat = createAnimatedWaterMaterial({ color: 0x3fa3cc, opacity: 0.92, repeatX: 2, repeatY: 2 });
    waterMaterials.push(wMat);
    const waterPlane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.06, d - 0.24), wMat);
    waterPlane.position.y = 0.45;
    g.add(waterPlane);
  }
  if (type === 'feeder_herb') {
    for (const x of [-w * 0.38, w * 0.38]) for (const z of [-d * 0.35, d * 0.35]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.68, 7), M.bark); leg.position.set(x, 0.34, z); leg.castShadow = true; g.add(leg);
    }
    const crib = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), M.timber); crib.position.y = 0.60; crib.castShadow = true; g.add(crib);
    const hay = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.min(w, d) * 0.36, 1), mat(0x8db846, { rough: 0.92 }));
    hay.scale.set(1.3, 0.55, 1.0); hay.position.y = 0.79; hay.castShadow = true; g.add(hay);
  }
  if (type === 'feeder_carn') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), M.stone); slab.position.y = 0.09; slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
    for (const [x, z] of [[-0.35, 0], [0.35, 0.1], [0, -0.15]]) {
      g.add(at(box(0.38, 0.18, 0.28, 0xb83227), x, 0.24, z));
      g.add(at(box(0.14, 0.2, 0.14, 0xf4efe6), x + 0.16, 0.24, z));
    }
  }
  if (type === 'donation_box') {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.62), M.stone); ped.position.y = 0.08; ped.castShadow = true; g.add(ped);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.48), M.timber); body.position.y = 0.58; body.castShadow = true; g.add(body);
    g.add(at(box(0.68, 0.12, 0.58, 0x245e32), 0, 1.06, 0));
    g.add(at(box(0.24, 0.04, 0.06, 0xf4c430), 0, 1.13, 0));
    g.add(at(box(0.34, 0.34, 0.03, 0xf7f0df), 0, 0.68, 0.25));
  }
  if (type === 'speaker_edu') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 8), M.stone); base.position.y = 0.08; g.add(base);
    g.add(at(cyl(0.045, 0.06, 2.0, 0x2c343c, 8), 0, 1.05, 0));
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 10), mat(0x475569, { rough: 0.45 }));
    horn.position.set(0, 1.94, 0.15); horn.rotation.x = Math.PI / 2; horn.castShadow = true; g.add(horn);
  }
  if (type === 'mud') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.07, 14), new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.28, metalness: 0.06 }));
    m.scale.set(w / 2, 1, d / 2); m.position.y = 0.04; m.receiveShadow = true; g.add(m);
  }
  if (type === 'plant') {
    const t = { savanna: acacia, bamboo, forest: pine, polar: iceBlock }[biome]();
    t.scale.setScalar(biome === 'savanna' ? 0.78 : biome === 'polar' ? 0.78 : 0.88); t.rotation.y = Math.random() * 6; g.add(t);
  }
  if (type === 'rock') {
    const r = createRealisticRock(1.25, biome || 'temperate', scenerySeed++);
    g.add(r);
  }
  if (type === 'ball') g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), new THREE.MeshStandardMaterial({ color: 0xe94b5b, roughness: 0.35 })), 0, 0.32, 0));
  if (type === 'hayball') g.add(at(new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 1), M.thatch), 0, 0.34, 0));
  if (type === 'icetreat') {
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), M.stoneIce); ice.position.y = 0.31; ice.castShadow = true; g.add(ice);
    g.add(at(box(0.32, 0.12, 0.1, 0xf08a3c), 0, 0.31, 0));
  }
  if (type === 'scratch') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.66), M.timber); base.position.y = 0.05; g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.45, 9), M.bark); pole.position.y = 0.75; pole.castShadow = true; g.add(pole);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 10), M.thatch); wrap.position.y = 0.74; g.add(wrap);
  }
  if (type === 'feeder') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 8), M.bark); post.position.y = 1.6; post.castShadow = true; g.add(post);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.22, 0.38, 10), M.timber); basket.position.y = 3.1; basket.castShadow = true; g.add(basket);
    const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), mat(0x529132, { rough: 0.88 })); leaves.position.y = 3.38; g.add(leaves);
  }
  if (type === 'climb') {
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 2.25, 8), M.bark); p.position.set(x, 1.12, z); p.castShadow = true; g.add(p);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 1.85), M.timber); deck.position.y = 1.52; deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
    for (let k = 0; k < 4; k++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), M.timber);
      rung.position.set(0.8, 0.3 + k * 0.32, 0); rung.rotation.x = Math.PI / 2; g.add(rung);
    }
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.3, 8), M.bark); log.position.set(-0.1, 1.0, 0); log.rotation.z = 0.88; log.castShadow = true; g.add(log);
  }
  if (type === 'shelter') {
    // Realistic timber-and-thatch safari barn with stone foundation, posts, hay bedding & pitched roof
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.9), M.stone); slab.position.set(0, 0.07, -0.05); slab.receiveShadow = true; g.add(slab);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.25, 0.16), M.timber); backWall.position.set(0, 0.72, -0.82); backWall.castShadow = true; g.add(backWall);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 1.5), M.timber); sideL.position.set(-0.88, 0.72, -0.1); sideL.castShadow = true; g.add(sideL);
    const sideR = sideL.clone(); sideR.position.x = 0.88; g.add(sideR);
    for (const x of [-0.88, 0.88]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.38, 7), M.bark); col.position.set(x, 0.76, 0.65); col.castShadow = true; g.add(col);
    }
    const straw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.2), M.thatch); straw.position.set(0, 0.16, -0.1); g.add(straw);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.72, 0.92, 4), M.thatch);
    roof.position.set(0, 1.76, -0.08); roof.rotation.y = Math.PI / 4; roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
  }
  return g;
}

/** A realistic park guest pavilion on its spot beside the path, about 2 × 2. */
export function facilityModel(type, color = 0x888888) {
  const M = getSharedMats();
  const g = new THREE.Group();
  if (type === 'food' || type === 'drink' || type === 'gift') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 1.85), M.stone); plinth.position.y = 0.07; plinth.receiveShadow = true; g.add(plinth);
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.38, 1.42), mat(0xf6efe0, { rough: 0.82 })); kiosk.position.y = 0.82; kiosk.castShadow = true; kiosk.receiveShadow = true; g.add(kiosk);
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.62, 1.48), M.timber); wainscot.position.y = 0.44; wainscot.castShadow = true; g.add(wainscot);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 0.48), M.timber); counter.position.set(0, 0.90, 0.82); counter.castShadow = true; g.add(counter);
    // Serving window opening + glowing warm interior backing
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.56, 0.08), new THREE.MeshStandardMaterial({ color: 0x2c363f, emissive: 0xffd28a, emissiveIntensity: 0.32, roughness: 0.3 }));
    win.position.set(0, 1.18, 0.70); g.add(win);
    // Striped canvas awning + pitched shingle/colored roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.72, 4), mat(color, { rough: 0.72 }));
    roof.position.set(0, 1.92, 0.05); roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 1.92), M.timber); fascia.position.set(0, 1.56, 0.06); fascia.castShadow = true; g.add(fascia);
    for (let k = -2; k <= 2; k++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.58), mat(k % 2 ? 0xffffff : color, { rough: 0.78 }));
      stripe.position.set(k * 0.36, 1.44, 0.98); stripe.rotation.x = 0.38; stripe.castShadow = true; g.add(stripe);
    }
    const badge = at(type === 'drink' ? cyl(0.18, 0.15, 0.48, 0x2b82d9, 10) : type === 'gift' ? box(0.38, 0.38, 0.38, 0xf2b134) : sphere(0.24, 0xf2b134, 10), 0, 2.38, 0.05);
    g.add(badge);
  }
  if (type === 'toilet') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 1.78), M.stone); plinth.position.y = 0.07; plinth.receiveShadow = true; g.add(plinth);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.58, 1.44), mat(0xe6ecef, { rough: 0.8 })); walls.position.y = 0.92; walls.castShadow = true; g.add(walls);
    const stoneTrim = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.48, 1.50), M.stone); stoneTrim.position.y = 0.38; g.add(stoneTrim);
    g.add(at(box(0.5, 1.04, 0.06, 0x3a7bd5), -0.45, 0.65, 0.73));
    g.add(at(box(0.5, 1.04, 0.06, 0xe06c9f), 0.45, 0.65, 0.73));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.16, 1.76), mat(0x3f4c58, { rough: 0.65 })); roof.position.y = 1.76; roof.castShadow = true; g.add(roof);
  }
  if (type === 'bench') {
    for (const x of [-0.52, 0.52]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.42), M.timber); seat.position.set(x, 0.46, 0); seat.castShadow = true; g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.06), M.timber); back.position.set(x, 0.68, -0.2); back.rotation.x = -0.14; back.castShadow = true; g.add(back);
      g.add(at(box(0.06, 0.46, 0.36, 0x374151), x - 0.38, 0.23, 0));
      g.add(at(box(0.06, 0.46, 0.36, 0x374151), x + 0.38, 0.23, 0));
    }
  }
  if (type === 'bin') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.72, 10), M.timber); body.position.y = 0.36; body.castShadow = true; g.add(body);
    g.add(at(cyl(0.28, 0.28, 0.08, 0x1f5130, 10), 0, 0.74, 0));
  }
  return g;
}

/** A timber-framed educational signage kiosk on two posts. */
export function boardModel() {
  const M = getSharedMats();
  const g = new THREE.Group();
  for (const x of [-0.72, 0.72]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.55, 7), M.bark); p.position.set(x, 0.78, 0); p.castShadow = true; g.add(p);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.08, 0.42), M.timber); roof.position.set(0, 1.68, 0); roof.rotation.x = 0.18; roof.castShadow = true; g.add(roof);
  g.add(at(box(1.72, 0.92, 0.09, 0x245934), 0, 1.2, 0));
  g.add(at(box(1.52, 0.72, 0.03, 0xf7f0df), 0, 1.2, 0.05));
  return g;
}

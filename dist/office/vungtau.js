// Third's Office — Vung Tau Coastal City 3D Environment, True-Scale Neighborhood, Live 2-Way Traffic,
// Bai Sau Seaside Promenade Park, Seawall & Nui Nho Lighthouse.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../zoo/vendor/GLTFLoader.js';
import { createChibiCharacter } from './chibi.js';
import { CITY_PROPERTIES, CITY_PROPERTY_ORDER, LAND_PLOTS, LAND_PLOT_ORDER } from './data.js';
import {
  createRealisticTree, createGlowHalo, createAnimatedWaterMaterial, animateWaterMaterial,
  applyPhotoPbrMaterial, loadPhotoPbrImage,
} from '../shared/realism.js';

const CITY_PACK_FILES = {
  car: ['taxi', 'sedan', 'sedan-sports', 'suv', 'suv-luxury', 'hatchback-sports', 'van', 'delivery'],
  'city-commercial': [
    'building-a', 'building-b', 'building-c', 'building-e', 'building-g', 'building-h',
    'building-skyscraper-a', 'building-skyscraper-c', 'detail-parasol-a', 'detail-parasol-b',
  ],
  'city-suburban': ['building-type-a', 'building-type-c', 'building-type-e', 'building-type-g', 'tree-large', 'tree-small'],
  'city-roads': ['light-curved', 'light-curved-double'],
  watercraft: ['boat-sail-a', 'boat-speed-a', 'boat-fishing-small'],
};

const cityBank = new Map();

// True-to-scale normalization matching Chibi (~1.35u) and 1st-floor office wall (~2.55u)
function assetBaseScale(pack, name) {
  if (pack === 'car') return 1.05;
  if (pack === 'watercraft') return 1.75;
  if (pack === 'city-roads') return 6.8;
  if (pack === 'city-commercial') {
    if (name.startsWith('detail-parasol')) return 5.2;
    if (name.startsWith('building-skyscraper')) return 5.6;
    return 6.2;
  }
  if (pack === 'city-suburban') {
    if (name.startsWith('tree')) return 5.4;
    return 5.4;
  }
  return 2.4;
}

function normalizeAsset(scene, targetScale = 1, castShadow = true) {
  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = castShadow;
      o.receiveShadow = true;
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.roughness !== undefined) m.roughness = Math.max(m.roughness, 0.55);
        }
      }
    }
  });
  const wrap = new THREE.Group();
  wrap.add(scene);
  scene.scale.setScalar(targetScale);
  wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const center = new THREE.Vector3();
  box.getCenter(center);
  scene.position.set(-center.x, -box.min.y, -center.z);
  wrap.updateMatrixWorld(true);
  return wrap;
}

export async function preloadVungTauAssets(onStep) {
  const loader = new GLTFLoader();
  const jobs = [];
  for (const [pack, names] of Object.entries(CITY_PACK_FILES)) {
    for (const name of names) {
      jobs.push({ pack, name, url: `./models/city/${pack}/${name}.glb` });
    }
  }
  await Promise.all(jobs.map(({ pack, name, url }) => new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const sc = assetBaseScale(pack, name);
        const shouldCast = pack === 'car' || name.startsWith('building-');
        cityBank.set(`${pack}/${name}`, normalizeAsset(gltf.scene, sc, shouldCast));
        if (onStep) onStep();
        resolve();
      },
      undefined,
      (err) => {
        console.warn('Vung Tau GLB failed:', url, err);
        if (onStep) onStep();
        resolve();
      },
    );
  })));
}

export function cloneCityAsset(key, scale = 1) {
  const src = cityBank.get(key);
  if (!src) return null;
  const c = src.clone(true);
  if (scale !== 1) c.scale.setScalar(scale);
  return c;
}

export function makeSignTexture(title, subtitle, bg = '#0f5132', accent = '#fde68a') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, c.width / 2, 68);
  ctx.fillStyle = accent;
  ctx.font = '700 24px sans-serif';
  ctx.fillText(subtitle, c.width / 2, 124);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeLawnTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7bb05f';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle manicured corporate campus mower stripes
  ctx.fillStyle = '#72a657';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 32, 256);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 220; i++) {
    ctx.fillRect((i * 53) % 256, (i * 89) % 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = 4;
  return tex;
}

function makePaverTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dfd8cc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(110, 98, 84, 0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = 4;
  return tex;
}

function drawRoadMarkings(ctx, w, h, horizontal) {
  const edge = Math.round(w * 0.04);
  const lineW = Math.max(4, Math.round(w * 0.024));
  const dashW = Math.max(6, Math.round(w * 0.032));
  if (!horizontal) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(edge, 0, lineW, h);
    ctx.fillRect(w - edge - lineW, 0, lineW, h);
    ctx.fillStyle = '#fbbf24';
    const step = Math.round(h / 5);
    for (let y = Math.round(step * 0.22); y < h; y += step) {
      ctx.fillRect(Math.round((w - dashW) / 2), y, dashW, Math.round(step * 0.54));
    }
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, edge, w, lineW);
    ctx.fillRect(0, h - edge - lineW, w, lineW);
    ctx.fillStyle = '#fbbf24';
    const step = Math.round(w / 5);
    for (let x = Math.round(step * 0.22); x < w; x += step) {
      ctx.fillRect(x, Math.round((h - dashW) / 2), Math.round(step * 0.54), dashW);
    }
  }
}

function makeRoadTex(horizontal = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#47505c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 180; i++) {
    ctx.fillRect((i * 73) % 256, (i * 41) % 256, 3, 3);
  }
  drawRoadMarkings(ctx, 256, 256, horizontal);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;

  // Upgrade road surface with Nano Banana 3 photorealistic asphalt tarmac + razor-sharp markings!
  loadPhotoPbrImage('asphalt').then((img) => {
    if (!img) return;
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 512, 512);
    // Slight rich coastal road darkening so golden centerlines & headlights pop!
    g.fillStyle = 'rgba(15, 23, 42, 0.22)';
    g.fillRect(0, 0, 512, 512);
    drawRoadMarkings(g, 512, 512, horizontal);
    tex.needsUpdate = true;
  });
  return tex;
}

export function createTropicalTree(scale = 1, variant = 0) {
  return createRealisticTree('tropical', scale * 1.04, variant + 1);
}

export function createPalmTree(scale = 1, lean = 0.16) {
  return createRealisticTree('palm', scale * 1.02, Math.abs(Math.round(lean * 1000)) + 7);
}

function createVungTauLighthouse() {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.92 });
  const hillMat = new THREE.MeshStandardMaterial({ color: '#588c52', roughness: 0.86 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.52 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.46 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });

  // Layered rocky coastal headland (Nui Nho)
  const lowerCliff = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 10.2, 2.4, 11), rockMat);
  lowerCliff.position.y = 0.6;
  lowerCliff.receiveShadow = true;
  g.add(lowerCliff);

  const baseHill = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 7.2, 3.8, 10), hillMat);
  baseHill.position.y = 3.2;
  baseHill.receiveShadow = true;
  g.add(baseHill);

  const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 0), rockMat);
  rock1.position.set(5.2, 0.8, 3.6);
  rock1.scale.set(1.3, 0.72, 1.0);
  g.add(rock1);
  const rock2 = rock1.clone();
  rock2.position.set(-5.4, 0.7, 3.8);
  g.add(rock2);

  // Keeper cottage beside tower
  const house = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 2.4), whiteMat);
  house.position.set(-2.1, 5.9, -0.5);
  house.castShadow = true;
  g.add(house);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.34, 2.7), redMat);
  roof.position.set(-2.1, 6.95, -0.5);
  g.add(roof);

  // Tall white cylindrical lighthouse tower
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 7.6, 18), whiteMat);
  tower.position.set(0.8, 8.8, 0);
  tower.castShadow = true;
  g.add(tower);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.3, 0.65, 18), redMat);
  band.position.set(0.8, 11.4, 0);
  g.add(band);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.48, 0.4, 18), ironMat);
  deck.position.set(0.8, 12.65, 0);
  g.add(deck);

  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#fef08a', emissive: '#fbbf24', emissiveIntensity: 1.5, roughness: 0.2,
  });
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.45, 14), lanternMat);
  lantern.position.set(0.8, 13.5, 0);
  g.add(lantern);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.08, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
  dome.position.set(0.8, 14.2, 0);
  g.add(dome);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.0, 8), ironMat);
  spire.position.set(0.8, 15.4, 0);
  g.add(spire);

  // Rotating volumetric light beam
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0.8, 13.55, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fef08a', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide,
  });
  const cone1 = new THREE.Mesh(new THREE.ConeGeometry(4.0, 28, 16, 1, true), beamMat);
  cone1.rotation.z = Math.PI / 2;
  cone1.position.x = 14;
  const cone2 = cone1.clone();
  cone2.rotation.z = -Math.PI / 2;
  cone2.position.x = -14;
  beamPivot.add(cone1, cone2);
  g.add(beamPivot);

  const signMat = new THREE.MeshStandardMaterial({
    map: makeSignTexture('HẢI ĐĂNG VŨNG TÀU', 'NÚI NHỎ · 170M', '#1e3a8a'),
    roughness: 0.45,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.25, 0.16), signMat);
  sign.position.set(0.8, 5.2, 4.1);
  g.add(sign);

  g.userData.beamPivot = beamPivot;
  g.userData.beamMat = beamMat;
  g.userData.lanternMat = lanternMat;
  g.userData.baseSign = sign;
  return g;
}

function createStreetSignPost(title, subtitle, bg = '#0f5132') {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.0, 10), poleMat);
  pole.position.y = 1.5;
  pole.castShadow = true;
  g.add(pole);
  const boardMat = new THREE.MeshStandardMaterial({ map: makeSignTexture(title, subtitle, bg), roughness: 0.4 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 0.1), boardMat);
  board.position.y = 2.95;
  board.castShadow = true;
  g.add(board);
  return g;
}

function createParkBench() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#a06f42', roughness: 0.72 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.52), wood);
  seat.position.set(0, 0.46, 0);
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.08), wood);
  back.position.set(0, 0.72, -0.22);
  back.rotation.x = -0.15;
  back.castShadow = true;
  for (const lx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.46), legMat);
    leg.position.set(lx, 0.23, 0);
    g.add(leg);
  }
  g.add(seat, back);
  return g;
}

/**
 * Builds the Vung Tau coastal district surrounding the central HQ Campus block ([-16.4, 16.4]):
 * - Elevation hierarchy: Elevated city blocks & HQ Campus (y = +0.02) -> Recessed asphalt boulevards (y = -0.06)
 *   -> Bai Sau Seaside Park Boardwalk & white-stone seawall (Z = 22.6..29.0)
 *   -> Stone beach stairs stepping down to Lower Bai Sau Golden Beach (y = -0.60, Z = 29..42.5)
 *   -> Animated Turquoise Vung Tau Sea (y = -0.86, Z = 43..155) + offshore boats & Nui Nho Lighthouse.
 */
export class VungTauCity {
  constructor(parentScene) {
    this.root = new THREE.Group();
    this.root.position.y = -0.22; // Campus sidewalk sits flush beneath HQ building foundation plinth
    parentScene.add(this.root);

    this.vehicles = [];
    this.boats = [];
    this.palms = [];
    this.pedestrians = [];
    this.streetLightBulbs = [];
    this.streetLampPools = [];
    this.nightHalos = [];
    this.nightWindowMeshes = [];
    this.propertyGlowMats = [];
    this.headlights = [];
    this.waves = [];
    this.lighthouse = null;
    this.propertyHitGroup = new THREE.Group();
    this.landPlotHitGroup = new THREE.Group();
    this.propertyUpgradeGroup = new THREE.Group();
    this.heatmapGroup = new THREE.Group();
    this.heatmapGroup.visible = false;
    this.propertyAnchors = new Map();
    this.landPlotAnchors = new Map();
    this.ferrisWheels = [];
    this.spinLandmarks = [];
    this.lightingMode = 'day';
  }

  build() {
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    this.vehicles = [];
    this.boats = [];
    this.palms = [];
    this.pedestrians = [];
    this.streetLightBulbs = [];
    this.streetLampPools = [];
    this.nightHalos = [];
    this.nightWindowMeshes = [];
    this.propertyGlowMats = [];
    this.headlights = [];
    this.waves = [];
    this.propertyAnchors.clear();
    this.landPlotAnchors.clear();
    this.ferrisWheels = [];
    this.spinLandmarks = [];
    this.propertyHitGroup = new THREE.Group();
    this.landPlotHitGroup = new THREE.Group();
    this.propertyUpgradeGroup = new THREE.Group();
    this.heatmapGroup = new THREE.Group();
    this.heatmapGroup.visible = false;

    this.lawnMat = new THREE.MeshStandardMaterial({ map: makeLawnTexture(), color: '#e8f5e0', roughness: 0.9 });
    this.paverMat = new THREE.MeshStandardMaterial({ map: makePaverTexture(), color: '#faf6ef', roughness: 0.84 });
    applyPhotoPbrMaterial(this.lawnMat, 'grass', { repeatX: 14, repeatY: 14, bumpScale: 0.055 });
    applyPhotoPbrMaterial(this.paverMat, 'paver', { repeatX: 16, repeatY: 16, bumpScale: 0.045 });

    this.buildTerrainAndBeach();
    this.buildHorizonBackdrop();
    this.buildRoadNetwork();
    this.buildCityDistricts();
    this.buildCoastalPropsAndLandmark();
    this.buildInteractivePropertyHits();
    this.buildTrafficVehicles();
    this.buildStreetPedestrians();
    this.buildOffshoreBoats();
    this.root.add(this.propertyHitGroup, this.landPlotHitGroup, this.propertyUpgradeGroup, this.heatmapGroup);
  }

  setHeatmapMode(on, state) {
    this.heatmapGroup.visible = !!on;
    if (!on) return;
    while (this.heatmapGroup.children.length) {
      const c = this.heatmapGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    const props = state?.properties || {};
    for (const id of CITY_PROPERTY_ORDER) {
      const p = CITY_PROPERTIES[id];
      if (!p) continue;
      const lvl = props[id] || 0;
      const isHub = id === 'prop_lighthouse' || id === 'prop_tower';
      const col = lvl > 0 ? '#22c55e' : isHub ? '#38bdf8' : '#f59e0b';
      const radius = id === 'prop_lighthouse' ? 9.5 : 6.6;
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 32),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: lvl > 0 ? 0.28 : 0.22, depthWrite: false }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(p.x, 0.14, p.z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.35, radius, 32),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.16, p.z);
      this.heatmapGroup.add(disc, ring);
    }
  }

  buildHorizonBackdrop() {
    // Lush Vung Tau Nui Lon (Big Mountain) coastal green hills behind North/NW/NE skyline
    // Eliminates empty flat horizon void when zooming out or tilting the camera!
    const hillMats = [
      new THREE.MeshStandardMaterial({ color: '#6b9d5d', roughness: 0.92, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#588a50', roughness: 0.92, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#7aaa6c', roughness: 0.9, flatShading: true }),
    ];
    const hills = [
      // Distant Northern Nui Lon mountain chain (z <= -104, well behind all 6 Mega Land Plots!)
      [-126, -104, 34, 22, 0], [-74, -108, 38, 28, 1], [-24, -112, 42, 26, 2],
      [24, -112, 42, 30, 0], [74, -108, 38, 25, 1], [126, -104, 34, 22, 2],
      // Scenic far East & West framing ridges (|x| >= 134 so zero clipping into plot_east_hub / plot_west_hill / highways!)
      [-136, -62, 26, 17, 1], [136, -62, 26, 18, 0],
      [-138, -8, 24, 15, 2], [138, -8, 24, 15, 1],
    ];
    for (const [hx, hz, rad, h, mi] of hills) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8), hillMats[mi]);
      m.position.set(hx, h * 0.42 - 0.5, hz);
      m.rotation.y = (hx * 0.13) % Math.PI;
      m.scale.set(1.35, 1.0, 0.95);
      m.receiveShadow = true;
      this.root.add(m);
    }

    // Lush rolling meadow carpet extending smoothly behind city blocks into the hills
    const backMeadowMat = new THREE.MeshStandardMaterial({ color: '#c4dfad', roughness: 0.94 });
    applyPhotoPbrMaterial(backMeadowMat, 'grass', { repeatX: 38, repeatY: 14, bumpScale: 0.045 });
    const backMeadow = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 170),
      backMeadowMat,
    );
    backMeadow.rotation.x = -Math.PI / 2;
    backMeadow.position.set(0, -0.11, -134);
    backMeadow.receiveShadow = true;
    this.root.add(backMeadow);
  }

  buildTerrainAndBeach() {
    // 1. Warm urban sub-base covering city blocks & streets north of the seawall (scaled for 32x32 mega-campus)
    const urbanGround = new THREE.Mesh(
      new THREE.PlaneGeometry(440, 210),
      new THREE.MeshStandardMaterial({ color: '#cfc8bc', roughness: 0.94 }),
    );
    urbanGround.rotation.x = -Math.PI / 2;
    urbanGround.position.set(0, -0.14, -64);
    urbanGround.receiveShadow = true;
    this.root.add(urbanGround);

    // 2. Central HQ Mega-Campus Block Sidewalk Apron ([-27.6, +27.6], crisp raised stone curb above road!)
    const blockSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(55.2, 0.16, 55.2),
      this.paverMat,
    );
    blockSidewalk.position.set(0, -0.06, 0); // top = +0.02
    blockSidewalk.receiveShadow = true;
    this.root.add(blockSidewalk);

    // 3. Central HQ Mega-Campus Manicured Lawn Base ([-26.3, +26.3] — 32x32 buildable estate!)
    const campusLawn = new THREE.Mesh(
      new THREE.BoxGeometry(52.6, 0.024, 52.6),
      this.lawnMat,
    );
    campusLawn.position.set(0, 0.022, 0); // top = +0.034 (world Y = -0.186)
    campusLawn.receiveShadow = true;
    this.root.add(campusLawn);

    // 4. Cong Vien Bai Sau — Elevated Seaside Coastal Promenade Park (Z = 33.8 .. 40.2)
    const promenade = new THREE.Mesh(
      new THREE.BoxGeometry(440, 0.22, 6.4),
      this.paverMat,
    );
    promenade.position.set(0, -0.08, 37.0); // top = +0.03
    promenade.receiveShadow = true;
    this.root.add(promenade);

    // Lush green coastal park grass strips along the promenade (split around central beach plaza)
    for (const [gx, gw] of [[-86, 112], [-15, 21], [15, 21], [86, 112]]) {
      const parkGrass = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.04, 2.8), this.lawnMat);
      parkGrass.position.set(gx, 0.035, 37.2);
      parkGrass.receiveShadow = true;
      this.root.add(parkGrass);
    }

    // 5. White-Stone Seawall Retaining Embankment & Coastal Balustrade (Z = 40.2)
    const wallStoneMat = new THREE.MeshStandardMaterial({ color: '#f2ede3', roughness: 0.78 });
    applyPhotoPbrMaterial(wallStoneMat, 'paver', { repeatX: 52, repeatY: 1, bumpScale: 0.035 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.35 });

    const seawall = new THREE.Mesh(new THREE.BoxGeometry(440, 0.82, 0.65), wallStoneMat);
    seawall.position.set(0, -0.34, 40.2);
    seawall.castShadow = true;
    seawall.receiveShadow = true;
    this.root.add(seawall);

    // Coastal railing segments interrupted cleanly by 3 wide stone stairways to the beach (X = -26, 0, +28)
    const stairCenters = [-26, 0, 28];
    const stairHalf = 2.6;
    const railSpans = [
      [-190, -28.6], [-23.4, -2.6], [2.6, 25.4], [30.6, 190],
    ];
    for (const [x0, x1] of railSpans) {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, 0.34), wallCapMat);
      parapet.position.set(cx, 0.17, 40.15);
      parapet.castShadow = true;
      this.root.add(parapet);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.08), railMat);
      topRail.position.set(cx, 0.62, 40.15);
      this.root.add(topRail);

      const posts = Math.max(2, Math.floor(len / 4.8));
      for (let i = 0; i <= posts; i++) {
        const px = x0 + (i / posts) * len;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), railMat);
        post.position.set(px, 0.44, 40.15);
        this.root.add(post);
      }
    }

    // Wide stone beach stairways descending from promenade (y = +0.03) down to Bai Sau sand (y = -0.60)
    for (const sx of stairCenters) {
      for (let step = 0; step < 4; step++) {
        const sy = -0.05 - step * 0.16;
        const sz = 40.65 + step * 0.44;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(stairHalf * 2, 0.16, 0.48), wallStoneMat);
        tread.position.set(sx, sy, sz);
        tread.receiveShadow = true;
        tread.castShadow = true;
        this.root.add(tread);
      }
      // Side cheek walls flanking stairs
      for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 1.9), wallCapMat);
        cheek.position.set(sx + side * (stairHalf + 0.16), -0.22, 41.2);
        cheek.castShadow = true;
        this.root.add(cheek);
      }
    }

    // 6. Lower Bai Sau Golden Beach Strip (y = -0.62 — distinctly lower than city & office!)
    const sandMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.9 });
    applyPhotoPbrMaterial(sandMat, 'sand', { repeatX: 40, repeatY: 2.5, bumpScale: 0.055 });
    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(440, 0.36, 14.2),
      sandMat,
    );
    sand.position.set(0, -0.78, 47.0); // top = -0.60
    sand.receiveShadow = true;
    this.root.add(sand);

    // Wet sand shoreline transition (glossy damp sheen catching coastal sky reflections!)
    const wetSandMat = new THREE.MeshStandardMaterial({ color: '#d9bc86', roughness: 0.34, metalness: 0.06 });
    applyPhotoPbrMaterial(wetSandMat, 'sand', { repeatX: 40, repeatY: 1, bumpScale: 0.03 });
    const wetSand = new THREE.Mesh(
      new THREE.PlaneGeometry(440, 3.2),
      wetSandMat,
    );
    wetSand.rotation.x = -Math.PI / 2;
    wetSand.position.set(0, -0.68, 54.4);
    this.root.add(wetSand);

    // 7. Vung Tau Shimmering PBR Turquoise Ocean (Z = 55 .. 255, y = -0.84)
    const oceanMat = createAnimatedWaterMaterial({ color: '#1b9bb3', opacity: 0.96, repeatX: 34, repeatY: 18 });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(460, 200), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.84, 152);
    ocean.receiveShadow = true;
    this.root.add(ocean);
    this.oceanMat = oceanMat;

    // Animated white surf foam wave lines gently lapping onto Bai Sau lower sand
    const foamMat = new THREE.MeshBasicMaterial({ color: '#f0f9ff', transparent: true, opacity: 0.72 });
    for (let i = 0; i < 3; i++) {
      const wave = new THREE.Mesh(new THREE.PlaneGeometry(440, 0.85 - i * 0.16), foamMat.clone());
      wave.rotation.x = -Math.PI / 2;
      wave.position.set(0, -0.76 + i * 0.005, 55.2 + i * 2.5);
      this.root.add(wave);
      this.waves.push({ mesh: wave, baseZ: 55.2 + i * 2.5, phase: i * 1.9 });
    }
  }

  buildRoadNetwork() {
    // 4-sided Boulevard Ring surrounding the 32x32 HQ Mega-Campus block at +/-30.7 (Road width = 6.2, recessed at y = -0.06)
    // South: Duong Thuy Van (Z = +30.7)
    // North: Duong Le Hong Phong (Z = -30.7)
    // East:  Duong Hoang Hoa Tham (X = +30.7)
    // West:  Duong Ha Long (X = -30.7)
    const roadTexH = makeRoadTex(true);
    roadTexH.repeat.set(30, 1);
    const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, bumpMap: roadTexH, bumpScale: 0.026, roughness: 0.78 });

    const roadTexV = makeRoadTex(false);
    roadTexV.repeat.set(1, 20);
    const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, bumpMap: roadTexV, bumpScale: 0.026, roughness: 0.78 });

    const asphaltMat = new THREE.MeshStandardMaterial({ color: '#bcc4ce', roughness: 0.8 });
    applyPhotoPbrMaterial(asphaltMat, 'asphalt', { repeatX: 2, repeatY: 2, bumpScale: 0.03 });

    // East-West boulevards (Thuy Van at Z=30.7, Le Hong Phong at Z=-30.7)
    for (const rz of [30.7, -30.7]) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(236, 6.2), roadMatH);
      r.rotation.x = -Math.PI / 2;
      r.position.set(0, -0.06, rz);
      r.receiveShadow = true;
      this.root.add(r);
    }

    // North-South avenues (Hoang Hoa Tham at X=30.7, Ha Long at X=-30.7) meeting Thuy Van cleanly at Z=30.7
    for (const rx of [30.7, -30.7]) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 118), roadMatV);
      r.rotation.x = -Math.PI / 2;
      r.position.set(rx, -0.058, -25.2);
      r.receiveShadow = true;
      this.root.add(r);
    }

    // Clean intersection squares
    for (const rx of [-30.7, 30.7]) {
      for (const rz of [-30.7, 30.7]) {
        const sq = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), asphaltMat);
        sq.rotation.x = -Math.PI / 2;
        sq.position.set(rx, -0.055, rz);
        sq.receiveShadow = true;
        this.root.add(sq);
      }
    }

    // Zebra crosswalk aligned directly with HQ Main Entrance Promenade (X = 0, Z = 30.7)
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (let i = -2; i <= 2; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 4.6), stripeMat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(i * 1.05, -0.051, 30.7);
      this.root.add(s);
    }

    // Smooth asphalt driveway apron connecting East road (Hoang Hoa Tham) into HQ Campus Parking Lot!
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 4.8), asphaltMat);
    apron.position.set(26.9, -0.015, 7.2);
    apron.receiveShadow = true;
    this.root.add(apron);

    // Soft radial warm glow texture for streetlamp ground pools at Sunset / Night
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 128;
    poolCanvas.height = 128;
    const pctx = poolCanvas.getContext('2d');
    const grad = pctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
    grad.addColorStop(0.45, 'rgba(251, 191, 36, 0.35)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, 128, 128);
    const poolTex = new THREE.CanvasTexture(poolCanvas);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    const poolGeo = new THREE.PlaneGeometry(5.8, 5.8);

    // Full-scale boulevard street lamps (height ~4.55u) with warm glowing fixtures & road light pools
    const lampSpots = [
      [-19.5, 27.0, 0], [-7.5, 27.0, 0], [8.5, 27.0, 0], [20.5, 27.0, 0],
      [-20.0, 34.4, Math.PI], [0, 34.4, Math.PI], [20.0, 34.4, Math.PI],
      [-39.0, 34.4, Math.PI], [39.0, 34.4, Math.PI],
      [27.0, -18.0, Math.PI / 2], [27.0, -2.5, Math.PI / 2], [27.0, 16.5, Math.PI / 2],
      [-27.0, -18.0, -Math.PI / 2], [-27.0, -2.0, -Math.PI / 2], [-27.0, 15.0, -Math.PI / 2],
      [-16.0, -27.0, Math.PI], [0, -27.0, Math.PI], [16.0, -27.0, Math.PI],
    ];
    for (const [lx, lz, rot] of lampSpots) {
      const lamp = cloneCityAsset('city-roads/light-curved', 1.0);
      if (lamp) {
        lamp.position.set(lx, 0.02, lz);
        lamp.rotation.y = rot;
        this.root.add(lamp);
        lamp.updateMatrixWorld(true);
        const lbox = new THREE.Box3().setFromObject(lamp);
        const center = new THREE.Vector3();
        lbox.getCenter(center);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.22, roughness: 0.3,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), bulbMat);
        bulb.position.set(center.x, Math.max(2.5, lbox.max.y - 0.2), center.z);
        this.root.add(bulb);
        this.streetLightBulbs.push(bulbMat);

        // Soft additive bloom halo around street lamp fixture at sunset & night
        const halo = createGlowHalo('#fde68a', 3.4, 0.55);
        halo.position.copy(bulb.position);
        halo.visible = false;
        this.root.add(halo);
        this.nightHalos.push(halo);

        // Warm light pool cast down onto boulevard road/sidewalk at dusk & night
        const poolMat = new THREE.MeshBasicMaterial({
          map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(center.x, 0.042, center.z);
        pool.visible = false;
        this.root.add(pool);
        this.streetLampPools.push(pool);
      }
    }
  }

  buildCityDistricts() {
    // Cohesive paved Vung Tau coastal urban blocks surrounding the 4 avenues (raised sidewalks + pocket lawns!)
    const addCityBlock = (w, d, x, z, lawnInset = true) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), this.paverMat);
      pad.position.set(x, -0.06, z); // top = +0.02 (flush with HQ sidewalk!)
      pad.receiveShadow = true;
      this.root.add(pad);
      if (lawnInset) {
        const inset = new THREE.Mesh(new THREE.BoxGeometry(w - 4.4, 0.03, d - 4.4), this.lawnMat);
        inset.position.set(x, 0.025, z);
        inset.receiveShadow = true;
        this.root.add(inset);
      }
    };

    // 5 neighboring city blocks neatly framed by the expanded boulevard grid (starting cleanly at +/-33.8)
    addCityBlock(55.2, 36, 0, -51.8, true);       // North: Le Hong Phong Skyline Block
    addCityBlock(34, 55.2, 50.8, 0, true);        // East: Hoang Hoa Tham Seaside Cafe & Villas
    addCityBlock(34, 55.2, -50.8, 0, true);       // West: Ha Long Hillside Villas & Boutique Hotels
    addCityBlock(34, 36, 50.8, -51.8, true);      // North-East Hotel District
    addCityBlock(34, 36, -50.8, -51.8, true);     // North-West Commercial Quarter

    // True 1:1 architectural-scale Vung Tau buildings (spaced cleanly with zero overlaps!)
    // Tallest towers strictly on North / Far backdrop; low-rise coastal villas/cafes on SE foreground!
    const placements = [
      // North Skyline (Le Hong Phong beachfront hotel corridor)
      { key: 'city-commercial/building-skyscraper-a', x: -12.0, z: -42.7, rot: 0, sc: 1.0 },
      { key: 'city-commercial/building-g', x: 0.0, z: -41.7, rot: 0, sc: 1.05 },
      { key: 'city-commercial/building-skyscraper-c', x: 11.0, z: -42.7, rot: 0, sc: 0.94 },
      { key: 'city-commercial/building-b', x: -21.5, z: -43.5, rot: 0, sc: 1.0 },
      { key: 'city-commercial/building-e', x: 21.5, z: -43.0, rot: 0, sc: 1.0 },
      { key: 'city-commercial/building-b', x: -8.5, z: -56.7, rot: 0, sc: 1.05 },
      { key: 'city-commercial/building-h', x: 8.5, z: -56.7, rot: 0, sc: 1.05 },

      // North-East Hotel & Tech Quarter
      { key: 'city-commercial/building-b', x: 41.7, z: -41.7, rot: -Math.PI / 2, sc: 1.04 },
      { key: 'city-commercial/building-g', x: 54.2, z: -42.2, rot: 0, sc: 1.02 },
      { key: 'city-commercial/building-h', x: 42.7, z: -55.7, rot: 0, sc: 1.02 },
      { key: 'city-suburban/building-type-e', x: 55.2, z: -55.7, rot: 0, sc: 1.0 },

      // East Coastal Cafe & Boutique Villas (along Hoang Hoa Tham — modest height keeps SE camera clear!)
      { key: 'city-commercial/building-e', x: 42.4, z: -10.2, rot: -Math.PI / 2, sc: 0.95 },
      { key: 'city-suburban/building-type-c', x: 42.4, z: 1.2, rot: -Math.PI / 2, sc: 0.98 },
      { key: 'city-suburban/building-type-g', x: 42.4, z: 11.8, rot: -Math.PI / 2, sc: 0.96 },
      { key: 'city-suburban/building-type-a', x: 42.4, z: -20.5, rot: -Math.PI / 2, sc: 0.96 },
      { key: 'city-commercial/building-a', x: 55.7, z: -7.5, rot: -Math.PI / 2, sc: 1.0 },
      { key: 'city-suburban/building-type-a', x: 55.7, z: 7.8, rot: -Math.PI / 2, sc: 1.0 },

      // West Hillside Residential & Boutique Quarter (along Ha Long near Nui Nho)
      { key: 'city-commercial/building-h', x: -42.0, z: -10.4, rot: Math.PI / 2, sc: 1.0 },
      { key: 'city-suburban/building-type-e', x: -42.0, z: 0.6, rot: Math.PI / 2, sc: 1.0 },
      { key: 'city-suburban/building-type-a', x: -42.0, z: 11.0, rot: Math.PI / 2, sc: 1.0 },
      { key: 'city-suburban/building-type-c', x: -42.0, z: -20.8, rot: Math.PI / 2, sc: 0.98 },
      { key: 'city-commercial/building-c', x: -55.2, z: -8.5, rot: Math.PI / 2, sc: 1.02 },
      { key: 'city-suburban/building-type-g', x: -55.2, z: 6.5, rot: Math.PI / 2, sc: 1.0 },

      // North-West Commercial Quarter
      { key: 'city-commercial/building-a', x: -41.7, z: -41.7, rot: 0, sc: 1.04 },
      { key: 'city-commercial/building-skyscraper-a', x: -54.7, z: -43.2, rot: 0, sc: 0.9 },
      { key: 'city-commercial/building-e', x: -42.7, z: -55.7, rot: 0, sc: 0.98 },
    ];

    // Subtle warm lit hotel & apartment windows for surrounding Vung Tau skyline at Sunset/Night
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 128;
    winCanvas.height = 256;
    const wctx = winCanvas.getContext('2d');
    wctx.clearRect(0, 0, 128, 256);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 4; col++) {
        // Organic warm-lit apartment/hotel window pattern
        if ((row * 3 + col * 5) % 3 === 0) continue;
        wctx.fillStyle = (row + col) % 2 === 0 ? 'rgba(254, 240, 138, 0.92)' : 'rgba(253, 186, 116, 0.85)';
        wctx.fillRect(14 + col * 28, 18 + row * 33, 16, 18);
      }
    }
    const winTex = new THREE.CanvasTexture(winCanvas);
    winTex.colorSpace = THREE.SRGBColorSpace;
    const winMat = new THREE.MeshBasicMaterial({
      map: winTex, transparent: true, opacity: 0.85, depthWrite: false,
    });
    this.nightWindowMat = winMat;

    for (const p of placements) {
      const m = cloneCityAsset(p.key, p.sc);
      if (!m) continue;
      m.position.set(p.x, 0.04, p.z);
      m.rotation.y = p.rot;
      this.root.add(m);

      // Add warm lit night window accents hugging the front (+Z) & East (+X) visible skyline facades!
      if (p.key.includes('city-commercial/building')) {
        m.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(m);
        const sz = new THREE.Vector3();
        const ctr = new THREE.Vector3();
        bb.getSize(sz);
        bb.getCenter(ctr);
        if (sz.y > 4.2) {
          const wPlaneS = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 0.72, sz.y * 0.72), winMat);
          wPlaneS.position.set(ctr.x, ctr.y + 0.25, bb.max.z + 0.05);
          wPlaneS.visible = false;
          this.root.add(wPlaneS);
          this.nightWindowMeshes.push(wPlaneS);

          const wPlaneE = new THREE.Mesh(new THREE.PlaneGeometry(sz.z * 0.72, sz.y * 0.72), winMat);
          wPlaneE.rotation.y = Math.PI / 2;
          wPlaneE.position.set(bb.max.x + 0.05, ctr.y + 0.25, ctr.z);
          wPlaneE.visible = false;
          this.root.add(wPlaneE);
          this.nightWindowMeshes.push(wPlaneE);
        }
      }
    }

    // Lush full-scale tropical boulevard shade trees lining the outer sidewalks & courtyards
    const tropicalSpots = [
      [-21.0, -35.7, 0.96], [-8.5, -35.7, 1.02], [6.5, -35.7, 0.92], [19.5, -35.7, 1.0],
      [35.7, -21.0, 0.94], [35.7, -5.0, 0.88], [35.7, 6.2, 0.92], [35.7, 19.5, 0.96],
      [-35.7, -21.0, 0.98], [-35.7, -4.8, 0.94], [-35.7, 5.8, 0.92], [-35.7, 19.5, 0.96],
      [49.2, 16.5, 1.08], [49.2, -16.5, 1.05], [-49.2, 16.5, 1.06], [-49.2, -16.5, 1.05],
      [48.2, -36.0, 0.98], [-48.2, -36.0, 0.98],
    ];
    tropicalSpots.forEach(([tx, tz, sc], i) => {
      const tree = createTropicalTree(sc, i);
      tree.position.set(tx, 0.03, tz);
      tree.rotation.y = i * 1.1;
      this.root.add(tree);
    });

    // Parked neighborhood cars sitting cleanly on paved concrete curbside parking bays (zero grass/tree clipping!)
    const bayMat = new THREE.MeshStandardMaterial({ color: '#c4beb3', roughness: 0.88 });
    const parkedCars = [
      { key: 'car/sedan', x: 35.6, z: -15.2, rot: 0, padW: 2.8, padD: 3.8 },
      { key: 'car/suv', x: 35.6, z: 1.0, rot: Math.PI, padW: 2.8, padD: 3.8 },
      { key: 'car/hatchback-sports', x: -35.6, z: 0.4, rot: 0, padW: 2.8, padD: 3.8 },
      { key: 'car/taxi', x: -35.6, z: 15.2, rot: Math.PI, padW: 2.8, padD: 3.8 },
      { key: 'car/van', x: -6.8, z: -35.4, rot: Math.PI / 2, padW: 3.8, padD: 2.8 },
    ];
    for (const pc of parkedCars) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(pc.padW, 0.04, pc.padD), bayMat);
      bay.position.set(pc.x, 0.032, pc.z);
      bay.receiveShadow = true;
      this.root.add(bay);

      const car = cloneCityAsset(pc.key, 0.96);
      if (car) {
        car.position.set(pc.x, 0.052, pc.z);
        car.rotation.y = pc.rot;
        this.root.add(car);
      }
    }
  }

  buildCoastalPropsAndLandmark() {
    // 1. Vung Tau Lighthouse on Nui Nho rocky headland (South-West promontory overlooking Bai Sau)
    this.lighthouse = createVungTauLighthouse();
    this.lighthouse.position.set(-54.2, -0.7, 47.2);
    this.lighthouse.scale.setScalar(1.22);
    this.root.add(this.lighthouse);

    // 2. Signature Coconut Palm Promenade along Cong Vien Bai Sau (on elevated park boardwalk!)
    const palmSpots = [
      [-43, 37.2, 1.12, 0.14], [-34, 37.0, 1.04, -0.15], [-21.5, 37.4, 1.16, 0.12],
      [-10.5, 37.2, 1.08, -0.14], [9.5, 37.2, 1.14, 0.14], [19.5, 37.4, 1.05, -0.10],
      [38.5, 37.0, 1.12, 0.15], [47.5, 37.3, 1.02, -0.14], [56.0, 37.2, 1.08, 0.12],
    ];
    for (const [px, pz, sc, lean] of palmSpots) {
      const palm = createPalmTree(sc, lean);
      palm.position.set(px, 0.04, pz);
      palm.rotation.y = (px * 0.7) % (Math.PI * 2);
      this.root.add(palm);
      this.palms.push({ group: palm, phase: px * 0.4 });
    }

    // Coastal park benches facing the turquoise ocean along the boardwalk
    for (const bx of [-16.0, -7.0, 7.0, 16.0, 40.0]) {
      const bench = createParkBench();
      bench.position.set(bx, 0.04, 38.8);
      this.root.add(bench);
    }

    // 3. Beach Parasols & Sun Loungers down on the Lower Golden Sand Beach (y = -0.60!)
    const beachSpots = [
      [-35, 46.4], [-21, 47.0], [-8, 46.0], [7, 46.7], [19, 46.1], [33, 46.8], [46, 46.2],
    ];
    const loungerMat = new THREE.MeshStandardMaterial({ color: '#fffcf7', roughness: 0.7 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#b48252', roughness: 0.75 });
    beachSpots.forEach(([bx, bz], i) => {
      const para = cloneCityAsset(i % 2 === 0 ? 'city-commercial/detail-parasol-a' : 'city-commercial/detail-parasol-b', 1.0);
      if (para) {
        para.position.set(bx, -0.60, bz);
        this.root.add(para);
      }
      for (const ox of [-0.95, 0.95]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 1.48), woodMat);
        bed.position.set(bx + ox, -0.52, bz + 0.65);
        this.root.add(bed);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 1.32), loungerMat);
        cushion.position.set(bx + ox, -0.42, bz + 0.65);
        this.root.add(cushion);
      }
    });

    // 4. Authentic Vietnamese Street Signs for Vung Tau
    const signThuyVan = createStreetSignPost('Đ. THÙY VÂN', 'BÃI SAU · TP. VŨNG TÀU', '#0f5132');
    signThuyVan.position.set(-25.4, 0.02, 27.2);
    this.root.add(signThuyVan);

    const signHoangHoaTham = createStreetSignPost('Đ. HOÀNG HOA THÁM', 'TRUNG TÂM VŨNG TÀU', '#1d4ed8');
    signHoangHoaTham.position.set(27.1, 0.02, 25.6);
    signHoangHoaTham.rotation.y = -Math.PI / 4;
    this.root.add(signHoangHoaTham);
  }

  buildInteractivePropertyHits() {
    // Invisible raycast hitboxes + exact roof anchor coordinates for all 7 interactive Vung Tau properties!
    const hitSpecs = {
      prop_beachbar:   { x: 30.4, z: 37.2, w: 6.4, h: 4.0, d: 4.8, topY: 3.4 },
      prop_cafe:       { x: 42.4, z: -10.2, w: 8.6, h: 6.8, d: 10.2, topY: 6.4 },
      prop_villa:      { x: -42.0, z: 11.0, w: 7.4, h: 5.8, d: 8.2, topY: 5.5 },
      prop_lighthouse: { x: -54.2, z: 47.2, w: 14.0, h: 19.5, d: 14.0, topY: 19.5 },
      prop_cowork:     { x: -42.0, z: -10.4, w: 7.4, h: 9.2, d: 7.4, topY: 8.8 },
      prop_hotel:      { x: 0.0, z: -41.7, w: 7.8, h: 12.2, d: 7.6, topY: 11.8 },
      prop_tower:      { x: 11.0, z: -42.7, w: 8.2, h: 23.5, d: 8.2, topY: 23.0 },
    };

    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    for (const id of CITY_PROPERTY_ORDER) {
      const sp = hitSpecs[id];
      if (!sp) continue;
      const box = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.h, sp.d), hitMat);
      box.position.set(sp.x, sp.h / 2 - 0.1, sp.z);
      box.userData.propertyId = id;
      this.propertyHitGroup.add(box);
      this.propertyAnchors.set(id, { x: sp.x, y: sp.topY, z: sp.z });
    }

    // Interactive raycast hitboxes + pin anchors for all 6 Mega Developable Land Plots!
    for (const pid of LAND_PLOT_ORDER) {
      const lp = LAND_PLOTS[pid];
      if (!lp) continue;
      const box = new THREE.Mesh(new THREE.BoxGeometry(lp.w, 16, lp.d), hitMat);
      box.position.set(lp.x, 7.5, lp.z);
      box.userData.landPlotId = pid;
      this.landPlotHitGroup.add(box);
      this.landPlotAnchors.set(pid, { x: lp.x, y: 12.5, z: lp.z });
    }
  }

  syncOwnedProperties(state) {
    while (this.propertyUpgradeGroup.children.length) {
      const c = this.propertyUpgradeGroup.children.pop();
      c.traverse?.((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    }
    this.propertyGlowMats = [];
    const props = state?.properties || {};
    const isNight = this.lightingMode === 'night';
    const isSunset = this.lightingMode === 'sunset';
    const glowInt = isNight ? 2.0 : isSunset ? 1.0 : 0.2;

    const addBrandSign = (x, y, z, w, h, title, sub, bg, accent = '#fde68a', rotY = 0, propId = null) => {
      const tex = makeSignTexture(title, sub, bg, accent);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glowInt, roughness: 0.35,
      });
      this.propertyGlowMats.push(mat);
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), mat);
      board.position.set(x, y, z);
      board.rotation.y = rotY;
      board.castShadow = true;
      if (propId) board.userData.propertyId = propId;
      this.propertyUpgradeGroup.add(board);
      return board;
    };

    const addForSalePost = (x, z, rotY = 0, propId = null) => {
      const g = new THREE.Group();
      g.position.set(x, 0.04, z);
      g.rotation.y = rotY;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 }),
      );
      pole.position.y = 0.95;
      g.add(pole);
      const tex = makeSignTexture('ĐANG RAO BÁN', 'NHẤP ĐỂ ĐẦU TƯ', '#b45309', '#fef08a');
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.72, 0.08),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
      );
      board.position.y = 1.85;
      board.castShadow = true;
      g.add(board);
      if (propId) g.traverse((o) => { o.userData.propertyId = propId; });
      this.propertyUpgradeGroup.add(g);
    };

    // 1. Quầy Bar Bãi Sau (prop_beachbar — builds a real seaside Beach Bar kiosk right on Bai Sau boardwalk!)
    const barLvl = props.prop_beachbar || 0;
    if (barLvl === 0) {
      // Neat wooden deck plot ready for Beach Bar investment
      const plot = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.08, 3.2),
        new THREE.MeshStandardMaterial({ color: '#cbbba2', roughness: 0.9 }),
      );
      plot.position.set(30.4, 0.06, 37.2);
      plot.userData.propertyId = 'prop_beachbar';
      this.propertyUpgradeGroup.add(plot);
      addForSalePost(30.4, 36.6, 0, 'prop_beachbar');
    } else {
      const g = new THREE.Group();
      g.position.set(30.4, 0.04, 37.2);
      const woodMat = new THREE.MeshStandardMaterial({ color: '#a87648', roughness: 0.72 });
      const tealMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.55 });
      const creamMat = new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.65 });
      const deckW = barLvl >= 2 ? 6.2 : 4.8;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.14, 3.6), woodMat);
      deck.position.y = 0.07;
      deck.receiveShadow = true;
      g.add(deck);
      // Kiosk bar counter
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 1.4), creamMat);
      counter.position.set(0, 0.65, -0.35);
      counter.castShadow = true;
      g.add(counter);
      const topCounter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.65), woodMat);
      topCounter.position.set(0, 1.22, -0.35);
      g.add(topCounter);
      // Posts + coastal striped canopy roof
      for (const [px, pz] of [[-1.55, -1.0], [1.55, -1.0], [-1.55, 0.55], [1.55, 0.55]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), woodMat);
        post.position.set(px, 1.32, pz);
        g.add(post);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.24, 2.4), tealMat);
      roof.position.set(0, 2.65, -0.2);
      roof.rotation.x = 0.08;
      roof.castShadow = true;
      g.add(roof);
      // Glowing warm string light bulbs along the Beach Bar awning!
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: glowInt, roughness: 0.2,
      });
      this.propertyGlowMats.push(bulbMat);
      for (let i = -3; i <= 3; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), bulbMat);
        b.position.set(i * 0.52, 2.42, 0.92);
        g.add(b);
      }
      // Bar stools
      for (const sx of [-1.0, 0, 1.0]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.72, 8), tealMat);
        stool.position.set(sx, 0.45, 0.78);
        g.add(stool);
      }
      if (barLvl >= 2) {
        // Extra seaside lounge umbrella beside bar
        const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 6), woodMat);
        uPole.position.set(2.35, 1.15, 0.45);
        g.add(uPole);
        const umb = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.4, 8), tealMat);
        umb.position.set(2.35, 2.25, 0.45);
        g.add(umb);
      }
      g.traverse((o) => { o.userData.propertyId = 'prop_beachbar'; });
      this.propertyUpgradeGroup.add(g);
      addBrandSign(30.4, 3.25, 38.05, 3.2, 0.8, 'THIRD’S BEACH BAR', `LV.${barLvl} · BÃI SAU`, '#0f766e', '#fef08a', 0, 'prop_beachbar');
    }

    // 2. Café Biển Hoàng Hoa Thám (prop_cafe at x: 42.4, z: -10.2)
    const cafeLvl = props.prop_cafe || 0;
    if (cafeLvl === 0) {
      addForSalePost(37.2, -10.2, -Math.PI / 2, 'prop_cafe');
    } else {
      // Outdoor sidewalk café terrace with amber umbrellas facing Hoang Hoa Tham
      const deckMat = new THREE.MeshStandardMaterial({ color: '#b48252', roughness: 0.75 });
      const umbMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.58 });
      const patio = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 6.2), deckMat);
      patio.position.set(37.9, 0.06, -10.2);
      patio.userData.propertyId = 'prop_cafe';
      this.propertyUpgradeGroup.add(patio);
      for (const uz of (cafeLvl >= 2 ? [-12.0, -10.2, -8.4] : [-11.3, -9.1])) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6), deckMat);
        pole.position.set(37.8, 1.05, uz);
        const umb = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.36, 8), umbMat);
        umb.position.set(37.8, 2.1, uz);
        umb.castShadow = true;
        umb.userData.propertyId = 'prop_cafe';
        this.propertyUpgradeGroup.add(pole, umb);
      }
      addBrandSign(39.2, 6.1, -10.2, 3.8, 0.9, 'THIRD’S CAFÉ', `LV.${cafeLvl} · HOÀNG HOA THÁM`, '#92400e', '#fde68a', -Math.PI / 2, 'prop_cafe');
    }

    // 3. Villa Homestay Hạ Long (prop_villa at x: -42.0, z: 11.0)
    const villaLvl = props.prop_villa || 0;
    if (villaLvl === 0) {
      addForSalePost(-37.2, 11.0, Math.PI / 2, 'prop_villa');
    } else {
      // Resort turquoise mini swimming pool in front courtyard of Villa!
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.24, 4.4),
        new THREE.MeshStandardMaterial({ color: '#f1ede6', roughness: 0.78 }),
      );
      rim.position.set(-37.4, 0.14, 11.0);
      rim.userData.propertyId = 'prop_villa';
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 0.14, 3.9),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.15, metalness: 0.15 }),
      );
      water.position.set(-37.4, 0.22, 11.0);
      water.userData.propertyId = 'prop_villa';
      this.propertyUpgradeGroup.add(rim, water);
      addBrandSign(-38.6, 5.4, 11.0, 3.6, 0.85, 'THIRD’S VILLA', `LV.${villaLvl} · HOMESTAY BIỂN`, '#166534', '#bbf7d0', Math.PI / 2, 'prop_villa');
    }

    // 4. Chi nhánh Tech Lab Hạ Long (prop_cowork at x: -42.0, z: -10.4)
    const labLvl = props.prop_cowork || 0;
    if (labLvl === 0) {
      addForSalePost(-37.2, -10.4, Math.PI / 2, 'prop_cowork');
    } else {
      addBrandSign(-38.8, 8.6, -10.4, 4.0, 0.95, 'THIRD’S LAB', `LV.${labLvl} · R&D & COWORKING`, '#5b21b6', '#ddd6fe', Math.PI / 2, 'prop_cowork');
      if (labLvl >= 2) {
        const dish = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9, 0.2, 0.45, 12),
          new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.4 }),
        );
        dish.position.set(-42.0, 8.7, -10.4);
        dish.rotation.z = -0.35;
        this.propertyUpgradeGroup.add(dish);
      }
    }

    // 5. Khách sạn Biển Lê Hồng Phong (prop_hotel at x: 0.0, z: -41.7)
    const hotelLvl = props.prop_hotel || 0;
    if (hotelLvl === 0) {
      addForSalePost(0.0, -37.0, 0, 'prop_hotel');
    } else {
      // VIP red-carpet awning entrance + glowing rooftop hotel sign
      const carpet = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.05, 4.0),
        new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.75 }),
      );
      carpet.position.set(0.0, 0.055, -37.4);
      this.propertyUpgradeGroup.add(carpet);
      addBrandSign(0.0, 11.5, -38.4, 5.2, 1.15, 'THIRD’S HOTEL', `LV.${hotelLvl} · 4 SAO VŨNG TÀU`, '#9f1239', '#fecdd3', 0, 'prop_hotel');
    }

    // 6. Tháp Tài chính Vũng Tàu (prop_tower at x: 11.0, z: -42.7)
    const towerLvl = props.prop_tower || 0;
    if (towerLvl === 0) {
      addForSalePost(11.0, -37.4, 0, 'prop_tower');
    } else {
      // Giant illuminated corporate crown sign + skyline LED accent ring on top of tallest tower!
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: glowInt, roughness: 0.2,
      });
      this.propertyGlowMats.push(ringMat);
      const crownRing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 7.6), ringMat);
      crownRing.position.set(11.0, 21.8, -42.7);
      this.propertyUpgradeGroup.add(crownRing);
      addBrandSign(11.0, 23.0, -38.9, 6.2, 1.35, 'THIRD’S CORP', `LV.${towerLvl} · VŨNG TÀU TOWER`, '#0c4a6e', '#7dd3fc', 0, 'prop_tower');
    }

    // 7. Tài trợ Hải đăng Vũng Tàu (prop_lighthouse at x: -54.2, z: 47.2)
    const lhLvl = props.prop_lighthouse || 0;
    if (this.lighthouse?.userData?.baseSign) {
      this.lighthouse.userData.baseSign.visible = lhLvl === 0;
    }
    if (lhLvl > 0) {
      addBrandSign(-53.2, 5.8, 52.3, 4.8, 1.45, 'THIRD’S · HẢI ĐĂNG', `LV.${lhLvl} · TÀI TRỢ DU LỊCH`, '#1e3a8a', '#fde047', 0, 'prop_lighthouse');
    }
    this.syncLighthouseBeam(lhLvl);

    // 8. Build all 6 Mega Developable Vung Tau Land Plots (Empty investment pads OR live 3D Landmarks!)
    this.syncLandPlots(state, glowInt);
  }

  syncLandPlots(state, glowInt = 0.4) {
    this.ferrisWheels = [];
    this.spinLandmarks = [];
    const plots = state?.landPlots || {};
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 });
    const slateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.35 });
    const glassBlue = new THREE.MeshStandardMaterial({
      color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: glowInt * 0.65, roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.85,
    });
    this.propertyGlowMats.push(glassBlue);
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15', emissive: '#f59e0b', emissiveIntensity: glowInt * 0.75, roughness: 0.3,
    });
    this.propertyGlowMats.push(goldMat);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#9a6b42', roughness: 0.78 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 });

    for (const pid of LAND_PLOT_ORDER) {
      const lp = LAND_PLOTS[pid];
      if (!lp) continue;
      const stPlot = plots[pid];
      const bpId = stPlot?.blueprint || null;
      const lvl = stPlot?.level || 0;
      const isWaterPlot = pid === 'plot_marina';
      const baseY = isWaterPlot ? -0.78 : (pid === 'plot_east_beach' ? -0.58 : 0.04);

      const g = new THREE.Group();
      g.position.set(lp.x, baseY, lp.z);

      // Foundation pad (wooden pier deck on ocean for Marina, paved plaza elsewhere!)
      const padMat = isWaterPlot ? woodMat : this.paverMat;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(lp.w, isWaterPlot ? 0.36 : 0.18, lp.d), padMat);
      pad.position.y = isWaterPlot ? 0.18 : 0.09;
      pad.receiveShadow = true;
      g.add(pad);

      if (!bpId || lvl <= 0) {
        // Undeveloped Mega Land Plot: crisp golden investment boundary + glowing corner beacons + investment billboard!
        const borderH = 0.26;
        const bMat = new THREE.MeshStandardMaterial({
          color: lp.color, emissive: lp.color, emissiveIntensity: glowInt * 0.55, roughness: 0.4,
        });
        this.propertyGlowMats.push(bMat);
        for (const [bx, bz, bw, bd] of [
          [0, -lp.d / 2 + 0.3, lp.w - 0.6, 0.35],
          [0, lp.d / 2 - 0.3, lp.w - 0.6, 0.35],
          [-lp.w / 2 + 0.3, 0, 0.35, lp.d - 0.6],
          [lp.w / 2 - 0.3, 0, 0.35, lp.d - 0.6],
        ]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, borderH, bd), bMat);
          bar.position.set(bx, 0.32, bz);
          g.add(bar);
        }
        // Investment Billboard Sign
        const tex = makeSignTexture(`LÔ ĐẤT · ${lp.badge}`, 'NHẤP ĐỂ ĐẦU TƯ & XÂY DỰNG', '#1e293b', '#fde047');
        const sMat = new THREE.MeshStandardMaterial({
          map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: Math.max(0.35, glowInt * 0.8), roughness: 0.35,
        });
        this.propertyGlowMats.push(sMat);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.5, 0.35), sMat);
        sign.position.set(0, 3.8, 0);
        g.add(sign);
        for (const px of [-3.6, 3.6]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8), slateMat);
          leg.position.set(px, 1.8, 0);
          g.add(leg);
        }
        this.landPlotAnchors.set(pid, { x: lp.x, y: baseY + 6.4, z: lp.z });
      } else {
        // DEVELOPED 3D LANDMARK! Scale height impressively by level (Lv.1 -> Lv.5)
        const bp = lp.blueprints[bpId];
        const scY = 0.88 + lvl * 0.14;
        const accentMat = new THREE.MeshStandardMaterial({
          color: lp.color, emissive: lp.color, emissiveIntensity: Math.max(0.45, glowInt), roughness: 0.25,
        });
        this.propertyGlowMats.push(accentMat);
        let topH = 12;

        if (bpId === 'ferris_park') {
          // Animated Glowing Ferris Wheel + Seaside Park!
          const wheelR = 6.2 + lvl * 0.55;
          const hubY = wheelR + 2.4;
          for (const sx of [-1.2, 1.2]) {
            const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, hubY + 1.2, 8), whiteMat);
            legA.position.set(sx, hubY * 0.5, -2.4);
            legA.rotation.x = 0.24;
            const legB = legA.clone();
            legB.position.z = 2.4;
            legB.rotation.x = -0.24;
            g.add(legA, legB);
          }
          const wheel = new THREE.Group();
          wheel.position.set(0, hubY, 0);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.28, 10, 32), accentMat);
          wheel.add(rim);
          const rim2 = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.7, 0.14, 8, 24), goldMat);
          wheel.add(rim2);
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, wheelR * 2, 0.14), whiteMat);
            spoke.rotation.z = a;
            wheel.add(spoke);
            const pod = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 1.3), i % 2 === 0 ? goldMat : glassBlue);
            pod.position.set(Math.cos(a) * wheelR, Math.sin(a) * wheelR, 0);
            wheel.add(pod);
          }
          g.add(wheel);
          this.ferrisWheels.push(wheel);
          topH = hubY + wheelR + 1.5;
        } else if (bpId === 'beach_resort') {
          // 5-Star Coastal Resort + Shimmering Infinity Pool!
          const main = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2 * scY, 6.2), whiteMat);
          main.position.set(0, 2.6 * scY, -3.2);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(13.2, 3.8 * scY, 6.4), glassBlue);
          glass.position.set(0, 2.7 * scY, -3.2);
          const pool = new THREE.Mesh(new THREE.BoxGeometry(15, 0.32, 5.2), glassBlue);
          pool.position.set(0, 0.38, 3.5);
          const roofGlow = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.45, 6.8), goldMat);
          roofGlow.position.set(0, 5.2 * scY + 0.25, -3.2);
          g.add(main, glass, pool, roofGlow);
          topH = 5.2 * scY + 3;
        } else if (bpId === 'sea_concert') {
          // Grand Seaside Concert Stage + Glowing Laser Columns!
          const stage = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 8), slateMat);
          stage.position.set(0, 0.9, -2);
          const arch = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.45, 10, 24, Math.PI), accentMat);
          arch.position.set(0, 1.5, -2);
          const screen = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 0.4), accentMat);
          screen.position.set(0, 4.4, -5.2);
          g.add(stage, arch, screen);
          for (const bx of [-5.8, 0, 5.8]) {
            const beam = new THREE.Mesh(
              new THREE.ConeGeometry(1.4, 15 * scY, 10, 1, true),
              new THREE.MeshBasicMaterial({ color: bx === 0 ? '#38bdf8' : '#ec4899', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
            );
            beam.position.set(bx, 1.6 + 7.5 * scY, -2);
            beam.rotation.z = bx * 0.04;
            g.add(beam);
          }
          topH = 12 * scY;
        } else if (bpId === 'yacht_marina') {
          // Luxury Wooden Yacht Marina Pier + Docked White Yachts!
          const club = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.8 * scY, 5.4), whiteMat);
          club.position.set(0, 2.0 * scY, -3.2);
          const crown = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.42, 6.0), goldMat);
          crown.position.set(0, 3.9 * scY, -3.2);
          g.add(club, crown);
          for (const px of [-7.2, 0, 7.2]) {
            const finger = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 9.5), woodMat);
            finger.position.set(px, 0.28, 3.5);
            g.add(finger);
          }
          for (const yx of [-3.6, 3.6]) {
            const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 6.8), whiteMat);
            hull.position.set(yx, 0.52, 4.2);
            const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 3.6), glassBlue);
            cabin.position.set(yx, 1.45, 3.8);
            g.add(hull, cabin);
          }
          topH = 4.5 * scY + 3.5;
        } else if (bpId === 'ocean_aquarium') {
          // Glowing Turquoise Geodesic Ocean Aquarium Dome!
          const dome = new THREE.Mesh(new THREE.SphereGeometry(7.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassBlue);
          dome.scale.set(1.25, scY, 0.92);
          dome.position.y = 0.36;
          const halo = new THREE.Mesh(new THREE.TorusGeometry(7.8, 0.34, 10, 28), accentMat);
          halo.rotation.x = Math.PI / 2;
          halo.position.y = 0.55;
          g.add(dome, halo);
          topH = 7.2 * scY + 2.5;
        } else if (bpId === 'night_market') {
          // Festive Glowing Red-Lantern Seaside Food Street!
          const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: Math.max(0.45, glowInt) });
          this.propertyGlowMats.push(redMat);
          for (let i = 0; i < 6; i++) {
            const sx = -7.5 + (i % 3) * 7.5;
            const sz = i < 3 ? -3.0 : 3.0;
            const stall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 3.2), whiteMat);
            stall.position.set(sx, 1.5, sz);
            const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.4, 4), redMat);
            roof.rotation.y = Math.PI / 4;
            roof.position.set(sx, 3.5, sz);
            g.add(stall, roof);
          }
          const gate = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.85, 0.7), goldMat);
          gate.position.set(0, 5.2, -6.2);
          g.add(gate);
          topH = 7.8;
        } else if (bpId === 'grand_mall' || bpId === 'esports_arena') {
          const isArena = bpId === 'esports_arena';
          if (isArena) {
            const bowl = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 10.2, 5.8 * scY, 20), slateMat);
            bowl.position.y = 2.9 * scY;
            const roofDome = new THREE.Mesh(new THREE.SphereGeometry(9.0, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
            roofDome.scale.set(1, 0.48, 1);
            roofDome.position.y = 5.6 * scY;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.42, 10, 28), accentMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 5.6 * scY;
            g.add(bowl, roofDome, ring);
            topH = 9.5 * scY;
          } else {
            // Luxury Multi-Tier Glass Atrium Grand Mall with stepped terraces, arched skylight dome & palm plaza!
            const podium = new THREE.Mesh(new THREE.BoxGeometry(20.5, 3.2 * scY, 16.5), whiteMat);
            podium.position.y = 1.6 * scY;
            podium.castShadow = true;
            const podiumGlass = new THREE.Mesh(new THREE.BoxGeometry(18.6, 2.3 * scY, 16.9), glassBlue);
            podiumGlass.position.y = 1.6 * scY;
            const upperWing = new THREE.Mesh(new THREE.BoxGeometry(15.5, 3.4 * scY, 12.2), whiteMat);
            upperWing.position.set(0, 4.7 * scY, -1.2);
            upperWing.castShadow = true;
            const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.6 * scY, 12.6), glassBlue);
            upperGlass.position.set(0, 4.7 * scY, -1.2);
            const atriumDome = new THREE.Mesh(
              new THREE.CylinderGeometry(3.8, 3.8, 12.4, 14, 1, false, 0, Math.PI),
              glassBlue,
            );
            atriumDome.rotation.z = Math.PI / 2;
            atriumDome.rotation.y = Math.PI / 2;
            atriumDome.position.set(0, 6.4 * scY, -1.2);
            const goldBand1 = new THREE.Mesh(new THREE.BoxGeometry(21.0, 0.36, 17.0), goldMat);
            goldBand1.position.y = 3.2 * scY;
            const goldBand2 = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.36, 12.8), accentMat);
            goldBand2.position.set(0, 6.4 * scY, -1.2);
            const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.3, 3.2), slateMat);
            canopy.position.set(0, 2.4, 9.2);
            g.add(podium, podiumGlass, upperWing, upperGlass, atriumDome, goldBand1, goldBand2, canopy);
            for (const px of [-8.2, 8.2]) {
              const palm = createPalmTree(0.9, px * 0.02);
              palm.position.set(px, 0.15, 8.6);
              g.add(palm);
            }
            topH = 9.2 * scY + 2.8;
          }
        } else if (bpId === 'ai_datacenter') {
          for (const bx of [-5.5, 5.5]) {
            const hall = new THREE.Mesh(new THREE.BoxGeometry(9.2, 5.5 * scY, 16), slateMat);
            hall.position.set(bx, 2.75 * scY, 0);
            const strip = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.45, 16.2), glassBlue);
            strip.position.set(bx, 4.4 * scY, 0);
            g.add(hall, strip);
          }
          const core = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 9.5 * scY, 12), glassBlue);
          core.position.y = 4.75 * scY;
          g.add(core);
          topH = 9.8 * scY + 2;
        } else if (bpId === 'observatory') {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 7.6, 5.8 * scY, 16), whiteMat);
          base.position.y = 2.9 * scY;
          const dome = new THREE.Mesh(new THREE.SphereGeometry(6.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
          dome.position.y = 5.8 * scY;
          const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.9, 18, 10, 1, true),
            new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
          );
          beam.position.set(2.8, 5.8 * scY + 9, 0);
          beam.rotation.z = -0.32;
          g.add(base, dome, beam);
          topH = 12 * scY + 2;
        } else if (bpId === 'golf_club') {
          const turf = new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 20), greenMat);
          turf.position.y = 0.32;
          const bunker = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.24, 12), new THREE.MeshStandardMaterial({ color: '#f0d7a0', roughness: 0.9 }));
          bunker.position.set(4.5, 0.42, 4.5);
          const club = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.8 * scY, 6.2), whiteMat);
          club.position.set(-4.2, 2.0 * scY, -5.2);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 6), whiteMat);
          pole.position.set(4.2, 2.5, -2.5);
          const flag = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.08), new THREE.MeshStandardMaterial({ color: '#ef4444' }));
          flag.position.set(5.0, 4.3, -2.5);
          g.add(turf, bunker, club, pole, flag);
          topH = 7.5;
        } else if (bpId === 'botanical_park' || bpId === 'wellness_spa') {
          const dome = new THREE.Mesh(new THREE.SphereGeometry(7.0, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glassBlue);
          dome.scale.set(1.2, scY, 1.0);
          dome.position.y = 0.35;
          g.add(dome);
          for (const [tx, tz] of [[-7.5, -6.5], [7.5, -6.5], [-7.5, 6.5], [7.5, 6.5]]) {
            const tr = createTropicalTree(1.25, Math.abs(tx));
            tr.position.set(tx, 0.2, tz);
            g.add(tr);
          }
          topH = 7.5 * scY + 2;
        } else if (bpId === 'solar_farm') {
          const panelMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', emissive: '#2563eb', emissiveIntensity: glowInt * 0.55, roughness: 0.22, metalness: 0.65 });
          this.propertyGlowMats.push(panelMat);
          for (let row = -2; row <= 2; row++) {
            for (let col = -2; col <= 2; col++) {
              const p = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.4), panelMat);
              p.position.set(col * 4.2, 1.35, row * 3.8);
              p.rotation.x = 0.32;
              g.add(p);
            }
          }
          const sub = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.6 * scY, 4.5), whiteMat);
          sub.position.set(0, 1.8 * scY, -7.8);
          g.add(sub);
          topH = 6.5;
        } else {
          // Twin Skyline Condos / Tech Academy / VC Incubator / Film Studio iconic towers!
          const tH = (bpId === 'skyline_condo' || bpId === 'vc_incubator' ? 12.5 : 8.2) * scY;
          for (const tx of [-5.2, 5.2]) {
            const tw = new THREE.Mesh(new THREE.BoxGeometry(7.2, tH, 7.6), whiteMat);
            tw.position.set(tx, tH / 2, 0);
            const gl = new THREE.Mesh(new THREE.BoxGeometry(6.6, tH - 1.2, 7.9), glassBlue);
            gl.position.set(tx, tH / 2, 0);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 8.0), goldMat);
            cap.position.set(tx, tH + 0.25, 0);
            g.add(tw, gl, cap);
          }
          // Sky-bridge connecting twin towers!
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 3.8), accentMat);
          bridge.position.set(0, tH * 0.64, 0);
          g.add(bridge);
          if (bpId === 'vc_incubator' || bpId === 'film_studio') {
            const spire = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), goldMat);
            spire.position.set(0, tH + 2.5, 0);
            g.add(spire);
            this.spinLandmarks.push(spire);
          }
          topH = tH + 4.5;
        }

        // Illuminated Landmark Brand Sign
        const bTex = makeSignTexture(`THIRD’S · ${bp.short.toUpperCase()}`, `LV.${lvl} · ${lp.badge}`, '#0f172a', '#fde047');
        const bSignMat = new THREE.MeshStandardMaterial({
          map: bTex, emissive: '#ffffff', emissiveMap: bTex, emissiveIntensity: Math.max(0.4, glowInt), roughness: 0.3,
        });
        this.propertyGlowMats.push(bSignMat);
        const bSign = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.0, 0.3), bSignMat);
        bSign.position.set(0, topH * 0.45 + 2.5, lp.d / 2 - 0.6);
        g.add(bSign);

        this.landPlotAnchors.set(pid, { x: lp.x, y: baseY + topH, z: lp.z });
      }

      g.traverse((o) => { o.userData.landPlotId = pid; });
      this.propertyUpgradeGroup.add(g);
    }
  }

  syncLighthouseBeam(lhLvl = 0) {
    if (!this.lighthouse?.userData) return;
    const isNight = this.lightingMode === 'night';
    const isSunset = this.lightingMode === 'sunset';
    const boost = lhLvl > 0 ? 0.08 + lhLvl * 0.03 : 0;
    this.lighthouse.userData.beamMat.opacity = (isNight ? 0.30 : isSunset ? 0.16 : 0.05) + boost;
    this.lighthouse.userData.lanternMat.emissiveIntensity = (isNight ? 3.2 : isSunset ? 1.8 : 0.9) + lhLvl * 0.5;
  }

  buildTrafficVehicles() {
    const carKeys = [
      'car/taxi', 'car/sedan', 'car/suv', 'car/sedan-sports', 'car/van',
      'car/hatchback-sports', 'car/suv-luxury', 'car/delivery',
    ];

    const lanes = [
      // Thuy Van Boulevard (South, Z = 30.7): right-hand traffic
      { axis: 'x', fixed: 32.2, dir: 1, min: -92, max: 92, count: 3, speed: 6.4 },
      { axis: 'x', fixed: 29.2, dir: -1, min: -92, max: 92, count: 3, speed: 6.0 },
      // Le Hong Phong (North, Z = -30.7)
      { axis: 'x', fixed: -29.2, dir: 1, min: -86, max: 86, count: 2, speed: 6.0 },
      { axis: 'x', fixed: -32.2, dir: -1, min: -86, max: 86, count: 2, speed: 5.6 },
      // Hoang Hoa Tham (East, X = 30.7)
      { axis: 'z', fixed: 32.2, dir: -1, min: -74, max: 27, count: 2, speed: 5.5 },
      { axis: 'z', fixed: 29.2, dir: 1, min: -74, max: 27, count: 2, speed: 5.3 },
      // Ha Long (West, X = -30.7)
      { axis: 'z', fixed: -29.2, dir: -1, min: -74, max: 27, count: 1, speed: 5.4 },
      { axis: 'z', fixed: -32.2, dir: 1, min: -74, max: 27, count: 1, speed: 5.0 },
    ];

    let idx = 0;
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.25,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.55,
    });
    this.headlights.push(headMat);

    for (const lane of lanes) {
      const span = lane.max - lane.min;
      for (let i = 0; i < lane.count; i++) {
        const key = carKeys[idx++ % carKeys.length];
        const car = cloneCityAsset(key, 1.0);
        if (!car) continue;
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), headMat);
        hlL.position.set(-0.46, 0.52, 1.32);
        const hlR = hlL.clone();
        hlR.position.x = 0.46;
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), tailMat);
        tlL.position.set(-0.46, 0.52, -1.32);
        const tlR = tlL.clone();
        tlR.position.x = 0.46;
        car.add(hlL, hlR, tlL, tlR);

        const pos = lane.min + ((i + 0.3) / lane.count) * span;
        if (lane.axis === 'x') {
          car.position.set(pos, -0.055, lane.fixed);
          car.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          car.position.set(lane.fixed, -0.055, pos);
          car.rotation.y = lane.dir > 0 ? 0 : Math.PI;
        }
        this.root.add(car);
        this.vehicles.push({
          mesh: car,
          lane,
          pos,
          speed: lane.speed,
          phase: idx * 1.1,
        });
      }
    }
  }

  buildStreetPedestrians() {
    // Beachfront promenade strollers, sidewalk pedestrians & lower beachgoers at accurate elevations!
    const paths = [
      { z: 35.2, y: 0.04, minX: -38, maxX: 40, dir: 1, spd: 1.55 },
      { z: 35.9, y: 0.04, minX: -34, maxX: 38, dir: -1, spd: 1.4 },
      { z: 27.0, y: 0.03, minX: -24, maxX: 24, dir: 1, spd: 1.55 },
      { z: 26.7, y: 0.03, minX: -24, maxX: 24, dir: -1, spd: 1.42 },
      { z: 44.4, y: -0.59, minX: -30, maxX: 34, dir: 1, spd: 1.25 },
      { z: 49.4, y: -0.59, minX: -26, maxX: 32, dir: -1, spd: 1.3 },
    ];
    paths.forEach((p, i) => {
      const chibi = createChibiCharacter({
        id: `vt_ped_${i}`,
        name: `Du khách ${i + 1}`,
        role: 'visitor',
        isVisitor: true,
      });
      chibi.setAction('walking', 'normal');
      const x = p.minX + ((i + 0.4) / paths.length) * (p.maxX - p.minX);
      chibi.group.position.set(x, p.y, p.z);
      chibi.group.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(chibi.group);
      this.pedestrians.push({ chibi, ...p, x });
    });
  }

  buildOffshoreBoats() {
    // Distinct non-overlapping offshore sea lanes so boats never clip through each other!
    const defs = [
      { key: 'watercraft/boat-speed-a', z: 62, dir: -1, spd: 3.1, x: 28 },
      { key: 'watercraft/boat-sail-a', z: 72, dir: 1, spd: 1.75, x: -36 },
      { key: 'watercraft/boat-fishing-small', z: 82, dir: 1, spd: 1.25, x: 10 },
    ];
    defs.forEach((d, i) => {
      const b = cloneCityAsset(d.key, 1.0);
      if (!b) return;
      b.position.set(d.x, -0.82, d.z);
      b.rotation.y = d.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(b);
      this.boats.push({ mesh: b, ...d, phase: i * 2.1 });
    });
  }

  setLightingMode(mode) {
    this.lightingMode = mode || 'day';
    const isNight = this.lightingMode === 'night';
    const isSunset = this.lightingMode === 'sunset';
    if (this.oceanMat) {
      this.oceanMat.color.set(isNight ? '#0e3a59' : isSunset ? '#1f7a96' : '#1b9bb3');
    }
    for (const bm of this.streetLightBulbs) {
      bm.emissiveIntensity = isNight ? 2.4 : isSunset ? 1.1 : 0.2;
    }
    for (const pm of this.propertyGlowMats) {
      pm.emissiveIntensity = isNight ? 2.0 : isSunset ? 1.0 : 0.2;
    }
    for (const pool of this.streetLampPools) {
      pool.visible = isNight || isSunset;
      pool.material.opacity = isNight ? 0.36 : isSunset ? 0.14 : 0;
    }
    for (const h of this.nightHalos) {
      h.visible = isNight || isSunset;
      h.material.opacity = isNight ? 0.58 : isSunset ? 0.24 : 0;
    }
    for (const wm of this.nightWindowMeshes) {
      wm.visible = isNight || isSunset;
    }
    if (this.nightWindowMat) {
      this.nightWindowMat.opacity = isNight ? 0.88 : isSunset ? 0.38 : 0;
    }
    for (const hm of this.headlights) {
      hm.emissiveIntensity = isNight ? 2.8 : isSunset ? 1.3 : 0.2;
    }
    this.syncLighthouseBeam();
  }

  update(dt, timeSec, speedMult = 1) {
    const step = dt * (speedMult === 0 ? 0.15 : Math.min(2.2, speedMult));

    // 1. Live 2-way Vung Tau road traffic with safe following distance & intersection yield (zero car ghosting!)
    const INTERSECTIONS = [[-30.7, -30.7], [30.7, -30.7], [-30.7, 30.7], [30.7, 30.7]];
    const vCoords = this.vehicles.map((v) => ({
      v,
      wx: v.lane.axis === 'x' ? v.pos : v.lane.fixed,
      wz: v.lane.axis === 'x' ? v.lane.fixed : v.pos,
    }));

    for (let i = 0; i < vCoords.length; i++) {
      const { v, wx, wz } = vCoords[i];
      let blocked = false;
      for (let j = 0; j < vCoords.length; j++) {
        if (i === j) continue;
        const u = vCoords[j].v;
        if (u.lane === v.lane) {
          const gap = (u.pos - v.pos) * v.lane.dir;
          if (gap > 0 && gap < 5.4) { blocked = true; break; }
        }
      }
      if (!blocked && v.lane.axis === 'z') {
        for (const [ix, iz] of INTERSECTIONS) {
          if (Math.abs(wx - ix) > 3.2) continue;
          const distAhead = (iz - wz) * v.lane.dir;
          if (distAhead > 3.5 && distAhead < 6.8) {
            for (const other of vCoords) {
              if (other.v.lane.axis === 'x' && Math.hypot(other.wx - ix, other.wz - iz) < 5.5) {
                blocked = true;
                break;
              }
            }
          }
          if (blocked) break;
        }
      }

      if (!blocked) {
        v.pos += v.lane.dir * v.speed * step;
        if (v.lane.dir > 0 && v.pos > v.lane.max) v.pos = v.lane.min;
        if (v.lane.dir < 0 && v.pos < v.lane.min) v.pos = v.lane.max;
      }
      const bounce = blocked ? 0 : Math.sin(timeSec * 14 + v.phase) * 0.014;
      if (v.lane.axis === 'x') {
        v.mesh.position.set(v.pos, -0.055 + bounce, v.lane.fixed);
      } else {
        v.mesh.position.set(v.lane.fixed, -0.055 + bounce, v.pos);
      }
    }

    // Animate glistening PBR ocean wave bump ripples
    if (this.oceanMat) animateWaterMaterial(this.oceanMat, dt, 0.024, 0.014);

    // 2. Promenade & beach pedestrians
    for (const p of this.pedestrians) {
      p.x += p.dir * p.spd * step;
      if (p.dir > 0 && p.x > p.maxX) { p.dir = -1; p.chibi.group.rotation.y = -Math.PI / 2; }
      if (p.dir < 0 && p.x < p.minX) { p.dir = 1; p.chibi.group.rotation.y = Math.PI / 2; }
      p.chibi.group.position.x = p.x;
      p.chibi.update(dt, speedMult === 0 ? 0.25 : speedMult);
    }

    // 3. Offshore boats rocking gently on lower Bai Sau sea
    for (const b of this.boats) {
      b.x += b.dir * b.spd * step;
      if (b.dir > 0 && b.x > 96) b.x = -96;
      if (b.dir < 0 && b.x < -96) b.x = 96;
      b.mesh.position.x = b.x;
      b.mesh.position.y = -0.82 + Math.sin(timeSec * 1.9 + b.phase) * 0.08;
      b.mesh.rotation.z = Math.sin(timeSec * 1.5 + b.phase) * 0.04;
    }

    // 4. Gently lapping ocean foam waves
    for (const w of this.waves) {
      const s = Math.sin(timeSec * 1.45 + w.phase);
      w.mesh.position.z = w.baseZ + s * 0.7;
      w.mesh.material.opacity = 0.42 + (s * 0.5 + 0.5) * 0.4;
    }

    // 5. Swaying coastal coconut palms
    for (const palm of this.palms) {
      if (palm.group.userData.crown) {
        palm.group.userData.crown.rotation.z = Math.sin(timeSec * 1.3 + palm.phase) * 0.045;
      }
    }

    // 6. Vung Tau Lighthouse sweeping beacon & Animated Ferris Wheels / Spin Landmarks!
    if (this.lighthouse?.userData.beamPivot) {
      this.lighthouse.userData.beamPivot.rotation.y = timeSec * 0.55;
    }
    for (const fw of this.ferrisWheels) {
      fw.rotation.z = timeSec * 0.28;
    }
    for (const sp of this.spinLandmarks) {
      sp.rotation.y = timeSec * 0.95;
    }
  }
}

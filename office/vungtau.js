// Third's Office — Vung Tau Coastal City 3D Environment, Live 2-Way Traffic, Beach & Lighthouse.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../zoo/vendor/GLTFLoader.js';
import { createChibiCharacter } from './chibi.js';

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

function normalizeAsset(scene, targetScale = 1) {
  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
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
        const sc = pack === 'car' ? 1.02 : pack === 'watercraft' ? 1.5 : pack === 'city-roads' ? 1.9 : 2.35;
        cityBank.set(`${pack}/${name}`, normalizeAsset(gltf.scene, sc));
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

function cloneCity(key, scale = 1) {
  const src = cityBank.get(key);
  if (!src) return null;
  const c = src.clone(true);
  if (scale !== 1) c.scale.setScalar(scale);
  return c;
}

function makeStreetSignTex(title, subtitle, bg = '#0f5132') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, c.width / 2, 68);
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 26px sans-serif';
  ctx.fillText(subtitle, c.width / 2, 126);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTex(horizontal = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#47505c';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 180; i++) {
    ctx.fillRect((i * 73) % 256, (i * 41) % 256, 3, 3);
  }
  if (!horizontal) {
    // Center dashed yellow divider + white curb edges (road runs along Z)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(10, 0, 6, 256);
    ctx.fillRect(240, 0, 6, 256);
    ctx.fillStyle = '#fbbf24';
    for (let y = 12; y < 256; y += 52) ctx.fillRect(124, y, 8, 28);
  } else {
    // Road runs along X
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 10, 256, 6);
    ctx.fillRect(0, 240, 256, 6);
    ctx.fillStyle = '#fbbf24';
    for (let x = 12; x < 256; x += 52) ctx.fillRect(x, 124, 28, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createPalmTree(scale = 1, lean = 0.16) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#9c734c', roughness: 0.88 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3b8c4c', roughness: 0.72, side: THREE.DoubleSide });

  let y = 0;
  let offset = 0;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const rBot = 0.22 - i * 0.022;
    const rTop = 0.19 - i * 0.022;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 0.78, 8), trunkMat);
    offset += lean * (i * 0.12);
    seg.position.set(offset, y + 0.36, 0);
    seg.rotation.z = -lean * (0.4 + i * 0.12);
    seg.castShadow = true;
    g.add(seg);
    y += 0.72;
  }
  // Coconuts cluster
  const cocoMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.75 });
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), cocoMat);
    coco.position.set(offset + Math.cos(a) * 0.16, y - 0.08, Math.sin(a) * 0.16);
    g.add(coco);
  }
  // Crown of curving palm fronds
  const crown = new THREE.Group();
  crown.position.set(offset, y + 0.04, 0);
  for (let i = 0; i < 7; i++) {
    const angle = (i * Math.PI * 2) / 7;
    const frondGroup = new THREE.Group();
    frondGroup.rotation.y = angle;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.25, 5), leafMat);
    frond.scale.set(1.0, 1.0, 0.18);
    frond.position.set(0.95, 0.12, 0);
    frond.rotation.z = -Math.PI * 0.62;
    frond.castShadow = true;
    frondGroup.add(frond);
    crown.add(frondGroup);
  }
  g.add(crown);
  g.scale.setScalar(scale);
  g.userData.crown = crown;
  return g;
}

function createVungTauLighthouse() {
  // Iconic Vung Tau Lighthouse perched on Nui Nho (Small Mountain) hill!
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.9 });
  const hillMat = new THREE.MeshStandardMaterial({ color: '#5d9354', roughness: 0.85 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.48 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });

  // Coastal rocky hill mound
  const baseHill = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 7.6, 3.6, 10), hillMat);
  baseHill.position.y = 1.6;
  baseHill.receiveShadow = true;
  baseHill.castShadow = true;
  g.add(baseHill);

  const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 0), rockMat);
  rock1.position.set(4.1, 0.8, 2.8);
  rock1.scale.set(1.2, 0.7, 1.0);
  g.add(rock1);
  const rock2 = rock1.clone();
  rock2.position.set(-4.3, 0.7, 3.0);
  g.add(rock2);

  // Small keeper house beside tower
  const house = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.5, 2.1), whiteMat);
  house.position.set(-1.9, 4.1, -0.5);
  house.castShadow = true;
  g.add(house);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 2.4), redMat);
  roof.position.set(-1.9, 4.95, -0.5);
  g.add(roof);

  // White cylindrical lighthouse tower
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.38, 6.2, 18), whiteMat);
  tower.position.set(0.6, 6.4, 0);
  tower.castShadow = true;
  g.add(tower);

  // Red accent band & observation deck balcony
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.55, 18), redMat);
  band.position.set(0.6, 8.7, 0);
  g.add(band);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.35, 0.35, 18), ironMat);
  deck.position.set(0.6, 9.55, 0);
  g.add(deck);

  // Lantern glass chamber + glowing beacon core
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#fef08a', emissive: '#fbbf24', emissiveIntensity: 1.5, roughness: 0.2,
  });
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1.25, 14), lanternMat);
  lantern.position.set(0.6, 10.3, 0);
  g.add(lantern);

  // Dome roof + finial
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.96, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
  dome.position.set(0.6, 10.9, 0);
  g.add(dome);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.85, 8), ironMat);
  spire.position.set(0.6, 12.0, 0);
  g.add(spire);

  // Rotating volumetric light beam!
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0.6, 10.35, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fef08a', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide,
  });
  const cone1 = new THREE.Mesh(new THREE.ConeGeometry(3.4, 24, 16, 1, true), beamMat);
  cone1.rotation.z = Math.PI / 2;
  cone1.position.x = 12;
  const cone2 = cone1.clone();
  cone2.rotation.z = -Math.PI / 2;
  cone2.position.x = -12;
  beamPivot.add(cone1, cone2);
  g.add(beamPivot);

  // Plaque "HẢI ĐĂNG VŨNG TÀU"
  const signMat = new THREE.MeshStandardMaterial({
    map: makeStreetSignTex('HẢI ĐĂNG VŨNG TÀU', 'NÚI NHỎ · 170M', '#1e3a8a'),
    roughness: 0.45,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.15, 0.14), signMat);
  sign.position.set(0.8, 3.6, 3.6);
  g.add(sign);

  g.userData.beamPivot = beamPivot;
  g.userData.beamMat = beamMat;
  g.userData.lanternMat = lanternMat;
  return g;
}

function createStreetSignPost(title, subtitle, bg = '#0f5132') {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.7, 10), poleMat);
  pole.position.y = 1.35;
  pole.castShadow = true;
  g.add(pole);
  const boardMat = new THREE.MeshStandardMaterial({ map: makeStreetSignTex(title, subtitle, bg), roughness: 0.4 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.1), boardMat);
  board.position.y = 2.65;
  board.castShadow = true;
  g.add(board);
  return g;
}

/**
 * Builds the entire Vung Tau coastal city surrounding the central HQ plot ([-14.4, 14.4]).
 * - South (+Z): Thuy Van Coastal Avenue -> Golden Back Beach (Bai Sau) -> Animated Turquoise Sea + Boats
 * - South-West (-X, +Z): Iconic Vung Tau Lighthouse on Nui Nho Hill with rotating light beam
 * - East (+X) & North (-Z) & West (-X): Vibrant Vung Tau street blocks, hotels, shops, trees & 2-way traffic!
 */
export class VungTauCity {
  constructor(parentScene) {
    this.root = new THREE.Group();
    this.root.position.y = -0.22; // Sits neatly flush beneath HQ floor slab!
    parentScene.add(this.root);

    this.vehicles = [];
    this.boats = [];
    this.palms = [];
    this.pedestrians = [];
    this.streetLightBulbs = [];
    this.headlights = [];
    this.waves = [];
    this.lighthouse = null;
  }

  build() {
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    this.vehicles = [];
    this.boats = [];
    this.palms = [];
    this.pedestrians = [];
    this.streetLightBulbs = [];
    this.headlights = [];
    this.waves = [];

    this.buildTerrainAndBeach();
    this.buildRoadNetwork();
    this.buildCityDistricts();
    this.buildCoastalPropsAndLandmark();
    this.buildTrafficVehicles();
    this.buildStreetPedestrians();
    this.buildOffshoreBoats();
  }

  buildTerrainAndBeach() {
    // 1. Main warm urban ground base (covers north, east, west and HQ plaza)
    const urbanGround = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 118),
      new THREE.MeshStandardMaterial({ color: '#ddd5c7', roughness: 0.94 }),
    );
    urbanGround.rotation.x = -Math.PI / 2;
    urbanGround.position.set(0, -0.04, -33);
    urbanGround.receiveShadow = true;
    this.root.add(urbanGround);

    // 2. Central HQ plaza concrete apron (slightly elevated stone curb around the 18x18 buildable grid)
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(31.2, 0.14, 31.2),
      new THREE.MeshStandardMaterial({ color: '#e9e2d6', roughness: 0.88 }),
    );
    plaza.position.set(0, 0.01, 0);
    plaza.receiveShadow = true;
    this.root.add(plaza);

    // 3. Bai Sau Golden Beach Strip along +Z (South coastal front: Z = 25 .. 37)
    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(170, 0.16, 13.5),
      new THREE.MeshStandardMaterial({ color: '#f2d9a4', roughness: 0.92 }),
    );
    sand.position.set(0, -0.05, 31.2);
    sand.receiveShadow = true;
    this.root.add(sand);

    // Wet sand shoreline transition
    const wetSand = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 2.8),
      new THREE.MeshStandardMaterial({ color: '#d8b77e', roughness: 0.65 }),
    );
    wetSand.rotation.x = -Math.PI / 2;
    wetSand.position.set(0, 0.035, 37.3);
    this.root.add(wetSand);

    // 4. Vung Tau Turquoise Ocean (Z = 37.5 .. 115)
    const oceanMat = new THREE.MeshStandardMaterial({
      color: '#1fa2b8', roughness: 0.28, metalness: 0.12,
    });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(180, 78), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.06, 76);
    ocean.receiveShadow = true;
    this.root.add(ocean);
    this.oceanMat = oceanMat;

    // Animated white foam wave lines lapping onto Bai Sau sand!
    const foamMat = new THREE.MeshBasicMaterial({ color: '#f0f9ff', transparent: true, opacity: 0.72 });
    for (let i = 0; i < 3; i++) {
      const wave = new THREE.Mesh(new THREE.PlaneGeometry(165, 0.75 - i * 0.15), foamMat.clone());
      wave.rotation.x = -Math.PI / 2;
      wave.position.set(0, 0.04 + i * 0.004, 38.2 + i * 2.2);
      this.root.add(wave);
      this.waves.push({ mesh: wave, baseZ: 38.2 + i * 2.2, phase: i * 1.9 });
    }
  }

  buildRoadNetwork() {
    // 4-sided Boulevard Ring surrounding the HQ plot at +/-19.5 (Road width = 6.2)
    // South: Duong Thuy Van (Z = +19.5)
    // North: Duong Le Hong Phong (Z = -19.5)
    // East:  Duong Hoang Hoa Tham (X = +19.5)
    // West:  Duong Ha Long (X = -19.5)
    const roadTexH = makeRoadTex(true);
    roadTexH.repeat.set(22, 1);
    const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.85 });

    const roadTexV = makeRoadTex(false);
    roadTexV.repeat.set(1, 14);
    const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.85 });

    const asphaltMat = new THREE.MeshStandardMaterial({ color: '#47505c', roughness: 0.86 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#d6cfc4', roughness: 0.9 });

    // Sidewalk bands flanking roads
    const addBox = (w, h, d, mat, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };

    // East-West boulevards (Thuy Van at Z=19.5, Le Hong Phong at Z=-19.5)
    for (const rz of [19.5, -19.5]) {
      addBox(148, 0.12, 9.2, sidewalkMat, 0, -0.02, rz);
      const r = new THREE.Mesh(new THREE.PlaneGeometry(148, 6.2), roadMatH);
      r.rotation.x = -Math.PI / 2;
      r.position.set(0, 0.05, rz);
      r.receiveShadow = true;
      this.root.add(r);
    }

    // North-South avenues (Hoang Hoa Tham at X=19.5, Ha Long at X=-19.5) ending cleanly at Thuy Van beach boulevard!
    for (const rx of [19.5, -19.5]) {
      addBox(9.2, 0.12, 82, sidewalkMat, rx, -0.02, -18);
      const r = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 79), roadMatV);
      r.rotation.x = -Math.PI / 2;
      r.position.set(rx, 0.055, -17.5);
      r.receiveShadow = true;
      this.root.add(r);
    }

    // Clean intersection squares + crisp white zebra crosswalk stripes!
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (const rx of [-19.5, 19.5]) {
      for (const rz of [-19.5, 19.5]) {
        const sq = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), asphaltMat);
        sq.rotation.x = -Math.PI / 2;
        sq.position.set(rx, 0.062, rz);
        sq.receiveShadow = true;
        this.root.add(sq);
      }
    }

    // Zebra crosswalk right in front of HQ main entrance on Thuy Van boulevard!
    for (let i = -2; i <= 2; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 4.6), stripeMat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(1.2 + i * 1.05, 0.068, 19.5);
      this.root.add(s);
    }

    // Street lamps along Thuy Van & Hoang Hoa Tham with warm glow bulb attached directly to lamp fixture
    const lampSpots = [
      [-12, 15.8, 0], [0, 15.8, 0], [12, 15.8, 0],
      [-12, 23.4, Math.PI], [0, 23.4, Math.PI], [12, 23.4, Math.PI],
      [15.8, -10, Math.PI / 2], [15.8, 4, Math.PI / 2],
      [-15.8, -10, -Math.PI / 2], [-15.8, 4, -Math.PI / 2],
      [-10, -15.8, Math.PI], [10, -15.8, Math.PI],
    ];
    for (const [lx, lz, rot] of lampSpots) {
      const lamp = cloneCity('city-roads/light-curved', 1.85);
      if (lamp) {
        lamp.position.set(lx, 0.06, lz);
        lamp.rotation.y = rot;
        this.root.add(lamp);
        // Compute exact bounding top of scaled lamp so the glowing bulb snaps right onto the fixture!
        lamp.updateMatrixWorld(true);
        const lbox = new THREE.Box3().setFromObject(lamp);
        const center = new THREE.Vector3();
        lbox.getCenter(center);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.25, roughness: 0.3,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), bulbMat);
        bulb.position.set(center.x, Math.max(0.6, lbox.max.y - 0.14), center.z);
        this.root.add(bulb);
        this.streetLightBulbs.push(bulbMat);
      }
    }
  }

  buildCityDistricts() {
    // Low-rise coastal hotels, cafes & Vung Tau neighborhood blocks placed cleanly outside the boulevard ring
    // Keep foreground south-east modest so the HQ stays 100% the hero!
    const grassMat = new THREE.MeshStandardMaterial({ color: '#9bc47c', roughness: 0.9 });
    const addParkPatch = (w, d, x, z) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), grassMat);
      p.position.set(x, 0.0, z);
      p.receiveShadow = true;
      this.root.add(p);
    };

    // Park lawns behind streets
    addParkPatch(24, 24, 36.5, 0);
    addParkPatch(24, 24, -36.5, 0);
    addParkPatch(30, 20, 0, -35);
    addParkPatch(24, 20, 36.5, -35);
    addParkPatch(24, 20, -36.5, -35);

    const placements = [
      // North Skyline (Le Hong Phong / City Center backdrop — tallest buildings here!)
      { key: 'city-commercial/building-skyscraper-a', x: -8, z: -31, rot: 0, sc: 1.25 },
      { key: 'city-commercial/building-c', x: 0, z: -30, rot: 0, sc: 1.18 },
      { key: 'city-commercial/building-skyscraper-c', x: 8, z: -31, rot: 0, sc: 1.25 },
      { key: 'city-commercial/building-e', x: -14, z: -36, rot: 0, sc: 1.1 },
      { key: 'city-commercial/building-h', x: 14, z: -36, rot: 0, sc: 1.12 },

      // North-East Hotel & Tech Quarter
      { key: 'city-commercial/building-b', x: 29, z: -30, rot: -Math.PI / 2, sc: 1.15 },
      { key: 'city-commercial/building-g', x: 37, z: -30, rot: 0, sc: 1.15 },
      { key: 'city-suburban/building-type-a', x: 29, z: -39, rot: 0, sc: 1.15 },
      { key: 'city-suburban/building-type-e', x: 38, z: -39, rot: 0, sc: 1.15 },

      // East Coastal Cafe & Boutique Shops (along Hoang Hoa Tham)
      { key: 'city-commercial/building-a', x: 29.5, z: -9, rot: -Math.PI / 2, sc: 1.05 },
      { key: 'city-commercial/building-e', x: 29.5, z: 0, rot: -Math.PI / 2, sc: 1.05 },
      { key: 'city-suburban/building-type-c', x: 29.5, z: 9, rot: -Math.PI / 2, sc: 1.05 },
      { key: 'city-suburban/building-type-g', x: 39, z: -6, rot: -Math.PI / 2, sc: 1.1 },
      { key: 'city-suburban/building-type-a', x: 39, z: 6, rot: -Math.PI / 2, sc: 1.05 },

      // West Hillside Residential Quarter (near Ha Long / Nui Nho)
      { key: 'city-commercial/building-g', x: -29.5, z: -10, rot: Math.PI / 2, sc: 1.08 },
      { key: 'city-suburban/building-type-e', x: -29.5, z: -1, rot: Math.PI / 2, sc: 1.08 },
      { key: 'city-suburban/building-type-c', x: -29.5, z: 8, rot: Math.PI / 2, sc: 1.05 },
      { key: 'city-commercial/building-b', x: -39, z: -8, rot: Math.PI / 2, sc: 1.12 },
      { key: 'city-suburban/building-type-g', x: -39, z: 4, rot: Math.PI / 2, sc: 1.05 },
      { key: 'city-commercial/building-a', x: -29, z: -30, rot: 0, sc: 1.15 },
      { key: 'city-commercial/building-h', x: -38, z: -30, rot: 0, sc: 1.12 },
    ];

    for (const p of placements) {
      const m = cloneCity(p.key, p.sc);
      if (!m) continue;
      m.position.set(p.x, 0.04, p.z);
      m.rotation.y = p.rot;
      this.root.add(m);
    }

    // Lush urban trees lining sidewalks & pocket parks
    const treeSpots = [
      [-14, -25], [-4, -25], [6, -25], [14, -25],
      [25, -14], [25, -4], [25, 5], [25, 13],
      [-25, -14], [-25, -5], [-25, 4], [-25, 13],
      [35, 12], [42, 0], [-35, 12], [-42, -2],
    ];
    treeSpots.forEach(([tx, tz], i) => {
      const t = cloneCity(i % 2 === 0 ? 'city-suburban/tree-large' : 'city-suburban/tree-small', 1.15);
      if (t) {
        t.position.set(tx, 0.04, tz);
        this.root.add(t);
      }
    });
  }

  buildCoastalPropsAndLandmark() {
    // 1. Vung Tau Lighthouse on Nui Nho Hill (South-West promontory overlooking Bai Sau!)
    this.lighthouse = createVungTauLighthouse();
    this.lighthouse.position.set(-34, 0, 29);
    this.root.add(this.lighthouse);

    // 2. Signature Coconut Palm Tree Promenade along Thuy Van Beach!
    const palmSpots = [
      [-20, 25.5, 1.05, 0.14], [-13, 26.2, 0.96, -0.15], [-5.5, 25.4, 1.12, 0.12],
      [4.5, 25.6, 1.08, -0.14], [12.5, 26.0, 0.98, 0.16], [21.5, 25.6, 1.10, -0.13],
      [30.0, 26.2, 1.02, 0.15], [38.0, 25.8, 0.95, -0.14],
      [-14.8, 14.8, 0.82, 0.10], [14.8, 14.8, 0.85, -0.10],
    ];
    for (const [px, pz, sc, lean] of palmSpots) {
      const palm = createPalmTree(sc, lean);
      palm.position.set(px, 0.04, pz);
      palm.rotation.y = (px * 0.7) % (Math.PI * 2);
      this.root.add(palm);
      this.palms.push({ group: palm, phase: px * 0.4 });
    }

    // 3. Beach Parasols & Sun Loungers on Bai Sau Golden Sand
    const beachSpots = [
      [-15, 31.5], [-8, 32.2], [-1, 31.2], [7, 32.0], [15, 31.4], [24, 32.2], [33, 31.6],
    ];
    const loungerMat = new THREE.MeshStandardMaterial({ color: '#fffcf7', roughness: 0.7 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#b48252', roughness: 0.75 });
    beachSpots.forEach(([bx, bz], i) => {
      const para = cloneCity(i % 2 === 0 ? 'city-commercial/detail-parasol-a' : 'city-commercial/detail-parasol-b', 2.45);
      if (para) {
        para.position.set(bx, 0.04, bz);
        this.root.add(para);
      }
      // Two beach loungers beside umbrella
      for (const ox of [-0.95, 0.95]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 1.45), woodMat);
        bed.position.set(bx + ox, 0.12, bz + 0.6);
        bed.castShadow = true;
        this.root.add(bed);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 1.3), loungerMat);
        cushion.position.set(bx + ox, 0.22, bz + 0.6);
        this.root.add(cushion);
      }
    });

    // 4. Authentic Vietnamese Street Signs for Vung Tau!
    const signThuyVan = createStreetSignPost('Đ. THÙY VÂN', 'BÃI SAU · TP. VŨNG TÀU', '#0f5132');
    signThuyVan.position.set(-7.5, 0.05, 15.6);
    this.root.add(signThuyVan);

    const signHoangHoaTham = createStreetSignPost('Đ. HOÀNG HOA THÁM', 'TRUNG TÂM VŨNG TÀU', '#1d4ed8');
    signHoangHoaTham.position.set(15.6, 0.05, 13.5);
    signHoangHoaTham.rotation.y = -Math.PI / 4;
    this.root.add(signHoangHoaTham);
  }

  buildTrafficVehicles() {
    // 14 lively 3D vehicles driving on right-hand lanes across all 4 Vung Tau avenues!
    const carKeys = [
      'car/taxi', 'car/sedan', 'car/suv', 'car/sedan-sports', 'car/van',
      'car/hatchback-sports', 'car/suv-luxury', 'car/delivery',
    ];

    const lanes = [
      // Thuy Van Boulevard (South, Z = 19.5): right-hand traffic!
      { axis: 'x', fixed: 21.0, dir: 1, min: -64, max: 64, count: 3, speed: 6.2 },
      { axis: 'x', fixed: 18.0, dir: -1, min: -64, max: 64, count: 3, speed: 5.8 },
      // Le Hong Phong (North, Z = -19.5)
      { axis: 'x', fixed: -18.0, dir: 1, min: -60, max: 60, count: 2, speed: 6.0 },
      { axis: 'x', fixed: -21.0, dir: -1, min: -60, max: 60, count: 2, speed: 5.5 },
      // Hoang Hoa Tham (East, X = 19.5)
      { axis: 'z', fixed: 21.0, dir: -1, min: -52, max: 16, count: 2, speed: 5.4 },
      { axis: 'z', fixed: 18.0, dir: 1, min: -52, max: 16, count: 2, speed: 5.2 },
      // Ha Long (West, X = -19.5)
      { axis: 'z', fixed: -18.0, dir: -1, min: -52, max: 16, count: 1, speed: 5.4 },
      { axis: 'z', fixed: -21.0, dir: 1, min: -52, max: 16, count: 1, speed: 5.0 },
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
        const car = cloneCity(key, 1.0);
        if (!car) continue;
        // Attach glowing headlight & taillight accents for Sunset/Night drama!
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
          car.position.set(pos, 0.06, lane.fixed);
          car.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          car.position.set(lane.fixed, 0.06, pos);
          car.rotation.y = lane.dir > 0 ? 0 : Math.PI;
        }
        this.root.add(car);
        this.vehicles.push({
          mesh: car,
          lane,
          pos,
          speed: lane.speed + (idx % 3) * 0.45,
          phase: idx * 1.1,
        });
      }
    }
  }

  buildStreetPedestrians() {
    // 6 Chibi beach-strollers walking along Thuy Van promenade & sidewalk!
    const paths = [
      { z: 24.4, minX: -24, maxX: 28, dir: 1, spd: 1.55 },
      { z: 24.9, minX: -22, maxX: 26, dir: -1, spd: 1.4 },
      { z: 15.5, minX: -14, maxX: 14, dir: 1, spd: 1.6 },
      { z: 15.2, minX: -14, maxX: 14, dir: -1, spd: 1.45 },
      { z: 28.5, minX: -18, maxX: 22, dir: 1, spd: 1.25 },
      { z: 29.4, minX: -14, maxX: 20, dir: -1, spd: 1.3 },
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
      chibi.group.position.set(x, 0.06, p.z);
      chibi.group.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(chibi.group);
      this.pedestrians.push({ chibi, ...p, x });
    });
  }

  buildOffshoreBoats() {
    // Boats gliding gently on Bai Sau sea!
    const defs = [
      { key: 'watercraft/boat-sail-a', z: 48, dir: 1, spd: 1.65, x: -24 },
      { key: 'watercraft/boat-speed-a', z: 43, dir: -1, spd: 3.1, x: 18 },
      { key: 'watercraft/boat-fishing-small', z: 54, dir: 1, spd: 1.2, x: 6 },
    ];
    defs.forEach((d, i) => {
      const b = cloneCity(d.key, 1.0);
      if (!b) return;
      b.position.set(d.x, -0.02, d.z);
      b.rotation.y = d.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(b);
      this.boats.push({ mesh: b, ...d, phase: i * 2.1 });
    });
  }

  setLightingMode(mode) {
    const isNight = mode === 'night';
    const isSunset = mode === 'sunset';
    if (this.oceanMat) {
      this.oceanMat.color.set(isNight ? '#0e3a59' : isSunset ? '#1f7a96' : '#1fa2b8');
    }
    for (const bm of this.streetLightBulbs) {
      bm.emissiveIntensity = isNight ? 2.4 : isSunset ? 1.1 : 0.2;
    }
    for (const hm of this.headlights) {
      hm.emissiveIntensity = isNight ? 2.8 : isSunset ? 1.3 : 0.2;
    }
    if (this.lighthouse?.userData) {
      this.lighthouse.userData.beamMat.opacity = isNight ? 0.30 : isSunset ? 0.16 : 0.05;
      this.lighthouse.userData.lanternMat.emissiveIntensity = isNight ? 3.2 : isSunset ? 1.8 : 0.9;
    }
  }

  update(dt, timeSec, speedMult = 1) {
    const step = dt * (speedMult === 0 ? 0.15 : Math.min(2.2, speedMult));

    // 1. Live 2-way Vung Tau road traffic
    for (const v of this.vehicles) {
      v.pos += v.lane.dir * v.speed * step;
      if (v.lane.dir > 0 && v.pos > v.lane.max) v.pos = v.lane.min;
      if (v.lane.dir < 0 && v.pos < v.lane.min) v.pos = v.lane.max;
      const bounce = Math.sin(timeSec * 14 + v.phase) * 0.015;
      if (v.lane.axis === 'x') {
        v.mesh.position.set(v.pos, 0.06 + bounce, v.lane.fixed);
      } else {
        v.mesh.position.set(v.lane.fixed, 0.06 + bounce, v.pos);
      }
    }

    // 2. Beach strollers on Thuy Van promenade
    for (const p of this.pedestrians) {
      p.x += p.dir * p.spd * step;
      if (p.dir > 0 && p.x > p.maxX) { p.dir = -1; p.chibi.group.rotation.y = -Math.PI / 2; }
      if (p.dir < 0 && p.x < p.minX) { p.dir = 1; p.chibi.group.rotation.y = Math.PI / 2; }
      p.chibi.group.position.x = p.x;
      p.chibi.update(dt, speedMult === 0 ? 0.25 : speedMult);
    }

    // 3. Offshore boats rocking gently on Bai Sau sea
    for (const b of this.boats) {
      b.x += b.dir * b.spd * step;
      if (b.dir > 0 && b.x > 66) b.x = -66;
      if (b.dir < 0 && b.x < -66) b.x = 66;
      b.mesh.position.x = b.x;
      b.mesh.position.y = -0.02 + Math.sin(timeSec * 1.9 + b.phase) * 0.08;
      b.mesh.rotation.z = Math.sin(timeSec * 1.5 + b.phase) * 0.04;
    }

    // 4. Gently lapping ocean foam waves
    for (const w of this.waves) {
      const s = Math.sin(timeSec * 1.45 + w.phase);
      w.mesh.position.z = w.baseZ + s * 0.65;
      w.mesh.material.opacity = 0.42 + (s * 0.5 + 0.5) * 0.4;
    }

    // 5. Swaying coastal coconut palms
    for (const palm of this.palms) {
      if (palm.group.userData.crown) {
        palm.group.userData.crown.rotation.z = Math.sin(timeSec * 1.3 + palm.phase) * 0.045;
      }
    }

    // 6. Vung Tau Lighthouse sweeping beacon
    if (this.lighthouse?.userData.beamPivot) {
      this.lighthouse.userData.beamPivot.rotation.y = timeSec * 0.55;
    }
  }
}

// Third's Office — CC0 GLB asset loader, normalizer & custom PBR hero props.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../zoo/vendor/GLTFLoader.js';
import { preloadVungTauAssets } from './vungtau.js';

const FURNITURE_GLBS = [
  'desk', 'deskCorner', 'chairDesk', 'chairModernCushion', 'chairCushion',
  'computerScreen', 'computerKeyboard', 'computerMouse', 'laptop', 'televisionModern',
  'bookcaseClosedWide', 'bookcaseOpen', 'books', 'sideTableDrawers',
  'loungeDesignSofa', 'loungeSofa', 'loungeDesignChair', 'tableCoffeeGlass',
  'table', 'tableRound', 'pottedPlant', 'plantSmall1', 'plantSmall2',
  'kitchenCoffeeMachine', 'kitchenFridge', 'lampRoundFloor', 'trashcan', 'rugRectangle',
];

const furnBank = new Map();
const texCache = new Map();
const sharedMat = {};

function mat(key, factory) {
  if (!sharedMat[key]) sharedMat[key] = factory();
  return sharedMat[key];
}

// --- Procedural Canvas Textures for Hero Props ---

function makeCanvasTex(key, w, h, drawFn) {
  if (texCache.has(key)) return texCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

function getWhiteboardTexture() {
  return makeCanvasTex('whiteboard', 512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#faf8f4';
    ctx.fillRect(0, 0, w, h);
    // Faint grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 16); ctx.lineTo(x, h - 16); ctx.stroke(); }
    for (let y = 24; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(w - 16, y); ctx.stroke(); }
    // Header
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 24px sans-serif';
    ctx.fillText('SPRINT ROADMAP · Q4', 28, 46);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(28, 56, 175, 4);
    // Flowchart boxes on left
    const boxes = [
      { x: 32, y: 82, c: '#dbeafe', b: '#3b82f6', t: 'IDEA' },
      { x: 138, y: 82, c: '#fef3c7', b: '#d97706', t: 'BUILD' },
      { x: 32, y: 158, c: '#dcfce7', b: '#16a34a', t: 'SHIP' },
      { x: 138, y: 158, c: '#fce7f3', b: '#db2777', t: 'GROW' },
    ];
    for (const bx of boxes) {
      ctx.fillStyle = bx.c;
      ctx.strokeStyle = bx.b;
      ctx.lineWidth = 3;
      ctx.fillRect(bx.x, bx.y, 82, 48);
      ctx.strokeRect(bx.x, bx.y, 82, 48);
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 15px sans-serif';
      ctx.fillText(bx.t, bx.x + 14, bx.y + 30);
    }
    // Bar chart on right
    const bars = [55, 86, 72, 118, 148, 172];
    const colors = ['#60a5fa', '#3b82f6', '#14b8a6', '#22c55e', '#f59e0b', '#ea580c'];
    bars.forEach((bh, i) => {
      const bx = 266 + i * 36;
      const by = 265 - bh;
      ctx.fillStyle = colors[i];
      ctx.fillRect(bx, by, 24, bh);
    });
    // Trend line
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(274, 215);
    ctx.lineTo(314, 185);
    ctx.lineTo(350, 192);
    ctx.lineTo(386, 140);
    ctx.lineTo(422, 112);
    ctx.lineTo(458, 86);
    ctx.stroke();
    // Sticky notes bottom-left
    const notes = ['#fde047', '#fb923c', '#86efac', '#93c5fd'];
    notes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(32 + i * 52, 232, 40, 40);
    });
  });
}

function getWorldMapTexture() {
  return makeCanvasTex('worldmap', 512, 280, (ctx, w, h) => {
    ctx.fillStyle = '#efe7da';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d8ccb8';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    // Stylized minimal continents in warm charcoal
    ctx.fillStyle = '#52525b';
    const blobs = [
      // North America
      [[60, 62], [132, 48], [156, 86], [128, 128], [86, 134], [52, 98]],
      // South America
      [[128, 146], [164, 152], [178, 196], [152, 246], [134, 232], [122, 182]],
      // Europe & Asia
      [[222, 54], [344, 44], [434, 70], [452, 118], [396, 152], [326, 144], [278, 120], [220, 106]],
      // Africa
      [[224, 124], [282, 122], [304, 166], [276, 224], [244, 218], [218, 162]],
      // Australia
      [[386, 178], [444, 182], [454, 224], [404, 230], [382, 206]],
    ];
    for (const poly of blobs) {
      ctx.beginPath();
      poly.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();
    }
    // Global hub pins & routes
    const hubs = [[105, 92], [250, 88], [374, 134], [418, 204], [152, 196]];
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(105, 92); ctx.quadraticCurveTo(180, 48, 250, 88);
    ctx.quadraticCurveTo(320, 62, 374, 134);
    ctx.stroke();
    for (const [x, y] of hubs) {
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function getSignTexture(label, sub = '') {
  return makeCanvasTex(`sign_${label}`, 512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f8f4ec';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9c7148';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#292524';
    ctx.font = '800 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, sub ? h * 0.44 : h * 0.52);
    if (sub) {
      ctx.fillStyle = '#b45309';
      ctx.font = '700 20px sans-serif';
      ctx.fillText(sub, w / 2, h * 0.76);
    }
  });
}

function getScreenCodeTexture() {
  return makeCanvasTex('screen_code', 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 48, h);
    const lines = [
      ['#38bdf8', 62, 24, 90], ['#a78bfa', 78, 40, 120], ['#4ade80', 78, 56, 84],
      ['#fbbf24', 94, 72, 110], ['#38bdf8', 78, 88, 130], ['#f472b6', 62, 104, 72],
      ['#4ade80', 78, 120, 140], ['#94a3b8', 62, 136, 95],
    ];
    for (const [col, x, y, lw] of lines) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, lw, 7);
    }
  });
}

function getTvSlideTexture() {
  return makeCanvasTex('tv_slide', 320, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1e3a5f');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 20px sans-serif';
    ctx.fillText('PRODUCT GROWTH', 22, 38);
    // Pie chart
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.moveTo(78, 118); ctx.arc(78, 118, 44, 0, Math.PI * 1.3); ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath(); ctx.moveTo(78, 118); ctx.arc(78, 118, 44, Math.PI * 1.3, Math.PI * 2); ctx.fill();
    // Metric bars
    const vals = [120, 92, 144, 110];
    vals.forEach((vw, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#60a5fa';
      ctx.fillRect(150, 74 + i * 26, vw, 14);
    });
  });
}

function getVendingTexture() {
  return makeCanvasTex('vending', 256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    const palette = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4'];
    for (let row = 0; row < 4; row++) {
      const y = 26 + row * 72;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(16, y + 48, w - 32, 6);
      for (let col = 0; col < 5; col++) {
        ctx.fillStyle = palette[(row * 5 + col) % palette.length];
        ctx.fillRect(26 + col * 42, y + 8, 26, 38);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(30 + col * 42, y + 12, 8, 28);
      }
    }
    // Pickup slot
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(22, 318, w - 44, 48);
  });
}

// --- Load & Normalize CC0 GLB Models ---

function normalizeFurnitureScene(scene, scaleFactor = 1.92) {
  scene.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.roughness !== undefined) m.roughness = Math.max(m.roughness, 0.58);
          if (m.metalness !== undefined) m.metalness = Math.min(m.metalness, 0.18);
        }
      }
    }
  });
  const wrapper = new THREE.Group();
  wrapper.add(scene);
  scene.scale.setScalar(scaleFactor);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const center = new THREE.Vector3();
  box.getCenter(center);
  scene.position.set(-center.x, -box.min.y, -center.z);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

export async function preloadAllModels(onProgress) {
  const loader = new GLTFLoader();
  const CITY_COUNT = 29;
  const total = FURNITURE_GLBS.length + CITY_COUNT;
  let loaded = 0;

  const bump = () => {
    loaded++;
    if (onProgress) onProgress(loaded, total);
  };

  const loadOne = (url) => new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => { bump(); resolve(gltf); },
      undefined,
      (err) => { console.warn('GLB load failed:', url, err); bump(); resolve(null); },
    );
  });

  await Promise.all([
    ...FURNITURE_GLBS.map(async (name) => {
      const gltf = await loadOne(`./models/furniture/${name}.glb`);
      if (gltf) furnBank.set(name, normalizeFurnitureScene(gltf.scene));
    }),
    preloadVungTauAssets(bump),
  ]);
}

function cloneGlb(name, scale = 1, pos = [0, 0, 0], rotY = 0) {
  const src = furnBank.get(name);
  if (!src) return null;
  const c = src.clone(true);
  c.scale.setScalar(scale);
  c.position.set(pos[0], pos[1], pos[2]);
  c.rotation.y = rotY;
  return c;
}

function addBox(parent, w, h, d, material, x = 0, y = 0, z = 0, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// --- Shared PBR Materials ---
function walnutMat() {
  return mat('walnut', () => new THREE.MeshStandardMaterial({ color: '#6b472d', roughness: 0.62, metalness: 0.05 }));
}
function oakMat() {
  return mat('oak', () => new THREE.MeshStandardMaterial({ color: '#c49464', roughness: 0.65, metalness: 0.04 }));
}
function creamMat() {
  return mat('cream', () => new THREE.MeshStandardMaterial({ color: '#f3ede3', roughness: 0.78, metalness: 0.02 }));
}
function darkMetalMat() {
  return mat('darkMetal', () => new THREE.MeshStandardMaterial({ color: '#394352', roughness: 0.44, metalness: 0.48 }));
}
function silverMat() {
  return mat('silver', () => new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.5 }));
}
function goldMat() {
  return mat('gold', () => new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.24, metalness: 0.82 }));
}
function glassMat() {
  return mat('glass', () => new THREE.MeshPhysicalMaterial({
    color: '#cde7f5', transparent: true, opacity: 0.32, roughness: 0.12, metalness: 0.08, depthWrite: false,
  }));
}

// --- Composite & Hero 3D Furniture Builders ---

export function createFurnitureMesh(type) {
  const g = new THREE.Group();
  const leds = [];
  const emissives = [];

  const screenMat = mat('codeScreen', () => new THREE.MeshStandardMaterial({
    map: getScreenCodeTexture(),
    emissive: '#38bdf8',
    emissiveMap: getScreenCodeTexture(),
    emissiveIntensity: 0.42,
    roughness: 0.25,
  }));
  emissives.push(screenMat);

  switch (type) {
    case 'dev_station': {
      const desk = cloneGlb('desk', 1.0, [0, 0, -0.14], 0);
      if (desk) g.add(desk);
      // Dual curved monitors
      const m1 = cloneGlb('computerScreen', 0.82, [-0.28, 0.72, -0.26], 0.18);
      const m2 = cloneGlb('computerScreen', 0.82, [0.28, 0.72, -0.26], -0.18);
      if (m1) g.add(m1);
      if (m2) g.add(m2);
      // Glowing screen overlays
      addBox(g, 0.46, 0.27, 0.02, screenMat, -0.28, 0.96, -0.22, 0.18);
      addBox(g, 0.46, 0.27, 0.02, screenMat, 0.28, 0.96, -0.22, -0.18);
      const kb = cloneGlb('computerKeyboard', 0.85, [-0.04, 0.73, 0.02], 0);
      const ms = cloneGlb('computerMouse', 0.9, [0.34, 0.73, 0.02], 0);
      const chair = cloneGlb('chairDesk', 0.95, [0, 0, 0.46], Math.PI);
      if (kb) g.add(kb);
      if (ms) g.add(ms);
      if (chair) g.add(chair);
      break;
    }

    case 'sales_desk': {
      const desk = cloneGlb('desk', 0.96, [0, 0, -0.12], 0);
      const mon = cloneGlb('computerScreen', 0.85, [-0.14, 0.7, -0.22], 0.08);
      const lap = cloneGlb('laptop', 0.42, [0.34, 0.7, -0.08], -0.35);
      const chair = cloneGlb('chairModernCushion', 1.0, [0, 0, 0.44], Math.PI);
      const bks = cloneGlb('books', 0.9, [-0.5, 0.7, 0.02], 0.2);
      if (desk) g.add(desk);
      if (mon) g.add(mon);
      if (lap) g.add(lap);
      if (chair) g.add(chair);
      if (bks) g.add(bks);
      addBox(g, 0.46, 0.28, 0.02, screenMat, -0.14, 0.95, -0.18, 0.08);
      break;
    }

    case 'ceo_desk': {
      // Grand 2x1 walnut executive desk matching the top suite in the reference image
      addBox(g, 2.55, 0.09, 1.05, walnutMat(), 0, 0.76, -0.08);
      addBox(g, 2.32, 0.68, 0.88, walnutMat(), 0, 0.36, -0.12);
      // Dark leather desk pad
      addBox(g, 1.05, 0.015, 0.56, darkMetalMat(), 0, 0.81, -0.02);
      // Front modesty panel brass trim
      addBox(g, 2.26, 0.04, 0.04, goldMat(), 0, 0.64, -0.57);
      const lap = cloneGlb('laptop', 0.48, [-0.12, 0.81, -0.16], 0.12);
      const bks = cloneGlb('books', 1.0, [0.85, 0.81, -0.18], -0.25);
      const chair = cloneGlb('chairDesk', 1.12, [0, 0, 0.48], Math.PI);
      // Warm brass desk lamp
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 14), goldMat());
      lampBase.position.set(-0.92, 0.83, -0.28);
      g.add(lampBase);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 8), goldMat());
      lampStem.position.set(-0.92, 1.02, -0.28);
      g.add(lampStem);
      const shadeMat = mat('lampShadeWarm', () => new THREE.MeshStandardMaterial({
        color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.65, roughness: 0.4,
      }));
      emissives.push(shadeMat);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.18, 14), shadeMat);
      shade.position.set(-0.92, 1.22, -0.28);
      g.add(shade);
      // Visitor chair in front
      const vChair = cloneGlb('loungeDesignChair', 0.68, [-0.55, 0, -0.92], 0);
      if (lap) g.add(lap);
      if (bks) g.add(bks);
      if (chair) g.add(chair);
      if (vChair) g.add(vChair);
      break;
    }

    case 'reception_desk': {
      // Curved modern wood & marble reception counter facing +Z (kept clear of back glass wall!)
      addBox(g, 2.35, 0.92, 0.62, walnutMat(), 0, 0.46, 0.34);
      addBox(g, 2.48, 0.09, 0.72, creamMat(), 0, 0.95, 0.34);
      // Warm LED strip along visitor-facing base
      const stripMat = mat('recStrip', () => new THREE.MeshStandardMaterial({
        color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 0.75, roughness: 0.3,
      }));
      emissives.push(stripMat);
      addBox(g, 2.32, 0.055, 0.66, stripMat, 0, 0.08, 0.34);
      // Curved accent end caps
      const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.92, 16), walnutMat());
      capL.position.set(-1.17, 0.46, 0.34);
      capL.castShadow = true;
      g.add(capL);
      const capR = capL.clone();
      capR.position.x = 1.17;
      g.add(capR);
      // Monitor & receptionist chair cleanly inside the tile behind counter (-Z) looking out (+Z)
      const mon = cloneGlb('computerScreen', 0.8, [-0.35, 0.98, 0.32], Math.PI + 0.18);
      const plant = cloneGlb('plantSmall1', 0.78, [0.95, 0.99, 0.32], 0);
      const chair = cloneGlb('chairDesk', 0.9, [0.05, 0, -0.22], 0);
      if (mon) g.add(mon);
      if (plant) g.add(plant);
      if (chair) g.add(chair);
      // Brand sign plaque clearly visible on the front (+Z) face!
      const signMat = new THREE.MeshStandardMaterial({
        map: getSignTexture('THIRD’S STUDIO', 'CREATIVE TECH HQ'),
        roughness: 0.42,
      });
      addBox(g, 1.76, 0.54, 0.05, signMat, 0, 0.54, 0.67, 0);
      break;
    }

    case 'meeting_table': {
      const tbl = cloneGlb('table', 1.48, [0, 0, 0], 0);
      if (tbl) {
        tbl.scale.set(1.65, 1.12, 1.15);
        g.add(tbl);
      }
      const c1 = cloneGlb('chairModernCushion', 0.95, [-0.58, 0, 0.56], Math.PI);
      const c2 = cloneGlb('chairModernCushion', 0.95, [0.58, 0, 0.56], Math.PI);
      const c3 = cloneGlb('chairModernCushion', 0.95, [-0.58, 0, -0.56], 0);
      const c4 = cloneGlb('chairModernCushion', 0.95, [0.58, 0, -0.56], 0);
      const l1 = cloneGlb('laptop', 0.4, [-0.52, 0.71, 0.16], Math.PI);
      const l2 = cloneGlb('laptop', 0.4, [0.52, 0.71, -0.16], 0);
      const p = cloneGlb('plantSmall2', 0.75, [0, 0.71, 0], 0);
      [c1, c2, c3, c4, l1, l2, p].forEach((m) => m && g.add(m));
      break;
    }

    case 'server_rack': {
      // 42U matte-black server cabinet with live blinking LEDs
      addBox(g, 0.88, 1.78, 0.84, darkMetalMat(), 0, 0.89, 0);
      addBox(g, 0.78, 1.66, 0.04, glassMat(), 0, 0.89, 0.43);
      // Rack blades + animated LED bars
      const ledColors = ['#22c55e', '#38bdf8', '#22c55e', '#f59e0b', '#38bdf8', '#22c55e'];
      for (let i = 0; i < 6; i++) {
        const y = 0.3 + i * 0.24;
        addBox(g, 0.72, 0.16, 0.06, mat('blade', () => new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.5 })), 0, y, 0.4);
        const ledMat = new THREE.MeshStandardMaterial({
          color: ledColors[i], emissive: ledColors[i], emissiveIntensity: 1.4, roughness: 0.2,
        });
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.03), ledMat);
        led.position.set(-0.22 + (i % 2) * 0.12, y + 0.01, 0.435);
        g.add(led);
        leds.push({ mat: ledMat, phase: i * 1.15 });
      }
      // Top status beacon
      const topLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.03, 0.04),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.1 }),
      );
      topLed.position.set(0, 1.74, 0.41);
      g.add(topLed);
      break;
    }

    case 'whiteboard': {
      // Standing aluminum-framed Sprint/KPI whiteboard
      addBox(g, 0.06, 1.65, 0.06, silverMat(), -0.58, 0.825, 0);
      addBox(g, 0.06, 1.65, 0.06, silverMat(), 0.58, 0.825, 0);
      addBox(g, 0.08, 0.06, 0.52, darkMetalMat(), -0.58, 0.03, 0);
      addBox(g, 0.08, 0.06, 0.52, darkMetalMat(), 0.58, 0.03, 0);
      // Board frame & printed chart
      addBox(g, 1.24, 0.88, 0.06, silverMat(), 0, 1.22, 0);
      const wbMat = new THREE.MeshStandardMaterial({ map: getWhiteboardTexture(), roughness: 0.35 });
      addBox(g, 1.16, 0.8, 0.02, wbMat, 0, 1.22, 0.035);
      addBox(g, 1.16, 0.8, 0.02, wbMat, 0, 1.22, -0.035, Math.PI);
      // Marker tray
      addBox(g, 0.9, 0.04, 0.1, silverMat(), 0, 0.78, 0.06);
      break;
    }

    case 'tv_screen': {
      const cab = cloneGlb('sideTableDrawers', 0.95, [0, 0, 0], 0);
      const tv = cloneGlb('televisionModern', 0.98, [0, 0.73, -0.02], 0);
      if (cab) g.add(cab);
      if (tv) g.add(tv);
      const slideMat = mat('tvSlideMat', () => new THREE.MeshStandardMaterial({
        map: getTvSlideTexture(),
        emissive: '#38bdf8',
        emissiveMap: getTvSlideTexture(),
        emissiveIntensity: 0.45,
        roughness: 0.2,
      }));
      emissives.push(slideMat);
      addBox(g, 1.12, 0.64, 0.03, slideMat, 0, 1.19, 0.06);
      break;
    }

    case 'phone_booth': {
      // Signature warm-oak + glass acoustic booth from the reference diorama
      addBox(g, 1.18, 0.08, 1.18, oakMat(), 0, 0.04, 0);
      addBox(g, 1.18, 0.1, 1.18, oakMat(), 0, 1.98, 0);
      // 4 vertical timber posts
      for (const sx of [-0.54, 0.54]) {
        for (const sz of [-0.54, 0.54]) {
          addBox(g, 0.09, 1.94, 0.09, oakMat(), sx, 1.0, sz);
        }
      }
      // Solid cream back wall + 3 glass walls (open door gap front-right)
      addBox(g, 1.04, 1.88, 0.07, creamMat(), 0, 1.0, -0.54);
      addBox(g, 0.04, 1.86, 1.04, glassMat(), -0.54, 1.0, 0);
      addBox(g, 0.04, 1.86, 1.04, glassMat(), 0.54, 1.0, 0);
      addBox(g, 0.58, 1.86, 0.04, glassMat(), -0.24, 1.0, 0.54);
      // Inside mini shelf & stool
      addBox(g, 0.74, 0.05, 0.34, oakMat(), 0, 0.96, -0.34);
      const stool = cloneGlb('chairCushion', 0.72, [0, 0.08, 0.14], Math.PI);
      if (stool) g.add(stool);
      break;
    }

    case 'coffee_bar': {
      const cab = cloneGlb('sideTableDrawers', 1.02, [0, 0, 0], 0);
      const cm = cloneGlb('kitchenCoffeeMachine', 0.92, [-0.14, 0.73, -0.04], 0);
      if (cab) g.add(cab);
      if (cm) g.add(cm);
      // Two ceramic mugs
      const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.11, 10), creamMat());
      mug1.position.set(0.32, 0.785, 0.08);
      g.add(mug1);
      const mug2 = mug1.clone();
      mug2.position.set(0.18, 0.785, 0.16);
      g.add(mug2);
      break;
    }

    case 'vending_machine': {
      // Sleek modern silver vending machine with glowing drink display
      addBox(g, 0.96, 1.76, 0.78, silverMat(), 0, 0.88, 0);
      addBox(g, 0.88, 1.68, 0.06, darkMetalMat(), 0, 0.88, 0.38);
      const vMat = mat('vendMat', () => new THREE.MeshStandardMaterial({
        map: getVendingTexture(),
        emissive: '#ffffff',
        emissiveMap: getVendingTexture(),
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }));
      emissives.push(vMat);
      addBox(g, 0.72, 1.38, 0.03, vMat, -0.04, 0.96, 0.415);
      // Keypad strip
      addBox(g, 0.12, 0.42, 0.04, darkMetalMat(), 0.38, 1.05, 0.41);
      break;
    }

    case 'lounge_sofa': {
      const sofa = cloneGlb('loungeDesignSofa', 1.08, [0, 0, -0.22], 0);
      const tbl = cloneGlb('tableCoffeeGlass', 0.95, [0, 0, 0.56], 0);
      if (sofa) g.add(sofa);
      if (tbl) g.add(tbl);
      break;
    }

    case 'office_fridge': {
      const fr = cloneGlb('kitchenFridge', 1.0, [0, 0, 0], 0);
      if (fr) g.add(fr);
      break;
    }

    case 'bookcase': {
      const bc = cloneGlb('bookcaseClosedWide', 0.92, [0, 0, -0.18], 0);
      if (bc) g.add(bc);
      // Decorative books on top
      const b1 = cloneGlb('books', 0.95, [-0.25, 1.48, -0.18], 0.1);
      const b2 = cloneGlb('books', 0.85, [0.25, 1.48, -0.18], -0.2);
      if (b1) g.add(b1);
      if (b2) g.add(b2);
      break;
    }

    case 'trophy_stand': {
      // Three-pedestal trophy showcase + WELCOME header plaque (from reference hallway!)
      addBox(g, 1.24, 0.72, 0.48, walnutMat(), 0, 0.36, -0.18);
      addBox(g, 1.28, 0.06, 0.52, creamMat(), 0, 0.74, -0.18);
      const heights = [0.28, 0.38, 0.24];
      [-0.38, 0, 0.38].forEach((tx, idx) => {
        const h = heights[idx];
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), darkMetalMat());
        base.position.set(tx, 0.81, -0.18);
        g.add(base);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, h, 14), goldMat());
        cup.position.set(tx, 0.85 + h / 2, -0.18);
        cup.castShadow = true;
        g.add(cup);
      });
      // WELCOME plaque above
      const welcomeMat = new THREE.MeshStandardMaterial({
        map: getSignTexture('WELCOME', 'AWARDS & MILESTONES'),
        roughness: 0.42,
      });
      addBox(g, 1.18, 0.42, 0.05, welcomeMat, 0, 1.56, -0.44);
      break;
    }

    case 'world_map': {
      const credenza = cloneGlb('sideTableDrawers', 1.05, [0, 0, -0.18], 0);
      if (credenza) g.add(credenza);
      const p = cloneGlb('plantSmall2', 0.78, [0.34, 0.74, -0.18], 0);
      if (p) g.add(p);
      // Framed world map standing neatly at back edge
      addBox(g, 1.32, 0.82, 0.05, walnutMat(), 0, 1.46, -0.46);
      const mapMat = new THREE.MeshStandardMaterial({ map: getWorldMapTexture(), roughness: 0.55 });
      addBox(g, 1.22, 0.72, 0.02, mapMat, 0, 1.46, -0.425);
      break;
    }

    case 'potted_plant': {
      const pl = cloneGlb('pottedPlant', 1.15, [0, 0, 0], 0);
      if (pl) g.add(pl);
      break;
    }

    case 'small_plant': {
      const pl = cloneGlb('plantSmall1', 1.25, [0, 0, 0], 0);
      if (pl) g.add(pl);
      break;
    }

    case 'floor_lamp': {
      const lm = cloneGlb('lampRoundFloor', 1.05, [0, 0, 0], 0);
      if (lm) g.add(lm);
      const bulbMat = mat('floorLampBulb', () => new THREE.MeshStandardMaterial({
        color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.8, roughness: 0.25,
      }));
      emissives.push(bulbMat);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), bulbMat);
      glow.position.set(0, 1.48, 0);
      g.add(glow);
      break;
    }

    case 'filing_cabinet': {
      // Heavy steel office safe / filing cabinet with crisp metallic rim & dial
      addBox(g, 0.80, 0.96, 0.74, darkMetalMat(), 0, 0.48, 0);
      addBox(g, 0.84, 0.05, 0.78, silverMat(), 0, 0.96, 0);
      addBox(g, 0.64, 0.78, 0.05, mat('safeDoor', () => new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.38, metalness: 0.45 })), 0, 0.48, 0.36);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), silverMat());
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0.12, 0.52, 0.40);
      g.add(dial);
      addBox(g, 0.06, 0.24, 0.05, silverMat(), -0.18, 0.52, 0.40);
      const books = cloneGlb('books', 0.9, [-0.12, 0.985, 0], 0.3);
      if (books) g.add(books);
      break;
    }

    case 'podcast_studio': {
      // 2x1 Creator Podcast & Livestream desk with ring light, dual boom mics & acoustic foam
      addBox(g, 2.35, 0.08, 0.95, walnutMat(), 0, 0.74, -0.06);
      for (const lx of [-1.05, 1.05]) addBox(g, 0.08, 0.74, 0.82, darkMetalMat(), lx, 0.37, -0.06);
      const ringMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 1.4, roughness: 0.2 });
      emissives.push(ringMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 10, 22), ringMat);
      ring.position.set(0, 1.38, -0.34);
      g.add(ring);
      addBox(g, 0.04, 0.42, 0.04, darkMetalMat(), 0, 0.98, -0.34);
      // Dual podcast condenser mics on boom arms
      for (const mx of [-0.55, 0.55]) {
        addBox(g, 0.03, 0.36, 0.03, darkMetalMat(), mx, 0.96, -0.12);
        const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), silverMat());
        mic.position.set(mx, 1.15, -0.04);
        g.add(mic);
      }
      addBox(g, 0.65, 0.08, 0.32, darkMetalMat(), 0, 0.80, -0.05);
      const c1 = cloneGlb('chairDesk', 0.92, [-0.5, 0, 0.46], Math.PI);
      const c2 = cloneGlb('chairDesk', 0.92, [0.5, 0, 0.46], Math.PI);
      if (c1) g.add(c1);
      if (c2) g.add(c2);
      break;
    }

    case 'vr_pod': {
      // 2x1 Futuristic VR / AI Experimentation Pod with glowing cyan floor ring & dual towers
      addBox(g, 2.55, 0.12, 1.25, darkMetalMat(), 0, 0.06, 0);
      const neonMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.4, roughness: 0.2 });
      emissives.push(neonMat);
      leds.push({ mat: neonMat, phase: 1.2 });
      addBox(g, 2.42, 0.04, 1.14, neonMat, 0, 0.13, 0);
      for (const sx of [-1.08, 1.08]) {
        addBox(g, 0.22, 1.65, 0.28, darkMetalMat(), sx, 0.88, -0.36);
        addBox(g, 0.06, 1.32, 0.06, neonMat, sx, 0.88, -0.20);
      }
      addBox(g, 2.38, 0.12, 0.34, darkMetalMat(), 0, 1.68, -0.36);
      addBox(g, 1.4, 0.72, 0.05, screenMat, 0, 1.12, -0.44);
      const vrChair = cloneGlb('loungeDesignChair', 0.85, [0, 0.12, 0.12], Math.PI);
      if (vrChair) g.add(vrChair);
      break;
    }

    case 'printer_hub': {
      // 1x1 Industrial 3D Printer & Prototype Station
      addBox(g, 0.96, 0.68, 0.86, creamMat(), 0, 0.34, 0);
      addBox(g, 0.84, 0.78, 0.74, darkMetalMat(), 0, 1.07, 0);
      addBox(g, 0.72, 0.62, 0.68, glassMat(), 0, 1.07, 0.04);
      const laserMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 1.5 });
      leds.push({ mat: laserMat, phase: 2.4 });
      addBox(g, 0.26, 0.24, 0.26, laserMat, 0, 0.88, 0);
      break;
    }

    case 'arcade_cabinet': {
      // 1x1 Retro Neon Arcade Machine
      const cabMat = mat('arcadeBlue', () => new THREE.MeshStandardMaterial({ color: '#4f46e5', roughness: 0.42 }));
      addBox(g, 0.78, 1.72, 0.74, cabMat, 0, 0.86, -0.05);
      addBox(g, 0.68, 0.44, 0.05, screenMat, 0, 1.18, 0.31);
      const marqueeMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#ec4899', emissiveIntensity: 1.3 });
      emissives.push(marqueeMat);
      addBox(g, 0.72, 0.20, 0.08, marqueeMat, 0, 1.62, 0.34);
      addBox(g, 0.74, 0.12, 0.32, darkMetalMat(), 0, 0.86, 0.38);
      break;
    }

    case 'pingpong_table': {
      // 2x1 Vivid Cobalt Table Tennis Table with white court lines & center net!
      const ttMat = mat('pingpong', () => new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.48 }));
      addBox(g, 2.42, 0.07, 1.24, ttMat, 0, 0.76, 0);
      addBox(g, 2.38, 0.012, 0.04, creamMat(), 0, 0.80, 0);
      addBox(g, 0.04, 0.18, 1.28, creamMat(), 0, 0.88, 0);
      for (const [lx, lz] of [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]]) {
        addBox(g, 0.07, 0.74, 0.07, darkMetalMat(), lx, 0.37, lz);
      }
      break;
    }

    case 'nap_pod': {
      // 2x1 Futuristic White & Sky-Blue Silicon Valley Nap Pod
      addBox(g, 2.25, 0.22, 1.02, creamMat(), 0, 0.11, 0);
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.54, 0.54, 2.15, 16, 1, false, 0, Math.PI),
        creamMat(),
      );
      shell.rotation.z = Math.PI / 2;
      shell.position.set(0, 0.22, -0.02);
      g.add(shell);
      const cushionMat = mat('napCushion', () => new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.75 }));
      addBox(g, 1.92, 0.18, 0.82, cushionMat, 0, 0.28, 0.05);
      addBox(g, 0.36, 0.14, 0.62, creamMat(), -0.72, 0.40, 0.05);
      break;
    }

    case 'mini_bar': {
      // 2x1 Warm Cocktail & Boba Bar Counter with overhead neon shelf
      addBox(g, 2.36, 0.96, 0.72, walnutMat(), 0, 0.48, 0.08);
      addBox(g, 2.46, 0.08, 0.84, creamMat(), 0, 0.98, 0.08);
      const neonAmber = new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.2 });
      emissives.push(neonAmber);
      addBox(g, 2.2, 0.06, 0.06, neonAmber, 0, 0.14, 0.46);
      for (const sx of [-0.72, 0, 0.72]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.64, 10), darkMetalMat());
        stool.position.set(sx, 0.32, 0.58);
        g.add(stool);
      }
      const bottleCols = ['#ef4444', '#22c55e', '#f59e0b', '#38bdf8', '#ec4899'];
      bottleCols.forEach((c, idx) => {
        const b = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.06, 0.28, 8),
          new THREE.MeshStandardMaterial({ color: c, roughness: 0.25 }),
        );
        b.position.set(-0.75 + idx * 0.38, 1.15, -0.05);
        g.add(b);
      });
      break;
    }

    case 'aquarium_wall': {
      // 2x1 Glowing Coral Reef Aquarium Wall!
      addBox(g, 2.48, 0.56, 0.72, walnutMat(), 0, 0.28, 0);
      const tankWaterMat = new THREE.MeshStandardMaterial({
        color: '#06b6d4', emissive: '#0891b2', emissiveIntensity: 0.75, transparent: true, opacity: 0.82, roughness: 0.12,
      });
      emissives.push(tankWaterMat);
      addBox(g, 2.34, 1.08, 0.60, tankWaterMat, 0, 1.10, 0);
      addBox(g, 2.48, 0.12, 0.72, darkMetalMat(), 0, 1.68, 0);
      // Bright coral & tropical fish accents inside tank
      const fishCols = ['#f97316', '#facc15', '#ec4899', '#fb7185'];
      fishCols.forEach((c, idx) => {
        const fish = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 8, 6),
          new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.45 }),
        );
        fish.scale.set(1.5, 0.9, 0.6);
        fish.position.set(-0.72 + idx * 0.48, 0.95 + (idx % 2) * 0.28, 0.05);
        g.add(fish);
      });
      break;
    }

    default: {
      addBox(g, 0.8, 0.8, 0.8, oakMat(), 0, 0.4, 0);
    }
  }

  g.userData.animatedLeds = leds;
  g.userData.emissiveMats = emissives;
  return g;
}

// --- 18 Outdoor Campus Landscaping 3D Builders (placeable anywhere on 32x32 grass!) ---

export function createLandscapeMesh(type) {
  const g = new THREE.Group();
  const stoneMat = mat('landStone', () => new THREE.MeshStandardMaterial({ color: '#e7e2d8', roughness: 0.82 }));
  const grassDark = mat('landLeafDark', () => new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.84, flatShading: true }));
  const grassBright = mat('landLeafBright', () => new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.82, flatShading: true }));
  const trunkMat = mat('landTrunk', () => new THREE.MeshStandardMaterial({ color: '#7c5534', roughness: 0.88 }));
  const waterPoolMat = mat('landWater', () => new THREE.MeshStandardMaterial({
    color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.25, roughness: 0.14, metalness: 0.15,
  }));

  switch (type) {
    case 'land_palm': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 2.8, 7), trunkMat);
      trunk.position.set(0, 1.4, 0);
      trunk.rotation.z = 0.08;
      trunk.castShadow = true;
      g.add(trunk);
      const crown = new THREE.Group();
      crown.position.set(0.22, 2.75, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.25), i % 2 ? grassBright : grassDark);
        frond.position.set(Math.sin(a) * 0.55, -0.06, Math.cos(a) * 0.55);
        frond.rotation.y = a;
        frond.rotation.x = 0.36;
        crown.add(frond);
      }
      g.add(crown);
      g.userData.swayCrown = crown;
      break;
    }

    case 'land_sakura': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.5, 7), trunkMat);
      trunk.position.y = 0.75;
      trunk.castShadow = true;
      g.add(trunk);
      const pink1 = mat('sakura1', () => new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.78, flatShading: true }));
      const pink2 = mat('sakura2', () => new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.78, flatShading: true }));
      for (const [cx, cy, cz, r, m] of [[0, 2.05, 0, 0.85, pink1], [-0.45, 1.75, 0.25, 0.58, pink2], [0.46, 1.82, -0.22, 0.62, pink1]]) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), m);
        puff.position.set(cx, cy, cz);
        g.add(puff);
      }
      break;
    }

    case 'land_pine': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.4, 7), trunkMat);
      trunk.position.y = 0.7;
      trunk.castShadow = true;
      g.add(trunk);
      for (const [cx, cy, cz, r] of [[0, 1.95, 0, 0.82], [-0.42, 1.55, 0.28, 0.56], [0.42, 1.62, -0.24, 0.58]]) {
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), grassBright);
        c.position.set(cx, cy, cz);
        g.add(c);
      }
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), stoneMat);
      rock.position.set(0.45, 0.16, 0.38);
      rock.scale.set(1.3, 0.7, 1.0);
      g.add(rock);
      break;
    }

    case 'land_flowerbed': {
      addBox(g, 2.85, 0.28, 1.15, stoneMat, 0, 0.14, 0);
      addBox(g, 2.62, 0.12, 0.94, grassDark, 0, 0.28, 0);
      const flCols = ['#f43f5e', '#facc15', '#ec4899', '#a855f7', '#fb923c', '#38bdf8'];
      for (let i = 0; i < 12; i++) {
        const fx = -1.08 + (i % 6) * 0.43;
        const fz = i < 6 ? -0.22 : 0.22;
        const fl = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({ color: flCols[i % flCols.length], roughness: 0.65 }),
        );
        fl.position.set(fx, 0.42, fz);
        g.add(fl);
      }
      break;
    }

    case 'land_hedge': {
      addBox(g, 1.52, 0.22, 0.62, stoneMat, 0, 0.11, 0);
      addBox(g, 1.46, 0.62, 0.56, grassDark, 0, 0.52, 0);
      break;
    }

    case 'land_pool': {
      // 3x2 Resort Swimming Pool + Loungers + Beach Umbrella!
      addBox(g, 4.55, 0.18, 2.95, stoneMat, 0, 0.09, 0);
      addBox(g, 3.65, 0.16, 2.15, waterPoolMat, -0.22, 0.12, 0);
      // Twin crisp white sun loungers on right deck
      for (const lz of [-0.58, 0.58]) {
        addBox(g, 0.72, 0.14, 0.46, oakMat(), 1.85, 0.24, lz);
        addBox(g, 0.62, 0.07, 0.38, creamMat(), 1.85, 0.34, lz);
      }
      // Corner turquoise beach umbrella
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), darkMetalMat());
      pole.position.set(1.85, 1.05, 0);
      g.add(pole);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.36, 8), new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.6 }));
      umb.position.set(1.85, 2.02, 0);
      g.add(umb);
      break;
    }

    case 'land_koi': {
      // 2x2 Zen Koi Pond with Red Arched Japanese Bridge & Orange Koi Fish!
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.56, 0.22, 16), stoneMat);
      rim.position.y = 0.11;
      g.add(rim);
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.16, 16), waterPoolMat);
      pond.position.y = 0.16;
      g.add(pond);
      const redWood = mat('koiBridge', () => new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 }));
      addBox(g, 2.45, 0.12, 0.72, redWood, 0, 0.38, 0);
      for (const rz of [-0.34, 0.34]) addBox(g, 2.42, 0.28, 0.06, redWood, 0, 0.54, rz);
      for (const [kx, kz] of [[-0.55, -0.62], [0.48, 0.66], [-0.22, 0.72]]) {
        const koi = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.3 }));
        koi.scale.set(1.8, 0.7, 0.8);
        koi.position.set(kx, 0.24, kz);
        g.add(koi);
      }
      break;
    }

    case 'land_fountain': {
      // 2x2 Illuminated Architectural 2-Tier Fountain
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.52, 0.34, 16), stoneMat);
      basin.position.y = 0.17;
      g.add(basin);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.18, 16), waterPoolMat);
      water.position.y = 0.28;
      g.add(water);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.25, 12), stoneMat);
      col.position.y = 0.78;
      g.add(col);
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.35, 0.18, 12), stoneMat);
      dish.position.y = 1.15;
      g.add(dish);
      const jet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 0.65, transparent: true, opacity: 0.88 }));
      jet.position.y = 1.56;
      g.add(jet);
      break;
    }

    case 'land_gazebo': {
      // 2x2 Timber Café Pergola with Warm String Lights & Bistro Set
      addBox(g, 2.95, 0.12, 2.95, oakMat(), 0, 0.06, 0);
      for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
        addBox(g, 0.14, 2.2, 0.14, walnutMat(), px, 1.16, pz);
      }
      for (let i = -2; i <= 2; i++) addBox(g, 2.9, 0.09, 0.14, walnutMat(), 0, 2.26, i * 0.56);
      const bulbMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 1.2 });
      for (let i = -2; i <= 2; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), bulbMat);
        b.position.set(i * 0.58, 2.12, 1.3);
        g.add(b);
      }
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 12), creamMat());
      tbl.position.set(0, 0.78, 0);
      g.add(tbl);
      addBox(g, 0.12, 0.72, 0.12, darkMetalMat(), 0, 0.42, 0);
      break;
    }

    case 'land_bench_lamp': {
      addBox(g, 1.15, 0.08, 0.44, oakMat(), -0.1, 0.44, 0.18);
      addBox(g, 1.15, 0.36, 0.07, oakMat(), -0.1, 0.66, -0.02);
      for (const lx of [-0.55, 0.35]) addBox(g, 0.08, 0.44, 0.42, darkMetalMat(), lx, 0.22, 0.18);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.1, 8), darkMetalMat());
      post.position.set(0.52, 1.05, -0.24);
      g.add(post);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fbbf24', emissiveIntensity: 1.4 }));
      globe.position.set(0.52, 2.18, -0.24);
      g.add(globe);
      break;
    }

    case 'land_pickleball': {
      // 3x2 Vivid Coastal Pickleball / Mini-Tennis Court!
      const courtOuter = mat('pbOuter', () => new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.78 }));
      const courtInner = mat('pbInner', () => new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.72 }));
      addBox(g, 4.65, 0.08, 3.05, courtOuter, 0, 0.04, 0);
      addBox(g, 3.85, 0.02, 2.25, courtInner, 0, 0.09, 0);
      addBox(g, 3.85, 0.025, 0.05, creamMat(), 0, 0.10, -1.12);
      addBox(g, 3.85, 0.025, 0.05, creamMat(), 0, 0.10, 1.12);
      // Center net
      addBox(g, 0.05, 0.62, 2.42, creamMat(), 0, 0.36, 0);
      for (const nz of [-1.22, 1.22]) addBox(g, 0.09, 0.72, 0.09, darkMetalMat(), 0, 0.38, nz);
      break;
    }

    case 'land_stage': {
      // 3x2 Outdoor Event & Concert Stage with Glowing LED Backdrop!
      addBox(g, 4.5, 0.45, 2.8, darkMetalMat(), 0, 0.225, 0);
      for (const [px, pz] of [[-2.1, -1.2], [2.1, -1.2], [-2.1, 1.1], [2.1, 1.1]]) {
        addBox(g, 0.16, 2.6, 0.16, silverMat(), px, 1.65, pz);
      }
      addBox(g, 4.4, 0.22, 2.5, darkMetalMat(), 0, 2.95, -0.05);
      const ledBg = new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#a855f7', emissiveIntensity: 1.1, roughness: 0.25 });
      addBox(g, 3.6, 1.65, 0.12, ledBg, 0, 1.55, -1.12);
      for (const sx of [-1.75, 1.75]) addBox(g, 0.55, 0.95, 0.52, darkMetalMat(), sx, 0.92, 0.75);
      break;
    }

    case 'land_bbq': {
      // 2x1 Outdoor BBQ Grill & Picnic Table + String Lights
      addBox(g, 2.85, 0.08, 1.35, stoneMat, 0, 0.04, 0);
      addBox(g, 1.05, 0.78, 0.62, darkMetalMat(), -0.72, 0.43, -0.15);
      const coals = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.5 });
      addBox(g, 0.76, 0.08, 0.42, coals, -0.72, 0.85, -0.15);
      addBox(g, 1.15, 0.08, 0.68, oakMat(), 0.65, 0.72, 0.05);
      addBox(g, 1.15, 0.08, 0.24, oakMat(), 0.65, 0.42, -0.45);
      addBox(g, 1.15, 0.08, 0.24, oakMat(), 0.65, 0.42, 0.52);
      break;
    }

    case 'land_paver': {
      addBox(g, 1.54, 0.06, 1.54, stoneMat, 0, 0.03, 0);
      addBox(g, 1.32, 0.02, 1.32, creamMat(), 0, 0.065, 0);
      break;
    }

    case 'land_statue': {
      // 2x2 Golden Unicorn / Tech Monument on Marble Plinth
      addBox(g, 2.6, 0.34, 2.6, stoneMat, 0, 0.17, 0);
      addBox(g, 1.85, 0.65, 1.85, creamMat(), 0, 0.66, 0);
      const sculp = new THREE.Mesh(new THREE.OctahedronGeometry(0.88, 0), goldMat());
      sculp.position.y = 2.05;
      sculp.scale.set(0.85, 1.35, 0.85);
      sculp.castShadow = true;
      g.add(sculp);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 10, 24), goldMat());
      ring.position.y = 2.05;
      ring.rotation.x = 0.55;
      g.add(ring);
      g.userData.spinPart = ring;
      break;
    }

    case 'land_supercar': {
      // 2x1 Spotlighted Glass Supercar Showcase Pad
      addBox(g, 2.9, 0.22, 1.45, darkMetalMat(), 0, 0.11, 0);
      const edgeGlow = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.2 });
      addBox(g, 2.78, 0.05, 1.35, edgeGlow, 0, 0.23, 0);
      const carBodyMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.18, metalness: 0.72 });
      addBox(g, 2.15, 0.38, 0.96, carBodyMat, 0, 0.48, 0);
      addBox(g, 1.15, 0.30, 0.82, glassMat(), -0.1, 0.78, 0);
      for (const [wx, wz] of [[-0.68, -0.48], [0.68, -0.48], [-0.68, 0.48], [0.68, 0.48]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), darkMetalMat());
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        g.add(w);
      }
      break;
    }

    case 'land_billboard': {
      // 2x1 Giant Glowing Corporate LED Billboard
      for (const px of [-0.95, 0.95]) addBox(g, 0.16, 2.2, 0.16, darkMetalMat(), px, 1.1, 0);
      addBox(g, 2.85, 1.42, 0.18, darkMetalMat(), 0, 2.18, 0);
      const screenTex = getSignTexture('THIRD’S EMPIRE', 'VŨNG TÀU TECH & RESORT');
      const scrMat = new THREE.MeshStandardMaterial({
        map: screenTex, emissive: '#ffffff', emissiveMap: screenTex, emissiveIntensity: 0.72, roughness: 0.25,
      });
      addBox(g, 2.68, 1.24, 0.05, scrMat, 0, 2.18, 0.10);
      break;
    }

    case 'land_solar_tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 2.0, 8), silverMat());
      trunk.position.y = 1.0;
      g.add(trunk);
      const panelMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', emissive: '#1d4ed8', emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.65 });
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.58), panelMat);
        leaf.position.set(Math.cos(a) * 0.48, 2.05, Math.sin(a) * 0.48);
        leaf.rotation.y = -a;
        leaf.rotation.z = 0.22;
        g.add(leaf);
      }
      break;
    }

    default: {
      addBox(g, 1.0, 0.6, 1.0, grassBright, 0, 0.3, 0);
    }
  }

  return g;
}



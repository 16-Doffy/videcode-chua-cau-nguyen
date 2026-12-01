// Third's Office — CC0 GLB asset loader, normalizer & custom PBR hero props.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../zoo/vendor/GLTFLoader.js';
import * as SkeletonUtils from '../zoo/vendor/SkeletonUtils.js';

const FURNITURE_GLBS = [
  'desk', 'deskCorner', 'chairDesk', 'chairModernCushion', 'chairCushion',
  'computerScreen', 'computerKeyboard', 'computerMouse', 'laptop', 'televisionModern',
  'bookcaseClosedWide', 'bookcaseOpen', 'books', 'sideTableDrawers',
  'loungeDesignSofa', 'loungeSofa', 'loungeDesignChair', 'tableCoffeeGlass',
  'table', 'tableRound', 'pottedPlant', 'plantSmall1', 'plantSmall2',
  'kitchenCoffeeMachine', 'kitchenFridge', 'lampRoundFloor', 'trashcan', 'rugRectangle',
];

const CHARACTER_GLBS = [
  'character-male-a', 'character-male-b', 'character-male-c', 'character-male-d',
  'character-female-a', 'character-female-b', 'character-female-c', 'character-female-d',
];

const furnBank = new Map();
const charBank = new Map();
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
  const total = FURNITURE_GLBS.length + CHARACTER_GLBS.length;
  let loaded = 0;

  const loadOne = (url) => new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => {
        loaded++;
        if (onProgress) onProgress(loaded, total);
        resolve(gltf);
      },
      undefined,
      (err) => {
        console.warn('GLB load failed:', url, err);
        loaded++;
        if (onProgress) onProgress(loaded, total);
        resolve(null);
      },
    );
  });

  await Promise.all([
    ...FURNITURE_GLBS.map(async (name) => {
      const gltf = await loadOne(`./models/furniture/${name}.glb`);
      if (gltf) furnBank.set(name, normalizeFurnitureScene(gltf.scene));
    }),
    ...CHARACTER_GLBS.map(async (name) => {
      const gltf = await loadOne(`./models/characters/${name}.glb`);
      if (gltf) {
        gltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material) {
              obj.material.roughness = 0.72;
              obj.material.metalness = 0.05;
            }
          }
        });
        charBank.set(name, { scene: gltf.scene, animations: gltf.animations || [] });
      }
    }),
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

    default: {
      addBox(g, 0.8, 0.8, 0.8, oakMat(), 0, 0.4, 0);
    }
  }

  g.userData.animatedLeds = leds;
  g.userData.emissiveMats = emissives;
  return g;
}

// --- Animated 3D Staff Character Instance ---

export function createCharacterInstance(modelName, roleColor = '#3b82f6') {
  const entry = charBank.get(modelName) || charBank.values().next().value;
  const wrapper = new THREE.Group();

  // Role indicator ring softly resting at feet
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.34, 24),
    new THREE.MeshBasicMaterial({ color: roleColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  wrapper.add(ring);

  if (!entry) {
    // Graceful fallback stylized pawn if GLB failed
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 6, 12), new THREE.MeshStandardMaterial({ color: roleColor }));
    body.position.y = 0.55;
    body.castShadow = true;
    wrapper.add(body);
    return {
      group: wrapper,
      ring,
      play: () => {},
      update: () => {},
    };
  }

  const clone = SkeletonUtils.clone(entry.scene);
  clone.scale.setScalar(1.32); // ~1.28m mini-figure matching diorama desks
  wrapper.add(clone);

  const mixer = new THREE.AnimationMixer(clone);
  const clips = new Map();
  for (const clip of entry.animations) {
    clips.set(clip.name, mixer.clipAction(clip));
  }

  let currentName = null;
  let currentAction = null;

  function play(name, timeScale = 1.0) {
    const targetName = clips.has(name) ? name : (clips.has('idle') ? 'idle' : null);
    if (!targetName) return;
    const nextAction = clips.get(targetName);
    nextAction.timeScale = timeScale;
    if (currentName === targetName) return;
    nextAction.reset().fadeIn(0.22).play();
    if (currentAction) currentAction.fadeOut(0.22);
    currentName = targetName;
    currentAction = nextAction;
  }

  play('idle', 1.0);

  return {
    group: wrapper,
    ring,
    play,
    update(dt) {
      mixer.update(dt);
    },
  };
}

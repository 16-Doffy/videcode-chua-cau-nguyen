// Shared PBR Realism Toolkit: Procedural Sky IBL (PMREM), PBR Surface Textures,
// Multi-Branch Procedural Trees (ez-tree inspired), Sculpted Boulders, Animated Water & Articulated Humans.
import * as THREE from '../vendor/three.module.min.js';

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// 1. Procedural HDR-Style Sky IBL Environment Map (PMREMGenerator)
//    Gives realistic sky/sun/ground reflections on glass, water, cars & .glb models!
// ============================================================================
const iblCache = new WeakMap(); // renderer -> Map(mode -> WebGLRenderTarget)

export function applySkyIBL(renderer, scene, mode = 'day') {
  if (!renderer || !scene) return;
  let byMode = iblCache.get(renderer);
  if (!byMode) {
    byMode = new Map();
    iblCache.set(renderer, byMode);
  }
  if (!byMode.has(mode)) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const palettes = {
      day:     { top: '#5fa8e6', mid: '#d8eefc', ground: '#9e8f76', sun: '#fff8e1', sunPos: [22, 26, 18], sunInt: 3.4 },
      cloudy:  { top: '#8da3b8', mid: '#cdd8e2', ground: '#7f847c', sun: '#eef4fa', sunPos: [18, 28, 12], sunInt: 1.8 },
      rain:    { top: '#4f6278', mid: '#8fa2b5', ground: '#535e66', sun: '#cbd5e1', sunPos: [12, 26, 10], sunInt: 1.2 },
      sunset:  { top: '#4a5d8c', mid: '#f2a97e', ground: '#6d5144', sun: '#ffd089', sunPos: [26, 11, 20], sunInt: 3.2 },
      night:   { top: '#0b1428', mid: '#1e2f52', ground: '#151c29', sun: '#93c5fd', sunPos: [-18, 22, 16], sunInt: 1.3 },
      zoo_day: { top: '#4fa3df', mid: '#d5f0fa', ground: '#6c8d52', sun: '#fff7d6', sunPos: [22, 28, 16], sunInt: 3.2 },
    };
    const p = palettes[mode] || palettes.day;

    // Photorealistic procedural atmospheric sky dome with sunlit cumulus clouds, sun corona & ocean bounce
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, p.top);
    grad.addColorStop(0.40, p.mid);
    grad.addColorStop(0.50, mode === 'sunset' ? '#ffd7a1' : mode === 'night' ? '#243a63' : '#f2f9ff');
    grad.addColorStop(0.54, p.ground);
    grad.addColorStop(1.0, p.ground);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    const skyRnd = mulberry32(mode.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 19));
    if (mode === 'night') {
      // Crisp night stars + warm Vung Tau coastal skyline glow along horizon
      const horizGlow = ctx.createLinearGradient(0, 108, 0, 134);
      horizGlow.addColorStop(0, 'rgba(245, 158, 11, 0)');
      horizGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.28)');
      horizGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = horizGlow;
      ctx.fillRect(0, 108, 512, 26);
      for (let i = 0; i < 160; i++) {
        const sx = skyRnd() * 512;
        const sy = skyRnd() * 102;
        const sr = 0.6 + skyRnd() * 1.1;
        ctx.fillStyle = `rgba(226, 238, 255, ${0.35 + skyRnd() * 0.6})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Layered sunlit cumulus cloud bands for realistic reflections on glass, water & supercars
      const cloudCount = mode === 'rain' ? 70 : mode === 'cloudy' ? 56 : 36;
      for (let i = 0; i < cloudCount; i++) {
        const cx = skyRnd() * 512;
        const cy = 26 + skyRnd() * 88;
        const rx = 24 + skyRnd() * 58;
        const ry = 7 + skyRnd() * 16;
        const cg = ctx.createRadialGradient(cx, cy - ry * 0.25, rx * 0.12, cx, cy, rx);
        const col = mode === 'sunset' ? '255,222,184' : mode === 'rain' ? '156,174,192' : '255,255,255';
        const alpha = mode === 'rain' ? 0.34 : 0.42;
        cg.addColorStop(0, `rgba(${col},${alpha})`);
        cg.addColorStop(0.6, `rgba(${col},${alpha * 0.45})`);
        cg.addColorStop(1, `rgba(${col},0)`);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Luminous sun halo on sky hemisphere
      const sunX = 330;
      const sunY = mode === 'sunset' ? 112 : 68;
      const sg = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 72);
      sg.addColorStop(0, 'rgba(255,252,235,0.95)');
      sg.addColorStop(0.25, mode === 'sunset' ? 'rgba(255,196,112,0.55)' : 'rgba(255,248,220,0.42)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sunX - 75, sunY - 75, 150, 150);
    }

    const skyTex = new THREE.CanvasTexture(c);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.mapping = THREE.EquirectangularReflectionMapping;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide }),
    );
    envScene.add(dome);

    // Bright directional sun disc + soft bounce panels for crisp PBR specular highlights
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 12, 12),
      new THREE.MeshBasicMaterial({ color: p.sun }),
    );
    sunDisc.position.set(...p.sunPos);
    envScene.add(sunDisc);

    const fillPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 14),
      new THREE.MeshBasicMaterial({ color: p.mid, side: THREE.DoubleSide }),
    );
    fillPanel.position.set(-18, 12, -16);
    fillPanel.lookAt(0, 0, 0);
    envScene.add(fillPanel);

    const rt = pmrem.fromScene(envScene, 0.032);
    skyTex.dispose();
    dome.geometry.dispose();
    dome.material.dispose();
    sunDisc.geometry.dispose();
    sunDisc.material.dispose();
    fillPanel.geometry.dispose();
    fillPanel.material.dispose();
    pmrem.dispose();

    byMode.set(mode, rt);
  }
  scene.environment = byMode.get(mode).texture;
}

// ============================================================================
// 2. Procedural PBR Canvas Textures (Color + Bump Maps, Cached)
// ============================================================================
const texCache = new Map();

export function getPbrTexture(kind) {
  if (texCache.has(kind)) return texCache.get(kind);
  const c = document.createElement('canvas');
  const size = 256;
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(kind.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));

  if (kind === 'bark') {
    ctx.fillStyle = '#5e432b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 240; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const w = 2 + rnd() * 7;
      const h = 24 + rnd() * 70;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(34,22,12,0.42)' : 'rgba(128,96,65,0.28)';
      ctx.fillRect(x, y, w, h);
    }
  } else if (kind === 'timber') {
    ctx.fillStyle = '#9c6e44';
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      ctx.fillStyle = row % 2 === 0 ? 'rgba(255,244,224,0.08)' : 'rgba(42,24,10,0.09)';
      ctx.fillRect(0, y, size, 30);
      ctx.fillStyle = 'rgba(40,22,10,0.34)';
      ctx.fillRect(0, y + 30, size, 2);
      for (let g = 0; g < 18; g++) {
        ctx.fillStyle = 'rgba(65,38,16,0.12)';
        ctx.fillRect(0, y + rnd() * 28, size, 1.5);
      }
    }
  } else if (kind === 'stone') {
    ctx.fillStyle = '#8b8f92';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 1.5 + rnd() * 8;
      const shade = Math.floor(92 + rnd() * 95);
      ctx.fillStyle = `rgba(${shade},${shade},${shade - 4},0.28)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine natural fissures
    ctx.strokeStyle = 'rgba(45,48,52,0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      let sx = rnd() * size; let sy = rnd() * size;
      ctx.moveTo(sx, sy);
      for (let s = 0; s < 4; s++) {
        sx += (rnd() - 0.5) * 34;
        sy += (rnd() - 0.5) * 34;
        ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
  } else if (kind === 'thatch') {
    ctx.fillStyle = '#b48c4d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 520; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(218,185,112,0.45)' : 'rgba(104,74,30,0.38)';
      ctx.fillRect(x, y, 2.5, 16 + rnd() * 22);
    }
  } else if (kind === 'waterBump') {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const w = Math.sin(u * 4 + Math.cos(v * 3)) * 0.45
          + Math.sin(v * 6 + u * 2) * 0.35
          + Math.cos((u - v) * 5) * 0.2;
        const val = Math.max(0, Math.min(255, Math.floor(128 + w * 96)));
        ctx.fillStyle = `rgb(${val},${val},${val})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
  } else if (kind === 'paver') {
    ctx.fillStyle = '#d4cab6';
    ctx.fillRect(0, 0, size, size);
    const step = 32;
    for (let r = 0; r < size / step; r++) {
      const off = (r % 2) * 16;
      for (let col = -1; col <= size / step; col++) {
        const shade = 202 + Math.floor((rnd() - 0.5) * 26);
        ctx.fillStyle = `rgb(${shade},${shade - 8},${shade - 22})`;
        ctx.fillRect(col * step + off + 1, r * step + 1, step - 2, step - 2);
      }
    }
  } else if (kind === 'grassBump') {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1400; i++) {
      const v = Math.floor(85 + rnd() * 90);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rnd() * size, rnd() * size, 2, 5 + rnd() * 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (!kind.includes('Bump')) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(kind, tex);
  return tex;
}

// ============================================================================
// 2b. Photorealistic Nano Banana 3 PBR Texture Loader (Shared by Office & Zoo)
// ============================================================================
const PHOTO_PBR_FILES = {
  grass: './textures/pbr_grass.jpg',
  paver: './textures/pbr_paver.jpg',
  sand: './textures/pbr_sand.jpg',
  wood: './textures/pbr_wood.jpg',
  marble: './textures/pbr_marble.jpg',
  asphalt: './textures/pbr_asphalt.jpg',
};
const photoImgCache = new Map(); // kind -> Promise<HTMLImageElement | null>

export function loadPhotoPbrImage(kind) {
  if (photoImgCache.has(kind)) return photoImgCache.get(kind);
  const rel = PHOTO_PBR_FILES[kind];
  if (!rel || typeof Image === 'undefined') {
    const p = Promise.resolve(null);
    photoImgCache.set(kind, p);
    return p;
  }
  const url = new URL(rel, import.meta.url).href;
  const p = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  photoImgCache.set(kind, p);
  return p;
}

export function applyPhotoPbrMaterial(mat, kind, {
  repeatX = 1,
  repeatY = 1,
  bumpScale = 0.04,
  rotation = 0,
  anisotropy = 8,
  onReady = null,
} = {}) {
  if (!mat) return;
  loadPhotoPbrImage(kind).then((img) => {
    if (!img) return;
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (rotation) {
      tex.center.set(0.5, 0.5);
      tex.rotation = rotation;
    }
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;

    mat.map = tex;
    if (bumpScale > 0) {
      mat.bumpMap = tex;
      mat.bumpScale = bumpScale;
    }
    mat.needsUpdate = true;
    if (onReady) onReady(tex, img);
  });
}

// ============================================================================
// 3. Soft Additive Glow Halo (Realistic Night Streetlamp / Neon / Sun Bloom)
// ============================================================================
let haloTexCache = null;
export function createGlowHalo(color = '#fde68a', size = 2.6, opacity = 0.55) {
  if (!haloTexCache) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    haloTexCache = new THREE.CanvasTexture(c);
    haloTexCache.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.SpriteMaterial({
    map: haloTexCache,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  return sp;
}

// ============================================================================
// 4. Shared Realistic Materials Cache
// ============================================================================
let sharedMats = null;
function getSharedMats() {
  if (sharedMats) return sharedMats;
  const barkTex = getPbrTexture('bark');
  const stoneTex = getPbrTexture('stone');
  const timberTex = getPbrTexture('timber');
  const thatchTex = getPbrTexture('thatch');
  sharedMats = {
    bark: new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 0.06, roughness: 0.92 }),
    barkDark: new THREE.MeshStandardMaterial({ color: '#c4b4a2', map: barkTex, bumpMap: barkTex, bumpScale: 0.07, roughness: 0.94 }),
    bambooCulm: new THREE.MeshStandardMaterial({ color: '#7ea844', roughness: 0.52, metalness: 0.04 }),
    bambooRing: new THREE.MeshStandardMaterial({ color: '#537328', roughness: 0.65 }),
    timber: new THREE.MeshStandardMaterial({ map: timberTex, bumpMap: timberTex, bumpScale: 0.03, roughness: 0.72 }),
    thatch: new THREE.MeshStandardMaterial({ map: thatchTex, bumpMap: thatchTex, bumpScale: 0.06, roughness: 0.92 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: 0.08, roughness: 0.88 }),
    stoneSand: new THREE.MeshStandardMaterial({ color: '#c8ab82', map: stoneTex, bumpMap: stoneTex, bumpScale: 0.07, roughness: 0.9 }),
    stoneIce: new THREE.MeshPhysicalMaterial({ color: '#d8f1ff', roughness: 0.18, metalness: 0.05, clearcoat: 0.5, transparent: true, opacity: 0.92 }),
    moss: new THREE.MeshStandardMaterial({ color: '#567c3c', roughness: 0.95 }),
    coco: new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.78 }),
    leafCache: new Map(),
  };
  // Upgrade shared timber with Nano Banana 3 photorealistic wood grain asynchronously!
  applyPhotoPbrMaterial(sharedMats.timber, 'wood', { repeatX: 2, repeatY: 2, bumpScale: 0.035 });
  return sharedMats;
}

let treeGeos = null;
function getTreeGeos() {
  if (treeGeos) return treeGeos;
  treeGeos = {
    palmSeg: new THREE.CylinderGeometry(0.18, 0.22, 1.15, 7),
    palmCoco: new THREE.SphereGeometry(0.14, 7, 7),
    palmFrondIn: new THREE.BoxGeometry(1.35, 0.06, 0.42),
    palmFrondOut: new THREE.ConeGeometry(0.32, 1.45, 5),
    treeTrunk: new THREE.CylinderGeometry(0.16, 0.28, 2.2, 7),
    treeLimb: new THREE.CylinderGeometry(0.06, 0.12, 1.05, 6),
    treePuff: new THREE.DodecahedronGeometry(1.0, 1),
  };
  for (const geo of Object.values(treeGeos)) {
    geo.userData.shared = true;
  }
  return treeGeos;
}

function leafMat(hex) {
  const m = getSharedMats().leafCache;
  if (!m.has(hex)) {
    m.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.84, metalness: 0.02 }));
  }
  return m.get(hex);
}

// ============================================================================
// 5. Realistic Multi-Branch Procedural Trees (ez-tree inspired!)
// ============================================================================
export function createRealisticTree(kind = 'tropical', scale = 1, seed = 1) {
  const rnd = mulberry32(Math.floor(seed * 97 + 13));
  const M = getSharedMats();
  const g = new THREE.Group();

  if (kind === 'acacia') {
    // Savanna umbrella thorn: gnarled curved trunk -> 4 spreading fork limbs -> dappled flat-topped foliage pads
    const leanX = (rnd() - 0.5) * 0.25;
    const trunkH = 1.9 + rnd() * 0.4;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.26, trunkH, 8), M.bark);
    base.position.set(leanX * 0.4, trunkH / 2, 0);
    base.rotation.z = -leanX * 0.4;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const shades = ['#6d8c37', '#7fa141', '#5a782c', '#8cae49'];
    const branchCount = 4;
    for (let i = 0; i < branchCount; i++) {
      const a = (i / branchCount) * Math.PI * 2 + rnd() * 0.55;
      const bLen = 1.15 + rnd() * 0.45;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, bLen, 6), M.bark);
      const ex = leanX * 0.8 + Math.cos(a) * bLen * 0.65;
      const ez = Math.sin(a) * bLen * 0.65;
      const ey = trunkH + bLen * 0.55;
      limb.position.set(leanX * 0.6 + Math.cos(a) * bLen * 0.34, trunkH + bLen * 0.26, Math.sin(a) * bLen * 0.34);
      limb.rotation.z = -Math.cos(a) * 0.72;
      limb.rotation.x = Math.sin(a) * 0.72;
      limb.castShadow = true;
      g.add(limb);

      // Multi-lobe flat umbrella foliage pad
      for (let c = 0; c < 3; c++) {
        const rad = 0.72 + rnd() * 0.45;
        const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), leafMat(shades[(i + c) % shades.length]));
        pad.scale.set(1.35, 0.34 + rnd() * 0.1, 1.25);
        pad.position.set(ex + (rnd() - 0.5) * 0.65, ey + c * 0.14, ez + (rnd() - 0.5) * 0.65);
        pad.castShadow = true;
        pad.receiveShadow = true;
        g.add(pad);
      }
    }
    // Central sunlit crown cap
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), leafMat('#8eae4b'));
    cap.scale.set(1.5, 0.32, 1.4);
    cap.position.set(leanX * 0.7, trunkH + 0.95, 0);
    cap.castShadow = true;
    g.add(cap);
  } else if (kind === 'pine') {
    // Realistic multi-tier Alpine/Temperate conifer with irregular organic boughs
    const h = 3.2 + rnd() * 0.7;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.20, h * 0.72, 8), M.barkDark);
    trunk.position.y = h * 0.36;
    trunk.castShadow = true;
    g.add(trunk);

    const greens = ['#234f2c', '#2c6137', '#357040', '#275932'];
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const frac = t / (tiers - 1);
      const ty = 1.05 + frac * (h - 1.15);
      const baseR = (1.18 - frac * 0.76) * (0.94 + rnd() * 0.12);
      const coneH = 0.95 - frac * 0.22;
      const tier = new THREE.Mesh(new THREE.ConeGeometry(baseR, coneH, 9), leafMat(greens[t % greens.length]));
      tier.position.set((rnd() - 0.5) * 0.08, ty, (rnd() - 0.5) * 0.08);
      tier.rotation.y = t * 0.9;
      tier.castShadow = true;
      tier.receiveShadow = true;
      g.add(tier);
      // Organic needle bough tufts around lower tiers
      if (t < 3) {
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * Math.PI * 2 + t * 0.7;
          const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(baseR * 0.34, 0), leafMat(greens[(t + 1) % greens.length]));
          tuft.scale.set(1.1, 0.55, 1.1);
          tuft.position.set(Math.cos(ba) * baseR * 0.52, ty - 0.22, Math.sin(ba) * baseR * 0.52);
          tuft.castShadow = true;
          g.add(tuft);
        }
      }
    }
  } else if (kind === 'bamboo') {
    // Segmented bamboo grove with real internode rings & airy lance-leaf clusters
    const culms = 7;
    for (let i = 0; i < culms; i++) {
      const ch = 2.6 + rnd() * 1.9;
      const bx = (rnd() - 0.5) * 1.3;
      const bz = (rnd() - 0.5) * 1.3;
      const leanZ = (rnd() - 0.5) * 0.16;
      const leanX = (rnd() - 0.5) * 0.16;
      const stalk = new THREE.Group();
      stalk.position.set(bx, 0, bz);
      stalk.rotation.set(leanX, rnd() * 6, leanZ);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, ch, 7), M.bambooCulm);
      pole.position.y = ch / 2;
      pole.castShadow = true;
      stalk.add(pole);

      const segs = Math.floor(ch / 0.55);
      for (let s = 1; s < segs; s++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 5, 8), M.bambooRing);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = s * 0.55;
        stalk.add(ring);
      }

      // Delicate layered foliage clusters on upper half
      for (let l = 0; l < 4; l++) {
        const ly = ch * (0.58 + l * 0.12);
        const la = l * 1.7 + rnd();
        const cluster = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24 + rnd() * 0.12, 0),
          leafMat(l % 2 === 0 ? '#5c9638' : '#73ab46'),
        );
        cluster.scale.set(1.7, 0.36, 0.85);
        cluster.position.set(Math.cos(la) * 0.26, ly, Math.sin(la) * 0.26);
        cluster.rotation.y = la;
        cluster.castShadow = true;
        stalk.add(cluster);
      }
      g.add(stalk);
    }
  } else if (kind === 'palm') {
    // Realistic curved coastal coconut palm (shared geometries & smart shadow casters for 60fps!)
    const G = getTreeGeos();
    const lean = (rnd() - 0.5) * 0.28;
    const segs = 4;
    let y = 0; let ox = 0;
    for (let i = 0; i < segs; i++) {
      const rScale = 1 - i * 0.12;
      const h = 1.15;
      const seg = new THREE.Mesh(G.palmSeg, M.bark);
      seg.scale.set(rScale, 1, rScale);
      seg.position.set(ox + lean * i * 0.11, y + h / 2, 0);
      seg.rotation.z = -lean * (0.35 + i * 0.14);
      if (i === 0 || i === 2) seg.castShadow = true;
      g.add(seg);
      y += h * 0.94;
      ox += lean * 0.24;
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const coco = new THREE.Mesh(G.palmCoco, M.coco);
      coco.position.set(ox + Math.cos(a) * 0.18, y - 0.1, Math.sin(a) * 0.18);
      g.add(coco);
    }
    const crown = new THREE.Group();
    crown.position.set(ox, y + 0.04, 0);
    const frondColors = ['#2f7d40', '#3d8f4c', '#4a9e52'];
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
      const fg = new THREE.Group();
      fg.rotation.y = angle;
      const droop = i % 2 === 0 ? 0.15 : -0.1;
      const inner = new THREE.Mesh(G.palmFrondIn, leafMat(frondColors[i % 3]));
      inner.position.set(0.68, 0.18 + droop, 0);
      inner.rotation.z = 0.16 + droop * 0.4;
      if (i % 2 === 0) inner.castShadow = true;
      const outer = new THREE.Mesh(G.palmFrondOut, leafMat(frondColors[(i + 1) % 3]));
      outer.scale.set(1.0, 1.0, 0.18);
      outer.position.set(1.72, -0.02 + droop, 0);
      outer.rotation.z = -Math.PI * 0.66;
      fg.add(inner, outer);
      crown.add(fg);
    }
    g.add(crown);
    g.userData.crown = crown;
  } else {
    // Broadleaf coastal / park shade tree ('tropical'): shared geometries & 3 key shadow casters
    const G = getTreeGeos();
    const trunkH = 2.05 + rnd() * 0.35;
    const trunk = new THREE.Mesh(G.treeTrunk, M.bark);
    trunk.scale.set(1, trunkH / 2.2, 1);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const greens = ['#2f753a', '#3d8b46', '#4da152', '#266331', '#5eb05d'];
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI + rnd() * 0.9;
      const limb = new THREE.Mesh(G.treeLimb, M.bark);
      limb.position.set(Math.cos(a) * 0.32, trunkH + 0.22, Math.sin(a) * 0.32);
      limb.rotation.z = -Math.cos(a) * 0.55;
      limb.rotation.x = Math.sin(a) * 0.55;
      g.add(limb);
    }

    const clusters = [
      [0, trunkH + 1.32, 0, 1.08],
      [0.84, trunkH + 0.86, 0.34, 0.90],
      [-0.82, trunkH + 0.90, 0.40, 0.88],
      [0.24, trunkH + 0.88, -0.86, 0.86],
      [-0.46, trunkH + 1.15, -0.25, 0.82],
    ];
    clusters.forEach(([cx, cy, cz, cr], idx) => {
      const s = cr * (0.92 + rnd() * 0.16);
      const puff = new THREE.Mesh(
        G.treePuff,
        leafMat(greens[(idx + Math.floor(seed)) % greens.length]),
      );
      puff.position.set(cx + (rnd() - 0.5) * 0.2, cy, cz + (rnd() - 0.5) * 0.2);
      puff.scale.set(s * 1.08, s * 0.86, s * 1.05);
      if (idx < 2) puff.castShadow = true;
      puff.receiveShadow = true;
      g.add(puff);
    });
  }

  g.scale.setScalar(scale);
  return g;
}

// ============================================================================
// 6. Sculpted Multi-Lobe Natural Boulders
// ============================================================================
export function createRealisticRock(scale = 1, biome = 'temperate', seed = 1) {
  const rnd = mulberry32(Math.floor(seed * 53 + 7));
  const M = getSharedMats();
  const mat = biome === 'polar' ? M.stoneIce : biome === 'savanna' ? M.stoneSand : M.stone;
  const g = new THREE.Group();

  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), mat);
  main.scale.set(1.35, 0.68, 1.05);
  main.position.y = 0.28;
  main.rotation.set(rnd() * 0.5, rnd() * 6, rnd() * 0.4);
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  for (let i = 0; i < 2; i++) {
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + rnd() * 0.16, 1), mat);
    const a = i * 2.6 + rnd() * 1.1;
    sub.scale.set(1.2, 0.65, 0.95);
    sub.position.set(Math.cos(a) * 0.55, 0.16, Math.sin(a) * 0.48);
    sub.rotation.set(rnd(), rnd() * 6, rnd());
    sub.castShadow = true;
    sub.receiveShadow = true;
    g.add(sub);
  }

  if (biome === 'temperate' || biome === 'forest') {
    const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), M.moss);
    moss.scale.set(1.2, 0.18, 0.95);
    moss.position.set(0.1, 0.62, -0.05);
    g.add(moss);
  }

  g.scale.setScalar(scale);
  return g;
}

// ============================================================================
// 7. Articulated Realistic 3D Person (Swinging Arms/Legs, Clothing, Cap, Backpack)
// ============================================================================
const personMatCache = new Map();
function pMat(hex, rough = 0.78) {
  const k = `${hex}-${rough}`;
  if (!personMatCache.has(k)) {
    personMatCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough }));
  }
  return personMatCache.get(k);
}

const HAIR_COLORS = [0x231b16, 0x3b2a1e, 0x5c3e26, 0x1a1a1f, 0x7a512e];
const SKIN_COLORS = [0xf2cba6, 0xe8b991, 0xd8a37b, 0xf6d8bc];
const PANTS_COLORS = [0x2c3e50, 0x3f4e5a, 0x5c5346, 0x263238, 0x4b5563];

export function createRealisticPerson({ shirt = 0x3a7bd5, cap = null, seed = 1, backpack = false } = {}) {
  const rnd = mulberry32(Math.floor(seed * 131 + 19));
  const skin = SKIN_COLORS[Math.floor(rnd() * SKIN_COLORS.length)];
  const hair = HAIR_COLORS[Math.floor(rnd() * HAIR_COLORS.length)];
  const pants = cap ? 0x2b3630 : PANTS_COLORS[Math.floor(rnd() * PANTS_COLORS.length)];

  const g = new THREE.Group();

  // Articulated Legs
  const makeLeg = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx * 0.11, 0.56, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.056, 0.48, 7), pMat(pants, 0.85));
    thigh.position.y = -0.24;
    thigh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.21), pMat(0x27272a, 0.65));
    shoe.position.set(0, -0.51, 0.04);
    shoe.castShadow = true;
    piv.add(thigh, shoe);
    return piv;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  g.add(legL, legR);

  // Torso (keep child[2] or expose bodyMesh for Heatmap recoloring!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.52, 8), pMat(shirt, 0.78));
  torso.position.y = 0.82;
  torso.castShadow = true;
  g.add(torso);

  // Articulated Arms
  const makeArm = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx * 0.22, 1.02, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.22, 7), pMat(shirt, 0.78));
    sleeve.position.y = -0.10;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.26, 7), pMat(skin, 0.72));
    forearm.position.y = -0.32;
    forearm.castShadow = true;
    piv.add(sleeve, forearm);
    return piv;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  g.add(armL, armR);

  // Head + Hair or Ranger Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), pMat(skin, 0.68));
  head.castShadow = true;
  headGroup.add(head);

  if (cap) {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.185, 0.11, 10), pMat(cap, 0.7));
    crown.position.y = 0.12;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.19), pMat(cap, 0.7));
    brim.position.set(0, 0.08, 0.14);
    headGroup.add(crown, brim);
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      pMat(hair, 0.82),
    );
    hairCap.position.y = 0.02;
    hairCap.rotation.x = -0.22;
    headGroup.add(hairCap);
  }
  g.add(headGroup);

  if (backpack) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.14), pMat(0x52616b, 0.85));
    pack.position.set(0, 0.86, -0.20);
    pack.castShadow = true;
    g.add(pack);
  }

  g.userData.bodyMesh = torso;
  g.userData.anim = { legL, legR, armL, armR, head: headGroup };
  return g;
}

export function animatePersonWalk(personGroup, timeSec, seed = 0, moving = true) {
  const a = personGroup?.userData?.anim;
  if (!a) return;
  const sw = moving ? Math.sin(timeSec * 8.5 + seed) * 0.48 : 0;
  a.legL.rotation.x = sw;
  a.legR.rotation.x = -sw;
  a.armL.rotation.x = -sw * 0.72;
  a.armR.rotation.x = sw * 0.72;
}

// ============================================================================
// 8. Animated Realistic Water Helper
// ============================================================================
export function createAnimatedWaterMaterial({ color = '#249bb8', opacity = 0.90, repeatX = 8, repeatY = 8 } = {}) {
  const bump = getPbrTexture('waterBump').clone();
  bump.needsUpdate = true;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(repeatX, repeatY);
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.15,
    metalness: 0.18,
    bumpMap: bump,
    bumpScale: 0.08,
    transparent: opacity < 1,
    opacity,
  });
}

export function animateWaterMaterial(mat, dt, speedX = 0.032, speedY = 0.018) {
  if (!mat?.bumpMap) return;
  mat.bumpMap.offset.x = (mat.bumpMap.offset.x + dt * speedX) % 1;
  mat.bumpMap.offset.y = (mat.bumpMap.offset.y + dt * speedY) % 1;
}

export { getSharedMats };

// Third's Office — 3D Isometric Architectural HQ, Dynamic Corporate Campus & Vung Tau World Renderer (Three.js).
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../zoo/vendor/OrbitControls.js';
import {
  GRID, ROOMS, FURNITURE, LANDSCAPE, ROLES, CITY_PROPERTIES, CITY_PROPERTY_ORDER, LAND_PLOTS, LAND_PLOT_ORDER,
} from './data.js';
import {
  tileIndex, inBounds, getFloorGrid, getRoomAt, furnitureFootprint, canPlaceFurniture, canPlaceLandscape,
  previewRoomPaint, previewRoomClear, findFurnitureAt, findLandscapeAt, findMainEntrance, findElevatorTile,
  getPropertyIncome, getLandPlotIncome,
} from './sim.js';
import { preloadAllModels, createFurnitureMesh, createLandscapeMesh } from './models3d.js';
import { createChibiCharacter } from './chibi.js';
import {
  VungTauCity, cloneCityAsset, createPalmTree, createTropicalTree, makeSignTexture,
} from './vungtau.js';
import {
  applySkyIBL, applyPhotoPbrMaterial, loadPhotoPbrImage, createAnimatedWaterMaterial, animateWaterMaterial,
} from '../shared/realism.js';
import { VfxManager, WeatherSystem } from '../shared/vfx.js';
import { CeoRoamController } from './ceo_roam.js';

const T = GRID.TILE;
const HALF = (GRID.SIZE * T) / 2;
const EXT_WALL_H = 2.55;
const CUT_WALL_H = 0.56;
const CAMPUS_Y = -0.185; // Flush on top of Vung Tau HQ campus lawn

export function gridToWorld(gx, gz) {
  return {
    x: (gx + 0.5) * T - HALF,
    z: (gz + 0.5) * T - HALF,
  };
}

export function worldToGrid(wx, wz) {
  return {
    x: Math.floor((wx + HALF) / T),
    z: Math.floor((wz + HALF) / T),
  };
}

function disposeGroup(group) {
  while (group.children.length) {
    const c = group.children.pop();
    c.traverse?.((o) => {
      if (o.isMesh && o.geometry && !o.userData.sharedGeo && !o.geometry.userData?.shared) {
        o.geometry.dispose();
      }
    });
  }
}

function makeGridTileTexture({ fill = 'rgba(255,255,255,0.22)', border = 'rgba(255,255,255,0.92)', outer = 'rgba(15,23,42,0.55)', cross = false } = {}) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = fill;
  ctx.fillRect(6, 6, 116, 116);
  // Crisp dark outer halo + bright inner frame so tiles stay razor-sharp in BOTH Day & Night!
  ctx.strokeStyle = outer;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 116, 116);
  if (cross) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(28, 28); ctx.lineTo(100, 100);
    ctx.moveTo(100, 28); ctx.lineTo(28, 100);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural vibrant architectural floor textures so each of the 6 room types stands out unmistakably
function createRoomFloorTexture(roomId, baseHex, accentHex, trimHex = '#1e293b') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (roomId === 'ceo' || roomId === 'sales' || roomId === 'meeting') {
    const plankH = 32;
    for (let y = 0; y < 256; y += plankH) {
      ctx.fillStyle = y % 64 === 0 ? baseHex : accentHex;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, y, 256, plankH - 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(20, 18, 28, 0.16)';
      ctx.fillRect(0, y + plankH - 2, 256, 2);
      const vx = ((y / plankH) * 97 + 44) % 220;
      ctx.fillRect(vx, y, 2, plankH);
    }
    if (roomId === 'ceo') {
      // Subtle executive gold-tinted corner trim inlay
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.24)';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 240, 240);
    }
  } else if (roomId === 'dev') {
    // Crisp Cobalt Blue modular acoustic carpet tiles
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.42;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);
    ctx.strokeRect(130, 2, 124, 124);
    ctx.strokeRect(2, 130, 124, 124);
  } else if (roomId === 'lounge') {
    // Fresh Emerald ceramic lounge tile grid
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.35;
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        if (((x + y) / 64) % 2 === 0) ctx.fillRect(x, y, 64, 64);
      }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  } else {
    // Reception Warm Gold marble squares with refined light grout lines
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 256; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  }

  // Subtle architectural color frame along tile edge so rooms read cleanly
  ctx.strokeStyle = trimHex;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;

  // Upgrade room floor asynchronously with Nano Banana 3 photorealistic wood/marble grain
  // blended seamlessly with each room's signature architectural color!
  const photoKind = (roomId === 'ceo' || roomId === 'sales' || roomId === 'meeting') ? 'wood' : 'marble';
  loadPhotoPbrImage(photoKind).then((img) => {
    if (!img) return;
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 512, 512);
    // Preserve unmistakable room identity with architectural color glaze over real photo grain
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = photoKind === 'wood' ? 0.68 : 0.62;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 512, 512);
    g.restore();
    // Subtle luminous sheen + crisp architectural border
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = photoKind === 'wood' ? 0.14 : 0.22;
    g.fillStyle = accentHex;
    g.fillRect(0, 0, 512, 512);
    g.restore();
    if (roomId === 'ceo') {
      g.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      g.lineWidth = 6;
      g.strokeRect(12, 12, 488, 488);
    }
    g.strokeStyle = trimHex;
    g.globalAlpha = 0.22;
    g.lineWidth = 6;
    g.strokeRect(3, 3, 506, 506);
    tex.needsUpdate = true;
  });
  return tex;
}

function makeFasciaSignTexture(name, sub = 'TECH HEADQUARTERS · VŨNG TÀU', dark = true) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = dark ? '#1e293b' : '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  // Warm amber architectural accent bar on left
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(14, 22, 10, 84);
  ctx.fillStyle = dark ? '#ffffff' : '#0f172a';
  ctx.font = '800 42px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText((name || 'THIRD’S STUDIO').toUpperCase().slice(0, 18), 38, 52);
  ctx.fillStyle = dark ? '#93c5fd' : '#475569';
  ctx.font = '700 20px sans-serif';
  ctx.fillText(sub, 40, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function isRectEmpty(state, x0, z0, x1, z1) {
  const f1 = getFloorGrid(state, 1);
  if (!f1) return true;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!inBounds(x, z)) return false;
      if (f1[tileIndex(x, z)]) return false;
    }
  }
  return true;
}

function isCellClearOfRooms(state, gx, gz, pad = 1) {
  const f1 = getFloorGrid(state, 1);
  if (!inBounds(gx, gz) || (f1 && f1[tileIndex(gx, gz)])) return false;
  for (let dz = -pad; dz <= pad; dz++) {
    for (let dx = -pad; dx <= pad; dx++) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (inBounds(nx, nz) && f1 && f1[tileIndex(nx, nz)]) return false;
    }
  }
  return true;
}

export class OfficeWorld {
  constructor(container, popupLayer, callbacks = {}) {
    this.container = container;
    this.popupLayer = popupLayer;
    this.cb = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbe9ef');
    this.scene.fog = new THREE.Fog('#dbe9ef', 155, 345);

    // Orthographic Isometric Camera (wide near/far prevents clipping at low angles & high zoom)
    this.frustum = 20.5;
    this._viewW = Math.max(1, container.clientWidth);
    this._viewH = Math.max(1, container.clientHeight);
    const aspect = this._viewW / this._viewH;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustum * aspect) / 2,
      (this.frustum * aspect) / 2,
      this.frustum / 2,
      -this.frustum / 2,
      -180,
      420,
    );
    this.cameraAngleStep = 0; // 0..3 (auto-synced with free 360° orbit)
    this.targetCenter = new THREE.Vector3(0, 0.4, 0);
    this._projVec = new THREE.Vector3();
    this._panFwd = new THREE.Vector3();
    this._panRight = new THREE.Vector3();
    this._keysDown = new Set();
    this._shadowFrame = 0;
    this.perfMode = (() => {
      try { return localStorage.getItem('thirds_office_perf') || 'balanced'; } catch { return 'balanced'; }
    })();

    const wantCapture = new URLSearchParams(window.location.search).has('capture');
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.perfMode !== 'fast',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: wantCapture,
    });
    this.renderer.setSize(this._viewW, this._viewH);
    this.renderer.shadowMap.enabled = this.perfMode !== 'fast';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this._applyPixelRatio();
    container.appendChild(this.renderer.domElement);

    // Controls — Free 360° orbit, near top-down (4.5°) to low street vista (82°), wide zoom range
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.rotateSpeed = 0.85;
    this.controls.panSpeed = 1.05;
    this.controls.zoomSpeed = 1.15;
    this.controls.minZoom = 0.12;
    this.controls.maxZoom = 4.2;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.14;
    this.controls.screenSpacePanning = true;
    this.cutawayMode = true;
    this.userCutawayPref = true;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'close'; // 'close' | 'far'
    this.lightingMode = 'day';
    this.selectedPropertyId = null;
    this.selectedPlotId = null;
    this.selectedLandId = null;
    this.propertyPinEls = new Map();
    this._fireworkTimer = 0;
    this.resetCamera(false);

    // Lighting rig, Sky IBL, VFX/Weather & Vung Tau coastal city surround
    this.setupLights();
    applySkyIBL(this.renderer, this.scene, 'day');
    this.vfx = new VfxManager(this.scene, 380);
    this.weather = new WeatherSystem(this.scene, { area: 165, height: 50, dropCount: 650 });
    this.weatherMode = 'sunny';
    this.heatmapMode = false;
    this.vungTau = new VungTauCity(this.scene);
    this.ceoRoam = new CeoRoamController(this.scene, this.vfx, (spec) => {
      if (this.cb.onCollectPickup) this.cb.onCollectPickup(spec);
    });

    // World groups
    this.campusGroup = new THREE.Group();
    this.landscapeGroup = new THREE.Group();
    this.outerGridGroup = new THREE.Group();
    this.roomGroup = new THREE.Group();
    this.wallGroup = new THREE.Group();
    this.roofGroup = new THREE.Group();
    this.furnGroup = new THREE.Group();
    this.staffGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.heatmapGroup = new THREE.Group();
    this.heatmapGroup.visible = false;
    this.scene.add(
      this.campusGroup,
      this.landscapeGroup,
      this.outerGridGroup,
      this.roomGroup,
      this.wallGroup,
      this.roofGroup,
      this.furnGroup,
      this.staffGroup,
      this.overlayGroup,
      this.heatmapGroup,
    );
    this.landMeshes = new Map();
    this.landSpinParts = [];
    this.landSwayCrowns = [];

    // Reusable floor & architectural facade materials (upgraded with Nano Banana 3 PBR textures!)
    this.floorMats = {};
    for (const r of Object.values(ROOMS)) {
      const fTex = createRoomFloorTexture(r.id, r.floorColor, r.floorAccent, r.trimColor);
      const isMarble = r.id === 'reception' || r.id === 'lounge';
      const isWood = r.id === 'ceo' || r.id === 'sales' || r.id === 'meeting';
      this.floorMats[r.id] = new THREE.MeshStandardMaterial({
        map: fTex,
        bumpMap: fTex,
        bumpScale: isWood ? 0.032 : 0.022,
        roughness: isMarble ? 0.42 : isWood ? 0.58 : 0.76,
        metalness: isMarble ? 0.08 : 0.04,
      });
    }
    this.plinthGraniteMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.68 });
    this.slabEdgeMat = new THREE.MeshStandardMaterial({ color: '#e2d9cc', roughness: 0.72 });
    this.extStuccoMat = new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.78 });
    this.extDarkFrameMat = new THREE.MeshStandardMaterial({ color: '#273240', roughness: 0.36, metalness: 0.48 });
    this.cutCapMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.58 });
    this.wallCreamMat = new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.82 });
    this.wallWoodMat = new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.58 });
    this.wallWalnutMat = new THREE.MeshStandardMaterial({ color: '#8f623e', roughness: 0.54 });
    // Physical reflective architectural curtain-wall glass catching Sky IBL clouds & sunlight!
    this.extGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#a8d8f0', transparent: true, opacity: 0.38, roughness: 0.06, metalness: 0.12,
      clearcoat: 1.0, clearcoatRoughness: 0.05, reflectivity: 1.0, envMapIntensity: 1.6, depthWrite: false,
    });
    this.wallGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#cce6f6', transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.08,
      clearcoat: 0.9, clearcoatRoughness: 0.06, reflectivity: 0.95, envMapIntensity: 1.35, depthWrite: false,
    });
    this.roofDeckMat = new THREE.MeshStandardMaterial({ color: '#e2e6ea', roughness: 0.84 });
    this.solarMat = new THREE.MeshPhysicalMaterial({ color: '#173458', roughness: 0.18, metalness: 0.55, clearcoat: 0.8 });
    this.paverWalkMat = new THREE.MeshStandardMaterial({ color: '#f2ece1', roughness: 0.82 });
    this.asphaltMat = new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.84 });
    this.hedgeMat = new THREE.MeshStandardMaterial({ color: '#448244', roughness: 0.86 });
    this.deckWoodMat = new THREE.MeshStandardMaterial({ color: '#c89b6e', roughness: 0.64 });
    this.waterMat = createAnimatedWaterMaterial({ color: '#38bdf8', opacity: 0.92, repeatX: 3, repeatY: 2 });

    // Apply Nano Banana 3 photorealistic PBR albedo + bump maps to HQ architectural surfaces
    applyPhotoPbrMaterial(this.paverWalkMat, 'paver', { repeatX: 6, repeatY: 6, bumpScale: 0.04 });
    applyPhotoPbrMaterial(this.asphaltMat, 'asphalt', { repeatX: 4, repeatY: 4, bumpScale: 0.035 });
    applyPhotoPbrMaterial(this.deckWoodMat, 'wood', { repeatX: 3, repeatY: 3, bumpScale: 0.035 });
    applyPhotoPbrMaterial(this.wallWoodMat, 'wood', { repeatX: 2, repeatY: 1, bumpScale: 0.025 });
    applyPhotoPbrMaterial(this.wallWalnutMat, 'wood', { repeatX: 2, repeatY: 1, bumpScale: 0.025 });
    applyPhotoPbrMaterial(this.plinthGraniteMat, 'paver', { repeatX: 4, repeatY: 1, bumpScale: 0.03 });

    // Raycasting & Interaction state
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.pointer = new THREE.Vector2();
    this.hoverCell = null;
    this.dragStartCell = null;
    this.isDraggingTool = false;
    this.pointerDownPos = null;
    this.rightDownPos = null;

    this.tool = { mode: 'select', roomType: 'dev', roomBrush: 'free', furnType: 'dev_station', furnId: null, rot: 0 };
    this.cursorTipEl = document.createElement('div');
    this.cursorTipEl.className = 'build-cursor-tip';
    this.cursorTipEl.hidden = true;
    this.popupLayer.appendChild(this.cursorTipEl);
    this.selectedStaffId = null;
    this.selectedFurnId = null;

    this.furnMeshes = new Map();
    this.staffActors = new Map();
    this.visitorActors = new Map();
    this.bubbleEls = new Map();
    this.animatedLeds = [];
    this.campusGlowMats = [];
    this.campusPalms = [];
    this.activePopups = [];
    this.ghostMesh = null;
    this.ghostType = null;

    // High-contrast selection & hover tile textures (vivid & unmistakable in Day, Sunset & Night!)
    this.gridTexNear = makeGridTileTexture({
      fill: 'rgba(255,255,255,0.24)', border: 'rgba(255,255,255,0.95)', outer: 'rgba(15,23,42,0.58)',
    });
    this.gridTexFar = makeGridTileTexture({
      fill: 'rgba(255,255,255,0.12)', border: 'rgba(226,232,240,0.72)', outer: 'rgba(15,23,42,0.36)',
    });
    this.gridTexFloor = makeGridTileTexture({
      fill: 'rgba(255,255,255,0.03)', border: 'rgba(255,255,255,0.62)', outer: 'rgba(15,23,42,0.32)',
    });
    this.tileHoverTex = makeGridTileTexture({
      fill: 'rgba(255,255,255,0.78)', border: 'rgba(255,255,255,1)', outer: 'rgba(15,23,42,0.72)',
    });
    this.tileEraseTex = makeGridTileTexture({
      fill: 'rgba(255,255,255,0.82)', border: 'rgba(255,255,255,1)', outer: 'rgba(127,29,29,0.9)', cross: true,
    });

    this.hoverTileMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(T * 0.98, T * 0.98),
      new THREE.MeshBasicMaterial({
        color: '#2563eb', map: this.tileHoverTex, transparent: true, opacity: 0.85, depthWrite: false,
      }),
    );
    this.hoverTileMesh.rotation.x = -Math.PI / 2;
    this.hoverTileMesh.position.y = 0.09;
    this.hoverTileMesh.visible = false;
    this.overlayGroup.add(this.hoverTileMesh);

    this.dragPreviewGroup = new THREE.Group();
    this.overlayGroup.add(this.dragPreviewGroup);

    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 32),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.06;
    this.selectRing.visible = false;
    this.overlayGroup.add(this.selectRing);

    this.bindEvents();
  }

  async init(onProgress) {
    await preloadAllModels(onProgress);
    this.vungTau.build();
  }

  _applyPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const cap = this.perfMode === 'fast' ? 1.0 : (this.perfMode === 'high' ? 1.5 : 1.25);
    this.renderer.setPixelRatio(Math.min(dpr, cap));
  }

  requestShadowUpdate() {
    if (this.renderer?.shadowMap?.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  setPerfMode(mode) {
    if (!['fast', 'balanced', 'high'].includes(mode)) return this.perfMode;
    this.perfMode = mode;
    try { localStorage.setItem('thirds_office_perf', mode); } catch { /* ignore */ }
    this._applyPixelRatio();
    const shadowsOn = mode !== 'fast';
    this.renderer.shadowMap.enabled = shadowsOn;
    if (this.sun) {
      this.sun.castShadow = shadowsOn;
      const sz = mode === 'high' ? 1536 : 1024;
      if (this.sun.shadow.mapSize.x !== sz) {
        this.sun.shadow.mapSize.set(sz, sz);
        if (this.sun.shadow.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      }
    }
    this.renderer.setSize(this._viewW, this._viewH);
    this.requestShadowUpdate();
    return this.perfMode;
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight('#fffbf3', '#b89b7e', 1.15);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#fff5e4', 2.05);
    this.sun.position.set(32, 48, 28);
    this.sun.castShadow = this.perfMode !== 'fast';
    const smSize = this.perfMode === 'high' ? 1536 : 1024;
    this.sun.shadow.mapSize.set(smSize, smSize);
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 195;
    const d = 62;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun);

    this.fill = new THREE.DirectionalLight('#dbeafe', 0.55);
    this.fill.position.set(-22, 18, -16);
    this.scene.add(this.fill);

    // 2 wide-radius warm interior lights (cuts per-fragment shader light loops by 60% vs 5 lights)
    this.nightLights = [];
    const pts = [[-3.5, 2.3, 1.5], [4.2, 2.3, -1.8]];
    for (const [x, y, z] of pts) {
      const pl = new THREE.PointLight('#ffcb85', 0, 24, 1.35);
      pl.position.set(x, y, z);
      this.scene.add(pl);
      this.nightLights.push(pl);
    }
  }

  syncCampusGlow() {
    const isNight = this.lightingMode === 'night';
    const isSunset = this.lightingMode === 'sunset';
    const intensity = isNight ? 2.2 : isSunset ? 1.1 : 0.18;
    if (this.campusGlowMats) {
      for (const m of this.campusGlowMats) {
        m.emissiveIntensity = intensity;
      }
    }
    // Interior point lights illuminate cutaway rooms; turn off when closed roof is active so ZERO light bleeds through roof!
    const roomLight = this.cutawayMode ? (isNight ? 4.2 : isSunset ? 1.6 : 0) : 0;
    if (this.nightLights) {
      for (const l of this.nightLights) {
        l.intensity = roomLight;
      }
    }
    // Warm golden interior glow shining softly through panoramic exterior windows at Sunset & Night
    if (this.extGlassMat) {
      this.extGlassMat.emissive.set(isNight ? '#fbbf24' : '#f59e0b');
      this.extGlassMat.emissiveIntensity = isNight ? (this.cutawayMode ? 0.35 : 0.9) : isSunset ? 0.25 : 0;
    }
  }

  setLightingMode(mode) {
    this.lightingMode = mode || 'day';
    document.body.dataset.theme = this.lightingMode;
    if (this.vungTau) this.vungTau.setLightingMode(this.lightingMode);
    if (this.lightingMode === 'sunset') {
      this.scene.background.set('#e5c3ad');
      if (this.scene.fog) this.scene.fog.color.set('#e5c3ad');
      this.sun.color.set('#ffb877');
      this.sun.intensity = 2.0;
      this.sun.position.set(36, 24, 30);
      this.hemi.color.set('#ffe4c4');
      this.hemi.groundColor.set('#7a5b4a');
      this.hemi.intensity = 0.95;
      this.fill.intensity = 0.45;
    } else if (this.lightingMode === 'night') {
      this.scene.background.set('#141c2c');
      if (this.scene.fog) this.scene.fog.color.set('#141c2c');
      this.sun.color.set('#7ca2dc');
      this.sun.intensity = 0.72;
      this.sun.position.set(-28, 38, 24);
      this.hemi.color.set('#4c648f');
      this.hemi.groundColor.set('#1e2433');
      this.hemi.intensity = 0.65;
      this.fill.intensity = 0.25;
    } else {
      this.scene.background.set('#dbe9ef');
      if (this.scene.fog) this.scene.fog.color.set('#dbe9ef');
      this.sun.color.set('#fff6e5');
      this.sun.intensity = 2.08;
      this.sun.position.set(32, 48, 28);
      this.hemi.color.set('#f5fbff');
      this.hemi.groundColor.set('#b89b7e');
      this.hemi.intensity = 1.18;
      this.fill.intensity = 0.55;
    }
    this._baseSunIntensity = this.sun.intensity;
    this._baseHemiIntensity = this.hemi.intensity;
    const iblMode = this.lightingMode === 'day' && this.weatherMode === 'rain'
      ? 'rain'
      : this.lightingMode === 'day' && this.weatherMode === 'cloudy'
        ? 'cloudy'
        : this.lightingMode;
    applySkyIBL(this.renderer, this.scene, iblMode);
    this.syncCampusGlow();
    this.requestShadowUpdate();
  }

  setWeatherMode(mode) {
    this.weatherMode = mode || 'sunny';
    if (this.weather) this.weather.setWeather(this.weatherMode);
    if (this.lightingMode === 'day') {
      const skyHex = this.weatherMode === 'rain' ? '#899db0' : this.weatherMode === 'cloudy' ? '#b8ccd8' : '#dbe9ef';
      this.scene.background.set(skyHex);
      if (this.scene.fog) this.scene.fog.color.set(skyHex);
      applySkyIBL(this.renderer, this.scene, this.weatherMode === 'rain' ? 'rain' : this.weatherMode === 'cloudy' ? 'cloudy' : 'day');
    }
  }

  setHeatmapMode(on, state) {
    this.heatmapMode = !!on;
    this.heatmapGroup.visible = this.heatmapMode && this.cutawayMode;
    if (this.vungTau) this.vungTau.setHeatmapMode(this.heatmapMode, state);
    if (this.heatmapMode && state) this.rebuildInteriorHeatmap(state);
  }

  rebuildInteriorHeatmap(state) {
    disposeGroup(this.heatmapGroup);
    if (!state) return;
    const activeF = this.getActiveFloor(state);
    const activeY = this.getActiveBaseY(state);
    const grid = getFloorGrid(state, activeF);
    if (!grid) return;
    const roomScores = {};
    for (const f of state.furniture) {
      if ((f.floor || 1) !== activeF) continue;
      const def = FURNITURE[f.type];
      const rm = getRoomAt(state, f.x, f.z, activeF);
      if (!rm || !def) continue;
      roomScores[rm] = (roomScores[rm] || 0) + (def.comfort || 0) + (def.prestige || 0) * 0.4 + (def.roomBoost ? 24 : 0);
    }
    const geo = new THREE.PlaneGeometry(T * 0.94, T * 0.94);
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = grid[tileIndex(x, z)];
        if (!rm) continue;
        const sc = roomScores[rm] || 0;
        const col = sc >= 45 ? '#22c55e' : sc >= 20 ? '#eab308' : '#ef4444';
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.30, depthWrite: false });
        const tile = new THREE.Mesh(geo, mat);
        const wp = gridToWorld(x, z);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(wp.x, activeY + 0.048, wp.z);
        this.heatmapGroup.add(tile);
      }
    }
  }

  getActiveFloor(state = this.lastState) {
    const maxF = Math.max(1, state?.hqFloors || 1);
    return Math.max(1, Math.min(maxF, Math.floor(state?.activeFloor || 1)));
  }

  getActiveBaseY(state = this.lastState) {
    return (this.getActiveFloor(state) - 1) * EXT_WALL_H;
  }

  focusFloor(floor, { enterCutaway = true } = {}) {
    const f = Math.max(1, Math.floor(floor || 1));
    const baseY = (f - 1) * EXT_WALL_H;
    if (this.groundPlane) this.groundPlane.constant = -baseY;
    const prevY = this.controls.target.y;
    const nextY = baseY + 0.45;
    const dy = nextY - prevY;
    this.controls.target.y = nextY;
    this.camera.position.y += dy;

    if (enterCutaway) {
      this.cutawayMode = true;
      this.userCutawayPref = true;
      this.isCityOverview = false;
      this.manualCutawayOverride = false;
      this.lastZoomZone = 'close';
      this.syncCutawayButton();
      const cityBtn = document.getElementById('cam-city');
      if (cityBtn) cityBtn.setAttribute('aria-pressed', 'false');
      if (this.camera.zoom < 0.56) {
        this.controls.target.set(-0.5, nextY, 0.8);
        this.applyIsoAngle(this.cameraAngleStep, 0.74);
      }
    }
    this.controls.update();
    if (this.lastState) {
      this.rebuildWorld(this.lastState);
    }
  }

  syncCutawayButton() {
    const btn = document.getElementById('toggle-cutaway');
    if (btn) btn.setAttribute('aria-pressed', String(!!this.cutawayMode));
  }

  resetCamera(animate = true) {
    const baseY = this.getActiveBaseY();
    if (this.groundPlane) this.groundPlane.constant = -baseY;
    this.cameraAngleStep = 0;
    this.isCityOverview = false;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'close';
    this.cutawayMode = this.userCutawayPref;
    this.syncCutawayButton();
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', 'false');
    this.controls.target.set(-0.5, baseY + 0.35, 0.8);
    this.applyIsoAngle(0, 0.78);
    if (this.lastState) this.rebuildFloorsAndWalls(this.lastState);
    this.syncCampusGlow();
    if (!animate) this.controls.update();
  }

  focusCityView() {
    this.cameraAngleStep = 0;
    this.isCityOverview = true;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'far';
    // Show complete modern coastal HQ building + rooftop in Vung Tau city panorama (framing Lighthouse + Skyline!)
    this.cutawayMode = false;
    this.syncCutawayButton();
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', 'true');
    this.controls.target.set(-5.0, 2.0, 3.0);
    this.applyIsoAngle(0, 0.21);
    if (this.lastState) this.rebuildFloorsAndWalls(this.lastState);
    this.syncCampusGlow();
  }

  focusProperty(propId) {
    const pdef = CITY_PROPERTIES[propId];
    if (!pdef) return;
    this.cameraAngleStep = 0;
    this.isCityOverview = true;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'far';
    this.cutawayMode = false;
    this.syncCutawayButton();
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', 'true');
    this.controls.target.set(pdef.x, 1.4, pdef.z);
    this.applyIsoAngle(0, pdef.focusDist || 0.48);
    if (this.lastState) this.rebuildFloorsAndWalls(this.lastState);
    this.syncCampusGlow();
  }

  focusLandPlot(plotId) {
    const lp = LAND_PLOTS[plotId];
    if (!lp) return;
    this.cameraAngleStep = 0;
    this.isCityOverview = true;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'far';
    this.cutawayMode = false;
    this.syncCutawayButton();
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', 'true');
    this.controls.target.set(lp.x, 2.2, lp.z);
    this.applyIsoAngle(0, lp.focusDist || 0.34);
    if (this.lastState) this.rebuildFloorsAndWalls(this.lastState);
    this.syncCampusGlow();
  }

  updateAutoRoofByZoom() {
    if (!this.lastState) return;
    // Never auto-open cutaway while in Playable CEO Roleplay Mode (keep full 5-story exterior tower + Helipad!)
    if (this.ceoRoam?.active) return;
    // Never auto-close the roof while actively placing rooms/furniture on the 32x32 mega-campus!
    if (this.tool.mode !== 'select') return;
    const z = this.camera.zoom;
    const zone = z < 0.36 ? 'far' : (z >= 0.40 ? 'close' : this.lastZoomZone);
    if (zone === this.lastZoomZone) return;
    this.lastZoomZone = zone;
    this.manualCutawayOverride = false;

    const wantCutaway = zone === 'close' ? this.userCutawayPref : false;
    this.isCityOverview = zone === 'far';
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', String(this.isCityOverview));

    if (wantCutaway !== this.cutawayMode) {
      this.cutawayMode = wantCutaway;
      this.syncCutawayButton();
      this.rebuildFloorsAndWalls(this.lastState);
      this.syncCampusGlow();
      this.requestShadowUpdate();
    }
  }

  toggleCityView() {
    if (this.isCityOverview) this.resetCamera(true);
    else this.focusCityView();
    return this.isCityOverview;
  }

  rotateCameraStep(delta = 1) {
    // Rotate smoothly 90° around current target while preserving the user's chosen tilt height!
    const offset = this.camera.position.clone().sub(this.controls.target);
    const angle = delta * (Math.PI / 2);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const nx = offset.x * cos + offset.z * sin;
    const nz = -offset.x * sin + offset.z * cos;
    offset.x = nx;
    offset.z = nz;
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.syncCutawayAngleFromCamera();
  }

  syncCutawayAngleFromCamera() {
    const dx = this.camera.position.x - this.controls.target.x;
    const dz = this.camera.position.z - this.controls.target.z;
    // Map live azimuth quadrant to back-wall step:
    // 0: (+X,+Z) -> N,W | 1: (+X,-Z) -> S,W | 2: (-X,-Z) -> S,E | 3: (-X,+Z) -> N,E
    let step = 0;
    if (dx >= 0 && dz >= 0) step = 0;
    else if (dx >= 0 && dz < 0) step = 1;
    else if (dx < 0 && dz < 0) step = 2;
    else step = 3;

    if (step !== this.cameraAngleStep) {
      this.cameraAngleStep = step;
      if (this.lastState && this.cutawayMode) {
        this.rebuildFloorsAndWalls(this.lastState);
        this.requestShadowUpdate();
      }
    }
  }

  getBackEdges() {
    const map = [
      ['N', 'W'], // step 0: camera at (+X, +Z)
      ['S', 'W'], // step 1: camera at (+X, -Z)
      ['S', 'E'], // step 2: camera at (-X, -Z)
      ['N', 'E'], // step 3: camera at (-X, +Z)
    ];
    return map[this.cameraAngleStep % 4];
  }

  applyIsoAngle(step, zoom = 0.78) {
    this.cameraAngleStep = ((step % 4) + 4) % 4;
    const rad = Math.PI / 4 + this.cameraAngleStep * (Math.PI / 2);
    const dist = 62;
    const tx = this.controls.target.x;
    const ty = this.controls.target.y;
    const tz = this.controls.target.z;
    this.camera.position.set(tx + Math.sin(rad) * dist, ty + 48.6, tz + Math.cos(rad) * dist);
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  setTool(tool) {
    // Restore any hidden furniture or landscape mesh from a previous move session
    if (this.tool.mode === 'move_furniture' && this.tool.furnId) {
      const prevMesh = this.furnMeshes.get(this.tool.furnId);
      if (prevMesh) prevMesh.visible = true;
    }
    if (this.tool.mode === 'move_landscape' && this.tool.landId) {
      const prevLand = this.landMeshes.get(this.tool.landId);
      if (prevLand) prevLand.visible = true;
    }
    this.tool = { ...this.tool, ...tool };
    if (this.tool.mode !== 'move_furniture') this.tool.furnId = null;
    if (this.tool.mode !== 'move_landscape') this.tool.landId = null;
    if (this.tool.mode === 'move_furniture' && this.tool.furnId) {
      const curMesh = this.furnMeshes.get(this.tool.furnId);
      if (curMesh) curMesh.visible = false;
    }
    if (this.tool.mode === 'move_landscape' && this.tool.landId) {
      const curLand = this.landMeshes.get(this.tool.landId);
      if (curLand) curLand.visible = false;
    }
    this.isDraggingTool = false;
    this.dragStartCell = null;
    this.clearDragPreview();
    this.syncGhost();
    if (['furniture', 'move_furniture', 'landscape', 'move_landscape'].includes(this.tool.mode) && this.hoverCell) {
      this.updateGhostAt(this.hoverCell);
    } else if (this.tool.mode === 'room' && this.tool.roomBrush !== 'free' && this.hoverCell) {
      const rect = this.getStampRect(this.hoverCell);
      this.updateRoomDragPreview(rect.x0, rect.z0, rect.x1, rect.z1);
    }
    this.updateOuterGridVisibility();
  }

  getStampRect(cell) {
    const brush = this.tool.roomBrush || 'free';
    const baseW = brush === '4x3' ? 4 : 3;
    const baseD = 3;
    const flipped = (this.tool.rot % 2) === 1;
    const w = flipped ? baseD : baseW;
    const d = flipped ? baseW : baseD;
    const x0 = Math.max(0, Math.min(GRID.SIZE - w, cell.x - Math.floor(w / 2)));
    const z0 = Math.max(0, Math.min(GRID.SIZE - d, cell.z - Math.floor(d / 2)));
    return { x0, z0, x1: x0 + w - 1, z1: z0 + d - 1, w, d };
  }

  rotateTool() {
    this.tool.rot = (this.tool.rot + 1) % 4;
    if (this.tool.mode === 'room' && this.tool.roomBrush !== 'free' && this.hoverCell) {
      const rect = this.getStampRect(this.hoverCell);
      this.updateRoomDragPreview(rect.x0, rect.z0, rect.x1, rect.z1);
      return this.tool.rot;
    }
    if (this.ghostMesh && this.hoverCell) {
      this.updateGhostAt(this.hoverCell);
    } else if (this.ghostMesh) {
      this.ghostMesh.rotation.y = (this.tool.rot * Math.PI) / 2;
    }
    return this.tool.rot;
  }

  setSelection({ staffId = null, furnId = null, landId = null, propertyId = null, plotId = null } = {}) {
    this.selectedStaffId = staffId;
    this.selectedFurnId = furnId;
    this.selectedLandId = landId;
    this.selectedPropertyId = propertyId;
    this.selectedPlotId = plotId;
    if (!staffId && !furnId && !landId && !propertyId && !plotId) this.selectRing.visible = false;
  }

  // --- Rebuild World Architecture, Dynamic Corporate Campus, Outdoor Landscape & Rooftop ---

  rebuildWorld(state) {
    this.lastState = state;
    const baseY = this.getActiveBaseY(state);
    if (this.groundPlane) this.groundPlane.constant = -baseY;
    if (this.nightLights) {
      for (const pl of this.nightLights) pl.position.y = baseY + 2.3;
    }
    this.campusGlowMats = [];
    this.campusPalms = [];
    this.rebuildOuterGrid(state);
    this.rebuildFloorsAndWalls(state);
    this.rebuildCampusGrounds(state);
    this.rebuildLandscape(state);
    this.rebuildFurniture(state);
    if (this.vungTau && (state.dirtyCity || state.dirtyWorld)) {
      this.vungTau.syncOwnedProperties(state);
      state.dirtyCity = false;
    }
    this.syncCampusGlow();
    this.requestShadowUpdate();
    state.dirtyWorld = false;
  }

  rebuildLandscape(state) {
    disposeGroup(this.landscapeGroup);
    this.landMeshes.clear();
    this.landSpinParts = [];
    this.landSwayCrowns = [];

    for (const item of (state.landscape || [])) {
      const def = LANDSCAPE[item.type];
      if (!def) continue;
      const mesh = createLandscapeMesh(item.type);
      const r = ((item.rot % 4) + 4) % 4;
      const lw = r % 2 === 0 ? def.w : def.d;
      const ld = r % 2 === 0 ? def.d : def.w;
      const cx = item.x + (lw - 1) * 0.5;
      const cz = item.z + (ld - 1) * 0.5;
      const wpos = gridToWorld(cx, cz);
      mesh.position.set(wpos.x, CAMPUS_Y + 0.025, wpos.z);
      mesh.rotation.y = (r * Math.PI) / 2;
      mesh.userData.landId = item.id;
      this.landscapeGroup.add(mesh);
      this.landMeshes.set(item.id, mesh);
      if (mesh.userData.spinPart) this.landSpinParts.push(mesh.userData.spinPart);
      if (mesh.userData.swayCrown) this.landSwayCrowns.push({ crown: mesh.userData.swayCrown, phase: item.x * 0.6 + item.z * 0.4 });
    }
  }

  rebuildOuterGrid(state) {
    disposeGroup(this.outerGridGroup);
    const activeF = this.getActiveFloor(state);
    const activeY = this.getActiveBaseY(state);
    const grid = getFloorGrid(state, activeF) || state.grid;
    const f1Grid = getFloorGrid(state, 1) || state.grid;

    // High-contrast architectural plot grid on BOTH empty buildable plots AND existing room floors of activeFloor!
    const tileGeo = new THREE.PlaneGeometry(T * 0.97, T * 0.97);
    const nearMat = new THREE.MeshBasicMaterial({
      map: this.gridTexNear, transparent: true, opacity: activeF > 1 ? 0.85 : 0.92, depthWrite: false,
    });
    const farMat = new THREE.MeshBasicMaterial({
      map: this.gridTexFar, transparent: true, opacity: activeF > 1 ? 0.36 : 0.72, depthWrite: false,
    });
    const floorMat = new THREE.MeshBasicMaterial({
      map: this.gridTexFloor, transparent: true, opacity: 0.78, depthWrite: false,
    });

    const nearPositions = [];
    const farPositions = [];
    const floorPositions = [];
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const pos = gridToWorld(x, z);
        if (grid[tileIndex(x, z)]) {
          floorPositions.push(pos);
          continue;
        }
        let minDist = 99;
        const rad = activeF > 1 ? 3 : 2;
        for (let dz = -rad; dz <= rad; dz++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const nx = x + dx;
            const nz = z + dz;
            if (inBounds(nx, nz) && (grid[tileIndex(nx, nz)] || (activeF > 1 && f1Grid[tileIndex(nx, nz)]))) {
              minDist = Math.min(minDist, Math.abs(dx) + Math.abs(dz));
            }
          }
        }
        if (minDist <= 2) nearPositions.push(pos);
        else if (activeF === 1 || minDist <= 5) farPositions.push(pos);
      }
    }

    const dummy = new THREE.Object3D();
    dummy.rotation.x = -Math.PI / 2;
    const emptyNearY = activeF === 1 ? CAMPUS_Y + 0.055 : activeY + 0.018;
    const emptyFarY = activeF === 1 ? CAMPUS_Y + 0.05 : activeY + 0.014;
    if (nearPositions.length) {
      const instNear = new THREE.InstancedMesh(tileGeo, nearMat, nearPositions.length);
      nearPositions.forEach((p, i) => {
        dummy.position.set(p.x, emptyNearY, p.z);
        dummy.updateMatrix();
        instNear.setMatrixAt(i, dummy.matrix);
      });
      this.outerGridGroup.add(instNear);
    }
    if (farPositions.length) {
      const instFar = new THREE.InstancedMesh(tileGeo, farMat, farPositions.length);
      farPositions.forEach((p, i) => {
        dummy.position.set(p.x, emptyFarY, p.z);
        dummy.updateMatrix();
        instFar.setMatrixAt(i, dummy.matrix);
      });
      this.outerGridGroup.add(instFar);
    }
    if (floorPositions.length) {
      const instFloor = new THREE.InstancedMesh(tileGeo, floorMat, floorPositions.length);
      floorPositions.forEach((p, i) => {
        dummy.position.set(p.x, activeY + 0.022, p.z);
        dummy.updateMatrix();
        instFloor.setMatrixAt(i, dummy.matrix);
      });
      this.outerGridGroup.add(instFloor);
    }
    this.updateOuterGridVisibility();
  }

  updateOuterGridVisibility() {
    // Show crisp grid lines during room build, erase, demolish, furniture, and outdoor landscape placement!
    this.outerGridGroup.visible = ['room', 'erase_room', 'demolish', 'furniture', 'move_furniture', 'landscape', 'move_landscape'].includes(this.tool.mode);
  }

  rebuildFloorsAndWalls(state) {
    disposeGroup(this.roomGroup);
    disposeGroup(this.wallGroup);
    disposeGroup(this.roofGroup);

    const entrance = findMainEntrance(state);
    const activeF = this.getActiveFloor(state);
    const activeY = this.getActiveBaseY(state);
    const hqFloors = Math.max(1, Math.min(5, state.hqFloors || 1));

    const collectCells = (floorNum) => {
      const g = getFloorGrid(state, floorNum);
      const list = [];
      if (!g) return list;
      for (let z = 0; z < GRID.SIZE; z++) {
        for (let x = 0; x < GRID.SIZE; x++) {
          const rm = g[tileIndex(x, z)];
          if (rm) list.push({ x, z, rm });
        }
      }
      return list;
    };

    const dummy = new THREE.Object3D();
    const f1Built = collectCells(1);

    // 1. Dark granite structural foundation base always grounded solidly under Floor 1 (-0.23 .. -0.07)
    if (f1Built.length) {
      const plinthGeo = new THREE.BoxGeometry(T + 0.04, 0.16, T + 0.04);
      const plinthInst = new THREE.InstancedMesh(plinthGeo, this.plinthGraniteMat, f1Built.length);
      plinthInst.receiveShadow = true;
      plinthInst.castShadow = false;
      f1Built.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, -0.15, w.z);
        dummy.updateMatrix();
        plinthInst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(plinthInst);
    }

    // 2. Always render Ground-Floor Entrance Portico at street level (y = 0)
    this.buildEntrancePortico(entrance, state);

    // 3. In Closed-Roof / City Overview mode, stack ALL real stories 1..hqFloors from their actual grids!
    if (!this.cutawayMode) {
      this._buildFloor1FacadeAndSlabs(state, f1Built, entrance, false);
      if (f1Built.length) {
        this.buildArchitecturalRoof(state, f1Built, entrance, collectCells);
      }
      return;
    }

    // 4. In Cutaway Mode on Upper Floors (activeF >= 2): render solid architectural lower stories underneath!
    if (activeF > 1) {
      this._buildLowerSolidStories(state, activeF, entrance, collectCells);
    }

    // 5. Render the ACTIVE FLOOR (activeF at elevation activeY) in full interactive Cutaway mode!
    const activeGrid = getFloorGrid(state, activeF) || state.grid;
    const byRoom = {};
    const activeBuilt = [];
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = activeGrid[tileIndex(x, z)];
        if (!rm) continue;
        if (!byRoom[rm]) byRoom[rm] = [];
        byRoom[rm].push({ x, z });
        activeBuilt.push({ x, z, rm });
      }
    }

    // Underside structural slab beam when editing Floor 2..5 so cantilevered floors look solid!
    if (activeF > 1 && activeBuilt.length) {
      const beamGeo = new THREE.BoxGeometry(T + 0.04, 0.14, T + 0.04);
      const beamInst = new THREE.InstancedMesh(beamGeo, this.extStuccoMat, activeBuilt.length);
      beamInst.receiveShadow = true;
      beamInst.castShadow = false;
      activeBuilt.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, activeY - 0.12, w.z);
        dummy.updateMatrix();
        beamInst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(beamInst);
    }

    const slabGeo = new THREE.BoxGeometry(T, 0.08, T);
    for (const [rm, cells] of Object.entries(byRoom)) {
      const matList = [
        this.slabEdgeMat, this.slabEdgeMat,
        this.floorMats[rm] || this.wallCreamMat,
        this.slabEdgeMat, this.slabEdgeMat, this.slabEdgeMat,
      ];
      const inst = new THREE.InstancedMesh(slabGeo, matList, cells.length);
      inst.receiveShadow = true;
      inst.castShadow = false;
      cells.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, activeY - 0.04, w.z);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(inst);
    }

    const internalRuns = new Map();
    const outerSegments = [];
    const cornerHeightMap = new Map();
    const recordCorner = (vx, vz, h) => {
      const k = `${vx},${vz}`;
      cornerHeightMap.set(k, Math.max(cornerHeightMap.get(k) || 0, h));
    };

    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = activeGrid[tileIndex(x, z)];
        if (!rm) continue;
        const dirs = [
          { dx: 0, dz: -1, edge: 'N' },
          { dx: 0, dz: 1, edge: 'S' },
          { dx: -1, dz: 0, edge: 'W' },
          { dx: 1, dz: 0, edge: 'E' },
        ];
        for (const d of dirs) {
          const nx = x + d.dx;
          const nz = z + d.dz;
          const nrm = inBounds(nx, nz) ? activeGrid[tileIndex(nx, nz)] : null;
          if (nrm === rm) continue;
          if (!nrm) {
            outerSegments.push({ x, z, edge: d.edge, rm });
          } else if (d.edge === 'E' || d.edge === 'S') {
            const key = [rm, nrm].sort().join('|');
            if (!internalRuns.has(key)) internalRuns.set(key, []);
            internalRuns.get(key).push({ x, z, edge: d.edge, rm, nrm });
          }
        }
      }
    }

    const backEdges = this.getBackEdges();
    for (const seg of outerSegments) {
      const isMainDoor = activeF === 1
        && seg.edge === 'S'
        && seg.z === entrance.z
        && seg.x >= entrance.x
        && seg.x < entrance.x + entrance.span;
      const isTall = backEdges.includes(seg.edge);

      let style = 'ext_cutaway';
      let colH = CUT_WALL_H + 0.04;
      if (isMainDoor) {
        style = 'ext_entrance_door';
        colH = EXT_WALL_H;
      } else if (isTall) {
        const isSolid = seg.rm === 'ceo' && ((seg.x + seg.z) % 3 !== 0);
        style = isSolid ? 'ext_solid' : 'ext_curtain';
        colH = EXT_WALL_H;
      }
      this.addWallSegment(seg.x, seg.z, seg.edge, style, true, activeY);

      if (seg.edge === 'N') { recordCorner(seg.x, seg.z, colH); recordCorner(seg.x + 1, seg.z, colH); }
      if (seg.edge === 'S') { recordCorner(seg.x, seg.z + 1, colH); recordCorner(seg.x + 1, seg.z + 1, colH); }
      if (seg.edge === 'W') { recordCorner(seg.x, seg.z, colH); recordCorner(seg.x, seg.z + 1, colH); }
      if (seg.edge === 'E') { recordCorner(seg.x + 1, seg.z, colH); recordCorner(seg.x + 1, seg.z + 1, colH); }
    }

    for (const [k, h] of cornerHeightMap.entries()) {
      const [vx, vz] = k.split(',').map(Number);
      let occCount = 0;
      for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const gx = vx + dx;
        const gz = vz + dz;
        if (inBounds(gx, gz) && activeGrid[tileIndex(gx, gz)]) occCount++;
      }
      if (occCount === 1 || occCount === 3) {
        const wx = vx * T - HALF;
        const wz = vz * T - HALF;
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, h, 0.28),
          h > 1 ? this.extStuccoMat : this.extDarkFrameMat,
        );
        pier.position.set(wx, activeY + h / 2 - 0.04, wz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        this.wallGroup.add(pier);
        if (h <= 1) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), this.cutCapMat);
          cap.position.set(wx, activeY + h - 0.02, wz);
          this.wallGroup.add(cap);
        }
      }
    }

    for (const segs of internalRuns.values()) {
      const doorIndex = Math.floor(segs.length / 2);
      segs.forEach((seg, idx) => {
        this.addWallSegment(seg.x, seg.z, seg.edge, idx === doorIndex ? 'doorway' : 'glass_mid', true, activeY);
      });
    }

    // 6. Sleek Illuminated Glass Elevator Floor Pad when building has >= 2 floors!
    if (hqFloors >= 2 && activeBuilt.length) {
      const elev = findElevatorTile(state, activeF);
      const ew = gridToWorld(elev.x, elev.z);
      const eg = new THREE.Group();
      eg.position.set(ew.x, activeY + 0.015, ew.z);
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(T * 0.86, 0.03, T * 0.86),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.35 }),
      );
      eg.add(plate);
      const borderMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.65, roughness: 0.3,
      });
      this.campusGlowMats.push(borderMat);
      for (const [bx, bz, bw, bd] of [
        [0, -T * 0.41, T * 0.86, 0.06],
        [0, T * 0.41, T * 0.86, 0.06],
        [-T * 0.41, 0, 0.06, T * 0.86],
        [T * 0.41, 0, 0.06, T * 0.86],
      ]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.04, bd), borderMat);
        bar.position.set(bx, 0.02, bz);
        eg.add(bar);
      }
      // Corner glass elevator beacon bollards
      for (const sx of [-T * 0.38, T * 0.38]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), this.extDarkFrameMat);
        post.position.set(sx, 0.24, -T * 0.38);
        eg.add(post);
      }
      const badgeTex = makeSignTexture(`THANG MÁY · T${activeF}`, `TÒA NHÀ ${hqFloors} TẦNG`, '#0f172a', '#fde047');
      const badgeMat = new THREE.MeshStandardMaterial({
        map: badgeTex, emissive: '#ffffff', emissiveMap: badgeTex, emissiveIntensity: 0.35, roughness: 0.3,
      });
      this.campusGlowMats.push(badgeMat);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(T * 0.78, 0.34, 0.05), badgeMat);
      badge.position.set(0, 0.42, -T * 0.38);
      eg.add(badge);
      this.wallGroup.add(eg);
    }
  }

  _buildFloor1FacadeAndSlabs(state, f1Built, entrance, isCutaway) {
    const f1Grid = getFloorGrid(state, 1) || state.grid;
    const dummy = new THREE.Object3D();
    const slabGeo = new THREE.BoxGeometry(T, 0.08, T);
    if (f1Built.length) {
      const inst = new THREE.InstancedMesh(slabGeo, this.extStuccoMat, f1Built.length);
      inst.receiveShadow = true;
      f1Built.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, -0.04, w.z);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(inst);
    }

    const dirs = [
      { dx: 0, dz: -1, edge: 'N' },
      { dx: 0, dz: 1, edge: 'S' },
      { dx: -1, dz: 0, edge: 'W' },
      { dx: 1, dz: 0, edge: 'E' },
    ];
    for (const c of f1Built) {
      for (const d of dirs) {
        const nx = c.x + d.dx;
        const nz = c.z + d.dz;
        if (inBounds(nx, nz) && f1Grid[tileIndex(nx, nz)]) continue;
        const isMainDoor = d.edge === 'S'
          && c.z === entrance.z
          && c.x >= entrance.x
          && c.x < entrance.x + entrance.span;
        const style = isMainDoor ? 'ext_entrance_door' : (c.rm === 'ceo' && ((c.x + c.z) % 3 !== 0) ? 'ext_solid' : 'ext_curtain');
        this.addWallSegment(c.x, c.z, d.edge, style, isCutaway, 0);
      }
    }
  }

  _buildLowerSolidStories(state, activeF, entrance, collectCells) {
    const f1Built = collectCells(1);
    this._buildFloor1FacadeAndSlabs(state, f1Built, entrance, false);
    const storyH = EXT_WALL_H;
    const deckGeo = new THREE.BoxGeometry(T + 0.02, 0.16, T + 0.02);
    const dummy = new THREE.Object3D();

    const addTerraceDeck = (cells, roofY) => {
      if (!cells.length) return;
      const cellSet = new Set(cells.map((c) => tileIndex(c.x, c.z)));
      const deckInst = new THREE.InstancedMesh(deckGeo, this.roofDeckMat, cells.length);
      deckInst.receiveShadow = true;
      cells.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, roofY, w.z);
        dummy.updateMatrix();
        deckInst.setMatrixAt(i, dummy.matrix);
      });
      this.roofGroup.add(deckInst);
      const dirs = [
        { dx: 0, dz: -1, ox: 0, oz: -T / 2, rot: 0 },
        { dx: 0, dz: 1, ox: 0, oz: T / 2, rot: 0 },
        { dx: -1, dz: 0, ox: -T / 2, oz: 0, rot: Math.PI / 2 },
        { dx: 1, dz: 0, ox: T / 2, oz: 0, rot: Math.PI / 2 },
      ];
      for (const c of cells) {
        const w = gridToWorld(c.x, c.z);
        for (const d of dirs) {
          const nx = c.x + d.dx;
          const nz = c.z + d.dz;
          if (inBounds(nx, nz) && cellSet.has(tileIndex(nx, nz))) continue;
          const para = new THREE.Mesh(new THREE.BoxGeometry(T + 0.14, 0.30, 0.22), this.extStuccoMat);
          para.position.set(w.x + d.ox, roofY + 0.20, w.z + d.oz);
          para.rotation.y = d.rot;
          this.roofGroup.add(para);
        }
      }
    };

    // Render any exposed lower terraces + solid stories 2..(activeF - 1) underneath the active floor!
    for (let f = 1; f < activeF; f++) {
      const curCells = collectCells(f);
      const aboveCells = collectCells(f + 1);
      const aboveSet = new Set(aboveCells.map((c) => tileIndex(c.x, c.z)));
      const terrace = curCells.filter((c) => !aboveSet.has(tileIndex(c.x, c.z)));
      if (terrace.length) addTerraceDeck(terrace, f * storyH + 0.04);

      if (f >= 2 && curCells.length) {
        const baseY = (f - 1) * storyH;
        const fGrid = getFloorGrid(state, f);
        const slabInst = new THREE.InstancedMesh(deckGeo, this.extStuccoMat, curCells.length);
        slabInst.receiveShadow = true;
        curCells.forEach((c, i) => {
          const w = gridToWorld(c.x, c.z);
          dummy.position.set(w.x, baseY + 0.06, w.z);
          dummy.updateMatrix();
          slabInst.setMatrixAt(i, dummy.matrix);
        });
        this.roofGroup.add(slabInst);

        const dirs = [
          { dx: 0, dz: -1, edge: 'N' },
          { dx: 0, dz: 1, edge: 'S' },
          { dx: -1, dz: 0, edge: 'W' },
          { dx: 1, dz: 0, edge: 'E' },
        ];
        for (const c of curCells) {
          for (const d of dirs) {
            const nx = c.x + d.dx;
            const nz = c.z + d.dz;
            if (inBounds(nx, nz) && fGrid[tileIndex(nx, nz)]) continue;
            this.addWallSegment(c.x, c.z, d.edge, 'ext_curtain', false, baseY);
          }
        }
      }
    }
  }

  addWallSegment(gx, gz, edge, style, isCutaway, baseY = 0) {
    const w = gridToWorld(gx, gz);
    const halfT = T / 2;
    const g = new THREE.Group();

    // Rotate so local +Z ALWAYS points OUTWARD from the building!
    if (edge === 'S') { g.position.set(w.x, baseY, w.z + halfT); g.rotation.y = 0; }
    else if (edge === 'N') { g.position.set(w.x, baseY, w.z - halfT); g.rotation.y = Math.PI; }
    else if (edge === 'E') { g.position.set(w.x + halfT, baseY, w.z); g.rotation.y = Math.PI / 2; }
    else if (edge === 'W') { g.position.set(w.x - halfT, baseY, w.z); g.rotation.y = -Math.PI / 2; }

    const len = T + 0.06;
    const box = (bw, bh, bd, mat, px, py, pz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(px, py, pz);
      m.castShadow = mat !== this.wallGlassMat && mat !== this.extGlassMat;
      m.receiveShadow = true;
      g.add(m);
    };

    if (style === 'ext_cutaway') {
      // Thick real architectural exterior wall sliced cleanly at waist height with dark section cap!
      const H = CUT_WALL_H;
      const thick = 0.24;
      // Outer dark granite water-table base
      box(len, 0.20, thick + 0.04, this.plinthGraniteMat, 0, 0.06, 0.02);
      // Main white architectural wall body
      box(len, H - 0.14, thick, this.extStuccoMat, 0, 0.16 + (H - 0.14) / 2, 0);
      // Warm interior baseboard trim
      box(len, 0.14, 0.04, this.wallWoodMat, 0, 0.08, -thick / 2 - 0.01);
      // Crisp dark charcoal-slate architectural section-cut cap on top!
      box(len + 0.02, 0.06, thick + 0.03, this.cutCapMat, 0, H + 0.03, 0);
    } else if (style === 'ext_curtain') {
      // Modern coastal office exterior curtain-wall facade + sun-shading louver + roof cornice!
      const H = EXT_WALL_H;
      const thick = 0.24;
      // Lower architectural concrete/stucco spandrel wall + dark granite plinth
      box(len, 0.22, thick + 0.04, this.plinthGraniteMat, 0, 0.07, 0.02);
      box(len, 0.42, thick, this.extStuccoMat, 0, 0.36, 0);
      // Dark anodized aluminum curtain-wall mullions & sill
      box(len, 0.08, thick + 0.02, this.extDarkFrameMat, 0, 0.59, 0);
      box(0.12, H, thick + 0.02, this.extDarkFrameMat, -T / 2, H / 2, 0);
      box(0.12, H, thick + 0.02, this.extDarkFrameMat, T / 2, H / 2, 0);
      box(0.06, H - 0.72, 0.10, this.extDarkFrameMat, 0, 0.60 + (H - 0.72) / 2, 0);
      // Panoramic tinted glass curtain pane
      box(T - 0.1, H - 0.76, 0.04, this.extGlassMat, 0, 0.62 + (H - 0.76) / 2, 0);
      // Exterior warm-cedar horizontal sun-shading louver (brise-soleil) on +Z outward face
      box(len, 0.07, 0.34, this.wallWoodMat, 0, H - 0.32, 0.20);
      // Top white architectural roof cornice beam
      box(len + 0.04, 0.22, thick + 0.08, this.extStuccoMat, 0, H - 0.08, 0.02);
      // Subtle cantilevered exterior eave overhang in cutaway mode so the building feels properly roofed!
      if (isCutaway) {
        box(len + 0.06, 0.12, 0.56, this.extStuccoMat, 0, H + 0.04, 0.22);
        box(len + 0.06, 0.05, 0.58, this.extDarkFrameMat, 0, H + 0.11, 0.22);
      }
    } else if (style === 'ext_solid') {
      // Architectural solid feature facade (white stucco + exterior timber slats + roof eave)
      const H = EXT_WALL_H;
      const thick = 0.24;
      box(len, 0.22, thick + 0.04, this.plinthGraniteMat, 0, 0.07, 0.02);
      box(len, H - 0.14, thick, this.extStuccoMat, 0, 0.18 + (H - 0.14) / 2, 0);
      // Interior walnut trim
      box(len, 0.16, 0.04, this.wallWalnutMat, 0, 0.08, -thick / 2 - 0.01);
      // Exterior vertical architectural cedar slats
      for (const sx of [-0.48, -0.16, 0.16, 0.48]) {
        box(0.08, H - 0.48, 0.06, this.wallWoodMat, sx, H / 2 + 0.04, thick / 2 + 0.03);
      }
      box(len + 0.04, 0.22, thick + 0.08, this.extStuccoMat, 0, H - 0.08, 0.02);
      if (isCutaway) {
        box(len + 0.06, 0.12, 0.56, this.extStuccoMat, 0, H + 0.04, 0.22);
        box(len + 0.06, 0.05, 0.58, this.extDarkFrameMat, 0, H + 0.11, 0.22);
      }
    } else if (style === 'ext_entrance_door') {
      // Sleek automatic sliding glass main entrance doors (parted slightly open!)
      const H = EXT_WALL_H;
      box(0.14, H, 0.24, this.extDarkFrameMat, -T / 2, H / 2, 0);
      box(0.14, H, 0.24, this.extDarkFrameMat, T / 2, H / 2, 0);
      // Transom lintel beam
      box(len, 0.34, 0.24, this.extDarkFrameMat, 0, H - 0.17, 0);
      // Recessed sliding glass leaf slightly slid open toward edge
      box(T * 0.44, H - 0.42, 0.05, this.extGlassMat, -T * 0.22, (H - 0.42) / 2 + 0.04, 0);
      box(0.05, 0.55, 0.08, this.extDarkFrameMat, -0.02, 1.05, 0.03);
      // Dark threshold plate
      box(T, 0.04, 0.34, this.plinthGraniteMat, 0, 0.01, 0.04);
    } else if (style === 'glass_mid') {
      const H = 1.62;
      box(len, 0.32, 0.10, this.wallCreamMat, 0, 0.16, 0);
      box(len, 0.07, 0.12, this.wallWoodMat, 0, H, 0);
      box(0.09, H, 0.11, this.wallWoodMat, -T / 2, H / 2, 0);
      box(0.09, H, 0.11, this.wallWoodMat, T / 2, H / 2, 0);
      box(T - 0.08, H - 0.36, 0.035, this.wallGlassMat, 0, 0.34 + (H - 0.36) / 2, 0);
    } else if (style === 'doorway') {
      const H = 1.62;
      box(0.12, H, 0.12, this.wallWoodMat, -T / 2, H / 2, 0);
      box(0.12, H, 0.12, this.wallWoodMat, T / 2, H / 2, 0);
      box(len, 0.07, 0.12, this.wallWoodMat, 0, H, 0);
    }

    this.wallGroup.add(g);
  }

  buildEntrancePortico(entrance, state) {
    const leftW = gridToWorld(entrance.x, entrance.z);
    const rightW = gridToWorld(entrance.x + entrance.span - 1, entrance.z);
    const cx = (leftW.x + rightW.x) / 2;
    const edgeZ = leftW.z + T / 2;
    const canopyW = entrance.span * T + 1.3;
    const canopyD = 2.15;

    const g = new THREE.Group();
    g.position.set(cx, 0, edgeZ);

    // 1. Wide Travertine Entrance Steps bridging lobby floor (Y=0) down to campus promenade (Y=-0.185)
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 0.4, 0.12, 0.72), this.slabEdgeMat);
    step1.position.set(0, -0.06, 0.36);
    step1.receiveShadow = true;
    step1.castShadow = true;
    g.add(step1);

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 0.85, 0.10, 1.35), this.paverWalkMat);
    step2.position.set(0, -0.14, 0.68);
    step2.receiveShadow = true;
    g.add(step2);

    // Charcoal welcome mat flush at main threshold
    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(entrance.span * T - 0.2, 0.025, 0.7),
      this.cutCapMat,
    );
    matMesh.position.set(0, 0.005, 0.35);
    g.add(matMesh);

    // 2. Cantilevered Modern Architectural Entrance Canopy + Cedar Soffit + Slim Steel Columns
    const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(canopyW, 0.24, canopyD), this.extStuccoMat);
    canopyTop.position.set(0, EXT_WALL_H - 0.06, canopyD / 2 + 0.04);
    canopyTop.castShadow = true;
    canopyTop.receiveShadow = true;
    g.add(canopyTop);

    const canopyFascia = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 0.06, 0.08, canopyD + 0.06), this.extDarkFrameMat);
    canopyFascia.position.set(0, EXT_WALL_H + 0.08, canopyD / 2 + 0.04);
    g.add(canopyFascia);

    // Warm wood soffit underside
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(canopyW - 0.22, 0.05, canopyD - 0.2), this.wallWoodMat);
    soffit.position.set(0, EXT_WALL_H - 0.19, canopyD / 2 + 0.04);
    g.add(soffit);

    // Twin sleek dark steel front columns
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, EXT_WALL_H, 0.16), this.extDarkFrameMat);
      col.position.set(side * (canopyW / 2 - 0.18), EXT_WALL_H / 2 - 0.1, canopyD - 0.14);
      col.castShadow = true;
      g.add(col);
    }

    // Glowing recessed canopy downlights
    const spotMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.35, roughness: 0.2,
    });
    this.campusGlowMats.push(spotMat);
    for (const sx of [-canopyW * 0.26, 0, canopyW * 0.26]) {
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 10), spotMat);
      bulb.position.set(sx, EXT_WALL_H - 0.22, canopyD * 0.56);
      g.add(bulb);
    }

    // 3. Crisp Architectural Company Fascia Sign mounted proudly on the front of the Entrance Canopy!
    const signTex = makeFasciaSignTexture(state.companyName || 'Third’s Studio', 'TECH HQ · 188 THÙY VÂN');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.2, roughness: 0.35,
    });
    this.campusGlowMats.push(signMat);
    const signW = Math.min(canopyW - 0.3, 3.8);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(signW, 0.72, 0.10), signMat);
    signBox.position.set(0, EXT_WALL_H + 0.42, canopyD - 0.02);
    signBox.castShadow = true;
    g.add(signBox);

    // 4. Twin Architectural Planter Boxes flanking the entrance steps
    for (const side of [-1, 1]) {
      const px = side * (canopyW / 2 + 0.35);
      const planter = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.46, 0.88), this.extStuccoMat);
      planter.position.set(px, 0.05, 0.78);
      planter.castShadow = true;
      planter.receiveShadow = true;
      g.add(planter);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), this.hedgeMat);
      bush.position.set(px, 0.52, 0.78);
      bush.scale.set(1, 0.82, 1);
      bush.castShadow = true;
      g.add(bush);
    }

    this.wallGroup.add(g);
  }

  buildArchitecturalRoof(state, allBuilt, entrance, collectCells = null) {
    const floors = Math.max(1, Math.min(5, state.hqFloors || 1));
    const storyH = EXT_WALL_H;
    const deckGeo = new THREE.BoxGeometry(T + 0.02, 0.16, T + 0.02);
    const dummy = new THREE.Object3D();

    // Helper: extrude a full modern architectural story over a given cell set between baseY and baseY + storyH
    const buildUpperStory = (cells, baseY, isPenthouse = false) => {
      const cellSet = new Set(cells.map((c) => tileIndex(c.x, c.z)));
      // Floor slab spandrel band
      const slabInst = new THREE.InstancedMesh(deckGeo, this.extStuccoMat, cells.length);
      slabInst.receiveShadow = true;
      slabInst.castShadow = true;
      cells.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, baseY + 0.06, w.z);
        dummy.updateMatrix();
        slabInst.setMatrixAt(i, dummy.matrix);
      });
      this.roofGroup.add(slabInst);

      // Exterior panoramic glass curtain walls around this upper story's perimeter
      const dirs = [
        { dx: 0, dz: -1, edge: 'N', ox: 0, oz: -T / 2, rot: Math.PI },
        { dx: 0, dz: 1, edge: 'S', ox: 0, oz: T / 2, rot: 0 },
        { dx: -1, dz: 0, edge: 'W', ox: -T / 2, oz: 0, rot: -Math.PI / 2 },
        { dx: 1, dz: 0, edge: 'E', ox: T / 2, oz: 0, rot: Math.PI / 2 },
      ];
      const len = T + 0.06;
      const thick = 0.22;
      for (const c of cells) {
        const w = gridToWorld(c.x, c.z);
        for (const d of dirs) {
          const nx = c.x + d.dx;
          const nz = c.z + d.dz;
          if (inBounds(nx, nz) && cellSet.has(tileIndex(nx, nz))) continue;
          const wg = new THREE.Group();
          wg.position.set(w.x + d.ox, baseY, w.z + d.oz);
          wg.rotation.y = d.rot;

          const spandrel = new THREE.Mesh(new THREE.BoxGeometry(len, 0.50, thick), this.extStuccoMat);
          spandrel.position.set(0, 0.28, 0);
          spandrel.castShadow = true;
          wg.add(spandrel);

          const sill = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, thick + 0.02), this.extDarkFrameMat);
          sill.position.set(0, 0.56, 0);
          wg.add(sill);

          for (const mx of [-T / 2, 0, T / 2]) {
            const mull = new THREE.Mesh(new THREE.BoxGeometry(mx === 0 ? 0.06 : 0.12, storyH, thick + 0.02), this.extDarkFrameMat);
            mull.position.set(mx, storyH / 2, 0);
            wg.add(mull);
          }

          const pane = new THREE.Mesh(new THREE.BoxGeometry(T - 0.1, storyH - 0.72, 0.05), this.extGlassMat);
          pane.position.set(0, 0.58 + (storyH - 0.72) / 2, 0);
          wg.add(pane);

          const louver = new THREE.Mesh(
            new THREE.BoxGeometry(len, 0.07, 0.34),
            isPenthouse ? this.extDarkFrameMat : this.wallWoodMat,
          );
          louver.position.set(0, storyH - 0.30, 0.19);
          wg.add(louver);

          const crown = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.22, thick + 0.08), this.extStuccoMat);
          crown.position.set(0, storyH - 0.08, 0.02);
          wg.add(crown);

          this.roofGroup.add(wg);
        }
      }
    };

    const buildFlatParapetRoof = (cells, roofY, withSkylight = false) => {
      const cellSet = new Set(cells.map((c) => tileIndex(c.x, c.z)));
      const skylightTiles = new Set();
      if (withSkylight) {
        const recCells = cells.filter((c) => c.rm === 'reception');
        if (recCells.length >= 4) {
          let minX = 99; let maxX = -1; let minZ = 99; let maxZ = -1;
          for (const c of recCells) {
            minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
            minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
          }
          const cx = Math.floor((minX + maxX) / 2);
          const cz = Math.floor((minZ + maxZ) / 2);
          for (let dz = 0; dz <= 1; dz++) {
            for (let dx = 0; dx <= 1; dx++) {
              const idx = tileIndex(cx + dx, cz + dz);
              if (cellSet.has(idx)) skylightTiles.add(idx);
            }
          }
        }
      }

      const solidCells = cells.filter((c) => !skylightTiles.has(tileIndex(c.x, c.z)));
      if (solidCells.length) {
        const deckInst = new THREE.InstancedMesh(deckGeo, this.roofDeckMat, solidCells.length);
        deckInst.receiveShadow = true;
        deckInst.castShadow = true;
        solidCells.forEach((c, i) => {
          const w = gridToWorld(c.x, c.z);
          dummy.position.set(w.x, roofY, w.z);
          dummy.updateMatrix();
          deckInst.setMatrixAt(i, dummy.matrix);
        });
        this.roofGroup.add(deckInst);
      }

      // Perimeter parapet + dark coping cap
      for (const c of cells) {
        const w = gridToWorld(c.x, c.z);
        const dirs = [
          { dx: 0, dz: -1, ox: 0, oz: -T / 2, rot: 0 },
          { dx: 0, dz: 1, ox: 0, oz: T / 2, rot: 0 },
          { dx: -1, dz: 0, ox: -T / 2, oz: 0, rot: Math.PI / 2 },
          { dx: 1, dz: 0, ox: T / 2, oz: 0, rot: Math.PI / 2 },
        ];
        for (const d of dirs) {
          const nx = c.x + d.dx;
          const nz = c.z + d.dz;
          if (inBounds(nx, nz) && cellSet.has(tileIndex(nx, nz))) continue;
          const para = new THREE.Mesh(new THREE.BoxGeometry(T + 0.16, 0.36, 0.24), this.extStuccoMat);
          para.position.set(w.x + d.ox, roofY + 0.24, w.z + d.oz);
          para.rotation.y = d.rot;
          para.castShadow = true;
          this.roofGroup.add(para);

          const cap = new THREE.Mesh(new THREE.BoxGeometry(T + 0.18, 0.06, 0.28), this.extDarkFrameMat);
          cap.position.set(w.x + d.ox, roofY + 0.44, w.z + d.oz);
          cap.rotation.y = d.rot;
          this.roofGroup.add(cap);
        }
      }

      if (skylightTiles.size) {
        let sx = 0; let sz = 0;
        for (const idx of skylightTiles) {
          const w = gridToWorld(idx % GRID.SIZE, Math.floor(idx / GRID.SIZE));
          sx += w.x; sz += w.z;
        }
        sx /= skylightTiles.size; sz /= skylightTiles.size;
        const skyW = skylightTiles.size >= 4 ? T * 2 : T;
        const skyD = skylightTiles.size >= 4 ? T * 2 : T;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(skyW + 0.22, 0.26, skyD + 0.22), this.extDarkFrameMat);
        frame.position.set(sx, roofY + 0.14, sz);
        this.roofGroup.add(frame);

        const glassMat = new THREE.MeshStandardMaterial({
          color: '#bae6fd', emissive: '#fef08a', emissiveIntensity: 0.15, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.72,
        });
        this.campusGlowMats.push(glassMat);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(skyW - 0.12, 0.14, skyD - 0.12), glassMat);
        pane.position.set(sx, roofY + 0.26, sz);
        this.roofGroup.add(pane);
      }
    };

    const addTerraceShrubs = (terraceCells, yLevel, maxCount = 6) => {
      terraceCells.filter((_, idx) => idx % 4 === 0).slice(0, maxCount).forEach((c) => {
        const w = gridToWorld(c.x, c.z);
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), this.hedgeMat);
        bush.position.set(w.x, yLevel + 0.42, w.z);
        bush.castShadow = true;
        this.roofGroup.add(bush);
      });
    };

    // Stack real player-built stories 2..floors so custom upper floor edits reflect 1:1 on the exterior 3D tower!
    let topCells = allBuilt;
    let topRoofY = storyH + 0.04;

    for (let f = 2; f <= floors; f++) {
      const realCells = collectCells ? collectCells(f) : [];
      const curCells = realCells.length >= 4 ? realCells : topCells;
      const curSet = new Set(curCells.map((c) => tileIndex(c.x, c.z)));
      const lowerTerrace = topCells.filter((c) => !curSet.has(tileIndex(c.x, c.z)));
      if (lowerTerrace.length) {
        buildFlatParapetRoof(lowerTerrace, (f - 1) * storyH + 0.04, false);
        if (f >= 3) addTerraceShrubs(lowerTerrace, (f - 1) * storyH, 6);
      }
      buildUpperStory(curCells, (f - 1) * storyH, f >= 4 || f === floors);
      topCells = curCells;
      topRoofY = f * storyH + 0.04;
    }

    // Topmost roof deck + architectural glass skylight atrium
    buildFlatParapetRoof(topCells, topRoofY, floors < 5);

    // Floor 5 Signature Rooftop Helipad + Illuminated Crown Beacons!
    if (floors >= 5 && topCells.length) {
      let minX = 99; let maxX = -1; let minZ = 99; let maxZ = -1;
      for (const c of topCells) {
        minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
        minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
      }
      const centerW = gridToWorld((minX + maxX) / 2, (minZ + maxZ) / 2);
      const padR = Math.min(2.6, Math.max(1.6, Math.min(maxX - minX + 1, maxZ - minZ + 1) * T * 0.34));
      const padGroup = new THREE.Group();
      padGroup.position.set(centerW.x, topRoofY + 0.14, centerW.z);

      const padDeck = new THREE.Mesh(
        new THREE.CylinderGeometry(padR, padR + 0.14, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 }),
      );
      padDeck.receiveShadow = true;
      padGroup.add(padDeck);

      const ringMat = new THREE.MeshStandardMaterial({
        color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.45, roughness: 0.3,
      });
      this.campusGlowMats.push(ringMat);
      const ring = new THREE.Mesh(new THREE.RingGeometry(padR * 0.72, padR * 0.84, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.092;
      padGroup.add(ring);

      // Bold painted 'H' marking on Helipad
      const hMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
      const barH = padR * 0.82;
      const barT = padR * 0.14;
      for (const hx of [-padR * 0.24, padR * 0.24]) {
        const leg = new THREE.Mesh(new THREE.PlaneGeometry(barT, barH), hMat);
        leg.rotation.x = -Math.PI / 2;
        leg.position.set(hx, 0.095, 0);
        padGroup.add(leg);
      }
      const cross = new THREE.Mesh(new THREE.PlaneGeometry(padR * 0.56, barT), hMat);
      cross.rotation.x = -Math.PI / 2;
      cross.position.set(0, 0.095, 0);
      padGroup.add(cross);

      // 4 perimeter safety beacon lights
      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.8, roughness: 0.2,
      });
      this.campusGlowMats.push(beaconMat);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), beaconMat);
        b.position.set(Math.cos(a) * (padR * 0.92), 0.16, Math.sin(a) * (padR * 0.92));
        padGroup.add(b);
      }
      this.roofGroup.add(padGroup);
    }

    // Clean aligned 2x3 Architectural Solar Panel Array mounted on aluminum rails on topmost Meeting roof
    const solarZone = topCells.filter((c) => c.rm === 'meeting');
    if (solarZone.length >= 6 && floors < 5) {
      let minX = 99; let maxX = -1; let minZ = 99; let maxZ = -1;
      for (const c of solarZone) {
        minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
        minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
      }
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const centerW = gridToWorld(cx, cz);
      for (let row = 0; row < 2; row++) {
        const rz = centerW.z + (row - 0.5) * 1.65;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 0.14), this.extDarkFrameMat);
        rail.position.set(centerW.x, topRoofY + 0.12, rz);
        this.roofGroup.add(rail);
        for (let col = 0; col < 3; col++) {
          const rx = centerW.x + (col - 1) * 1.48;
          const panel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 1.1), this.solarMat);
          panel.position.set(rx, topRoofY + 0.28, rz);
          panel.rotation.x = 0.24;
          panel.castShadow = true;
          this.roofGroup.add(panel);
        }
      }
    }

    // Sleek Rooftop HVAC Unit on topmost CEO wing (floors 1..4)
    const ceoCell = topCells.find((c) => c.rm === 'ceo') || topCells[0];
    if (ceoCell && floors < 5) {
      const w = gridToWorld(ceoCell.x + 1, ceoCell.z + 1);
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 1.5), this.plinthGraniteMat);
      hvac.position.set(w.x, topRoofY + 0.48, w.z);
      hvac.castShadow = true;
      this.roofGroup.add(hvac);
      for (const fx of [-0.52, 0.52]) {
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12), this.extDarkFrameMat);
        fan.position.set(w.x + fx, topRoofY + 0.92, w.z);
        this.roofGroup.add(fan);
      }
    }

    // Illuminated 3D Rooftop Sign mounted proudly on topmost south parapet!
    const entW = gridToWorld(entrance.x + (entrance.span - 1) * 0.5, entrance.z);
    const roofSub = floors >= 5
      ? 'SIÊU TRỤ SỞ · 5 TẦNG + HELIPAD'
      : floors === 4
        ? 'TỔ HỢP R&D · 4 TẦNG'
        : floors === 3
          ? 'THIRD’S TOWER · 3 TẦNG'
          : floors === 2
            ? 'TECH HUB · 2 TẦNG'
            : 'VŨNG TÀU · COASTAL TECH HQ';
    const roofSignTex = makeFasciaSignTexture(state.companyName || 'Third’s Studio', roofSub);
    const roofSignMat = new THREE.MeshStandardMaterial({
      map: roofSignTex, emissive: '#ffffff', emissiveMap: roofSignTex, emissiveIntensity: floors >= 4 ? 0.42 : 0.28, roughness: 0.35,
    });
    this.campusGlowMats.push(roofSignMat);
    const signW = floors >= 4 ? 6.0 : floors >= 2 ? 5.2 : 4.6;
    const signH = floors >= 4 ? 1.32 : floors >= 2 ? 1.15 : 1.05;
    const roofSign = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.18), roofSignMat);
    roofSign.position.set(entW.x, topRoofY + 0.98, entW.z + T / 2 - 0.16);
    roofSign.castShadow = true;
    this.roofGroup.add(roofSign);

    // Mark every mesh in roofGroup so clicking the closed HQ building enters/inspects HQ cleanly!
    this.roofGroup.traverse((o) => { o.userData.isHqBuilding = true; });
  }

  // --- Dynamic Landscaped Corporate Mega-Campus 32x32 (auto-clears whenever player expands rooms!) ---

  rebuildCampusGrounds(state) {
    disposeGroup(this.campusGroup);

    const entrance = findMainEntrance(state);
    const entLeft = gridToWorld(entrance.x, entrance.z);
    const entRight = gridToWorld(entrance.x + entrance.span - 1, entrance.z);
    const entX = (entLeft.x + entRight.x) / 2;
    const entEdgeZ = entLeft.z + T / 2;

    const usedExterior = new Set();
    const markUsed = (x0, z0, x1, z1) => {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) usedExterior.add(`${x},${z}`);
      }
    };

    const addBollard = (wx, wz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.62, 8), this.extDarkFrameMat);
      post.position.set(wx, CAMPUS_Y + 0.31, wz);
      post.castShadow = true;
      this.campusGroup.add(post);
      const glow = new THREE.MeshStandardMaterial({
        color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.25, roughness: 0.2,
      });
      this.campusGlowMats.push(glow);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 8), glow);
      lamp.position.set(wx, CAMPUS_Y + 0.56, wz);
      this.campusGroup.add(lamp);
    };

    // 1. Grand Travertine Main Entrance Promenade connecting Main Glass Doors straight to Thuy Van Sidewalk!
    const B = HALF + 0.65; // 26.25 for 32x32 mega-campus
    const walkStartZ = Math.min(B - 0.1, entEdgeZ + 0.35);
    const walkEndZ = HALF + 1.2; // 26.8
    if (walkEndZ > walkStartZ + 0.4) {
      const walkLen = walkEndZ - walkStartZ;
      const walkW = Math.max(3.8, entrance.span * T + 1.0);
      const walkCenterZ = (walkStartZ + walkEndZ) / 2;

      const curb = new THREE.Mesh(new THREE.BoxGeometry(walkW + 0.36, 0.03, walkLen), this.plinthGraniteMat);
      curb.position.set(entX, CAMPUS_Y + 0.015, walkCenterZ);
      curb.receiveShadow = true;
      this.campusGroup.add(curb);

      const pave = new THREE.Mesh(new THREE.BoxGeometry(walkW, 0.042, walkLen), this.paverWalkMat);
      pave.position.set(entX, CAMPUS_Y + 0.022, walkCenterZ);
      pave.receiveShadow = true;
      this.campusGroup.add(pave);

      // Garden bollard lights lining the entrance promenade
      for (let bz = walkStartZ + 1.8; bz < walkEndZ - 0.6; bz += 3.2) {
        addBollard(entX - walkW / 2 - 0.32, bz);
        addBollard(entX + walkW / 2 + 0.32, bz);
      }

      for (let gz = entrance.z + 1; gz < GRID.SIZE; gz++) {
        for (let gx = entrance.x; gx < entrance.x + entrance.span; gx++) {
          usedExterior.add(`${gx},${gz}`);
        }
      }
    }

    // 2. Architectural Perimeter Campus Border Wall & Clipped Hedges (outside 32x32 grid at +/-26.25)
    // Leaves crisp openings at South Pedestrian Promenade (entX +/- 2.6) and East Parking Driveway (Z = 4.6..9.8)!
    const addPerimeterSegment = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.8) return;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const rot = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.38, 0.34), this.extStuccoMat);
      wall.position.set(cx, CAMPUS_Y + 0.19, cz);
      wall.rotation.y = rot;
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.campusGroup.add(wall);

      const hedge = new THREE.Mesh(new THREE.BoxGeometry(len - 0.25, 0.36, 0.42), this.hedgeMat);
      hedge.position.set(cx, CAMPUS_Y + 0.52, cz);
      hedge.rotation.y = rot;
      hedge.castShadow = true;
      this.campusGroup.add(hedge);
    };

    const southGapL = Math.max(-B + 1.5, entX - 2.6);
    const southGapR = Math.min(B - 1.5, entX + 2.6);
    addPerimeterSegment(-B, B, southGapL, B);
    addPerimeterSegment(southGapR, B, B, B);
    addPerimeterSegment(-B, -B, B, -B);
    addPerimeterSegment(-B, -B, -B, B);
    addPerimeterSegment(B, -B, B, 4.6);
    addPerimeterSegment(B, 9.8, B, B);

    for (const [px, pz] of [[-B, -B], [B, -B], [-B, B], [B, B], [southGapL, B], [southGapR, B], [B, 4.6], [B, 9.8]]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.92, 0.56), this.extStuccoMat);
      pil.position.set(px, CAMPUS_Y + 0.46, pz);
      pil.castShadow = true;
      this.campusGroup.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), this.extDarkFrameMat);
      cap.position.set(px, CAMPUS_Y + 0.96, pz);
      this.campusGroup.add(cap);
    }

    // 3. Corporate Stone Monument Sign at South-West Campus Entrance!
    const monGroup = new THREE.Group();
    const monX = Math.max(-B + 2.2, southGapL - 2.8);
    monGroup.position.set(monX, CAMPUS_Y, B - 0.75);
    const monBase = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.34, 0.72), this.plinthGraniteMat);
    monBase.position.y = 0.17;
    monBase.castShadow = true;
    monGroup.add(monBase);
    const monBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 0.46), this.extStuccoMat);
    monBody.position.y = 0.92;
    monBody.castShadow = true;
    monGroup.add(monBody);
    const monTex = makeSignTexture(
      (state.companyName || 'THIRD’S STUDIO').toUpperCase().slice(0, 16),
      '188 THÙY VÂN · TP. VŨNG TÀU',
      '#1e293b',
      '#fbbf24',
    );
    const monSignMat = new THREE.MeshStandardMaterial({
      map: monTex, emissive: '#ffffff', emissiveMap: monTex, emissiveIntensity: 0.18, roughness: 0.35,
    });
    this.campusGlowMats.push(monSignMat);
    const monPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.88, 0.06), monSignMat);
    monPlaque.position.set(0, 0.94, 0.25);
    monGroup.add(monPlaque);
    this.campusGroup.add(monGroup);

    // 4. Dynamic Employee Parking Lot & Shaded Motorbike Bay (Outer East perimeter tiles x=29..31, z=19..21 -> Z = 4.8..9.6!)
    const parkingCars = ['car/sedan', 'car/suv', 'car/hatchback-sports', 'car/sedan-sports'];
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const eastX0 = GRID.SIZE - 3; // 29
    const eastX1 = GRID.SIZE - 1; // 31

    if (isRectEmpty(state, eastX0, 19, eastX1, 21)) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 4.8), this.asphaltMat);
      pad.position.set(23.8, CAMPUS_Y + 0.02, 7.2);
      pad.receiveShadow = true;
      this.campusGroup.add(pad);
      markUsed(eastX0, 19, eastX1, 21);

      // Upper Parking Bays (tiles x=29..31, z=15..18 -> Z = -1.6 .. 4.8)
      if (isRectEmpty(state, eastX0, 15, eastX1, 18)) {
        const upperLot = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.04, 6.4), this.asphaltMat);
        upperLot.position.set(23.2, CAMPUS_Y + 0.02, 1.6);
        upperLot.receiveShadow = true;
        this.campusGroup.add(upperLot);
        markUsed(eastX0, 15, eastX1, 18);

        const stallZs = [0.2, 2.8];
        stallZs.forEach((sz, idx) => {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.1), stripeMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(23.2, CAMPUS_Y + 0.045, sz - 1.25);
          this.campusGroup.add(line);

          const stop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.4), this.slabEdgeMat);
          stop.position.set(21.55, CAMPUS_Y + 0.08, sz);
          this.campusGroup.add(stop);

          const car = cloneCityAsset(parkingCars[idx], 0.98);
          if (car) {
            car.position.set(23.25, CAMPUS_Y + 0.04, sz);
            car.rotation.y = -Math.PI / 2;
            this.campusGroup.add(car);
          }
        });
      }

      // Lower South-East Parking Court (tiles x=26..31, z=22..24 -> X = 16.0..25.6, Z = 9.6..14.4)
      if (isRectEmpty(state, eastX0 - 3, 22, eastX1, 24)) {
        const lowerLot = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.04, 4.8), this.asphaltMat);
        lowerLot.position.set(21.0, CAMPUS_Y + 0.02, 11.8);
        lowerLot.receiveShadow = true;
        this.campusGroup.add(lowerLot);
        markUsed(eastX0 - 3, 22, eastX1, 24);

        if (isRectEmpty(state, eastX0 - 3, 19, eastX0 - 1, 21)) {
          const conn = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 4.8), this.asphaltMat);
          conn.position.set(18.6, CAMPUS_Y + 0.02, 7.2);
          conn.receiveShadow = true;
          this.campusGroup.add(conn);
          markUsed(eastX0 - 3, 19, eastX0 - 1, 21);
        }

        [17.8, 20.4].forEach((sx, idx) => {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 3.2), stripeMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(sx - 1.25, CAMPUS_Y + 0.046, 11.4);
          this.campusGroup.add(line);
          const car = cloneCityAsset(parkingCars[idx + 2], 0.98);
          if (car) {
            car.position.set(sx, CAMPUS_Y + 0.042, 11.4);
            car.rotation.y = Math.PI;
            this.campusGroup.add(car);
          }
        });

        const shed = new THREE.Group();
        shed.position.set(23.8, CAMPUS_Y + 0.042, 11.6);
        const shedBase = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 2.5), this.slabEdgeMat);
        shedBase.position.y = 0.025;
        shedBase.receiveShadow = true;
        shed.add(shedBase);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 2.2), this.extDarkFrameMat);
        roof.position.y = 1.68;
        roof.rotation.x = -0.08;
        roof.castShadow = true;
        shed.add(roof);
        for (const [px, pz] of [[-1.2, -0.9], [1.2, -0.9], [-1.2, 0.9], [1.2, 0.9]]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.68, 6), this.extDarkFrameMat);
          p.position.set(px, 0.84, pz);
          shed.add(p);
        }
        const scColors = ['#ef4444', '#0ea5e9', '#f59e0b'];
        scColors.forEach((col, i) => {
          const sc = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, 0.56, 1.15),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }),
          );
          sc.position.set(-0.75 + i * 0.75, 0.36, 0.05);
          sc.castShadow = true;
          shed.add(sc);
        });
        this.campusGroup.add(shed);
      }
    }

    // 5. Architectural Reflecting Water Pool beside Main Promenade (tiles x=18..19, z=24..26)
    if (isRectEmpty(state, 18, 24, 19, 26) && !usedExterior.has('18,25') && !usedExterior.has('19,25')) {
      const pw = gridToWorld(18.5, 25);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 4.0), this.extStuccoMat);
      rim.position.set(pw.x, CAMPUS_Y + 0.14, pw.z);
      rim.castShadow = true;
      rim.receiveShadow = true;
      this.campusGroup.add(rim);
      const water = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 3.6), this.waterMat);
      water.position.set(pw.x, CAMPUS_Y + 0.22, pw.z);
      this.campusGroup.add(water);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.54, 10), this.plinthGraniteMat);
      spout.position.set(pw.x, CAMPUS_Y + 0.36, pw.z);
      this.campusGroup.add(spout);
      const jet = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.1, transparent: true, opacity: 0.85 }),
      );
      jet.position.set(pw.x, CAMPUS_Y + 0.66, pw.z);
      jet.scale.set(1.1, 0.65, 1.1);
      this.campusGroup.add(jet);
      markUsed(18, 24, 19, 26);
    }

    // 6. Sea-View Outdoor Café Deck / Break Courtyard (South-West foreground tiles x=10..12, z=25..27)
    if (isRectEmpty(state, 10, 25, 12, 27) && !usedExterior.has('12,26')) {
      const dw = gridToWorld(11, 26);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.10, 3.8), this.deckWoodMat);
      deck.position.set(dw.x, CAMPUS_Y + 0.05, dw.z);
      deck.receiveShadow = true;
      deck.castShadow = true;
      this.campusGroup.add(deck);
      markUsed(10, 25, 12, 27);

      const umbMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.65, side: THREE.DoubleSide });
      const topMat = new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.55 });
      for (const ox of [-1.15, 1.15]) {
        const tx = dw.x + ox;
        const tz = dw.z;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.05, 8), this.extDarkFrameMat);
        pole.position.set(tx, CAMPUS_Y + 1.1, tz);
        this.campusGroup.add(pole);
        const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 12), topMat);
        tableTop.position.set(tx, CAMPUS_Y + 0.78, tz);
        tableTop.castShadow = true;
        this.campusGroup.add(tableTop);
        const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.38, 8), umbMat);
        umbrella.position.set(tx, CAMPUS_Y + 2.08, tz);
        umbrella.castShadow = true;
        this.campusGroup.add(umbrella);
        for (const cz of [-0.68, 0.68]) {
          const chair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.38), this.wallWoodMat);
          chair.position.set(tx, CAMPUS_Y + 0.32, tz + cz);
          chair.castShadow = true;
          this.campusGroup.add(chair);
        }
      }
    }

    // 7. Lush Mega-Campus Perimeter Trees & Coastal Corner Palms (auto-cleared whenever player builds rooms!)
    const candidateTrees = [
      { gx: 1, gz: 1, kind: 'tree', sc: 1.0 },
      { gx: 1, gz: 8, kind: 'tree', sc: 0.90 },
      { gx: 1, gz: 16, kind: 'tree', sc: 0.92 },
      { gx: 1, gz: 24, kind: 'tree', sc: 0.88 },
      { gx: 1, gz: 30, kind: 'palm', sc: 0.98, lean: 0.14 },
      { gx: 8, gz: 1, kind: 'tree', sc: 0.92 },
      { gx: 16, gz: 1, kind: 'tree', sc: 0.96 },
      { gx: 24, gz: 1, kind: 'tree', sc: 0.94 },
      { gx: 30, gz: 1, kind: 'tree', sc: 1.0 },
      { gx: 30, gz: 8, kind: 'tree', sc: 0.88 },
      { gx: 30, gz: 30, kind: 'palm', sc: 0.96, lean: -0.14 },
      { gx: 8, gz: 30, kind: 'palm', sc: 0.92, lean: 0.12 },
      { gx: 24, gz: 30, kind: 'palm', sc: 0.92, lean: -0.12 },
    ];
    candidateTrees.forEach((t, i) => {
      if (usedExterior.has(`${t.gx},${t.gz}`)) return;
      if (!isCellClearOfRooms(state, t.gx, t.gz, 1)) return;
      const wp = gridToWorld(t.gx, t.gz);
      if (t.kind === 'palm') {
        const palm = createPalmTree(t.sc, t.lean || 0.12);
        palm.position.set(wp.x, CAMPUS_Y + 0.02, wp.z);
        palm.rotation.y = i * 1.3;
        this.campusGroup.add(palm);
        this.campusPalms.push({ group: palm, phase: i * 1.1 });
      } else {
        const tree = createTropicalTree(t.sc, i);
        tree.position.set(wp.x, CAMPUS_Y + 0.02, wp.z);
        tree.rotation.y = i * 1.4;
        this.campusGroup.add(tree);
      }
    });
  }

  rebuildFurniture(state) {
    while (this.furnGroup.children.length) {
      this.furnGroup.remove(this.furnGroup.children[0]);
    }
    this.furnMeshes.clear();
    this.animatedLeds = [];

    const activeF = this.getActiveFloor(state);
    const activeY = this.getActiveBaseY(state);

    for (const item of state.furniture) {
      if ((item.floor || 1) !== activeF) continue;
      const def = FURNITURE[item.type];
      if (!def) continue;
      const mesh = createFurnitureMesh(item.type);
      const r = ((item.rot % 4) + 4) % 4;
      const fw = r % 2 === 0 ? def.w : def.d;
      const fd = r % 2 === 0 ? def.d : def.w;
      const cx = item.x + (fw - 1) * 0.5;
      const cz = item.z + (fd - 1) * 0.5;
      const wpos = gridToWorld(cx, cz);

      mesh.position.set(wpos.x, activeY + 0.005, wpos.z);
      mesh.rotation.y = (r * Math.PI) / 2;
      mesh.userData.furnId = item.id;

      this.furnGroup.add(mesh);
      this.furnMeshes.set(item.id, mesh);
      if (mesh.userData.animatedLeds?.length) {
        this.animatedLeds.push(...mesh.userData.animatedLeds);
      }
    }
  }

  // --- Sync Animated Chibi Staff, Visiting Vung Tau Clients & Speech Bubbles ---

  syncStaff(state, dt, timeSec) {
    const alive = new Set();
    const cw = this._viewW;
    const ch = this._viewH;
    const activeBubbles = new Set();
    const proj = this._projVec;
    const activeF = this.getActiveFloor(state);
    const activeY = this.getActiveBaseY(state);

    const updateBubble = (id, wx, wy, wz, bubble) => {
      if (!bubble || !this.cutawayMode) return;
      activeBubbles.add(id);
      let el = this.bubbleEls.get(id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'chibi-bubble';
        this.popupLayer.appendChild(el);
        this.bubbleEls.set(id, el);
      }
      if (el.dataset.txt !== bubble.text) {
        el.dataset.txt = bubble.text;
        el.dataset.kind = bubble.kind || 'chat';
        el.textContent = bubble.text;
      }
      proj.set(wx, wy + 1.72, wz).project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * cw;
      const sy = (-proj.y * 0.5 + 0.5) * ch;
      if (Math.abs((el._lx ?? -9999) - sx) > 0.4 || Math.abs((el._ly ?? -9999) - sy) > 0.4) {
        el._lx = sx;
        el._ly = sy;
        el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      }
    };

    for (const st of state.staff) {
      alive.add(st.id);
      let actor = this.staffActors.get(st.id);
      if (!actor) {
        const roleColor = ROLES[st.role]?.color || '#3b82f6';
        actor = createChibiCharacter({ id: st.id, name: st.name, role: st.role, roleColor });
        actor.group.userData.staffId = st.id;
        this.staffGroup.add(actor.group);
        this.staffActors.set(st.id, actor);
      }

      const onFloor = (st.floor || 1) === activeF;
      actor.group.visible = onFloor && this.cutawayMode;
      if (!onFloor) continue;

      const wpos = gridToWorld(st.x, st.z);
      actor.group.position.set(wpos.x, activeY + 0.01, wpos.z);

      const targetRot = st.facing || 0;
      let diff = targetRot - actor.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.group.rotation.y += diff * Math.min(1, dt * 10);

      const mood = st.state === 'celebrate' || st.state === 'chatting' || st.state === 'presenting'
        ? 'excited'
        : st.energy < 32
          ? 'tired'
          : st.state === 'working' || st.state === 'maintaining'
            ? 'focused'
            : 'normal';

      let action = 'idle';
      if (state.speed === 0) {
        action = st.state === 'working' ? 'working' : 'idle';
      } else if (st.state === 'walking') {
        action = 'walking';
      } else if (st.state === 'working') {
        action = 'working';
      } else if (st.state === 'break') {
        const am = state.furniture.find((f) => f.id === st.amenityId);
        action = am?.type === 'lounge_sofa' ? 'sit' : 'coffee';
      } else if (st.state === 'presenting') {
        action = 'presenting';
      } else if (st.state === 'maintaining') {
        action = 'maintaining';
      } else if (st.state === 'chatting') {
        action = 'chatting';
      } else if (st.state === 'celebrate') {
        action = 'celebrate';
      }

      actor.setAction(action, mood);
      actor.update(dt, state.speed === 0 ? 0.2 : state.speed);
      updateBubble(st.id, wpos.x, activeY, wpos.z, st.bubble);
    }

    for (const [id, actor] of this.staffActors.entries()) {
      if (!alive.has(id)) {
        this.staffGroup.remove(actor.group);
        this.staffActors.delete(id);
      }
    }

    // Visiting Vung Tau clients entering through the Main Glass Entrance into Floor 1 Reception Lobby
    const aliveVis = new Set();
    for (const v of (state.visitors || [])) {
      aliveVis.add(v.id);
      let actor = this.visitorActors.get(v.id);
      if (!actor) {
        actor = createChibiCharacter({ id: v.id, name: v.name, role: 'visitor', isVisitor: true });
        this.staffGroup.add(actor.group);
        this.visitorActors.set(v.id, actor);
      }
      const visVisible = activeF === 1 && this.cutawayMode;
      actor.group.visible = visVisible;
      if (!visVisible) continue;
      const wp = gridToWorld(v.x, v.z);
      actor.group.position.set(wp.x, 0.01, wp.z);
      let diff = (v.facing || 0) - actor.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.group.rotation.y += diff * Math.min(1, dt * 10);
      actor.setAction(v.phase === 'greeting' ? 'chatting' : 'walking', v.phase === 'greeting' ? 'excited' : 'normal');
      actor.update(dt, state.speed === 0 ? 0.2 : state.speed);
      updateBubble(v.id, wp.x, 0, wp.z, v.bubble);
    }

    for (const [id, actor] of this.visitorActors.entries()) {
      if (!aliveVis.has(id)) {
        this.staffGroup.remove(actor.group);
        this.visitorActors.delete(id);
      }
    }

    for (const [id, el] of this.bubbleEls.entries()) {
      if (!activeBubbles.has(id)) {
        el.remove();
        this.bubbleEls.delete(id);
      }
    }

    // Update selection ring position (Chibi staff, furniture, outdoor landscape, city property, OR Mega Land Plot!)
    if (this.selectedPlotId && LAND_PLOTS[this.selectedPlotId]) {
      const lp = LAND_PLOTS[this.selectedPlotId];
      this.selectRing.position.set(lp.x, 0.25, lp.z);
      this.selectRing.scale.setScalar(Math.max(lp.w, lp.d) * 0.56 + Math.sin(timeSec * 3.5) * 0.45);
      this.selectRing.visible = true;
    } else if (this.selectedPropertyId && CITY_PROPERTIES[this.selectedPropertyId]) {
      const pdef = CITY_PROPERTIES[this.selectedPropertyId];
      const ringY = pdef.id === 'prop_lighthouse' ? 0.14 : 0.09;
      this.selectRing.position.set(pdef.x, ringY, pdef.z);
      const baseSc = pdef.id === 'prop_lighthouse' ? 11.5 : 8.2;
      this.selectRing.scale.setScalar(baseSc + Math.sin(timeSec * 4) * 0.35);
      this.selectRing.visible = true;
    } else if (this.selectedLandId && this.landMeshes.has(this.selectedLandId)) {
      const p = this.landMeshes.get(this.selectedLandId).position;
      this.selectRing.position.set(p.x, p.y + 0.06, p.z);
      this.selectRing.scale.setScalar(2.1 + Math.sin(timeSec * 4) * 0.08);
      this.selectRing.visible = true;
    } else if (this.cutawayMode && this.selectedStaffId && this.staffActors.has(this.selectedStaffId) && this.staffActors.get(this.selectedStaffId).group.visible) {
      const p = this.staffActors.get(this.selectedStaffId).group.position;
      this.selectRing.position.set(p.x, p.y + 0.04, p.z);
      this.selectRing.scale.setScalar(1 + Math.sin(timeSec * 5) * 0.06);
      this.selectRing.visible = true;
    } else if (this.cutawayMode && this.selectedFurnId && this.furnMeshes.has(this.selectedFurnId)) {
      const p = this.furnMeshes.get(this.selectedFurnId).position;
      this.selectRing.position.set(p.x, p.y + 0.045, p.z);
      this.selectRing.scale.setScalar(1.4 + Math.sin(timeSec * 4) * 0.05);
      this.selectRing.visible = true;
    } else if (this.cutawayMode && this.selectedLandId && this.landMeshes.has(this.selectedLandId)) {
      const p = this.landMeshes.get(this.selectedLandId).position;
      this.selectRing.position.set(p.x, p.y + 0.055, p.z);
      this.selectRing.scale.setScalar(1.65 + Math.sin(timeSec * 4) * 0.06);
      this.selectRing.visible = true;
    } else {
      this.selectRing.visible = false;
    }

    // Drain simulation floating popups into projected 3D HUD badges
    while (state.popups.length) {
      const pop = state.popups.shift();
      const popFloor = pop.floor || 1;
      if (this.cutawayMode && popFloor !== activeF) continue;
      const wp = gridToWorld(pop.x, pop.z);
      const popBaseY = (popFloor - 1) * EXT_WALL_H;
      const el = document.createElement('div');
      el.className = 'float-pop';
      el.textContent = pop.text;
      el.style.color = pop.color || '#16a34a';
      this.popupLayer.appendChild(el);
      this.activePopups.push({
        el,
        pos: new THREE.Vector3(wp.x, popBaseY + (this.cutawayMode ? 2.05 : 3.6), wp.z),
        age: 0,
        maxAge: 1.5,
      });
    }

    for (let i = this.activePopups.length - 1; i >= 0; i--) {
      const p = this.activePopups[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.el.remove();
        this.activePopups.splice(i, 1);
        continue;
      }
      const t = p.age / p.maxAge;
      const worldPt = p.pos.clone();
      worldPt.y += t * 1.15;
      worldPt.project(this.camera);
      const sx = (worldPt.x * 0.5 + 0.5) * cw;
      const sy = (-worldPt.y * 0.5 + 0.5) * ch;
      p.el.style.transform = `translate(-50%, -50%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      p.el.style.opacity = String(t < 0.7 ? 1 : (1 - t) / 0.3);
    }

    for (const led of this.animatedLeds) {
      const pulse = 0.55 + 0.65 * Math.sin(timeSec * 4.5 + led.phase);
      led.mat.emissiveIntensity = Math.max(0.15, pulse);
    }
  }

  // --- Ghost Preview for Build Tools ---

  syncGhost() {
    if (this.ghostMesh) {
      this.overlayGroup.remove(this.ghostMesh);
      this.ghostMesh = null;
      this.ghostType = null;
      this.ghostMat = null;
      this.ghostBaseMat = null;
    }
    const isFurn = (this.tool.mode === 'furniture' || this.tool.mode === 'move_furniture') && this.tool.furnType;
    const isLand = (this.tool.mode === 'landscape' || this.tool.mode === 'move_landscape') && this.tool.landType;
    if (!isFurn && !isLand) return;

    const def = isLand ? LANDSCAPE[this.tool.landType] : FURNITURE[this.tool.furnType];
    if (!def) return;
    const wrap = new THREE.Group();
    const mesh = isLand ? createLandscapeMesh(this.tool.landType) : createFurnitureMesh(this.tool.furnType);
    const ghostMat = new THREE.MeshStandardMaterial({
      color: '#22c55e', transparent: true, opacity: 0.62, roughness: 0.45,
    });
    mesh.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.material = ghostMat;
      }
    });
    wrap.add(mesh);

    // Clear ground footprint pad + bright front-facing chevron arrow so orientation is unmistakable!
    const baseMat = new THREE.MeshBasicMaterial({
      color: '#22c55e', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
    });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(def.w * T * 0.94, def.d * T * 0.94), baseMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    wrap.add(pad);

    // Directional front arrow pointing toward +Z (local front at rot=0, rotates with wrap.rotation.y!)
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.34);
    arrowShape.lineTo(0.24, 0.04);
    arrowShape.lineTo(0.09, 0.04);
    arrowShape.lineTo(0.09, -0.18);
    arrowShape.lineTo(-0.09, -0.18);
    arrowShape.lineTo(-0.09, 0.04);
    arrowShape.lineTo(-0.24, 0.04);
    arrowShape.closePath();
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), arrowMat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.06, def.d * T * 0.5 + 0.26);
    wrap.add(arrow);

    wrap.visible = false;
    wrap.rotation.y = ((((this.tool.rot || 0) % 4) + 4) % 4) * (Math.PI / 2);
    this.ghostMesh = wrap;
    this.ghostType = isLand ? this.tool.landType : this.tool.furnType;
    this.ghostMat = ghostMat;
    this.ghostBaseMat = baseMat;
    this.overlayGroup.add(wrap);
  }

  updateGhostAt(cell) {
    if (!this.ghostMesh || !this.lastState) return;
    if (!cell || !inBounds(cell.x, cell.z)) {
      this.ghostMesh.visible = false;
      return;
    }
    const isLand = this.tool.mode === 'landscape' || this.tool.mode === 'move_landscape';
    const def = isLand ? LANDSCAPE[this.tool.landType] : FURNITURE[this.tool.furnType];
    if (!def) return;
    const r = ((this.tool.rot % 4) + 4) % 4;
    const fw = r % 2 === 0 ? def.w : def.d;
    const fd = r % 2 === 0 ? def.d : def.w;
    const cx = cell.x + (fw - 1) * 0.5;
    const cz = cell.z + (fd - 1) * 0.5;
    const wp = gridToWorld(cx, cz);

    const activeY = isLand ? CAMPUS_Y + 0.04 : this.getActiveBaseY() + 0.03;
    const check = isLand
      ? canPlaceLandscape(this.lastState, this.tool.landType, cell.x, cell.z, r, { ignoreLandId: this.tool.mode === 'move_landscape' ? this.tool.landId : null })
      : canPlaceFurniture(this.lastState, this.tool.furnType, cell.x, cell.z, r, { ignoreFurnId: this.tool.mode === 'move_furniture' ? this.tool.furnId : null });
    const col = check.ok ? '#22c55e' : '#ef4444';
    if (this.ghostMat) this.ghostMat.color.set(col);
    if (this.ghostBaseMat) this.ghostBaseMat.color.set(col);
    this.ghostMesh.position.set(wp.x, activeY, wp.z);
    this.ghostMesh.rotation.y = (r * Math.PI) / 2;
    this.ghostMesh.visible = true;
  }

  hideCursorTip() {
    if (this.cursorTipEl) this.cursorTipEl.hidden = true;
  }

  showCursorTip(clientX, clientY, text, color = '#2563eb') {
    if (!this.cursorTipEl) return;
    this.cursorTipEl.textContent = text;
    this.cursorTipEl.style.borderColor = color;
    this.cursorTipEl.style.transform = `translate(${Math.round(clientX + 18)}px, ${Math.round(clientY - 12)}px)`;
    this.cursorTipEl.hidden = false;
  }

  clearDragPreview() {
    disposeGroup(this.dragPreviewGroup);
    this.hideCursorTip();
  }

  updateRoomDragPreview(x0, z0, x1, z1, ev = null) {
    disposeGroup(this.dragPreviewGroup);
    if (!this.lastState) return;
    const rm = ROOMS[this.tool.roomType];
    const plan = previewRoomPaint(this.lastState, x0, z0, x1, z1, this.tool.roomType);
    const col = plan.ok ? (rm?.badgeColor || '#22c55e') : (plan.cells.length ? '#ef4444' : '#94a3b8');
    const mat = new THREE.MeshBasicMaterial({
      color: col, map: this.tileHoverTex, transparent: true, opacity: 0.82, depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(T * 0.96, T * 0.96);

    const activeY = this.getActiveBaseY();
    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(GRID.SIZE - 1, Math.max(x0, x1));
    const minZ = Math.max(0, Math.min(z0, z1));
    const maxZ = Math.min(GRID.SIZE - 1, Math.max(z0, z1));
    const w = maxX - minX + 1;
    const h = maxZ - minZ + 1;
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        const m = new THREE.Mesh(geo, mat);
        const wp = gridToWorld(x, z);
        m.rotation.x = -Math.PI / 2;
        m.position.set(wp.x, activeY + 0.11, wp.z);
        this.dragPreviewGroup.add(m);
      }
    }

    // Crisp raised glowing perimeter frame around the entire room footprint (Sims-style clarity!)
    const pMin = gridToWorld(minX, minZ);
    const pMax = gridToWorld(maxX, maxZ);
    const frameW = w * T;
    const frameD = h * T;
    const cx = (pMin.x + pMax.x) * 0.5;
    const cz = (pMin.z + pMax.z) * 0.5;
    const wallH = 0.24;
    const wallT = 0.08;
    const borderMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 });
    const barN = new THREE.Mesh(new THREE.BoxGeometry(frameW + wallT, wallH, wallT), borderMat);
    barN.position.set(cx, activeY + wallH * 0.5 + 0.05, cz - frameD * 0.5);
    const barS = barN.clone();
    barS.position.z = cz + frameD * 0.5;
    const barW = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, frameD + wallT), borderMat);
    barW.position.set(cx - frameW * 0.5, activeY + wallH * 0.5 + 0.05, cz);
    const barE = barW.clone();
    barE.position.x = cx + frameW * 0.5;
    this.dragPreviewGroup.add(barN, barS, barW, barE);

    if (ev) {
      const costStr = this.lastState.admin ? 'Miễn phí' : (plan.cost ? `-$${plan.cost.toLocaleString('en-US')}` : '$0');
      this.showCursorTip(ev.clientX, ev.clientY, `${rm?.short || 'Phòng'} ${w}×${h} (${plan.cells.length} ô) · ${costStr}`, col);
    }
    if (this.cb.onRoomPreview) this.cb.onRoomPreview({ ...plan, w, h, kind: 'paint' });
  }

  updateEraseDragPreview(x0, z0, x1, z1, ev = null) {
    disposeGroup(this.dragPreviewGroup);
    if (!this.lastState) return;
    const plan = previewRoomClear(this.lastState, x0, z0, x1, z1);
    const delMat = new THREE.MeshBasicMaterial({
      color: '#ef4444', map: this.tileEraseTex, transparent: true, opacity: 0.88, depthWrite: false,
    });
    const blkMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b', map: this.tileHoverTex, transparent: true, opacity: 0.82, depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(T * 0.96, T * 0.96);

    const activeY = this.getActiveBaseY();
    for (const c of plan.cells) {
      const m = new THREE.Mesh(geo, delMat);
      const wp = gridToWorld(c.x, c.z);
      m.rotation.x = -Math.PI / 2;
      m.position.set(wp.x, activeY + 0.12, wp.z);
      this.dragPreviewGroup.add(m);
    }
    for (const c of plan.blocked) {
      const m = new THREE.Mesh(geo, blkMat);
      const wp = gridToWorld(c.x, c.z);
      m.rotation.x = -Math.PI / 2;
      m.position.set(wp.x, activeY + 0.12, wp.z);
      this.dragPreviewGroup.add(m);
    }
    if (ev) {
      const tip = plan.cells.length
        ? `Xóa ${plan.cells.length} ô${plan.refund ? ` · hoàn +$${plan.refund.toLocaleString('en-US')}` : ''}${plan.blocked.length ? ` (${plan.blocked.length} ô có đồ)` : ''}`
        : (plan.blocked.length ? `Có đồ nội thất (${plan.blocked.length} ô) — dỡ đồ trước` : 'Không có ô sàn để xóa');
      this.showCursorTip(ev.clientX, ev.clientY, tip, plan.cells.length ? '#ef4444' : '#f59e0b');
    }
    if (this.cb.onRoomPreview) this.cb.onRoomPreview({ ...plan, kind: 'erase' });
  }

  // --- Pointer & Keyboard Events ---

  getCellFromEvent(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    const cell = worldToGrid(hit.x, hit.z);
    return inBounds(cell.x, cell.z) ? cell : null;
  }

  pickEntityFromEvent(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // 1. In Closed-Roof / City Mode, prioritize clicking Vung Tau city properties, Mega Land Plots & the HQ building!
    if (!this.cutawayMode) {
      if (this.vungTau?.landPlotHitGroup) {
        const plotHits = this.raycaster.intersectObjects(this.vungTau.landPlotHitGroup.children, true);
        if (plotHits.length) {
          let cur = plotHits[0].object;
          while (cur && !cur.userData.landPlotId) cur = cur.parent;
          if (cur?.userData.landPlotId) return { kind: 'landPlot', id: cur.userData.landPlotId };
        }
      }
      if (this.vungTau?.propertyHitGroup) {
        const propHits = this.raycaster.intersectObjects(this.vungTau.propertyHitGroup.children, true);
        if (propHits.length) {
          let cur = propHits[0].object;
          while (cur && !cur.userData.propertyId) cur = cur.parent;
          if (cur?.userData.propertyId) return { kind: 'property', id: cur.userData.propertyId };
        }
      }
      const hqHits = this.raycaster.intersectObjects(this.roofGroup.children, true);
      if (hqHits.length) return { kind: 'hq' };
      return null;
    }

    // 2. In Cutaway Mode: check visible Staff on activeFloor -> Furniture -> Outdoor Landscape -> Nearby City Properties/Plots
    const visibleStaff = this.staffGroup.children.filter((c) => c.visible && c.userData.staffId);
    const staffHits = this.raycaster.intersectObjects(visibleStaff, true);
    if (staffHits.length) {
      let cur = staffHits[0].object;
      while (cur && !cur.userData.staffId) cur = cur.parent;
      if (cur?.userData.staffId) return { kind: 'staff', id: cur.userData.staffId };
    }

    const furnHits = this.raycaster.intersectObjects(this.furnGroup.children, true);
    if (furnHits.length) {
      let cur = furnHits[0].object;
      while (cur && !cur.userData.furnId) cur = cur.parent;
      if (cur?.userData.furnId) return { kind: 'furniture', id: cur.userData.furnId };
    }

    const landHits = this.raycaster.intersectObjects(this.landscapeGroup.children, true);
    if (landHits.length) {
      let cur = landHits[0].object;
      while (cur && !cur.userData.landId) cur = cur.parent;
      if (cur?.userData.landId) return { kind: 'landscape', id: cur.userData.landId };
    }

    if (this.vungTau?.landPlotHitGroup) {
      const plotHits = this.raycaster.intersectObjects(this.vungTau.landPlotHitGroup.children, true);
      if (plotHits.length) {
        let cur = plotHits[0].object;
        while (cur && !cur.userData.landPlotId) cur = cur.parent;
        if (cur?.userData.landPlotId) return { kind: 'landPlot', id: cur.userData.landPlotId };
      }
    }

    if (this.vungTau?.propertyHitGroup) {
      const propHits = this.raycaster.intersectObjects(this.vungTau.propertyHitGroup.children, true);
      if (propHits.length) {
        let cur = propHits[0].object;
        while (cur && !cur.userData.propertyId) cur = cur.parent;
        if (cur?.userData.propertyId) return { kind: 'property', id: cur.userData.propertyId };
      }
    }
    return null;
  }

  syncPropertyPins(state) {
    if (!this.vungTau?.propertyAnchors) return;
    const showPins = this.camera.zoom < 0.72 && this.tool.mode === 'select' && !this.ceoRoam?.active;
    const cw = this._viewW;
    const ch = this._viewH;
    const proj = this._projVec;
    const activeIds = new Set();
    const placedRects = [];

    // Screen-space de-overlap helper: nudges colliding city pins apart and keeps clear of top-left Project Tracker!
    const resolvePinPos = (sx, sy) => {
      const topSafe = (state.activeEvent || state.activeCampaign || (state.weather && state.weather !== 'sunny')) ? 116 : 98;
      let x = Math.max(115, Math.min(cw - 125, sx));
      let y = Math.max(topSafe, Math.min(ch - 112, sy));
      // Keep clear of top-left quick actions + Project Tracker zone
      if (x < 330 && y < 235) y = 242;
      for (let tries = 0; tries < 6; tries++) {
        let hit = false;
        for (const r of placedRects) {
          if (Math.abs(x - r.x) < 168 && Math.abs(y - r.y) < 30) {
            y = Math.min(ch - 112, r.y + 32);
            hit = true;
            break;
          }
        }
        if (!hit) break;
      }
      placedRects.push({ x, y });
      return { x, y };
    };

    if (showPins) {
      const props = state.properties || {};
      // Render clickable floating pills above all 7 Vung Tau properties
      for (const id of CITY_PROPERTY_ORDER) {
        const pdef = CITY_PROPERTIES[id];
        const anchor = this.vungTau.propertyAnchors.get(id);
        if (!pdef || !anchor) continue;
        proj.set(anchor.x, anchor.y + (id === 'prop_tower' ? -1.4 : 0.45), anchor.z).project(this.camera);
        let sx = (proj.x * 0.5 + 0.5) * cw;
        let sy = (-proj.y * 0.5 + 0.5) * ch;
        if (sx < -60 || sx > cw + 60 || sy < 56 || sy > ch - 96) continue;
        const pos = resolvePinPos(sx, sy);
        sx = pos.x;
        sy = pos.y;

        activeIds.add(id);
        const lvl = props[id] || 0;
        const inc = lvl > 0 ? getPropertyIncome(state, id, lvl) : 0;
        const label = lvl > 0
          ? `${pdef.badge} Lv.${lvl} · +$${inc.toLocaleString('en-US')}/d`
          : `${pdef.name} · $${pdef.cost.toLocaleString('en-US')}`;
        const kind = lvl > 0 ? 'owned' : 'sale';
        const isSel = this.selectedPropertyId === id;

        let el = this.propertyPinEls.get(id);
        if (!el) {
          el = document.createElement('button');
          el.type = 'button';
          el.className = 'city-pin';
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (this.cb.onSelect) this.cb.onSelect({ kind: 'property', id });
          });
          this.popupLayer.appendChild(el);
          this.propertyPinEls.set(id, el);
        }
        if (el.dataset.txt !== label || el.dataset.kind !== kind) {
          el.dataset.txt = label;
          el.dataset.kind = kind;
          el.innerHTML = `<span class="pin-dot" style="background:${pdef.color}"></span><span>${label}</span>`;
        }
        if (el._sel !== isSel) {
          el._sel = isSel;
          el.classList.toggle('selected', isSel);
        }
        if (Math.abs((el._lx ?? -9999) - sx) > 0.4 || Math.abs((el._ly ?? -9999) - sy) > 0.4) {
          el._lx = sx;
          el._ly = sy;
          el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
        }
      }

      // Render clickable floating pills above all 6 Mega Developable Land Plots!
      const plots = state.landPlots || {};
      for (const pid of LAND_PLOT_ORDER) {
        const lp = LAND_PLOTS[pid];
        const anchor = this.vungTau.landPlotAnchors?.get(pid);
        if (!lp || !anchor) continue;
        proj.set(anchor.x, anchor.y + 0.6, anchor.z).project(this.camera);
        let sx = (proj.x * 0.5 + 0.5) * cw;
        let sy = (-proj.y * 0.5 + 0.5) * ch;
        if (sx < -60 || sx > cw + 60 || sy < 56 || sy > ch - 96) continue;
        const pos = resolvePinPos(sx, sy);
        sx = pos.x;
        sy = pos.y;

        const keyId = `plot_${pid}`;
        activeIds.add(keyId);
        const stPlot = plots[pid];
        const bp = stPlot?.blueprint ? lp.blueprints[stPlot.blueprint] : null;
        const inc = bp && stPlot.level > 0 ? getLandPlotIncome(state, pid) : 0;
        const label = bp && stPlot.level > 0
          ? `${bp.short} Lv.${stPlot.level} · +$${inc.toLocaleString('en-US')}/d`
          : `Lô đất ${lp.badge} · $${lp.landCost.toLocaleString('en-US')}`;
        const kind = bp && stPlot.level > 0 ? 'owned' : 'sale';
        const isSel = this.selectedPlotId === pid;

        let el = this.propertyPinEls.get(keyId);
        if (!el) {
          el = document.createElement('button');
          el.type = 'button';
          el.className = 'city-pin';
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (this.cb.onSelect) this.cb.onSelect({ kind: 'landPlot', id: pid });
          });
          this.popupLayer.appendChild(el);
          this.propertyPinEls.set(keyId, el);
        }
        if (el.dataset.txt !== label || el.dataset.kind !== kind) {
          el.dataset.txt = label;
          el.dataset.kind = kind;
          el.innerHTML = `<span class="pin-dot" style="background:${lp.color}"></span><span>${label}</span>`;
        }
        if (el._sel !== isSel) {
          el._sel = isSel;
          el.classList.toggle('selected', isSel);
        }
        if (Math.abs((el._lx ?? -9999) - sx) > 0.4 || Math.abs((el._ly ?? -9999) - sy) > 0.4) {
          el._lx = sx;
          el._ly = sy;
          el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
        }
      }

      // Render a crisp "Enter HQ" pin over Third's Studio when roof is closed!
      if (!this.cutawayMode) {
        const hqId = '__hq__';
        const floors = Math.max(1, Math.min(5, state.hqFloors || 1));
        proj.set(0, floors * EXT_WALL_H + 1.8, 0).project(this.camera);
        const sx = (proj.x * 0.5 + 0.5) * cw;
        const sy = (-proj.y * 0.5 + 0.5) * ch;
        if (sx > 40 && sx < cw - 40 && sy > 72 && sy < ch - 95) {
          activeIds.add(hqId);
          const label = `${state.companyName || 'Third’s Studio'} · Tầng ${floors}/5 · Vào trụ sở`;
          let el = this.propertyPinEls.get(hqId);
          if (!el) {
            el = document.createElement('button');
            el.type = 'button';
            el.className = 'city-pin hq-pin';
            el.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (this.cb.onSelect) this.cb.onSelect({ kind: 'hq' });
            });
            this.popupLayer.appendChild(el);
            this.propertyPinEls.set(hqId, el);
          }
          if (el.dataset.txt !== label) {
            el.dataset.txt = label;
            el.innerHTML = `<span class="pin-dot" style="background:#f97316"></span><span>${label}</span>`;
          }
          if (Math.abs((el._lx ?? -9999) - sx) > 0.4 || Math.abs((el._ly ?? -9999) - sy) > 0.4) {
            el._lx = sx;
            el._ly = sy;
            el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
          }
        }
      }
    }

    for (const [id, el] of this.propertyPinEls.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.propertyPinEls.delete(id);
      }
    }
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointermove', (e) => {
      const cell = this.getCellFromEvent(e);
      this.hoverCell = cell;

      if (['furniture', 'move_furniture', 'landscape', 'move_landscape'].includes(this.tool.mode)) {
        this.hoverTileMesh.visible = false;
        this.hideCursorTip();
        this.updateGhostAt(cell);
      } else if (this.tool.mode === 'room') {
        if (this.tool.roomBrush && this.tool.roomBrush !== 'free') {
          this.hoverTileMesh.visible = false;
          if (cell) {
            const rect = this.getStampRect(cell);
            this.updateRoomDragPreview(rect.x0, rect.z0, rect.x1, rect.z1, e);
          } else {
            this.clearDragPreview();
          }
        } else if (this.isDraggingTool && this.dragStartCell && cell) {
          this.hoverTileMesh.visible = false;
          this.updateRoomDragPreview(this.dragStartCell.x, this.dragStartCell.z, cell.x, cell.z, e);
        } else if (cell) {
          const wp = gridToWorld(cell.x, cell.z);
          const col = ROOMS[this.tool.roomType]?.badgeColor || '#3b82f6';
          this.hoverTileMesh.position.set(wp.x, this.getActiveBaseY() + 0.10, wp.z);
          this.hoverTileMesh.material.map = this.tileHoverTex;
          this.hoverTileMesh.material.color.set(col);
          this.hoverTileMesh.material.needsUpdate = true;
          this.hoverTileMesh.visible = true;
          this.hideCursorTip();
        } else {
          this.hoverTileMesh.visible = false;
          this.hideCursorTip();
        }
      } else if (this.tool.mode === 'erase_room' || this.tool.mode === 'demolish') {
        if (this.isDraggingTool && this.dragStartCell && cell) {
          this.hoverTileMesh.visible = false;
          this.updateEraseDragPreview(this.dragStartCell.x, this.dragStartCell.z, cell.x, cell.z, e);
        } else if (cell) {
          const wp = gridToWorld(cell.x, cell.z);
          this.hoverTileMesh.position.set(wp.x, this.getActiveBaseY() + 0.10, wp.z);
          this.hoverTileMesh.material.map = this.tileEraseTex;
          this.hoverTileMesh.material.color.set('#ef4444');
          this.hoverTileMesh.material.needsUpdate = true;
          this.hoverTileMesh.visible = true;
          this.hideCursorTip();
        } else {
          this.hoverTileMesh.visible = false;
          this.hideCursorTip();
        }
      } else if (this.tool.mode === 'goto') {
        this.hideCursorTip();
        if (cell && getRoomAt(this.lastState, cell.x, cell.z)) {
          const wp = gridToWorld(cell.x, cell.z);
          this.hoverTileMesh.position.set(wp.x, this.getActiveBaseY() + 0.10, wp.z);
          this.hoverTileMesh.material.map = this.tileHoverTex;
          this.hoverTileMesh.material.color.set('#16a34a');
          this.hoverTileMesh.material.needsUpdate = true;
          this.hoverTileMesh.visible = true;
        } else {
          this.hoverTileMesh.visible = false;
        }
      } else {
        this.hoverTileMesh.visible = false;
        this.hideCursorTip();
      }
    });

    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        this.rightDownPos = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button !== 0) return;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };

      if (this.tool.mode === 'room' && (!this.tool.roomBrush || this.tool.roomBrush === 'free')) {
        const cell = this.getCellFromEvent(e);
        if (cell) {
          this.isDraggingTool = true;
          this.dragStartCell = cell;
          this.controls.enabled = false;
          document.body.classList.add('is-dragging-build');
          this.updateRoomDragPreview(cell.x, cell.z, cell.x, cell.z, e);
        }
      } else if (this.tool.mode === 'erase_room' || this.tool.mode === 'demolish') {
        const cell = this.getCellFromEvent(e);
        if (cell) {
          this.isDraggingTool = true;
          this.dragStartCell = cell;
          this.controls.enabled = false;
          document.body.classList.add('is-dragging-build');
          this.updateEraseDragPreview(cell.x, cell.z, cell.x, cell.z, e);
        }
      }
    });

    window.addEventListener('pointerup', (e) => {
      // Quick right-click (<6px drag) rotates furniture OR 4x3 room stamp!
      if (e.button === 2 && this.rightDownPos) {
        const rmoved = Math.hypot(e.clientX - this.rightDownPos.x, e.clientY - this.rightDownPos.y);
        this.rightDownPos = null;
        if (rmoved < 6 && (
          this.tool.mode === 'furniture'
          || this.tool.mode === 'move_furniture'
          || this.tool.mode === 'landscape'
          || this.tool.mode === 'move_landscape'
          || (this.tool.mode === 'room' && this.tool.roomBrush && this.tool.roomBrush !== 'free')
        )) {
          this.rotateTool();
          if (this.cb.onToolRotated) this.cb.onToolRotated(this.tool);
          return;
        }
      }

      if (this.isDraggingTool && this.tool.mode === 'room') {
        this.controls.enabled = true;
        this.isDraggingTool = false;
        document.body.classList.remove('is-dragging-build');
        const endCell = this.getCellFromEvent(e) || this.hoverCell || this.dragStartCell;
        this.clearDragPreview();
        if (this.dragStartCell && endCell && this.cb.onRoomPaint) {
          this.cb.onRoomPaint(this.dragStartCell.x, this.dragStartCell.z, endCell.x, endCell.z, this.tool.roomType);
        }
        this.dragStartCell = null;
        return;
      }

      if (this.isDraggingTool && (this.tool.mode === 'erase_room' || this.tool.mode === 'demolish')) {
        this.controls.enabled = true;
        this.isDraggingTool = false;
        document.body.classList.remove('is-dragging-build');
        const startCell = this.dragStartCell;
        const endCell = this.getCellFromEvent(e) || this.hoverCell || startCell;
        this.clearDragPreview();
        this.dragStartCell = null;
        if (!startCell || !endCell) return;

        const isSingleClick = startCell.x === endCell.x && startCell.z === endCell.z;
        if (this.tool.mode === 'demolish' && isSingleClick && this.cb.onDemolish) {
          const hit = this.pickEntityFromEvent(e);
          const furn = hit?.kind === 'furniture' ? { id: hit.id } : findFurnitureAt(this.lastState, startCell.x, startCell.z);
          const land = hit?.kind === 'landscape' ? { id: hit.id } : findLandscapeAt(this.lastState, startCell.x, startCell.z);
          this.cb.onDemolish(startCell, furn?.id || null, land?.id || null);
        } else if (this.cb.onEraseRoomRect) {
          this.cb.onEraseRoomRect(startCell.x, startCell.z, endCell.x, endCell.z);
        }
        return;
      }

      if (!this.pointerDownPos || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (moved > 7) return;

      const cell = this.getCellFromEvent(e);

      if (this.tool.mode === 'room' && this.tool.roomBrush && this.tool.roomBrush !== 'free' && cell && this.cb.onRoomPaint) {
        const rect = this.getStampRect(cell);
        this.cb.onRoomPaint(rect.x0, rect.z0, rect.x1, rect.z1, this.tool.roomType);
        this.updateRoomDragPreview(rect.x0, rect.z0, rect.x1, rect.z1, e);
      } else if (this.tool.mode === 'furniture' && cell && this.cb.onPlaceFurniture) {
        this.cb.onPlaceFurniture(this.tool.furnType, cell.x, cell.z, this.tool.rot);
      } else if (this.tool.mode === 'move_furniture' && cell && this.cb.onMoveFurniture) {
        this.cb.onMoveFurniture(this.tool.furnId, cell.x, cell.z, this.tool.rot);
      } else if (this.tool.mode === 'landscape' && cell && this.cb.onPlaceLandscape) {
        this.cb.onPlaceLandscape(this.tool.landType, cell.x, cell.z, this.tool.rot);
      } else if (this.tool.mode === 'move_landscape' && cell && this.cb.onMoveLandscape) {
        this.cb.onMoveLandscape(this.tool.landId, cell.x, cell.z, this.tool.rot);
      } else if (this.tool.mode === 'goto' && cell && this.cb.onCommandGoTo) {
        this.cb.onCommandGoTo(this.tool.staffId, cell.x, cell.z);
      } else if (this.tool.mode === 'select' && this.cb.onSelect) {
        const hit = this.pickEntityFromEvent(e);
        this.cb.onSelect(hit, cell);
      }
    });

    // Track WASD / Arrow keys for smooth free camera panning
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this._keysDown.add(k);
      }
    });
    window.addEventListener('keyup', (e) => {
      this._keysDown.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => this._keysDown.clear());

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this._viewW = Math.max(1, this.container.clientWidth);
    this._viewH = Math.max(1, this.container.clientHeight);
    const aspect = this._viewW / this._viewH;
    this.camera.left = (-this.frustum * aspect) / 2;
    this.camera.right = (this.frustum * aspect) / 2;
    this.camera.top = this.frustum / 2;
    this.camera.bottom = -this.frustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this._viewW, this._viewH);
  }

  isModalOpen() {
    const d = document.getElementById('dilemma-modal');
    const t = document.getElementById('tycoon-modal');
    const tips = document.getElementById('tips');
    const photo = document.getElementById('ai-photo-modal');
    return (d && !d.hidden) || (t && !t.hidden) || (tips && !tips.hidden) || (photo && !photo.hidden);
  }

  updateKeyboardPan(dt) {
    if (this.ceoRoam?.active || this.isModalOpen()) return;
    if (!this._keysDown.size) return;
    let mx = 0; let mz = 0;
    if (this._keysDown.has('w') || this._keysDown.has('arrowup')) mz += 1;
    if (this._keysDown.has('s') || this._keysDown.has('arrowdown')) mz -= 1;
    if (this._keysDown.has('d') || this._keysDown.has('arrowright')) mx += 1;
    if (this._keysDown.has('a') || this._keysDown.has('arrowleft')) mx -= 1;
    if (!mx && !mz) return;

    this.camera.getWorldDirection(this._panFwd);
    this._panFwd.y = 0;
    if (this._panFwd.lengthSq() < 1e-5) this._panFwd.set(0, 0, -1);
    this._panFwd.normalize();
    this._panRight.crossVectors(this._panFwd, THREE.Object3D.DEFAULT_UP).normalize();

    const speed = (22 / Math.max(0.25, this.camera.zoom)) * dt;
    const dx = (this._panRight.x * mx + this._panFwd.x * mz) * speed;
    const dz = (this._panRight.z * mx + this._panFwd.z * mz) * speed;
    this.controls.target.x += dx;
    this.controls.target.z += dz;
    this.camera.position.x += dx;
    this.camera.position.z += dz;
  }

  captureSnapshot(quality = 0.92) {
    // Render one clean up-to-date frame before grabbing WebGL buffer (zero idle perf cost!)
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', quality);
  }

  render(state, dt, timeSec) {
    if (state.dirtyWorld) {
      this.rebuildWorld(state);
      if (this.heatmapMode) this.setHeatmapMode(true, state);
    } else if (state.dirtyCity && this.vungTau) {
      this.vungTau.syncOwnedProperties(state);
      if (this.heatmapMode) this.vungTau.setHeatmapMode(true, state);
      this.requestShadowUpdate();
      state.dirtyCity = false;
    }
    this.updateKeyboardPan(dt);
    this.controls.update();

    // Softly keep camera target inside expanded Vung Tau playable district
    const tx = Math.max(-128, Math.min(128, this.controls.target.x));
    const tz = Math.max(-128, Math.min(128, this.controls.target.z));
    const ty = Math.max(0, Math.min(22, this.controls.target.y));
    if (tx !== this.controls.target.x || tz !== this.controls.target.z || ty !== this.controls.target.y) {
      this.camera.position.x += tx - this.controls.target.x;
      this.camera.position.z += tz - this.controls.target.z;
      this.camera.position.y += ty - this.controls.target.y;
      this.controls.target.set(tx, ty, tz);
    }

    this.syncCutawayAngleFromCamera();
    this.updateAutoRoofByZoom();
    document.body.classList.toggle('city-view-active', !this.cutawayMode);
    this.heatmapGroup.visible = this.heatmapMode && this.cutawayMode;
    this.syncStaff(state, dt, timeSec);
    this.syncPropertyPins(state);
    if (this.ceoRoam) this.ceoRoam.update(state, this, dt, timeSec);
    if (this.vungTau) this.vungTau.update(dt, timeSec, state.speed);
    if (this.waterMat) animateWaterMaterial(this.waterMat, dt, 0.025, 0.018);
    if (this.vfx) this.vfx.update(dt);
    if (this.weather) {
      if (state.weather && state.weather !== this.weatherMode) this.setWeatherMode(state.weather);
      const wi = this.weather.update(dt, this.controls.target.x, this.controls.target.z);
      if (this._baseSunIntensity) {
        this.sun.intensity = this._baseSunIntensity * wi.sunScale;
        this.hemi.intensity = this._baseHemiIntensity * (wi.mode === 'rain' ? 0.85 : 1);
      }
      if (this.asphaltMat) this.asphaltMat.roughness = 0.88 - wi.rainAmount * 0.42;
      if (this.paverWalkMat) this.paverWalkMat.roughness = 0.86 - wi.rainAmount * 0.36;
    }
    for (const palm of this.campusPalms) {
      if (palm.group.userData.crown) {
        palm.group.userData.crown.rotation.z = Math.sin(timeSec * 1.3 + palm.phase) * 0.04;
      }
    }
    for (const sw of this.landSwayCrowns) {
      sw.crown.rotation.z = Math.sin(timeSec * 1.45 + sw.phase) * 0.055;
    }
    for (const sp of this.landSpinParts) {
      sp.rotation.y = timeSec * 1.1;
    }

    // Drain sky fireworks queue HIGH over Bai Sau Oceanfront + continuous ambient bursts during active Fireworks Festival!
    if (state.activeCampaign?.fireworks && state.speed > 0 && (state.fireworksQueue || 0) <= 0) {
      this._festivalFwTimer = (this._festivalFwTimer || 2.0) - dt;
      if (this._festivalFwTimer <= 0) {
        this._festivalFwTimer = 2.1;
        state.fireworksQueue = 2;
      }
    }
    if ((state.fireworksQueue || 0) > 0 && this.vfx) {
      this._fireworkTimer = (this._fireworkTimer || 0) - dt;
      if (this._fireworkTimer <= 0) {
        this._fireworkTimer = 0.34;
        state.fireworksQueue -= 1;
        // Launch high over Bai Sau promenade & ocean (z = 38..74, y = 19..34) so bursts frame the skyline dramatically!
        const fx = (Math.random() - 0.5) * 116;
        const fy = 19 + Math.random() * 15;
        const fz = 38 + Math.random() * 36;
        this.vfx.burstFirework(fx, fy, fz, 44);
      }
    }

    // Smart 30Hz shadow-map refresh (halves shadow GPU cost while keeping camera/motion at 60-144 FPS!)
    if (this.renderer.shadowMap.enabled) {
      this._shadowFrame = (this._shadowFrame + 1) & 1;
      if (this._shadowFrame === 0) this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}

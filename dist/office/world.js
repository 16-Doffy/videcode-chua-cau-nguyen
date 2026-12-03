// Third's Office — 3D Isometric Architectural HQ, Dynamic Corporate Campus & Vung Tau World Renderer (Three.js).
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../zoo/vendor/OrbitControls.js';
import { GRID, ROOMS, FURNITURE, ROLES, CITY_PROPERTIES, CITY_PROPERTY_ORDER } from './data.js';
import {
  tileIndex, inBounds, getRoomAt, furnitureFootprint, canPlaceFurniture, previewRoomPaint, findFurnitureAt, findMainEntrance, getPropertyIncome,
} from './sim.js';
import { preloadAllModels, createFurnitureMesh } from './models3d.js';
import { createChibiCharacter } from './chibi.js';
import {
  VungTauCity, cloneCityAsset, createPalmTree, createTropicalTree, makeSignTexture,
} from './vungtau.js';
import { applySkyIBL, createAnimatedWaterMaterial, animateWaterMaterial } from '../shared/realism.js';
import { VfxManager, WeatherSystem } from '../shared/vfx.js';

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
      if (o.isMesh && o.geometry && !o.userData.sharedGeo) {
        o.geometry.dispose();
      }
    });
  }
}

// Procedural warm wood/carpet/tile floor textures for each room type
function createRoomFloorTexture(roomId, baseHex, accentHex) {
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
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, y, 256, plankH - 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(70, 42, 20, 0.14)';
      ctx.fillRect(0, y + plankH - 2, 256, 2);
      const vx = ((y / plankH) * 97 + 44) % 220;
      ctx.fillRect(vx, y, 2, plankH);
    }
  } else if (roomId === 'dev') {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = 'rgba(130, 110, 88, 0.15)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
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
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!inBounds(x, z)) return false;
      if (state.grid[tileIndex(x, z)]) return false;
    }
  }
  return true;
}

function isCellClearOfRooms(state, gx, gz, pad = 1) {
  if (!inBounds(gx, gz) || state.grid[tileIndex(gx, gz)]) return false;
  for (let dz = -pad; dz <= pad; dz++) {
    for (let dx = -pad; dx <= pad; dx++) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (inBounds(nx, nz) && state.grid[tileIndex(nx, nz)]) return false;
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
    this.scene.fog = new THREE.Fog('#dbe9ef', 118, 265);

    // Orthographic Isometric Camera
    this.frustum = 20.5;
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    this.camera = new THREE.OrthographicCamera(
      (-this.frustum * aspect) / 2,
      (this.frustum * aspect) / 2,
      this.frustum / 2,
      -this.frustum / 2,
      0.1,
      380,
    );
    this.cameraAngleStep = 0; // 0..3 (4 isometric views)
    this.targetCenter = new THREE.Vector3(0, 0.4, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minZoom = 0.28;
    this.controls.maxZoom = 2.6;
    this.controls.minPolarAngle = 0.42;
    this.controls.maxPolarAngle = Math.PI / 2.52;
    this.controls.screenSpacePanning = true;
    this.cutawayMode = true;
    this.userCutawayPref = true;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'close'; // 'close' | 'far'
    this.lightingMode = 'day';
    this.selectedPropertyId = null;
    this.propertyPinEls = new Map();
    this.resetCamera(false);

    // Lighting rig, Sky IBL, VFX/Weather & Vung Tau coastal city surround
    this.setupLights();
    applySkyIBL(this.renderer, this.scene, 'day');
    this.vfx = new VfxManager(this.scene, 240);
    this.weather = new WeatherSystem(this.scene, { area: 120, height: 42, dropCount: 600 });
    this.weatherMode = 'sunny';
    this.heatmapMode = false;
    this.vungTau = new VungTauCity(this.scene);

    // World groups
    this.campusGroup = new THREE.Group();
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
      this.outerGridGroup,
      this.roomGroup,
      this.wallGroup,
      this.roofGroup,
      this.furnGroup,
      this.staffGroup,
      this.overlayGroup,
      this.heatmapGroup,
    );

    // Reusable floor & architectural facade materials
    this.floorMats = {};
    for (const r of Object.values(ROOMS)) {
      this.floorMats[r.id] = new THREE.MeshStandardMaterial({
        map: createRoomFloorTexture(r.id, r.floorColor, r.floorAccent),
        roughness: 0.82,
        metalness: 0.03,
      });
    }
    this.plinthGraniteMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78 });
    this.slabEdgeMat = new THREE.MeshStandardMaterial({ color: '#d6cdc0', roughness: 0.76 });
    this.extStuccoMat = new THREE.MeshStandardMaterial({ color: '#f4f0e8', roughness: 0.82 });
    this.extDarkFrameMat = new THREE.MeshStandardMaterial({ color: '#273240', roughness: 0.48, metalness: 0.35 });
    this.cutCapMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.65 });
    this.wallCreamMat = new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.85 });
    this.wallWoodMat = new THREE.MeshStandardMaterial({ color: '#b48252', roughness: 0.64 });
    this.wallWalnutMat = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.62 });
    this.extGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#a8d5ee', transparent: true, opacity: 0.38, roughness: 0.08, metalness: 0.12, depthWrite: false,
    });
    this.wallGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#c8e4f4', transparent: true, opacity: 0.28, roughness: 0.12, metalness: 0.05, depthWrite: false,
    });
    this.roofDeckMat = new THREE.MeshStandardMaterial({ color: '#e2e6ea', roughness: 0.88 });
    this.solarMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.28, metalness: 0.45 });
    this.paverWalkMat = new THREE.MeshStandardMaterial({ color: '#e6dfd3', roughness: 0.86 });
    this.asphaltMat = new THREE.MeshStandardMaterial({ color: '#47505c', roughness: 0.88 });
    this.hedgeMat = new THREE.MeshStandardMaterial({ color: '#448244', roughness: 0.86 });
    this.deckWoodMat = new THREE.MeshStandardMaterial({ color: '#a87648', roughness: 0.72 });
    this.waterMat = createAnimatedWaterMaterial({ color: '#38bdf8', opacity: 0.92, repeatX: 3, repeatY: 2 });

    // Raycasting & Interaction state
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.pointer = new THREE.Vector2();
    this.hoverCell = null;
    this.dragStartCell = null;
    this.isDraggingTool = false;
    this.pointerDownPos = null;

    this.tool = { mode: 'select', roomType: 'dev', furnType: 'dev_station', rot: 0 };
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

    // Selection & hover highlights
    this.hoverTileMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(T * 0.96, T * 0.96),
      new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.hoverTileMesh.rotation.x = -Math.PI / 2;
    this.hoverTileMesh.position.y = 0.04;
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

  setupLights() {
    this.hemi = new THREE.HemisphereLight('#fffbf3', '#b89b7e', 1.15);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#fff5e4', 2.05);
    this.sun.position.set(32, 48, 28);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 185;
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

    this.nightLights = [];
    const pts = [[0, 2.05, 0], [-6.5, 2.05, 2.5], [5.5, 2.05, -3.5], [6.5, 2.05, 4.0], [-4.5, 2.05, -5.0]];
    for (const [x, y, z] of pts) {
      const pl = new THREE.PointLight('#ffcb85', 0, 14, 1.5);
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
    const roomScores = {};
    for (const f of state.furniture) {
      const def = FURNITURE[f.type];
      const rm = getRoomAt(state, f.x, f.z);
      if (!rm || !def) continue;
      roomScores[rm] = (roomScores[rm] || 0) + (def.comfort || 0) + (def.prestige || 0) * 0.4 + (def.roomBoost ? 24 : 0);
    }
    const geo = new THREE.PlaneGeometry(T * 0.94, T * 0.94);
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = state.grid[tileIndex(x, z)];
        if (!rm) continue;
        const sc = roomScores[rm] || 0;
        const col = sc >= 45 ? '#22c55e' : sc >= 20 ? '#eab308' : '#ef4444';
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.30, depthWrite: false });
        const tile = new THREE.Mesh(geo, mat);
        const wp = gridToWorld(x, z);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(wp.x, 0.048, wp.z);
        this.heatmapGroup.add(tile);
      }
    }
  }

  syncCutawayButton() {
    const btn = document.getElementById('toggle-cutaway');
    if (btn) btn.setAttribute('aria-pressed', String(!!this.cutawayMode));
  }

  resetCamera(animate = true) {
    this.cameraAngleStep = 0;
    this.isCityOverview = false;
    this.manualCutawayOverride = false;
    this.lastZoomZone = 'close';
    this.cutawayMode = this.userCutawayPref;
    this.syncCutawayButton();
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', 'false');
    this.controls.target.set(-0.5, 0.35, 0.8);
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
    this.controls.target.set(-4.0, 1.2, 2.0);
    this.applyIsoAngle(0, 0.28);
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

  updateAutoRoofByZoom() {
    if (!this.lastState) return;
    const z = this.camera.zoom;
    const zone = z < 0.54 ? 'far' : (z >= 0.58 ? 'close' : this.lastZoomZone);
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
    }
  }

  toggleCityView() {
    if (this.isCityOverview) this.resetCamera(true);
    else this.focusCityView();
    return this.isCityOverview;
  }

  rotateCameraStep(delta = 1) {
    this.cameraAngleStep = (this.cameraAngleStep + delta + 4) % 4;
    this.applyIsoAngle(this.cameraAngleStep, this.camera.zoom);
    if (this.lastState && this.cutawayMode) this.rebuildFloorsAndWalls(this.lastState);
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
    const rad = Math.PI / 4 + step * (Math.PI / 2);
    const dist = 62;
    const tx = this.controls.target.x;
    const tz = this.controls.target.z;
    this.camera.position.set(tx + Math.sin(rad) * dist, 49.0, tz + Math.cos(rad) * dist);
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  setTool(tool) {
    this.tool = { ...this.tool, ...tool };
    this.isDraggingTool = false;
    this.dragStartCell = null;
    this.clearDragPreview();
    this.syncGhost();
    this.updateOuterGridVisibility();
  }

  rotateTool() {
    this.tool.rot = (this.tool.rot + 1) % 4;
    this.syncGhost();
    return this.tool.rot;
  }

  setSelection({ staffId = null, furnId = null, propertyId = null } = {}) {
    this.selectedStaffId = staffId;
    this.selectedFurnId = furnId;
    this.selectedPropertyId = propertyId;
    if (!staffId && !furnId && !propertyId) this.selectRing.visible = false;
  }

  // --- Rebuild World Architecture, Dynamic Corporate Campus & Rooftop ---

  rebuildWorld(state) {
    this.lastState = state;
    this.campusGlowMats = [];
    this.campusPalms = [];
    this.rebuildOuterGrid(state);
    this.rebuildFloorsAndWalls(state);
    this.rebuildCampusGrounds(state);
    this.rebuildFurniture(state);
    if (this.vungTau && (state.dirtyCity || state.dirtyWorld)) {
      this.vungTau.syncOwnedProperties(state);
      state.dirtyCity = false;
    }
    this.syncCampusGlow();
    state.dirtyWorld = false;
  }

  rebuildOuterGrid(state) {
    disposeGroup(this.outerGridGroup);

    // Clean translucent architectural plot grid — shown ONLY during Room Build / Demolish mode!
    const tileGeo = new THREE.PlaneGeometry(T * 0.9, T * 0.9);
    const nearMat = new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false,
    });
    const farMat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0', transparent: true, opacity: 0.22, depthWrite: false,
    });

    const nearPositions = [];
    const farPositions = [];
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        if (state.grid[tileIndex(x, z)]) continue;
        let minDist = 99;
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            const nz = z + dz;
            if (inBounds(nx, nz) && state.grid[tileIndex(nx, nz)]) {
              minDist = Math.min(minDist, Math.abs(dx) + Math.abs(dz));
            }
          }
        }
        const pos = gridToWorld(x, z);
        if (minDist <= 2) nearPositions.push(pos);
        else farPositions.push(pos);
      }
    }

    const dummy = new THREE.Object3D();
    dummy.rotation.x = -Math.PI / 2;
    if (nearPositions.length) {
      const instNear = new THREE.InstancedMesh(tileGeo, nearMat, nearPositions.length);
      nearPositions.forEach((p, i) => {
        dummy.position.set(p.x, CAMPUS_Y + 0.04, p.z);
        dummy.updateMatrix();
        instNear.setMatrixAt(i, dummy.matrix);
      });
      this.outerGridGroup.add(instNear);
    }
    if (farPositions.length) {
      const instFar = new THREE.InstancedMesh(tileGeo, farMat, farPositions.length);
      farPositions.forEach((p, i) => {
        dummy.position.set(p.x, CAMPUS_Y + 0.035, p.z);
        dummy.updateMatrix();
        instFar.setMatrixAt(i, dummy.matrix);
      });
      this.outerGridGroup.add(instFar);
    }
    this.updateOuterGridVisibility();
  }

  updateOuterGridVisibility() {
    // Hide raw build grid during normal play so the landscaped corporate campus shines!
    this.outerGridGroup.visible = this.tool.mode === 'room' || this.tool.mode === 'demolish';
  }

  rebuildFloorsAndWalls(state) {
    disposeGroup(this.roomGroup);
    disposeGroup(this.wallGroup);
    disposeGroup(this.roofGroup);

    const entrance = findMainEntrance(state);

    // 1. Two-tier Architectural Foundation Plinth + Interior Room Flooring
    const byRoom = {};
    const allBuilt = [];
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = state.grid[tileIndex(x, z)];
        if (!rm) continue;
        if (!byRoom[rm]) byRoom[rm] = [];
        byRoom[rm].push({ x, z });
        allBuilt.push({ x, z, rm });
      }
    }

    const dummy = new THREE.Object3D();
    if (allBuilt.length) {
      // Dark granite structural foundation base grounded solidly into campus lawn (-0.23 .. -0.07)
      const plinthGeo = new THREE.BoxGeometry(T + 0.04, 0.16, T + 0.04);
      const plinthInst = new THREE.InstancedMesh(plinthGeo, this.plinthGraniteMat, allBuilt.length);
      plinthInst.receiveShadow = true;
      plinthInst.castShadow = true;
      allBuilt.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, -0.15, w.z);
        dummy.updateMatrix();
        plinthInst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(plinthInst);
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
      inst.castShadow = true;
      cells.forEach((c, i) => {
        const w = gridToWorld(c.x, c.z);
        dummy.position.set(w.x, -0.04, w.z);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(inst);
    }

    // 2. Exterior Building Facade Walls vs Interior Room Partitions
    const internalRuns = new Map();
    const outerSegments = [];
    const cornerHeightMap = new Map();

    const recordCorner = (vx, vz, h) => {
      const k = `${vx},${vz}`;
      cornerHeightMap.set(k, Math.max(cornerHeightMap.get(k) || 0, h));
    };

    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = state.grid[tileIndex(x, z)];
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
          const nrm = inBounds(nx, nz) ? state.grid[tileIndex(nx, nz)] : null;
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
      const isMainDoor = seg.edge === 'S'
        && seg.z === entrance.z
        && seg.x >= entrance.x
        && seg.x < entrance.x + entrance.span;
      const isTall = backEdges.includes(seg.edge) || !this.cutawayMode;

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
      this.addWallSegment(seg.x, seg.z, seg.edge, style, this.cutawayMode);

      // Register outer corner columns for crisp architectural wall joins
      if (seg.edge === 'N') { recordCorner(seg.x, seg.z, colH); recordCorner(seg.x + 1, seg.z, colH); }
      if (seg.edge === 'S') { recordCorner(seg.x, seg.z + 1, colH); recordCorner(seg.x + 1, seg.z + 1, colH); }
      if (seg.edge === 'W') { recordCorner(seg.x, seg.z, colH); recordCorner(seg.x, seg.z + 1, colH); }
      if (seg.edge === 'E') { recordCorner(seg.x + 1, seg.z, colH); recordCorner(seg.x + 1, seg.z + 1, colH); }
    }

    // Add architectural corner piers on true outer corners (where horizontal & vertical exterior walls meet)
    for (const [k, h] of cornerHeightMap.entries()) {
      const [vx, vz] = k.split(',').map(Number);
      let occCount = 0;
      for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const gx = vx + dx;
        const gz = vz + dz;
        if (inBounds(gx, gz) && state.grid[tileIndex(gx, gz)]) occCount++;
      }
      if (occCount === 1 || occCount === 3) {
        const wx = vx * T - HALF;
        const wz = vz * T - HALF;
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, h, 0.28),
          h > 1 ? this.extStuccoMat : this.extDarkFrameMat,
        );
        pier.position.set(wx, h / 2 - 0.04, wz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        this.wallGroup.add(pier);
        if (h <= 1) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), this.cutCapMat);
          cap.position.set(wx, h - 0.02, wz);
          this.wallGroup.add(cap);
        }
      }
    }

    // 3. Grand Architectural Main Entrance Portico, Canopy & Company Signage!
    this.buildEntrancePortico(entrance, state);

    // 4. Internal warm-timber room dividers with automatic open doorways
    for (const segs of internalRuns.values()) {
      const doorIndex = Math.floor(segs.length / 2);
      segs.forEach((seg, idx) => {
        this.addWallSegment(seg.x, seg.z, seg.edge, idx === doorIndex ? 'doorway' : 'glass_mid', this.cutawayMode);
      });
    }

    // 5. Complete Modern Coastal Rooftop (when Cutaway is OFF / City Panorama mode)
    if (!this.cutawayMode && allBuilt.length) {
      this.buildArchitecturalRoof(state, allBuilt, entrance);
    }
  }

  addWallSegment(gx, gz, edge, style, isCutaway) {
    const w = gridToWorld(gx, gz);
    const halfT = T / 2;
    const g = new THREE.Group();

    // Rotate so local +Z ALWAYS points OUTWARD from the building!
    if (edge === 'S') { g.position.set(w.x, 0, w.z + halfT); g.rotation.y = 0; }
    else if (edge === 'N') { g.position.set(w.x, 0, w.z - halfT); g.rotation.y = Math.PI; }
    else if (edge === 'E') { g.position.set(w.x + halfT, 0, w.z); g.rotation.y = Math.PI / 2; }
    else if (edge === 'W') { g.position.set(w.x - halfT, 0, w.z); g.rotation.y = -Math.PI / 2; }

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

  buildArchitecturalRoof(state, allBuilt, entrance) {
    const floors = Math.max(1, Math.min(3, state.hqFloors || 1));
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

    // Determine stepped upper-story footprints so Floor 2 & Floor 3 look like real terraced coastal tech towers!
    let topCells = allBuilt;
    let topRoofY = storyH + 0.04;

    if (floors >= 2) {
      // Floor 1 deck covers wings not rising to Floor 2 (like ground-floor lounge terrace!)
      const f2Cells = allBuilt.filter((c) => c.rm !== 'lounge');
      const f2Set = new Set(f2Cells.map((c) => tileIndex(c.x, c.z)));
      const f1Terrace = allBuilt.filter((c) => !f2Set.has(tileIndex(c.x, c.z)));
      if (f1Terrace.length) buildFlatParapetRoof(f1Terrace, storyH + 0.04, false);

      buildUpperStory(f2Cells.length >= 8 ? f2Cells : allBuilt, storyH, false);
      topCells = f2Cells.length >= 8 ? f2Cells : allBuilt;
      topRoofY = storyH * 2 + 0.04;
    }

    if (floors >= 3) {
      // Floor 3 Executive Penthouse rises cleanly over CEO + Reception + Meeting core with lush Floor 2 sky-terrace!
      const f3Cells = topCells.filter((c) => c.rm === 'ceo' || c.rm === 'reception' || c.rm === 'meeting');
      if (f3Cells.length >= 8) {
        const f3Set = new Set(f3Cells.map((c) => tileIndex(c.x, c.z)));
        const f2Terrace = topCells.filter((c) => !f3Set.has(tileIndex(c.x, c.z)));
        if (f2Terrace.length) {
          buildFlatParapetRoof(f2Terrace, storyH * 2 + 0.04, false);
          // Lush sky-garden planter shrubs on the 2nd-floor terrace!
          f2Terrace.filter((_, idx) => idx % 4 === 0).slice(0, 6).forEach((c) => {
            const w = gridToWorld(c.x, c.z);
            const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), this.hedgeMat);
            bush.position.set(w.x, storyH * 2 + 0.45, w.z);
            bush.castShadow = true;
            this.roofGroup.add(bush);
          });
        }
        buildUpperStory(f3Cells, storyH * 2, true);
        topCells = f3Cells;
        topRoofY = storyH * 3 + 0.04;
      } else {
        buildUpperStory(topCells, storyH * 2, true);
        topRoofY = storyH * 3 + 0.04;
      }
    }

    // Topmost roof deck + architectural glass skylight atrium
    buildFlatParapetRoof(topCells, topRoofY, true);

    // Clean aligned 2x3 Architectural Solar Panel Array mounted on aluminum rails on topmost Meeting roof
    const solarZone = topCells.filter((c) => c.rm === 'meeting');
    if (solarZone.length >= 6) {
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

    // Sleek Rooftop HVAC Unit on topmost CEO wing
    const ceoCell = topCells.find((c) => c.rm === 'ceo') || topCells[0];
    if (ceoCell) {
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
    const roofSub = floors === 3 ? 'THIRD’S TOWER · 3 TẦNG' : floors === 2 ? 'TECH HUB · 2 TẦNG' : 'VŨNG TÀU · COASTAL TECH HQ';
    const roofSignTex = makeFasciaSignTexture(state.companyName || 'Third’s Studio', roofSub);
    const roofSignMat = new THREE.MeshStandardMaterial({
      map: roofSignTex, emissive: '#ffffff', emissiveMap: roofSignTex, emissiveIntensity: 0.28, roughness: 0.35,
    });
    this.campusGlowMats.push(roofSignMat);
    const roofSign = new THREE.Mesh(new THREE.BoxGeometry(floors >= 2 ? 5.2 : 4.6, floors >= 2 ? 1.15 : 1.05, 0.18), roofSignMat);
    roofSign.position.set(entW.x, topRoofY + 0.98, entW.z + T / 2 - 0.16);
    roofSign.castShadow = true;
    this.roofGroup.add(roofSign);

    // Mark every mesh in roofGroup so clicking the closed HQ building enters/inspects HQ cleanly!
    this.roofGroup.traverse((o) => { o.userData.isHqBuilding = true; });
  }

  // --- Dynamic Landscaped Corporate Campus (auto-clears whenever player expands rooms!) ---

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
    const walkStartZ = Math.min(15.2, entEdgeZ + 0.35);
    const walkEndZ = 15.6;
    if (walkEndZ > walkStartZ + 0.4) {
      const walkLen = walkEndZ - walkStartZ;
      const walkW = Math.max(3.8, entrance.span * T + 1.0);
      const walkCenterZ = (walkStartZ + walkEndZ) / 2;

      // Dark granite border + warm travertine walkway slab
      const curb = new THREE.Mesh(new THREE.BoxGeometry(walkW + 0.36, 0.03, walkLen), this.plinthGraniteMat);
      curb.position.set(entX, CAMPUS_Y + 0.015, walkCenterZ);
      curb.receiveShadow = true;
      this.campusGroup.add(curb);

      const pave = new THREE.Mesh(new THREE.BoxGeometry(walkW, 0.042, walkLen), this.paverWalkMat);
      pave.position.set(entX, CAMPUS_Y + 0.022, walkCenterZ);
      pave.receiveShadow = true;
      this.campusGroup.add(pave);

      // Garden bollard lights lining the entrance promenade
      for (let bz = walkStartZ + 1.8; bz < walkEndZ - 0.6; bz += 2.6) {
        addBollard(entX - walkW / 2 - 0.32, bz);
        addBollard(entX + walkW / 2 + 0.32, bz);
      }

      // Mark strictly the central promenade tiles occupied so flanking reflecting pool & patio fit cleanly!
      for (let gz = entrance.z + 1; gz < GRID.SIZE; gz++) {
        for (let gx = entrance.x; gx < entrance.x + entrance.span; gx++) {
          usedExterior.add(`${gx},${gz}`);
        }
      }
    }

    // 2. Architectural Perimeter Campus Border Wall & Clipped Hedges (outside 18x18 grid at +/-15.05)
    // Leaves crisp openings at South Pedestrian Promenade (entX +/- 2.4) and East Parking Driveway (Z = 4.6..9.8)!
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

    const B = 15.05;
    const southGapL = Math.max(-B + 1.5, entX - 2.6);
    const southGapR = Math.min(B - 1.5, entX + 2.6);
    // South perimeter (split cleanly around Main Entrance Promenade)
    addPerimeterSegment(-B, B, southGapL, B);
    addPerimeterSegment(southGapR, B, B, B);
    // North & West continuous low hedge walls
    addPerimeterSegment(-B, -B, B, -B);
    addPerimeterSegment(-B, -B, -B, B);
    // East perimeter (split cleanly around Parking Driveway at Z = 4.6 .. 9.8!)
    addPerimeterSegment(B, -B, B, 4.6);
    addPerimeterSegment(B, 9.8, B, B);

    // Architectural corner stone pilasters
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
    const monX = Math.max(-13.2, southGapL - 2.6);
    monGroup.position.set(monX, CAMPUS_Y, 14.3);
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

    // 4. Dynamic Employee Parking Lot & Shaded Motorbike Bay (East unbuilt campus zone connected to Hoang Hoa Tham!)
    const parkingCars = ['car/sedan', 'car/suv', 'car/hatchback-sports', 'car/sedan-sports'];
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

    // Main East driveway pad (tiles x=15..17, z=12..14 -> Z = 4.8 .. 9.6, connecting to East apron at Z=7.2!)
    if (isRectEmpty(state, 15, 12, 17, 14)) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 4.8), this.asphaltMat);
      pad.position.set(12.6, CAMPUS_Y + 0.02, 7.2);
      pad.receiveShadow = true;
      this.campusGroup.add(pad);
      markUsed(15, 12, 17, 14);

      // Upper Parking Bays (tiles x=15..17, z=8..11 -> Z = -1.6 .. 4.8)
      if (isRectEmpty(state, 15, 8, 17, 11)) {
        const upperLot = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.04, 6.4), this.asphaltMat);
        upperLot.position.set(12.0, CAMPUS_Y + 0.02, 1.6);
        upperLot.receiveShadow = true;
        this.campusGroup.add(upperLot);
        markUsed(15, 8, 17, 11);

        // 2 neat perpendicular stalls with parked employee cars
        const stallZs = [0.2, 2.8];
        stallZs.forEach((sz, idx) => {
          const line = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.1), stripeMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(12.0, CAMPUS_Y + 0.045, sz - 1.25);
          this.campusGroup.add(line);

          const stop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.4), this.slabEdgeMat);
          stop.position.set(10.35, CAMPUS_Y + 0.08, sz);
          this.campusGroup.add(stop);

          const car = cloneCityAsset(parkingCars[idx], 0.98);
          if (car) {
            car.position.set(12.05, CAMPUS_Y + 0.04, sz);
            car.rotation.y = -Math.PI / 2;
            this.campusGroup.add(car);
          }
        });
      }

      // Lower South-East Parking Court (tiles x=12..17, z=15..16 -> X = 4.8..14.8, Z = 9.4..14.2)
      if (isRectEmpty(state, 12, 15, 17, 16)) {
        const lowerLot = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.04, 4.8), this.asphaltMat);
        lowerLot.position.set(9.8, CAMPUS_Y + 0.02, 11.8);
        lowerLot.receiveShadow = true;
        this.campusGroup.add(lowerLot);
        markUsed(12, 15, 17, 16);

        // Seamless connector pad between driveway and lower lot (zero seam gap!)
        if (isRectEmpty(state, 12, 12, 14, 14)) {
          const conn = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 4.8), this.asphaltMat);
          conn.position.set(7.4, CAMPUS_Y + 0.02, 7.2);
          conn.receiveShadow = true;
          this.campusGroup.add(conn);
          markUsed(12, 12, 14, 14);
        }

        // 2 vertical stalls with parked cars + shaded bike/scooter shelter grounded on concrete bay pad
        [6.6, 9.2].forEach((sx, idx) => {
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

        // Sleek shaded motorbike/bike rack canopy seated squarely on concrete pad inside lowerLot!
        const shed = new THREE.Group();
        shed.position.set(12.6, CAMPUS_Y + 0.042, 11.6);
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
        // Stylized parked scooters under rack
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

    // 5. Architectural Reflecting Water Pool beside Main Promenade (tiles x=10..11, z=13..15 between walkway & parking!)
    if (isRectEmpty(state, 10, 13, 11, 15) && !usedExterior.has('10,14') && !usedExterior.has('11,14')) {
      const pw = { x: 3.55, z: 8.8 };
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 3.8), this.extStuccoMat);
      rim.position.set(pw.x, CAMPUS_Y + 0.14, pw.z);
      rim.castShadow = true;
      rim.receiveShadow = true;
      this.campusGroup.add(rim);
      const water = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 3.4), this.waterMat);
      water.position.set(pw.x, CAMPUS_Y + 0.22, pw.z);
      this.campusGroup.add(water);
      // Central modern stone water spout + ripple ring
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
      markUsed(10, 13, 11, 15);
    }

    // 6. Sea-View Outdoor Café Deck / Break Courtyard (South-West tiles x=4..6, z=14..16 if empty!)
    if (isRectEmpty(state, 4, 14, 6, 16) && !usedExterior.has('6,15')) {
      const dw = gridToWorld(5, 15);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.10, 3.8), this.deckWoodMat);
      deck.position.set(dw.x, CAMPUS_Y + 0.05, dw.z);
      deck.receiveShadow = true;
      deck.castShadow = true;
      this.campusGroup.add(deck);
      markUsed(4, 14, 6, 16);

      // 2 Outdoor coastal café tables + crisp umbrellas + chairs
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

    // 7. Lush Campus Lawn Trees, Coastal Corner Palms & Shrubs (strictly on clear unbuilt perimeter tiles!)
    const candidateTrees = [
      { gx: 1, gz: 1, kind: 'tree', sc: 0.95 },
      { gx: 1, gz: 6, kind: 'tree', sc: 0.85 },
      { gx: 1, gz: 11, kind: 'tree', sc: 0.88 },
      { gx: 1, gz: 15, kind: 'palm', sc: 0.92, lean: 0.14 },
      { gx: 5, gz: 1, kind: 'tree', sc: 0.88 },
      { gx: 10, gz: 1, kind: 'tree', sc: 0.92 },
      { gx: 15, gz: 1, kind: 'tree', sc: 0.96 },
      { gx: 16, gz: 4, kind: 'tree', sc: 0.84 },
      { gx: 16, gz: 16, kind: 'palm', sc: 0.88, lean: -0.12 },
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

    for (const item of state.furniture) {
      const def = FURNITURE[item.type];
      if (!def) continue;
      const mesh = createFurnitureMesh(item.type);
      const r = ((item.rot % 4) + 4) % 4;
      const fw = r % 2 === 0 ? def.w : def.d;
      const fd = r % 2 === 0 ? def.d : def.w;
      const cx = item.x + (fw - 1) * 0.5;
      const cz = item.z + (fd - 1) * 0.5;
      const wpos = gridToWorld(cx, cz);

      mesh.position.set(wpos.x, 0.005, wpos.z);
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
    const cw = this.container.clientWidth;
    const ch = this.container.clientHeight;
    const activeBubbles = new Set();

    const updateBubble = (id, wx, wz, bubble) => {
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
      const p = new THREE.Vector3(wx, 1.72, wz);
      p.project(this.camera);
      const sx = (p.x * 0.5 + 0.5) * cw;
      const sy = (-p.y * 0.5 + 0.5) * ch;
      el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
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

      const wpos = gridToWorld(st.x, st.z);
      actor.group.position.set(wpos.x, 0.01, wpos.z);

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
      updateBubble(st.id, wpos.x, wpos.z, st.bubble);
    }

    for (const [id, actor] of this.staffActors.entries()) {
      if (!alive.has(id)) {
        this.staffGroup.remove(actor.group);
        this.staffActors.delete(id);
      }
    }

    // Visiting Vung Tau clients entering through the Main Glass Entrance into Reception Lobby
    const aliveVis = new Set();
    for (const v of (state.visitors || [])) {
      aliveVis.add(v.id);
      let actor = this.visitorActors.get(v.id);
      if (!actor) {
        actor = createChibiCharacter({ id: v.id, name: v.name, role: 'visitor', isVisitor: true });
        this.staffGroup.add(actor.group);
        this.visitorActors.set(v.id, actor);
      }
      const wp = gridToWorld(v.x, v.z);
      actor.group.position.set(wp.x, 0.01, wp.z);
      let diff = (v.facing || 0) - actor.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.group.rotation.y += diff * Math.min(1, dt * 10);
      actor.setAction(v.phase === 'greeting' ? 'chatting' : 'walking', v.phase === 'greeting' ? 'excited' : 'normal');
      actor.update(dt, state.speed === 0 ? 0.2 : state.speed);
      updateBubble(v.id, wp.x, wp.z, v.bubble);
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

    // Update selection ring position (Chibi staff, furniture, OR selected Vung Tau city property!)
    if (this.selectedPropertyId && CITY_PROPERTIES[this.selectedPropertyId]) {
      const pdef = CITY_PROPERTIES[this.selectedPropertyId];
      const ringY = pdef.id === 'prop_lighthouse' ? 0.14 : 0.09;
      this.selectRing.position.set(pdef.x, ringY, pdef.z);
      const baseSc = pdef.id === 'prop_lighthouse' ? 11.5 : 8.2;
      this.selectRing.scale.setScalar(baseSc + Math.sin(timeSec * 4) * 0.35);
      this.selectRing.visible = true;
    } else if (this.cutawayMode && this.selectedStaffId && this.staffActors.has(this.selectedStaffId)) {
      const p = this.staffActors.get(this.selectedStaffId).group.position;
      this.selectRing.position.set(p.x, 0.05, p.z);
      this.selectRing.scale.setScalar(1 + Math.sin(timeSec * 5) * 0.06);
      this.selectRing.visible = true;
    } else if (this.cutawayMode && this.selectedFurnId && this.furnMeshes.has(this.selectedFurnId)) {
      const p = this.furnMeshes.get(this.selectedFurnId).position;
      this.selectRing.position.set(p.x, 0.05, p.z);
      this.selectRing.scale.setScalar(1.4 + Math.sin(timeSec * 4) * 0.05);
      this.selectRing.visible = true;
    } else {
      this.selectRing.visible = false;
    }

    // Drain simulation floating popups into projected 3D HUD badges
    while (state.popups.length) {
      const pop = state.popups.shift();
      const wp = gridToWorld(pop.x, pop.z);
      const el = document.createElement('div');
      el.className = 'float-pop';
      el.textContent = pop.text;
      el.style.color = pop.color || '#16a34a';
      this.popupLayer.appendChild(el);
      this.activePopups.push({
        el,
        pos: new THREE.Vector3(wp.x, this.cutawayMode ? 2.05 : 3.6, wp.z),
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
    }
    if (this.tool.mode !== 'furniture' || !this.tool.furnType) return;

    const mesh = createFurnitureMesh(this.tool.furnType);
    mesh.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.material = new THREE.MeshStandardMaterial({
          color: '#22c55e', transparent: true, opacity: 0.55, roughness: 0.5,
        });
      }
    });
    mesh.visible = false;
    this.ghostMesh = mesh;
    this.ghostType = this.tool.furnType;
    this.overlayGroup.add(mesh);
  }

  updateGhostAt(cell) {
    if (!this.ghostMesh || !this.lastState) return;
    if (!cell || !inBounds(cell.x, cell.z)) {
      this.ghostMesh.visible = false;
      return;
    }
    const def = FURNITURE[this.tool.furnType];
    const r = this.tool.rot % 4;
    const fw = r % 2 === 0 ? def.w : def.d;
    const fd = r % 2 === 0 ? def.d : def.w;
    const cx = cell.x + (fw - 1) * 0.5;
    const cz = cell.z + (fd - 1) * 0.5;
    const wp = gridToWorld(cx, cz);

    const check = canPlaceFurniture(this.lastState, this.tool.furnType, cell.x, cell.z, r);
    const col = check.ok ? '#22c55e' : '#ef4444';
    this.ghostMesh.traverse((o) => { if (o.isMesh) o.material.color.set(col); });
    this.ghostMesh.position.set(wp.x, 0.03, wp.z);
    this.ghostMesh.rotation.y = (r * Math.PI) / 2;
    this.ghostMesh.visible = true;
  }

  clearDragPreview() {
    disposeGroup(this.dragPreviewGroup);
  }

  updateRoomDragPreview(x0, z0, x1, z1) {
    this.clearDragPreview();
    if (!this.lastState) return;
    const plan = previewRoomPaint(this.lastState, x0, z0, x1, z1, this.tool.roomType);
    const col = plan.ok ? '#22c55e' : (plan.cells.length ? '#ef4444' : '#94a3b8');
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, depthWrite: false });
    const geo = new THREE.PlaneGeometry(T * 0.94, T * 0.94);

    const minX = Math.max(0, Math.min(x0, x1));
    const maxX = Math.min(GRID.SIZE - 1, Math.max(x0, x1));
    const minZ = Math.max(0, Math.min(z0, z1));
    const maxZ = Math.min(GRID.SIZE - 1, Math.max(z0, z1));
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        const m = new THREE.Mesh(geo, mat);
        const wp = gridToWorld(x, z);
        m.rotation.x = -Math.PI / 2;
        m.position.set(wp.x, 0.06, wp.z);
        this.dragPreviewGroup.add(m);
      }
    }
    if (this.cb.onRoomPreview) this.cb.onRoomPreview(plan);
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

    // 1. In Closed-Roof / City Mode, prioritize clicking Vung Tau city properties & the HQ building!
    if (!this.cutawayMode) {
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

    // 2. In Cutaway Mode: check Staff -> Furniture -> Nearby City Properties
    const staffHits = this.raycaster.intersectObjects(this.staffGroup.children, true);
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
    const showPins = this.camera.zoom < 0.72 && this.tool.mode === 'select';
    const cw = this.container.clientWidth;
    const ch = this.container.clientHeight;
    const activeIds = new Set();

    if (showPins) {
      const props = state.properties || {};
      // Render clickable floating pills above all 7 Vung Tau properties
      for (const id of CITY_PROPERTY_ORDER) {
        const pdef = CITY_PROPERTIES[id];
        const anchor = this.vungTau.propertyAnchors.get(id);
        if (!pdef || !anchor) continue;
        const p = new THREE.Vector3(anchor.x, anchor.y + (id === 'prop_tower' ? -1.4 : 0.45), anchor.z);
        p.project(this.camera);
        let sx = (p.x * 0.5 + 0.5) * cw;
        let sy = (-p.y * 0.5 + 0.5) * ch;
        if (sx < -60 || sx > cw + 60 || sy < 56 || sy > ch - 96) continue;
        // Clamp gently within viewport safe margins so edge pins never clip under HUD, Event Pill, or off-screen!
        const topSafe = (state.activeEvent || (state.weather && state.weather !== 'sunny')) ? 114 : 96;
        sx = Math.max(115, Math.min(cw - 115, sx));
        sy = Math.max(topSafe, Math.min(ch - 108, sy));

        activeIds.add(id);
        const lvl = props[id] || 0;
        const inc = lvl > 0 ? getPropertyIncome(state, id, lvl) : 0;
        const label = lvl > 0
          ? `${pdef.badge} Lv.${lvl} · +$${inc}/d`
          : `${pdef.name} · $${pdef.cost.toLocaleString()}`;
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
        el.classList.toggle('selected', isSel);
        el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      }

      // Render a crisp "Enter HQ" pin over Third's Studio when roof is closed!
      if (!this.cutawayMode) {
        const hqId = '__hq__';
        const floors = Math.max(1, Math.min(3, state.hqFloors || 1));
        const p = new THREE.Vector3(0, floors * EXT_WALL_H + 1.8, 0);
        p.project(this.camera);
        const sx = (p.x * 0.5 + 0.5) * cw;
        const sy = (-p.y * 0.5 + 0.5) * ch;
        if (sx > 40 && sx < cw - 40 && sy > 72 && sy < ch - 95) {
          activeIds.add(hqId);
          const label = `${state.companyName || 'Third’s Studio'} · Tầng ${floors} · Vào trụ sở`;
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
          el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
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

      if (this.tool.mode === 'furniture') {
        this.hoverTileMesh.visible = false;
        this.updateGhostAt(cell);
      } else if (this.tool.mode === 'room') {
        if (this.isDraggingTool && this.dragStartCell && cell) {
          this.updateRoomDragPreview(this.dragStartCell.x, this.dragStartCell.z, cell.x, cell.z);
        } else if (cell) {
          const wp = gridToWorld(cell.x, cell.z);
          this.hoverTileMesh.position.set(wp.x, 0.04, wp.z);
          this.hoverTileMesh.material.color.set('#3b82f6');
          this.hoverTileMesh.visible = true;
        } else {
          this.hoverTileMesh.visible = false;
        }
      } else if (this.tool.mode === 'demolish') {
        if (cell) {
          const wp = gridToWorld(cell.x, cell.z);
          this.hoverTileMesh.position.set(wp.x, 0.05, wp.z);
          this.hoverTileMesh.material.color.set('#ef4444');
          this.hoverTileMesh.visible = true;
        } else {
          this.hoverTileMesh.visible = false;
        }
      } else if (this.tool.mode === 'goto') {
        if (cell && this.lastState?.grid[tileIndex(cell.x, cell.z)]) {
          const wp = gridToWorld(cell.x, cell.z);
          this.hoverTileMesh.position.set(wp.x, 0.05, wp.z);
          this.hoverTileMesh.material.color.set('#16a34a');
          this.hoverTileMesh.visible = true;
        } else {
          this.hoverTileMesh.visible = false;
        }
      } else {
        this.hoverTileMesh.visible = false;
      }
    });

    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };

      if (this.tool.mode === 'room') {
        const cell = this.getCellFromEvent(e);
        if (cell) {
          this.isDraggingTool = true;
          this.dragStartCell = cell;
          this.controls.enabled = false;
          this.updateRoomDragPreview(cell.x, cell.z, cell.x, cell.z);
        }
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (this.isDraggingTool && this.tool.mode === 'room') {
        this.controls.enabled = true;
        this.isDraggingTool = false;
        const endCell = this.getCellFromEvent(e) || this.hoverCell || this.dragStartCell;
        this.clearDragPreview();
        if (this.dragStartCell && endCell && this.cb.onRoomPaint) {
          this.cb.onRoomPaint(this.dragStartCell.x, this.dragStartCell.z, endCell.x, endCell.z, this.tool.roomType);
        }
        this.dragStartCell = null;
        return;
      }

      if (!this.pointerDownPos || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (moved > 7) return;

      const cell = this.getCellFromEvent(e);

      if (this.tool.mode === 'furniture' && cell && this.cb.onPlaceFurniture) {
        this.cb.onPlaceFurniture(this.tool.furnType, cell.x, cell.z, this.tool.rot);
      } else if (this.tool.mode === 'goto' && cell && this.cb.onCommandGoTo) {
        this.cb.onCommandGoTo(this.tool.staffId, cell.x, cell.z);
      } else if (this.tool.mode === 'demolish' && cell && this.cb.onDemolish) {
        const hit = this.pickEntityFromEvent(e);
        const furn = hit?.kind === 'furniture' ? { id: hit.id } : findFurnitureAt(this.lastState, cell.x, cell.z);
        this.cb.onDemolish(cell, furn?.id || null);
      } else if (this.tool.mode === 'select' && this.cb.onSelect) {
        const hit = this.pickEntityFromEvent(e);
        this.cb.onSelect(hit, cell);
      }
    });

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.left = (-this.frustum * aspect) / 2;
    this.camera.right = (this.frustum * aspect) / 2;
    this.camera.top = this.frustum / 2;
    this.camera.bottom = -this.frustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  render(state, dt, timeSec) {
    if (state.dirtyWorld) {
      this.rebuildWorld(state);
      if (this.heatmapMode) this.setHeatmapMode(true, state);
    } else if (state.dirtyCity && this.vungTau) {
      this.vungTau.syncOwnedProperties(state);
      if (this.heatmapMode) this.vungTau.setHeatmapMode(true, state);
      state.dirtyCity = false;
    }
    this.controls.update();
    this.updateAutoRoofByZoom();
    this.heatmapGroup.visible = this.heatmapMode && this.cutawayMode;
    this.syncStaff(state, dt, timeSec);
    this.syncPropertyPins(state);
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
    this.renderer.render(this.scene, this.camera);
  }
}

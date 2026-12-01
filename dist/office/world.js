// Third's Office — 3D Isometric Cutaway Diorama World Renderer (Three.js).
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../zoo/vendor/OrbitControls.js';
import { GRID, ROOMS, FURNITURE, ROLES } from './data.js';
import {
  tileIndex, inBounds, furnitureFootprint, canPlaceFurniture, previewRoomPaint, findFurnitureAt,
} from './sim.js';
import { preloadAllModels, createFurnitureMesh } from './models3d.js';
import { createChibiCharacter } from './chibi.js';
import { VungTauCity } from './vungtau.js';

const T = GRID.TILE;
const HALF = (GRID.SIZE * T) / 2;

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

// Procedural warm wood/carpet/tile floor textures for each room type
function createRoomFloorTexture(roomId, baseHex, accentHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (roomId === 'ceo' || roomId === 'sales' || roomId === 'meeting') {
    // Warm wood plank pattern
    const plankH = 32;
    for (let y = 0; y < 256; y += plankH) {
      ctx.fillStyle = y % 64 === 0 ? baseHex : accentHex;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, y, 256, plankH - 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(70, 42, 20, 0.14)';
      ctx.fillRect(0, y + plankH - 2, 256, 2);
      // Vertical joint
      const vx = ((y / plankH) * 97 + 44) % 220;
      ctx.fillRect(vx, y, 2, plankH);
    }
  } else if (roomId === 'dev') {
    // Subtle woven office carpet tiles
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
    // Warm travertine stone / ceramic tile for reception & lounge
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

export class OfficeWorld {
  constructor(container, popupLayer, callbacks = {}) {
    this.container = container;
    this.popupLayer = popupLayer;
    this.cb = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#ebe4da');

    // Orthographic Isometric Camera
    this.frustum = 19.5;
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    this.camera = new THREE.OrthographicCamera(
      (-this.frustum * aspect) / 2,
      (this.frustum * aspect) / 2,
      this.frustum / 2,
      -this.frustum / 2,
      0.1,
      280,
    );
    this.cameraAngleStep = 0; // 0..3 (4 isometric views)
    this.targetCenter = new THREE.Vector3(0, 0.4, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minZoom = 0.25;
    this.controls.maxZoom = 2.6;
    this.controls.minPolarAngle = 0.42;
    this.controls.maxPolarAngle = Math.PI / 2.22;
    this.controls.screenSpacePanning = true;
    this.resetCamera(false);

    // Lighting rig & Vung Tau coastal city surround
    this.setupLights();
    this.vungTau = new VungTauCity(this.scene);

    // World groups
    this.outerGridGroup = new THREE.Group();
    this.roomGroup = new THREE.Group();
    this.wallGroup = new THREE.Group();
    this.furnGroup = new THREE.Group();
    this.staffGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.scene.add(
      this.outerGridGroup,
      this.roomGroup,
      this.wallGroup,
      this.furnGroup,
      this.staffGroup,
      this.overlayGroup,
    );

    // Reusable floor materials per room
    this.floorMats = {};
    for (const r of Object.values(ROOMS)) {
      this.floorMats[r.id] = new THREE.MeshStandardMaterial({
        map: createRoomFloorTexture(r.id, r.floorColor, r.floorAccent),
        roughness: 0.82,
        metalness: 0.03,
      });
    }
    this.slabEdgeMat = new THREE.MeshStandardMaterial({ color: '#8f6b4b', roughness: 0.72 });
    this.wallCreamMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.85 });
    this.wallWoodMat = new THREE.MeshStandardMaterial({ color: '#b48252', roughness: 0.64 });
    this.wallWalnutMat = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.62 });
    this.wallGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#c8e4f4', transparent: true, opacity: 0.30, roughness: 0.12, metalness: 0.05, depthWrite: false,
    });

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
    this.cutawayMode = true;

    this.furnMeshes = new Map();
    this.staffActors = new Map();
    this.visitorActors = new Map();
    this.bubbleEls = new Map();
    this.animatedLeds = [];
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
    this.sun.position.set(28, 42, 24);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 140;
    const d = 46;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun);

    // Subtle cool fill from opposite side to prevent harsh black shadows
    this.fill = new THREE.DirectionalLight('#dbeafe', 0.55);
    this.fill.position.set(-18, 16, -14);
    this.scene.add(this.fill);

    // Interior warm point lights activated in sunset/night mode
    this.nightLights = [];
    const pts = [[0, 3.2, 0], [-6.5, 3.0, 2.5], [5.5, 3.0, -3.5], [6.5, 3.0, 4.0], [-4.5, 3.0, -5.0]];
    for (const [x, y, z] of pts) {
      const pl = new THREE.PointLight('#ffcb85', 0, 14, 1.5);
      pl.position.set(x, y, z);
      this.scene.add(pl);
      this.nightLights.push(pl);
    }

    // Soft ground shadow catcher plane far below diorama
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.ShadowMaterial({ opacity: 0.14 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.22;
    shadowPlane.receiveShadow = true;
    this.scene.add(shadowPlane);
  }

  setLightingMode(mode) {
    document.body.dataset.theme = mode || 'day';
    if (this.vungTau) this.vungTau.setLightingMode(mode || 'day');
    if (mode === 'sunset') {
      this.scene.background.set('#e5c3ad');
      this.sun.color.set('#ffb877');
      this.sun.intensity = 2.0;
      this.sun.position.set(32, 22, 26);
      this.hemi.color.set('#ffe4c4');
      this.hemi.groundColor.set('#7a5b4a');
      this.hemi.intensity = 0.95;
      this.fill.intensity = 0.45;
      this.nightLights.forEach((l) => { l.intensity = 1.8; });
    } else if (mode === 'night') {
      this.scene.background.set('#141c2c');
      this.sun.color.set('#7ca2dc');
      this.sun.intensity = 0.72;
      this.sun.position.set(-24, 34, 20);
      this.hemi.color.set('#4c648f');
      this.hemi.groundColor.set('#1e2433');
      this.hemi.intensity = 0.65;
      this.fill.intensity = 0.25;
      this.nightLights.forEach((l) => { l.intensity = 4.5; });
    } else {
      // Bright Vung Tau coastal sunny sky
      this.scene.background.set('#dbe9ef');
      this.sun.color.set('#fff6e5');
      this.sun.intensity = 2.08;
      this.sun.position.set(28, 42, 24);
      this.hemi.color.set('#f5fbff');
      this.hemi.groundColor.set('#b89b7e');
      this.hemi.intensity = 1.18;
      this.fill.intensity = 0.55;
      this.nightLights.forEach((l) => { l.intensity = 0; });
    }
  }

  resetCamera(animate = true) {
    this.cameraAngleStep = 0;
    this.isCityOverview = false;
    this.controls.target.set(-0.9, 0.35, -0.6);
    this.applyIsoAngle(0, 0.84);
    if (this.lastState && this.cutawayMode) this.rebuildFloorsAndWalls(this.lastState);
    if (!animate) this.controls.update();
  }

  focusCityView() {
    this.cameraAngleStep = 0;
    this.isCityOverview = true;
    this.controls.target.set(-2.5, 0.4, 5.2);
    this.applyIsoAngle(0, 0.36);
    if (this.lastState && this.cutawayMode) this.rebuildFloorsAndWalls(this.lastState);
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

  applyIsoAngle(step, zoom = 0.84) {
    const rad = Math.PI / 4 + step * (Math.PI / 2);
    const dist = 54;
    const tx = this.controls.target.x;
    const tz = this.controls.target.z;
    this.camera.position.set(tx + Math.sin(rad) * dist, 43.5, tz + Math.cos(rad) * dist);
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

  setSelection({ staffId = null, furnId = null } = {}) {
    this.selectedStaffId = staffId;
    this.selectedFurnId = furnId;
    if (!staffId && !furnId) this.selectRing.visible = false;
  }

  // --- Rebuild World Architecture from state.grid & state.furniture ---

  rebuildWorld(state) {
    this.lastState = state;
    this.rebuildOuterGrid(state);
    this.rebuildFloorsAndWalls(state);
    this.rebuildFurniture(state);
    state.dirtyWorld = false;
  }

  rebuildOuterGrid(state) {
    while (this.outerGridGroup.children.length) {
      const c = this.outerGridGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
    }

    const tileGeo = new THREE.BoxGeometry(T * 0.9, 0.04, T * 0.9);
    const nearMat = new THREE.MeshStandardMaterial({ color: '#f8f5ef', roughness: 0.92, transparent: true, opacity: 0.85 });
    const farMat = new THREE.MeshStandardMaterial({ color: '#f3eee6', roughness: 0.95, transparent: true, opacity: 0.35 });

    // Determine proximity to existing floor tiles so white expansion tiles halo the diorama like the reference photo!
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
    if (nearPositions.length) {
      const instNear = new THREE.InstancedMesh(tileGeo, nearMat, nearPositions.length);
      nearPositions.forEach((p, i) => {
        dummy.position.set(p.x, -0.16, p.z);
        dummy.updateMatrix();
        instNear.setMatrixAt(i, dummy.matrix);
      });
      instNear.receiveShadow = true;
      this.outerGridGroup.add(instNear);
    }

    if (farPositions.length) {
      const instFar = new THREE.InstancedMesh(tileGeo, farMat, farPositions.length);
      farPositions.forEach((p, i) => {
        dummy.position.set(p.x, -0.17, p.z);
        dummy.updateMatrix();
        instFar.setMatrixAt(i, dummy.matrix);
      });
      instFar.name = 'farGrid';
      this.outerGridGroup.add(instFar);
    }
    this.updateOuterGridVisibility();
  }

  updateOuterGridVisibility() {
    const far = this.outerGridGroup.getObjectByName('farGrid');
    if (far) {
      far.visible = this.tool.mode === 'room';
    }
  }

  rebuildFloorsAndWalls(state) {
    while (this.roomGroup.children.length) {
      const c = this.roomGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
    }
    while (this.wallGroup.children.length) {
      const c = this.wallGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
    }

    // 1. Floor slabs batched per room type
    const byRoom = {};
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = state.grid[tileIndex(x, z)];
        if (!rm) continue;
        if (!byRoom[rm]) byRoom[rm] = [];
        byRoom[rm].push({ x, z });
      }
    }

    const slabGeo = new THREE.BoxGeometry(T, 0.18, T);
    const dummy = new THREE.Object3D();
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
        dummy.position.set(w.x, -0.09, w.z);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.roomGroup.add(inst);
    }

    // 2. Smart Cutaway Timber-Glass Walls
    // Collect internal boundary segments per room-pair so we automatically punch a clean doorway!
    const internalRuns = new Map();
    const outerSegments = [];

    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = state.grid[tileIndex(x, z)];
        if (!rm) continue;

        // Check 4 neighbors: N(z-1), S(z+1), W(x-1), E(x+1)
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
            // Only record internal wall once (from W->E or N->S)
            const key = [rm, nrm].sort().join('|');
            if (!internalRuns.has(key)) internalRuns.set(key, []);
            internalRuns.get(key).push({ x, z, edge: d.edge, rm, nrm });
          }
        }
      }
    }

    // Render outer walls: tall glass-timber on the 2 back edges of current view, crisp low cutaway lip in front
    const backEdges = this.getBackEdges();
    for (const seg of outerSegments) {
      const isBackWall = backEdges.includes(seg.edge) || !this.cutawayMode;
      const isSolidWall = seg.rm === 'ceo' && backEdges.includes(seg.edge) && ((seg.x + seg.z) % 3 !== 0);
      this.addWallSegment(seg.x, seg.z, seg.edge, isBackWall ? (isSolidWall ? 'solid' : 'glass_tall') : 'cut_lip');
    }

    // Render internal room dividers with automatic doorways at the midpoint of each shared wall
    for (const segs of internalRuns.values()) {
      const doorIndex = Math.floor(segs.length / 2);
      segs.forEach((seg, idx) => {
        if (idx === doorIndex) {
          this.addWallSegment(seg.x, seg.z, seg.edge, 'doorway');
        } else {
          this.addWallSegment(seg.x, seg.z, seg.edge, 'glass_mid');
        }
      });
    }
  }

  addWallSegment(gx, gz, edge, style) {
    const w = gridToWorld(gx, gz);
    const halfT = T / 2;
    const g = new THREE.Group();

    if (edge === 'N') { g.position.set(w.x, 0, w.z - halfT); }
    else if (edge === 'S') { g.position.set(w.x, 0, w.z + halfT); }
    else if (edge === 'W') { g.position.set(w.x - halfT, 0, w.z); g.rotation.y = Math.PI / 2; }
    else if (edge === 'E') { g.position.set(w.x + halfT, 0, w.z); g.rotation.y = Math.PI / 2; }

    const thick = 0.12;
    const len = T + 0.08;

    const box = (bw, bh, bd, mat, px, py, pz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(px, py, pz);
      m.castShadow = mat !== this.wallGlassMat;
      m.receiveShadow = true;
      g.add(m);
    };

    if (style === 'cut_lip') {
      // Crisp wooden cutaway border edge on foreground sides
      box(len, 0.22, thick, this.wallWoodMat, 0, 0.11, 0);
    } else if (style === 'solid') {
      // Cream architectural wall with warm walnut baseboard & crown cap
      const H = GRID.WALL_H;
      box(len, H, thick, this.wallCreamMat, 0, H / 2, 0);
      box(len + 0.02, 0.16, thick + 0.03, this.wallWalnutMat, 0, 0.08, 0);
      box(len + 0.02, 0.09, thick + 0.04, this.wallWoodMat, 0, H + 0.03, 0);
    } else if (style === 'glass_tall') {
      // Signature warm-timber panoramic office window wall from reference image
      const H = GRID.WALL_H;
      box(len, 0.34, thick, this.wallCreamMat, 0, 0.17, 0);
      box(len + 0.02, 0.08, thick + 0.03, this.wallWoodMat, 0, 0.36, 0);
      box(len + 0.02, 0.11, thick + 0.04, this.wallWoodMat, 0, H - 0.02, 0);
      // Timber posts left & right
      box(0.11, H, thick + 0.02, this.wallWoodMat, -T / 2, H / 2, 0);
      box(0.11, H, thick + 0.02, this.wallWoodMat, T / 2, H / 2, 0);
      // Clear glass pane
      box(T - 0.08, H - 0.44, 0.04, this.wallGlassMat, 0, 0.38 + (H - 0.44) / 2, 0);
    } else if (style === 'glass_mid') {
      // Interior half-glass partition so every room stays readable
      const H = 1.62;
      box(len, 0.32, 0.10, this.wallCreamMat, 0, 0.16, 0);
      box(len, 0.07, 0.12, this.wallWoodMat, 0, H, 0);
      box(0.09, H, 0.11, this.wallWoodMat, -T / 2, H / 2, 0);
      box(0.09, H, 0.11, this.wallWoodMat, T / 2, H / 2, 0);
      box(T - 0.08, H - 0.36, 0.035, this.wallGlassMat, 0, 0.34 + (H - 0.36) / 2, 0);
    } else if (style === 'doorway') {
      // Open modern doorway jambs so staff stroll cleanly between rooms
      const H = 1.62;
      box(0.12, H, 0.12, this.wallWoodMat, -T / 2, H / 2, 0);
      box(0.12, H, 0.12, this.wallWoodMat, T / 2, H / 2, 0);
      box(len, 0.07, 0.12, this.wallWoodMat, 0, H, 0);
    }

    this.wallGroup.add(g);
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
      if (!bubble) return;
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

      // Smoothly interpolate facing angle
      const targetRot = st.facing || 0;
      let diff = targetRot - actor.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.group.rotation.y += diff * Math.min(1, dt * 10);

      // Map simulation state to Chibi articulated actions + facial mood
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

    // Visiting Vung Tau clients inside the HQ reception lobby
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

    // Clean up expired Chibi bubbles
    for (const [id, el] of this.bubbleEls.entries()) {
      if (!activeBubbles.has(id)) {
        el.remove();
        this.bubbleEls.delete(id);
      }
    }

    // Update selection ring position
    if (this.selectedStaffId && this.staffActors.has(this.selectedStaffId)) {
      const p = this.staffActors.get(this.selectedStaffId).group.position;
      this.selectRing.position.set(p.x, 0.05, p.z);
      this.selectRing.scale.setScalar(1 + Math.sin(timeSec * 5) * 0.06);
      this.selectRing.visible = true;
    } else if (this.selectedFurnId && this.furnMeshes.has(this.selectedFurnId)) {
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
        pos: new THREE.Vector3(wp.x, 2.05, wp.z),
        age: 0,
        maxAge: 1.5,
      });
    }

    // Animate & project floating popups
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

    // Blink server rack LEDs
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
    while (this.dragPreviewGroup.children.length) {
      const c = this.dragPreviewGroup.children.pop();
      if (c.geometry) c.geometry.dispose();
    }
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

    // 1. Check staff first
    const staffHits = this.raycaster.intersectObjects(this.staffGroup.children, true);
    if (staffHits.length) {
      let cur = staffHits[0].object;
      while (cur && !cur.userData.staffId) cur = cur.parent;
      if (cur?.userData.staffId) return { kind: 'staff', id: cur.userData.staffId };
    }

    // 2. Check furniture
    const furnHits = this.raycaster.intersectObjects(this.furnGroup.children, true);
    if (furnHits.length) {
      let cur = furnHits[0].object;
      while (cur && !cur.userData.furnId) cur = cur.parent;
      if (cur?.userData.furnId) return { kind: 'furniture', id: cur.userData.furnId };
    }
    return null;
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
      if (moved > 7) return; // Was orbiting/panning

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
    }
    this.syncStaff(state, dt, timeSec);
    if (this.vungTau) this.vungTau.update(dt, timeSec, state.speed);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

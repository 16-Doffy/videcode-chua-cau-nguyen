// Third's Office — Playable CEO Free-Roam, Supercar Driving, Helicopter Flight & 3D World Pickups!
import * as THREE from '../vendor/three.module.min.js';
import { createChibiCharacter } from './chibi.js';
import { computeTechBonuses } from './tycoon_systems.js';

function createCeoSupercarMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.2, metalness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.1, metalness: 0.35, transparent: true, opacity: 0.78 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 2.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 2.2 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 3.65), bodyMat);
  chassis.position.y = 0.46;
  chassis.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.34, 0.9), bodyMat);
  nose.position.set(0, 0.38, 1.95);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 1.7), glassMat);
  cabin.position.set(0, 0.88, -0.1);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.3), bodyMat);
  roof.position.set(0, 1.14, -0.15);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 3.5), trimMat);
  stripe.position.set(0, 0.74, 0.05);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 0.38), trimMat);
  spoiler.position.set(0, 0.98, -1.72);
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.08), headMat);
  headL.position.set(-0.56, 0.46, 2.4);
  const headR = headL.clone();
  headR.position.x = 0.56;
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.08), tailMat);
  tailBar.position.set(0, 0.52, -1.84);
  g.add(chassis, nose, cabin, roof, stripe, spoiler, headL, headR, tailBar);

  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.9, 1.15], [0.9, 1.15], [-0.9, -1.15], [0.9, -1.15]]) {
    const w = new THREE.Mesh(wGeo, darkMat);
    w.position.set(wx, 0.32, wz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8), trimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    g.add(w);
    wheels.push(w);
  }
  g.userData.wheels = wheels;
  return g;
}

function createCeoHelicopterMesh() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.26, metalness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.5, roughness: 0.25, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.75 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.35, 3.6), hullMat);
  body.position.y = 0.9;
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), glassMat);
  nose.scale.set(0.96, 0.72, 1.0);
  nose.position.set(0, 0.85, 1.65);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 3.4), hullMat);
  boom.position.set(0, 1.0, -3.1);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.75), goldMat);
  fin.position.set(0, 1.35, -4.65);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 3.3), goldMat);
  stripe.position.set(0, 0.65, 0);
  g.add(body, nose, boom, fin, stripe);

  for (const sx of [-0.92, 0.92]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.2), goldMat);
    skid.position.set(sx, 0.08, 0.1);
    g.add(skid);
  }

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.92, 0.1);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.38, 10), goldMat);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.06, 0.26), hullMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 6.8), hullMat);
  mainRotor.add(hub, b1, b2);
  g.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.2, 1.45, -4.65);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.14), goldMat);
  tailRotor.add(tb);
  g.add(tailRotor);

  g.userData.mainRotor = mainRotor;
  g.userData.tailRotor = tailRotor;
  return g;
}

const PICKUP_ZONES = [
  // Thuy Van beachfront & Bai Sau boulevard
  { x: -38, z: 32, kind: 'cash', label: 'Vali Tiền Bãi Sau', money: 14000, rep: 12, rp: 5, color: '#facc15' },
  { x: 18, z: 36, kind: 'vip', label: 'Khách VIP Du Lịch', money: 16500, rep: 32, rp: 8, color: '#ec4899' },
  { x: 56, z: 34, kind: 'rp', label: 'Ổ Cứng Thuật Toán AI', money: 8500, rep: 15, rp: 28, color: '#38bdf8' },
  // East / North / West boulevards & Mega Land Plot approaches
  { x: 32, z: -18, kind: 'cash', label: 'Hợp Đồng Nóng Hoàng Hoa Thám', money: 18000, rep: 18, rp: 6, color: '#facc15' },
  { x: -16, z: -32, kind: 'rp', label: 'Chip Mẫu R&D Lê Hồng Phong', money: 9500, rep: 14, rp: 32, color: '#38bdf8' },
  { x: -32, z: 14, kind: 'vip', label: 'Nhà Đầu Tư Đường Hạ Long', money: 21000, rep: 38, rp: 10, color: '#ec4899' },
  { x: 64, z: -12, kind: 'cash', label: 'Quỹ Phát Triển Đại Lộ Đông', money: 22500, rep: 22, rp: 12, color: '#facc15' },
  { x: -64, z: -24, kind: 'rp', label: 'Dữ Liệu Khu Công Nghệ Tây Bắc', money: 12000, rep: 20, rp: 36, color: '#38bdf8' },
  // Sky rings (higher altitude bonus when flying Helicopter!)
  { x: 0, z: 48, y: 14.5, sky: true, kind: 'sky', label: 'Vòng Vàng Trên Biển Bãi Sau', money: 26000, rep: 42, rp: 24, color: '#f59e0b' },
  { x: -46, z: 36, y: 14.5, sky: true, kind: 'sky', label: 'Vòng Vàng Hải Đăng Núi Nhỏ', money: 28000, rep: 48, rp: 28, color: '#f59e0b' },
];

export class CeoRoamController {
  constructor(scene, vfx, onCollect) {
    this.scene = scene;
    this.vfx = vfx;
    this.onCollect = onCollect;

    this.active = false;
    this.vehicle = 'walk'; // 'walk' | 'car' | 'heli'
    this.pos = new THREE.Vector3(0, 0.04, 24);
    this.facing = 0;
    this.speed = 0;

    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    // 1. Playable CEO Chibi + Gold Crown Ring
    this.ceoChibi = createChibiCharacter({
      id: 'playable_ceo',
      name: 'CEO Third',
      role: 'ceo',
    });
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.74, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.04;
    this.ceoChibi.group.add(aura);
    this.root.add(this.ceoChibi.group);

    // 2. CEO Supercar & Helicopter
    this.carMesh = createCeoSupercarMesh();
    this.carMesh.visible = false;
    this.root.add(this.carMesh);

    this.heliMesh = createCeoHelicopterMesh();
    this.heliMesh.visible = false;
    this.root.add(this.heliMesh);

    // 3. Interactive 3D World Pickups Group (always visible when roaming, or subtly visible in city view!)
    this.pickupGroup = new THREE.Group();
    scene.add(this.pickupGroup);
    this.pickups = [];
    this._spawnCooldown = 0;
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this.nearPickup = null;

    // 4. Crisis 3D Visual Beacon (flashing red hazard cylinder over overheating server)
    this.crisisBeacon = new THREE.Group();
    const cRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    cRing.rotation.x = -Math.PI / 2;
    const cBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.55, 7.5, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    cBeam.position.y = 3.75;
    this.crisisBeacon.add(cRing, cBeam);
    this.crisisBeacon.visible = false;
    scene.add(this.crisisBeacon);

    this.ensurePickups(5);
  }

  ensurePickups(targetCount = 5) {
    while (this.pickups.length < targetCount) {
      const usedIdx = new Set(this.pickups.map((p) => p.zoneIdx));
      const free = PICKUP_ZONES.map((z, i) => ({ z, i })).filter((o) => !usedIdx.has(o.i));
      if (!free.length) break;
      const pick = free[Math.floor(Math.random() * free.length)];
      const z = pick.z;
      const g = new THREE.Group();
      const baseY = z.sky ? z.y : 0.15;
      g.position.set(z.x, baseY, z.z);

      const glowMat = new THREE.MeshStandardMaterial({
        color: z.color, emissive: z.color, emissiveIntensity: 0.95, roughness: 0.25, metalness: 0.5,
      });
      let iconMesh;
      if (z.sky) {
        iconMesh = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.28, 10, 24), glowMat);
      } else if (z.kind === 'cash') {
        iconMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 0.52), glowMat);
        iconMesh.position.y = 1.25;
      } else {
        iconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), glowMat);
        iconMesh.position.y = 1.45;
      }
      g.add(iconMesh);

      if (!z.sky) {
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.72, 9.5, 10, 1, true),
          new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
        );
        beam.position.y = 4.75;
        g.add(beam);
      }
      this.pickupGroup.add(g);
      this.pickups.push({ zoneIdx: pick.i, spec: z, mesh: g, iconMesh, baseY });
    }
  }

  setActive(on, state, world) {
    this.active = !!on;
    this.root.visible = this.active;
    if (this.active) {
      // Spawn right outside HQ South front door on Thuy Van promenade!
      this.vehicle = 'walk';
      this.pos.set(0, 0.04, 24.5);
      this.facing = 0;
      this.syncVehicleVis();
      if (world) {
        world.cutawayMode = false;
        world.syncCutawayButton?.();
        if (world.lastState) world.rebuildFloorsAndWalls(world.lastState);
        world.controls.target.set(this.pos.x, this.pos.y + 1.0, this.pos.z);
        world.applyIsoAngle(0, 0.62);
      }
    }
    return this.active;
  }

  setVehicle(mode, state) {
    if (!this.active) return { ok: false, reason: 'Hãy bật chế độ Nhập vai CEO (V) trước!' };
    if (mode === 'heli') {
      const tb = computeTechBonuses(state);
      const canHeli = (state.hqFloors || 1) >= 5 || tb.unlockHeli || state.admin;
      if (!canHeli) {
        return { ok: false, reason: 'Cần Trụ sở 5 Tầng (có Helipad) hoặc mở công nghệ Trực Thăng CEO trong Cây R&D!' };
      }
    }
    this.vehicle = mode;
    this.pos.y = mode === 'heli' ? 14.5 : 0.04;
    this.syncVehicleVis();
    return { ok: true, vehicle: mode };
  }

  syncVehicleVis() {
    this.ceoChibi.group.visible = this.vehicle === 'walk';
    this.carMesh.visible = this.vehicle === 'car';
    this.heliMesh.visible = this.vehicle === 'heli';
  }

  update(state, world, dt, timeSec) {
    // Animate world pickups & crisis beacon even when not actively roaming!
    for (const p of this.pickups) {
      p.iconMesh.rotation.y = timeSec * 1.9;
      if (!p.spec.sky) {
        p.iconMesh.position.y = 1.35 + Math.sin(timeSec * 3.1 + p.zoneIdx) * 0.28;
      }
    }

    const cr = state?.tycoon?.activeCrisis;
    if (cr && cr.type === 'server_fire' && Number.isFinite(cr.x) && Number.isFinite(cr.z)) {
      const T = 2.0;
      const HALF = 32;
      const wx = (cr.x + 0.5) * T - HALF;
      const wz = (cr.z + 0.5) * T - HALF;
      const wy = ((cr.floor || 1) - 1) * 2.55 + 0.2;
      this.crisisBeacon.position.set(wx, wy, wz);
      this.crisisBeacon.scale.setScalar(1 + Math.sin(timeSec * 8) * 0.14);
      this.crisisBeacon.visible = true;
    } else {
      this.crisisBeacon.visible = false;
    }

    this._spawnCooldown -= dt;
    if (this._spawnCooldown <= 0 && this.pickups.length < 5) {
      this.ensurePickups(5);
      this._spawnCooldown = 6;
    }

    if (!this.active || !world) return;

    // Camera-relative WASD / Arrow steering
    const keys = world._keysDown;
    let mx = 0; let mz = 0;
    if (keys.has('w') || keys.has('arrowup')) mz += 1;
    if (keys.has('s') || keys.has('arrowdown')) mz -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;

    const tb = computeTechBonuses(state);
    const maxSpd = this.vehicle === 'heli'
      ? 28 * (tb.unlockHeli ? 1.25 : 1)
      : this.vehicle === 'car'
        ? 21 * (tb.carSpeedMult || 1)
        : 9.2;

    let moving = false;
    if (mx !== 0 || mz !== 0) {
      moving = true;
      world.camera.getWorldDirection(this._fwd);
      this._fwd.y = 0;
      if (this._fwd.lengthSq() < 1e-5) this._fwd.set(0, 0, -1);
      this._fwd.normalize();
      this._right.crossVectors(this._fwd, THREE.Object3D.DEFAULT_UP).normalize();

      const vx = this._right.x * mx + this._fwd.x * mz;
      const vz = this._right.z * mx + this._fwd.z * mz;
      const len = Math.hypot(vx, vz) || 1;
      const dx = (vx / len) * maxSpd * dt;
      const dz = (vz / len) * maxSpd * dt;

      this.pos.x = Math.max(-108, Math.min(108, this.pos.x + dx));
      this.pos.z = Math.max(-92, Math.min(this.vehicle === 'heli' ? 86 : 49, this.pos.z + dz));
      const targetAngle = Math.atan2(dx, dz);
      let diff = targetAngle - this.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facing += diff * Math.min(1, dt * 12);
    }

    // Smooth elevation & visual sync
    const targetY = this.vehicle === 'heli'
      ? 14.5 + Math.sin(timeSec * 2.5) * 0.35
      : (this.pos.z > 42 ? -0.58 : 0.04);
    this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 8);

    if (this.vehicle === 'walk') {
      this.ceoChibi.group.position.copy(this.pos);
      this.ceoChibi.group.rotation.y = this.facing;
      this.ceoChibi.setAction(moving ? 'walking' : 'idle', 'happy');
      this.ceoChibi.update(dt, 1.35);
    } else if (this.vehicle === 'car') {
      this.carMesh.position.copy(this.pos);
      this.carMesh.rotation.y = this.facing;
      if (moving && this.carMesh.userData.wheels) {
        for (const w of this.carMesh.userData.wheels) w.rotation.x += dt * 14;
      }
    } else if (this.vehicle === 'heli') {
      this.heliMesh.position.copy(this.pos);
      this.heliMesh.rotation.y = this.facing;
      this.heliMesh.rotation.x = moving ? 0.14 : 0;
      if (this.heliMesh.userData.mainRotor) this.heliMesh.userData.mainRotor.rotation.y += dt * 22;
      if (this.heliMesh.userData.tailRotor) this.heliMesh.userData.tailRotor.rotation.x += dt * 26;
    }

    // Smooth camera follow (keeping user's current orbit offset!)
    const followY = this.vehicle === 'heli' ? this.pos.y - 1.5 : this.pos.y + 1.0;
    const ox = this.pos.x - world.controls.target.x;
    const oy = followY - world.controls.target.y;
    const oz = this.pos.z - world.controls.target.z;
    const lerp = Math.min(1, dt * 7.5);
    world.controls.target.x += ox * lerp;
    world.controls.target.y += oy * lerp;
    world.controls.target.z += oz * lerp;
    world.camera.position.x += ox * lerp;
    world.camera.position.y += oy * lerp;
    world.camera.position.z += oz * lerp;

    // Auto-collect glowing pickups on touch!
    const collectRad = this.vehicle === 'heli' ? 5.2 : this.vehicle === 'car' ? 4.0 : 2.8;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (p.spec.sky && this.vehicle !== 'heli') continue;
      if (!p.spec.sky && this.vehicle === 'heli') continue;
      const d = Math.hypot(this.pos.x - p.spec.x, this.pos.z - p.spec.z);
      if (d <= collectRad) {
        this.pickupGroup.remove(p.mesh);
        this.pickups.splice(i, 1);
        this._spawnCooldown = 4;
        if (this.vfx) this.vfx.burstConfetti(p.spec.x, p.baseY + 1.2, p.spec.z, 32);
        if (this.onCollect) this.onCollect(p.spec);
      }
    }
  }
}

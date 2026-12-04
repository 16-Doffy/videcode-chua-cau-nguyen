// Shared Pooled 3D Particle VFX & Dynamic Tropical Weather Engine (three.quarks-inspired).
import * as THREE from '../vendor/three.module.min.js';

const CONFETTI_COLORS = ['#f97316', '#38bdf8', '#22c55e', '#facc15', '#ec4899', '#a855f7'];

export class VfxManager {
  constructor(scene, maxParticles = 240) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'SharedVfxGroup';
    scene.add(this.group);

    this.max = maxParticles;
    this.particles = [];

    const boxGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const puffGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const flatGeo = new THREE.BoxGeometry(0.22, 0.04, 0.12);
    this.geos = { box: boxGeo, puff: puffGeo, flat: flatGeo };

    this.pool = [];
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat,
        active: false,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        gravity: 0,
        age: 0,
        life: 1,
        scale0: 1,
        scale1: 0.1,
      });
    }
  }

  _spawn(opts) {
    const slot = this.pool.find((p) => !p.active);
    if (!slot) return null;
    slot.active = true;
    slot.mesh.geometry = this.geos[opts.shape || 'box'];
    slot.mat.color.set(opts.color || '#ffffff');
    slot.mat.opacity = opts.opacity ?? 0.92;
    slot.mesh.position.set(opts.x, opts.y, opts.z);
    slot.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    slot.scale0 = opts.scale0 ?? 1;
    slot.scale1 = opts.scale1 ?? 0.15;
    slot.mesh.scale.setScalar(slot.scale0);
    slot.mesh.visible = true;
    slot.vx = opts.vx ?? 0;
    slot.vy = opts.vy ?? 1;
    slot.vz = opts.vz ?? 0;
    slot.rx = opts.rx ?? 0;
    slot.ry = opts.ry ?? 0;
    slot.rz = opts.rz ?? 0;
    slot.gravity = opts.gravity ?? -6.5;
    slot.age = 0;
    slot.life = opts.life ?? 0.9;
    return slot;
  }

  burstDust(x, y, z, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 2.2;
      this._spawn({
        shape: 'puff',
        color: i % 2 === 0 ? '#e7dfd2' : '#d6cbb8',
        x: x + (Math.random() - 0.5) * 0.9,
        y: y + 0.15,
        z: z + (Math.random() - 0.5) * 0.9,
        vx: Math.cos(a) * spd,
        vy: 1.2 + Math.random() * 1.8,
        vz: Math.sin(a) * spd,
        gravity: -2.2,
        scale0: 0.7 + Math.random() * 0.6,
        scale1: 1.8,
        opacity: 0.72,
        life: 0.65 + Math.random() * 0.45,
      });
    }
  }

  burstConfetti(x, y, z, count = 38) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      this._spawn({
        shape: 'flat',
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        x: x + (Math.random() - 0.5) * 1.2,
        y: y + 0.8 + Math.random() * 1.2,
        z: z + (Math.random() - 0.5) * 1.2,
        vx: Math.cos(a) * spd,
        vy: 4.5 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 12,
        gravity: -7.5,
        scale0: 1.15,
        scale1: 0.7,
        opacity: 0.98,
        life: 1.45 + Math.random() * 0.85,
      });
    }
  }

  burstSparkle(x, y, z, color = '#facc15', count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.5;
      this._spawn({
        shape: 'box',
        color,
        x: x + (Math.random() - 0.5) * 0.8,
        y: y + 0.5 + Math.random() * 0.8,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(a) * spd,
        vy: 1.8 + Math.random() * 2.0,
        vz: Math.sin(a) * spd,
        ry: 6,
        gravity: -1.4,
        scale0: 0.85,
        scale1: 0.1,
        opacity: 0.95,
        life: 0.75 + Math.random() * 0.45,
      });
    }
  }

  burstSplash(x, y, z, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 1.7;
      this._spawn({
        shape: 'puff',
        color: i % 2 === 0 ? '#bae6fd' : '#38bdf8',
        x: x + (Math.random() - 0.5) * 0.6,
        y: y + 0.15,
        z: z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 1.9,
        vz: Math.sin(a) * spd,
        gravity: -9.5,
        scale0: 0.5,
        scale1: 0.15,
        opacity: 0.85,
        life: 0.5 + Math.random() * 0.3,
      });
    }
  }

  burstFirework(x, y, z, count = 42) {
    const palette = ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#22c55e', '#fb923c'];
    const c1 = palette[Math.floor(Math.random() * palette.length)];
    const c2 = palette[Math.floor(Math.random() * palette.length)];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 5.5 + Math.random() * 6.5;
      this._spawn({
        shape: i % 3 === 0 ? 'puff' : 'box',
        color: i % 2 === 0 ? c1 : c2,
        x,
        y,
        z,
        vx: Math.sin(phi) * Math.cos(theta) * spd,
        vy: Math.cos(phi) * spd + 1.8,
        vz: Math.sin(phi) * Math.sin(theta) * spd,
        gravity: -4.8,
        scale0: 2.2 + Math.random() * 1.2,
        scale1: 0.2,
        opacity: 1,
        life: 1.35 + Math.random() * 0.75,
      });
    }
  }

  update(dt) {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;
      const sc = p.scale0 + (p.scale1 - p.scale0) * t;
      p.mesh.scale.setScalar(Math.max(0.01, sc));
      p.mat.opacity = (1 - t) * (1 - t * 0.35);
    }
  }
}

export class WeatherSystem {
  constructor(scene, { area = 115, height = 42, dropCount = 620 } = {}) {
    this.scene = scene;
    this.area = area;
    this.height = height;
    this.dropCount = dropCount;
    this.mode = 'sunny'; // 'sunny' | 'cloudy' | 'rain'
    this.rainAmount = 0;

    this.group = new THREE.Group();
    this.group.name = 'SharedWeatherGroup';
    scene.add(this.group);

    // 1. Single-draw-call slanted 3D raindrop streaks
    this.drops = [];
    const positions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const x = (Math.random() - 0.5) * area;
      const y = Math.random() * height;
      const z = (Math.random() - 0.5) * area;
      const spd = 28 + Math.random() * 12;
      this.drops.push({ x, y, z, spd });
      const o = i * 6;
      positions[o] = x; positions[o + 1] = y; positions[o + 2] = z;
      positions[o + 3] = x - 0.28; positions[o + 4] = y - 1.35; positions[o + 5] = z + 0.12;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#dbeafe',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);

    // 2. Pooled ground/water splash rings during tropical rain
    this.ripples = [];
    const ringGeo = new THREE.RingGeometry(0.18, 0.28, 16);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.ripples.push({ mesh, mat, age: Math.random() * 0.7, life: 0.55 + Math.random() * 0.3 });
    }
  }

  setWeather(mode) {
    if (mode === 'sunny' || mode === 'cloudy' || mode === 'rain') {
      this.mode = mode;
    }
  }

  update(dt, centerX = 0, centerZ = 0) {
    const targetRain = this.mode === 'rain' ? 1 : 0;
    this.rainAmount += (targetRain - this.rainAmount) * Math.min(1, dt * 2.2);

    const active = this.rainAmount > 0.02;
    this.rainLines.visible = active;
    if (active) {
      this.rainMat.opacity = this.rainAmount * 0.44;
      const pos = this.rainLines.geometry.attributes.position.array;
      const half = this.area * 0.5;
      for (let i = 0; i < this.dropCount; i++) {
        const d = this.drops[i];
        d.y -= d.spd * dt;
        d.x -= 4.2 * dt;
        d.z += 1.6 * dt;
        if (d.y < 0.2) {
          d.y = this.height * (0.82 + Math.random() * 0.22);
          d.x = centerX + (Math.random() - 0.5) * this.area;
          d.z = centerZ + (Math.random() - 0.5) * this.area;
        }
        // Keep drops wrapped smoothly around camera target
        if (d.x < centerX - half) d.x += this.area;
        else if (d.x > centerX + half) d.x -= this.area;
        if (d.z < centerZ - half) d.z += this.area;
        else if (d.z > centerZ + half) d.z -= this.area;

        const o = i * 6;
        pos[o] = d.x; pos[o + 1] = d.y; pos[o + 2] = d.z;
        pos[o + 3] = d.x - 0.26; pos[o + 4] = d.y - 1.35; pos[o + 5] = d.z + 0.11;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;

      for (const r of this.ripples) {
        r.age += dt;
        if (r.age >= r.life) {
          r.age = 0;
          r.mesh.position.set(
            centerX + (Math.random() - 0.5) * Math.min(58, this.area * 0.65),
            0.09,
            centerZ + (Math.random() - 0.5) * Math.min(58, this.area * 0.65),
          );
        }
        const t = r.age / r.life;
        r.mesh.visible = true;
        r.mesh.scale.setScalar(0.5 + t * 2.4);
        r.mat.opacity = (1 - t) * 0.36 * this.rainAmount;
      }
    } else {
      for (const r of this.ripples) r.mesh.visible = false;
    }

    const sunScale = this.mode === 'rain' ? 0.62 : this.mode === 'cloudy' ? 0.84 : 1.0;
    return { rainAmount: this.rainAmount, sunScale, mode: this.mode };
  }
}

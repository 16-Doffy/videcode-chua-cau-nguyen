// Third's Office — Stylized 3D Chibi Character Builder & Procedural Action Animator.
// Features expressive blinking faces, role outfits, hair styles, in-hand props & smooth articulated animations.
import * as THREE from '../vendor/three.module.min.js';

const faceCache = new Map();

function makeFaceTexture(mood, eyeColor = '#27201c', glasses = false) {
  const key = `${mood}|${eyeColor}|${glasses ? 1 : 0}`;
  if (faceCache.has(key)) return faceCache.get(key);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Soft rosy cheeks
  const blush = (x, y) => {
    const g = ctx.createRadialGradient(x, y, 4, x, y, 26);
    g.addColorStop(0, 'rgba(244, 114, 134, 0.46)');
    g.addColorStop(1, 'rgba(244, 114, 134, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
  };
  blush(68, 154);
  blush(188, 154);

  const drawNormalEye = (cx, cy, squint = 0) => {
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 17, 21 - squint, 0, 0, Math.PI * 2);
    ctx.fill();
    // Main catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 6, 6.2, 0, Math.PI * 2);
    ctx.fill();
    // Secondary sparkle
    ctx.beginPath();
    ctx.arc(cx + 6, cy + 7, 2.8, 0, Math.PI * 2);
    ctx.fill();
    // Cute eyelash top curve
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 20, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  };

  if (mood === 'blink') {
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    for (const cx of [86, 170]) {
      ctx.beginPath();
      ctx.arc(cx, 128, 16, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
  } else if (mood === 'excited') {
    // Happy curved ^_^ eyes
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const cx of [86, 170]) {
      ctx.beginPath();
      ctx.arc(cx, 136, 16, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else if (mood === 'tired') {
    drawNormalEye(86, 128, 9);
    drawNormalEye(170, 128, 9);
    // Tiny sweat drop on temple
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.moveTo(212, 92);
    ctx.quadraticCurveTo(222, 110, 212, 118);
    ctx.quadraticCurveTo(202, 110, 212, 92);
    ctx.fill();
  } else if (mood === 'focused') {
    drawNormalEye(86, 126, 3);
    drawNormalEye(170, 126, 3);
    // Focused brows
    ctx.strokeStyle = '#3f2e24';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(68, 95); ctx.lineTo(100, 100); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(188, 95); ctx.lineTo(156, 100); ctx.stroke();
  } else {
    drawNormalEye(86, 126, 0);
    drawNormalEye(170, 126, 0);
    // Gentle eyebrows
    ctx.strokeStyle = '#3f2e24';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(86, 106, 16, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(170, 106, 16, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  }

  // Mouth expression
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  if (mood === 'excited') {
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(128, 164, 14, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'tired') {
    ctx.beginPath();
    ctx.arc(128, 174, 8, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (mood === 'focused') {
    ctx.beginPath();
    ctx.moveTo(118, 168);
    ctx.quadraticCurveTo(128, 172, 138, 168);
    ctx.stroke();
  } else {
    // Warm smile
    ctx.beginPath();
    ctx.arc(128, 160, 12, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }

  // Stylish glasses drawn crisply on face overlay for devs/specs characters
  if (glasses) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4.2;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
    for (const cx of [86, 170]) {
      ctx.beginPath();
      ctx.roundRect(cx - 26, 104, 52, 42, 14);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(112, 122);
    ctx.lineTo(144, 122);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(key, tex);
  return tex;
}

const SKIN_TONES = ['#ffe0c7', '#fbd4b4', '#f6c8a6', '#ffdfc2'];
const HAIR_COLORS = ['#221c1a', '#3d281e', '#5c3a21', '#2e2b38', '#7c4a26', '#1e293b'];

const ROLE_STYLES = {
  ceo: {
    outfits: ['#1e293b', '#3b2b23', '#1e3a5f'],
    pants: '#1e293b',
    accent: '#dc2626', // necktie
    hairs: ['ceo_slick', 'bob_cute'],
    glassesChance: 0.35,
  },
  dev: {
    outfits: ['#2563eb', '#0f766e', '#4f46e5', '#334155'],
    pants: '#334155',
    accent: '#93c5fd', // hoodie drawcord / headphones
    hairs: ['dev_messy', 'ponytail', 'side_part'],
    glassesChance: 0.75,
  },
  designer: {
    outfits: ['#0d9488', '#ec4899', '#8b5cf6', '#f59e0b'],
    pants: '#475569',
    accent: '#fef3c7', // scarf / beret
    hairs: ['bun_artist', 'bob_cute', 'ponytail'],
    glassesChance: 0.25,
  },
  sales: {
    outfits: ['#ea580c', '#0284c7', '#be123c', '#d97706'],
    pants: '#1e293b',
    accent: '#fde68a', // lanyard badge
    hairs: ['side_part', 'ponytail', 'ceo_slick'],
    glassesChance: 0.2,
  },
  reception: {
    outfits: ['#d97706', '#0f766e', '#db2777'],
    pants: '#334155',
    accent: '#fef9c3', // silk neckerchief
    hairs: ['bob_cute', 'ponytail', 'bun_artist'],
    glassesChance: 0.15,
  },
  visitor: {
    outfits: ['#0ea5e9', '#f97316', '#10b981', '#eab308', '#ec4899', '#6366f1'],
    pants: '#475569',
    accent: '#fef08a', // beach sunhat
    hairs: ['side_part', 'bob_cute', 'ponytail', 'dev_messy'],
    glassesChance: 0.2,
  },
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function addHair(headGroup, style, hairMat, accentMat, isVisitor = false) {
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.275, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  cap.position.y = 0.015;
  cap.rotation.x = -0.18;
  cap.castShadow = true;
  headGroup.add(cap);

  // Back hair cover so head looks full from all angles
  const back = new THREE.Mesh(
    new THREE.SphereGeometry(0.268, 18, 14, Math.PI * 0.65, Math.PI * 1.7, Math.PI * 0.2, Math.PI * 0.65),
    hairMat,
  );
  back.position.set(0, -0.01, -0.02);
  back.castShadow = true;
  headGroup.add(back);

  if (style === 'ceo_slick') {
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), hairMat);
    quiff.scale.set(1.5, 0.72, 1.0);
    quiff.position.set(0.03, 0.21, 0.13);
    headGroup.add(quiff);
  } else if (style === 'dev_messy') {
    // Fluffy anime bangs
    const bangs = [[-0.12, 0.16, 0.21, 0.25], [0, 0.18, 0.23, 0], [0.12, 0.16, 0.21, -0.25]];
    for (const [x, y, z, rz] of bangs) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 10), hairMat);
      tuft.position.set(x, y, z);
      tuft.rotation.set(0.55, 0, rz);
      headGroup.add(tuft);
    }
  } else if (style === 'bob_cute') {
    // Cute cheek-framing side locks + bangs
    for (const sx of [-0.22, 0.22]) {
      const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 6, 10), hairMat);
      side.position.set(sx, -0.05, 0.04);
      side.castShadow = true;
      headGroup.add(side);
    }
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.1), hairMat);
    fringe.position.set(0, 0.15, 0.21);
    headGroup.add(fringe);
  } else if (style === 'ponytail') {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.02, 8, 14), accentMat);
    tie.position.set(0, 0.06, -0.26);
    headGroup.add(tie);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 6, 10), hairMat);
    tail.position.set(0, -0.02, -0.34);
    tail.rotation.x = 0.45;
    tail.castShadow = true;
    headGroup.add(tail);
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), hairMat);
    fringe.scale.set(1.8, 0.55, 0.8);
    fringe.position.set(0, 0.17, 0.18);
    headGroup.add(fringe);
  } else if (style === 'bun_artist') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), hairMat);
    bun.position.set(0, 0.28, -0.08);
    bun.castShadow = true;
    headGroup.add(bun);
    // Stylish beret tilted on side
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.07, 16), accentMat);
    beret.position.set(-0.07, 0.25, 0.02);
    beret.rotation.z = 0.22;
    beret.castShadow = true;
    headGroup.add(beret);
  } else {
    // side_part
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), hairMat);
    sweep.scale.set(1.5, 0.6, 0.9);
    sweep.position.set(-0.06, 0.18, 0.16);
    sweep.rotation.z = 0.22;
    headGroup.add(sweep);
  }

  // Vung Tau coastal tourists often wear a cute straw sunhat!
  if (isVisitor) {
    const strawMat = new THREE.MeshStandardMaterial({ color: '#e9c88b', roughness: 0.82 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.39, 0.03, 20), strawMat);
    brim.position.set(0, 0.22, 0);
    brim.castShadow = true;
    headGroup.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.14, 16), strawMat);
    crown.position.set(0, 0.29, 0);
    headGroup.add(crown);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.04, 16), accentMat);
    ribbon.position.set(0, 0.245, 0);
    headGroup.add(ribbon);
  }
}

function buildHandProps() {
  const props = {};

  // 1. Steaming coffee cup
  const cup = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.042, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: '#fffcf7', roughness: 0.4 }),
  );
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.048, 0.05, 12),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 }),
  );
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }),
  );
  lid.position.y = 0.065;
  cup.add(body, sleeve, lid);
  cup.position.set(0, -0.18, 0.07);
  cup.visible = false;
  props.coffee = cup;

  // 2. Tech tablet (for server maintenance / presenting)
  const tab = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.13, 0.02),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }),
  );
  const scr = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.10, 0.024),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.75 }),
  );
  tab.add(frame, scr);
  tab.position.set(0, -0.18, 0.09);
  tab.rotation.x = -0.45;
  tab.visible = false;
  props.tablet = tab;

  // 3. Presentation pointer pen
  const pen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 }),
  );
  pen.position.set(0, -0.22, 0.10);
  pen.rotation.x = Math.PI * 0.35;
  pen.visible = false;
  props.pointer = pen;

  return props;
}

/**
 * Create a charming articulated 3D Chibi character with role outfit,
 * animated face moods, blinking eyes, in-hand props & smooth state actions.
 */
export function createChibiCharacter({ id = 'c1', name = 'Chibi', role = 'dev', roleColor = '#3b82f6', isVisitor = false } = {}) {
  const seed = hashSeed(`${id}|${name}`);
  const style = ROLE_STYLES[isVisitor ? 'visitor' : role] || ROLE_STYLES.dev;

  const skinHex = SKIN_TONES[seed % SKIN_TONES.length];
  const hairHex = HAIR_COLORS[(seed >> 3) % HAIR_COLORS.length];
  const outfitHex = style.outfits[(seed >> 5) % style.outfits.length];
  const hairStyle = style.hairs[(seed >> 7) % style.hairs.length];
  const hasGlasses = ((seed % 100) / 100) < style.glassesChance;

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.72, metalness: 0.06 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: outfitHex, roughness: 0.66, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: style.pants, roughness: 0.76 });
  const accentMat = new THREE.MeshStandardMaterial({ color: style.accent, roughness: 0.55 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });

  const root = new THREE.Group();

  // Soft role badge ring on floor (hidden for street visitors)
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.31, 24),
    new THREE.MeshBasicMaterial({ color: roleColor, transparent: true, opacity: isVisitor ? 0 : 0.45, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  root.add(ring);

  // Articulated body root (allows sitting drop + celebration bounce)
  const rig = new THREE.Group();
  root.add(rig);

  // --- Legs (Hip Pivots) ---
  const makeLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.32, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.14, 6, 10), pantsMat);
    leg.position.y = -0.12;
    leg.castShadow = true;
    hip.add(leg);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), shoeMat);
    shoe.scale.set(0.95, 0.62, 1.35);
    shoe.position.set(0, -0.25, 0.025);
    shoe.castShadow = true;
    hip.add(shoe);
    rig.add(hip);
    return hip;
  };
  const leftLeg = makeLeg(-0.088);
  const rightLeg = makeLeg(0.088);

  // --- Torso ---
  const torso = new THREE.Group();
  torso.position.set(0, 0.33, 0);
  rig.add(torso);

  const bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.175, 0.36, 14), outfitMat);
  bodyMesh.position.y = 0.18;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  torso.add(bodyMesh);

  // White shirt collar triangle
  const collar = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 6), shirtMat);
  collar.rotation.x = Math.PI;
  collar.position.set(0, 0.31, 0.11);
  torso.add(collar);

  // Role-specific chest detail
  if (role === 'ceo') {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.03), accentMat);
    tie.position.set(0, 0.21, 0.155);
    torso.add(tie);
  } else if (role === 'dev') {
    // Cool headphones hanging around neck
    const hp = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.025, 8, 16, Math.PI * 1.4), accentMat);
    hp.rotation.set(Math.PI / 2, 0, -Math.PI * 0.2);
    hp.position.set(0, 0.36, 0.01);
    torso.add(hp);
  } else if (role === 'sales' || role === 'reception') {
    // ID badge / bow tie
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.025), accentMat);
    badge.position.set(0.06, 0.24, 0.155);
    torso.add(badge);
  } else if (role === 'designer') {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.036, 8, 16), accentMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.35, 0);
    torso.add(scarf);
  }

  // --- Arms (Shoulder Pivots) ---
  const makeArm = (sx) => {
    const sh = new THREE.Group();
    sh.position.set(sx, 0.32, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.14, 6, 10), outfitMat);
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;
    sh.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), skinMat);
    hand.position.y = -0.20;
    hand.castShadow = true;
    sh.add(hand);
    torso.add(sh);
    return sh;
  };
  const leftArm = makeArm(-0.20);
  const rightArm = makeArm(0.20);

  // Attach interactive props to right hand
  const handProps = buildHandProps();
  rightArm.add(handProps.coffee, handProps.tablet, handProps.pointer);

  // --- Oversized Cute Chibi Head ---
  const head = new THREE.Group();
  head.position.set(0, 0.61, 0);
  torso.add(head);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.252, 22, 18), skinMat);
  headSphere.scale.set(1.04, 0.96, 0.98);
  headSphere.castShadow = true;
  headSphere.receiveShadow = true;
  head.add(headSphere);

  // Tiny cute ears
  for (const sx of [-0.255, 0.255]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), skinMat);
    ear.position.set(sx, -0.02, 0);
    head.add(ear);
  }

  // Expressive Face Shell mapped smoothly onto front of Chibi head (+Z)
  const faceMat = new THREE.MeshBasicMaterial({
    map: makeFaceTexture('normal', '#241c18', hasGlasses),
    transparent: true,
    depthWrite: false,
  });
  // Curved front patch matching sphere curvature
  const facePatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.256, 18, 14, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.22, Math.PI * 0.56),
    faceMat,
  );
  facePatch.scale.set(1.04, 0.96, 0.98);
  facePatch.rotation.y = Math.PI / 2; // Align center of phi arc to +Z
  head.add(facePatch);

  // Hair & optional coastal sunhat
  addHair(head, hairStyle, hairMat, accentMat, isVisitor && (seed % 3 === 0));

  // Animation runtime state
  let animState = 'idle';
  let mood = 'normal';
  let currentFaceKey = 'normal';
  let phase = (seed % 100) * 0.06;
  let blinkTimer = 1.5 + (seed % 30) * 0.1;
  let isBlinking = false;

  function setFace(targetMood) {
    if (targetMood === currentFaceKey) return;
    currentFaceKey = targetMood;
    faceMat.map = makeFaceTexture(targetMood, '#241c18', hasGlasses);
    faceMat.needsUpdate = true;
  }

  function setAction(nextState, nextMood = 'normal') {
    animState = nextState || 'idle';
    mood = nextMood;
    handProps.coffee.visible = animState === 'coffee';
    handProps.tablet.visible = animState === 'maintaining';
    handProps.pointer.visible = animState === 'presenting';
  }

  function update(dt, speedMult = 1) {
    const step = dt * Math.max(0.25, Math.min(2.5, speedMult));
    phase += step;

    // Natural eye blinking
    blinkTimer -= dt;
    if (!isBlinking && blinkTimer <= 0) {
      isBlinking = true;
      blinkTimer = 0.13;
      if (mood !== 'excited') setFace('blink');
    } else if (isBlinking && blinkTimer <= 0) {
      isBlinking = false;
      blinkTimer = 2.4 + Math.random() * 2.8;
      setFace(mood);
    } else if (!isBlinking) {
      setFace(mood);
    }

    // Reset base transforms smoothly
    rig.position.y = 0;
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0.12);
    rightArm.rotation.set(0, 0, -0.12);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);

    if (animState === 'walking') {
      const w = phase * 9.5;
      const swing = Math.sin(w) * 0.62;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;
      rig.position.y = Math.abs(Math.sin(w)) * 0.055;
      torso.rotation.z = Math.cos(w) * 0.05;
      head.rotation.z = -Math.cos(w) * 0.04;
    } else if (animState === 'working') {
      // Seated neatly at desk, hands actively typing on keyboard!
      rig.position.y = -0.16;
      leftLeg.rotation.x = -Math.PI * 0.46;
      rightLeg.rotation.x = -Math.PI * 0.46;
      torso.rotation.x = 0.10;
      const typeL = Math.sin(phase * 14) * 0.14;
      const typeR = Math.sin(phase * 14 + 2.2) * 0.14;
      leftArm.rotation.set(-1.15 + typeL, 0.18, 0.08);
      rightArm.rotation.set(-1.15 + typeR, -0.18, -0.08);
      head.rotation.x = 0.08 + Math.sin(phase * 2.4) * 0.04;
      head.rotation.y = Math.sin(phase * 1.1) * 0.14;
    } else if (animState === 'sit') {
      // Relaxing seated on sofa
      rig.position.y = -0.18;
      leftLeg.rotation.x = -Math.PI * 0.44;
      rightLeg.rotation.x = -Math.PI * 0.44;
      torso.rotation.x = -0.08;
      leftArm.rotation.set(-0.45, 0, 0.15);
      rightArm.rotation.set(-0.45, 0, -0.15);
      head.rotation.y = Math.sin(phase * 1.3) * 0.18;
    } else if (animState === 'coffee') {
      // Holding steaming coffee cup & taking happy sips
      const sip = Math.max(0, Math.sin(phase * 2.4));
      rightArm.rotation.set(-0.95 - sip * 0.65, -0.25, -0.1);
      leftArm.rotation.set(-0.15, 0, 0.16);
      head.rotation.x = -sip * 0.15;
      rig.position.y = Math.sin(phase * 2.2) * 0.015;
    } else if (animState === 'presenting') {
      // Pointing enthusiastically at whiteboard / 4K screen
      rightArm.rotation.set(-1.35 + Math.sin(phase * 4.5) * 0.32, -0.2, -0.28);
      leftArm.rotation.set(-0.35 + Math.cos(phase * 3.0) * 0.15, 0.1, 0.15);
      head.rotation.y = Math.sin(phase * 2.1) * 0.25;
      head.rotation.x = Math.sin(phase * 4.2) * 0.07;
      rig.position.y = Math.abs(Math.sin(phase * 3.2)) * 0.025;
    } else if (animState === 'maintaining') {
      // Inspecting Server Rack with glowing tablet
      rightArm.rotation.set(-0.95, -0.28, -0.05);
      leftArm.rotation.set(-0.85 + Math.sin(phase * 7.5) * 0.15, 0.32, 0.05);
      head.rotation.x = 0.12 + Math.sin(phase * 2.8) * 0.06;
    } else if (animState === 'chatting') {
      // Lively colleague / client conversation
      const talk = Math.sin(phase * 5.5);
      rightArm.rotation.set(-0.75 + talk * 0.25, -0.15, -0.22);
      leftArm.rotation.set(-0.55 - talk * 0.2, 0.15, 0.2);
      head.rotation.x = Math.sin(phase * 4.2) * 0.1;
      head.rotation.z = Math.cos(phase * 2.8) * 0.07;
      rig.position.y = Math.abs(Math.sin(phase * 4)) * 0.025;
    } else if (animState === 'celebrate') {
      // Cheerful Chibi jump with raised hands!
      const hop = Math.abs(Math.sin(phase * 7.5));
      rig.position.y = hop * 0.24;
      leftArm.rotation.set(-2.65, 0, 0.35 + Math.sin(phase * 12) * 0.15);
      rightArm.rotation.set(-2.65, 0, -0.35 - Math.sin(phase * 12) * 0.15);
      head.rotation.z = Math.sin(phase * 7.5) * 0.12;
    } else {
      // Gentle breathing idle
      const breath = Math.sin(phase * 2.6);
      rig.position.y = breath * 0.012;
      leftArm.rotation.z = 0.12 + breath * 0.03;
      rightArm.rotation.z = -0.12 - breath * 0.03;
      head.rotation.y = Math.sin(phase * 0.85) * 0.15;
    }
  }

  return {
    group: root,
    ring,
    setAction,
    update,
  };
}

// Third's Office — Pure headless simulation engine (Zero Three.js dependency).
import {
  GRID, ROOMS, FURNITURE, ROLES, STAFF_NAMES, CONTRACTS, COMPANY_TIERS, GOALS,
  countFloorTiles, countRoomTypes, avgMorale,
} from './data.js';

export const SAVE_KEY = 'thirds_office_v1';
const DAY_SECONDS = 34; // 1 in-game day = 34 real seconds at 1x speed

export function tileIndex(x, z) {
  return z * GRID.SIZE + x;
}

export function inBounds(x, z) {
  return x >= 0 && z >= 0 && x < GRID.SIZE && z < GRID.SIZE;
}

export function getRoomAt(state, x, z) {
  if (!inBounds(x, z)) return null;
  return state.grid[tileIndex(x, z)] || null;
}

export function furnitureFootprint(type, x, z, rot = 0) {
  const def = FURNITURE[type];
  if (!def) return [];
  const r = ((rot % 4) + 4) % 4;
  const w = r % 2 === 0 ? def.w : def.d;
  const d = r % 2 === 0 ? def.d : def.w;
  const cells = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      cells.push({ x: x + dx, z: z + dz });
    }
  }
  return cells;
}

export function createEmptyState({ admin = false, companyName = 'Third’s Studio' } = {}) {
  return {
    version: 1,
    companyName,
    money: 8500,
    reputation: 35,
    mrr: 120,
    day: 1,
    dayTime: 0.15,
    speed: 1,
    admin,
    lighting: 'day', // 'day' | 'sunset' | 'night'
    nextId: 1,
    grid: new Array(GRID.SIZE * GRID.SIZE).fill(null),
    furniture: [],
    staff: [],
    activeProjects: [],
    availableContracts: [],
    completedGoals: [],
    history: [{ day: 1, revenue: 120, expenses: 0, net: 120, cash: 8500 }],
    stats: {
      completedContracts: 0,
      failedContracts: 0,
      totalEarned: 0,
      totalSpent: 0,
    },
    // Ephemeral queues drained by the view/UI layer
    toasts: [],
    popups: [],
    dirtyWorld: true,
  };
}

function allocId(state, prefix) {
  const id = `${prefix}_${state.nextId++}`;
  return id;
}

export function pushToast(state, text, kind = 'info') {
  state.toasts.push({ text, kind, ts: Date.now() });
  if (state.toasts.length > 20) state.toasts.shift();
}

export function pushPopup(state, x, z, text, color = '#16a34a') {
  state.popups.push({ x, z, text, color });
  if (state.popups.length > 30) state.popups.shift();
}

export function getCompanyTier(state) {
  let current = COMPANY_TIERS[0];
  for (const t of COMPANY_TIERS) {
    if (state.reputation >= t.minRep) current = t;
  }
  return current;
}

export function computeMetrics(state) {
  let comfort = 0;
  let prestige = 0;
  let serverCount = 0;
  let dailyUpkeep = 0;
  let passiveMrr = 0;
  let workstations = 0;
  let amenities = 0;

  const roomBoosts = {};
  for (const f of state.furniture) {
    const def = FURNITURE[f.type];
    if (!def) continue;
    comfort += def.comfort || 0;
    prestige += def.prestige || 0;
    dailyUpkeep += def.upkeep || 0;
    if (def.serverPower) serverCount++;
    if (def.passiveMrr) passiveMrr += def.passiveMrr;
    if (def.workstation) workstations++;
    if (def.amenity) amenities++;
    if (def.roomBoost) {
      const rm = getRoomAt(state, f.x, f.z);
      if (rm) roomBoosts[rm] = Math.min(0.45, (roomBoosts[rm] || 0) + def.roomBoost);
    }
  }

  let dailySalaries = 0;
  let hasCeo = false;
  let hasReception = false;
  let salesPassive = 0;
  for (const st of state.staff) {
    dailySalaries += st.salary;
    if (st.role === 'ceo') hasCeo = true;
    if (st.role === 'reception') hasReception = true;
    if (st.role === 'sales') salesPassive += 18 * st.level;
  }

  const floorTiles = countFloorTiles(state);
  const roomTypes = countRoomTypes(state);
  const morale = avgMorale(state);
  const serverBonus = Math.min(0.6, serverCount * 0.15);
  const ceoBonus = hasCeo ? 0.14 : 0;
  const contractBonus = (roomTypes >= 1 && state.grid.includes('ceo') ? 0.2 : 0) + (hasReception ? 0.1 : 0);
  const totalMrr = Math.round(state.mrr + passiveMrr + salesPassive);
  const totalDailyExpenses = dailySalaries + dailyUpkeep + Math.round(floorTiles * 0.6);

  // Star rating 1..5
  let stars = 1;
  if (state.reputation >= 60 && floorTiles >= 50 && state.staff.length >= 4) stars = 2;
  if (state.reputation >= 130 && roomTypes >= 4 && state.staff.length >= 6) stars = 3;
  if (state.reputation >= 260 && roomTypes >= 5 && totalMrr >= 380) stars = 4;
  if (state.reputation >= 420 && roomTypes >= 6 && state.staff.length >= 10 && morale >= 75) stars = 5;

  return {
    comfort,
    prestige,
    serverCount,
    serverBonus,
    ceoBonus,
    contractBonus,
    roomBoosts,
    dailySalaries,
    dailyUpkeep,
    totalDailyExpenses,
    totalMrr,
    netDaily: totalMrr - totalDailyExpenses,
    workstations,
    amenities,
    floorTiles,
    roomTypes,
    morale: Math.round(morale),
    stars,
    tier: getCompanyTier(state),
  };
}

export function previewRoomPaint(state, x0, z0, x1, z1, roomType) {
  if (!ROOMS[roomType]) return { ok: false, cost: 0, cells: [], reason: 'Loại phòng không hợp lệ' };
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(GRID.SIZE - 1, Math.max(x0, x1));
  const minZ = Math.max(0, Math.min(z0, z1));
  const maxZ = Math.min(GRID.SIZE - 1, Math.max(z0, z1));
  const cells = [];
  let cost = 0;
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const cur = state.grid[tileIndex(x, z)];
      if (cur === roomType) continue;
      cells.push({ x, z, isNew: !cur });
      cost += cur ? GRID.REPAINT_COST : GRID.EXPAND_COST;
    }
  }
  if (state.admin) cost = 0;
  return { ok: cells.length > 0 && state.money >= cost, cost, cells };
}

export function paintRoomRect(state, x0, z0, x1, z1, roomType, { free = false } = {}) {
  const plan = previewRoomPaint(state, x0, z0, x1, z1, roomType);
  if (!plan.cells.length) return { ok: false, reason: 'Ô đã thuộc loại phòng này' };
  const cost = free || state.admin ? 0 : plan.cost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  for (const c of plan.cells) {
    state.grid[tileIndex(c.x, c.z)] = roomType;
  }
  state.dirtyWorld = true;
  if (!free) {
    const rName = ROOMS[roomType].name;
    pushToast(state, `Đã xây ${plan.cells.length} ô ${rName}${cost ? ` (-$${cost.toLocaleString()})` : ''}`, 'good');
  }
  checkGoals(state);
  return { ok: true, count: plan.cells.length, cost };
}

export function clearRoomCell(state, x, z) {
  if (!inBounds(x, z)) return { ok: false, reason: 'Ngoài vùng lưới' };
  const cur = state.grid[tileIndex(x, z)];
  if (!cur) return { ok: false, reason: 'Ô này chưa có sàn' };
  if (countFloorTiles(state) <= 4) return { ok: false, reason: 'Cần giữ lại ít nhất 4 ô sàn văn phòng' };
  // Block if furniture sits here
  for (const f of state.furniture) {
    for (const c of furnitureFootprint(f.type, f.x, f.z, f.rot)) {
      if (c.x === x && c.z === z) {
        return { ok: false, reason: 'Hãy dỡ nội thất trên ô này trước' };
      }
    }
  }
  state.grid[tileIndex(x, z)] = null;
  const refund = state.admin ? 0 : Math.round(GRID.EXPAND_COST * GRID.REFUND_RATE);
  state.money += refund;
  state.dirtyWorld = true;
  pushToast(state, `Đã dỡ ô sàn${refund ? ` (+$${refund})` : ''}`, 'info');
  return { ok: true, refund };
}

export function canPlaceFurniture(state, type, x, z, rot = 0) {
  const def = FURNITURE[type];
  if (!def) return { ok: false, reason: 'Không tìm thấy món nội thất' };
  const cells = furnitureFootprint(type, x, z, rot);
  for (const c of cells) {
    if (!inBounds(c.x, c.z)) return { ok: false, reason: 'Vượt ngoài lưới' };
    if (!state.grid[tileIndex(c.x, c.z)]) return { ok: false, reason: 'Cần xây sàn phòng trước' };
  }
  const occupied = new Set();
  for (const f of state.furniture) {
    for (const c of furnitureFootprint(f.type, f.x, f.z, f.rot)) {
      occupied.add(tileIndex(c.x, c.z));
    }
  }
  for (const c of cells) {
    if (occupied.has(tileIndex(c.x, c.z))) {
      return { ok: false, reason: 'Ô đã có đồ nội thất khác' };
    }
  }
  return { ok: true, cells };
}

export function placeFurniture(state, type, x, z, rot = 0, { free = false } = {}) {
  const def = FURNITURE[type];
  const check = canPlaceFurniture(state, type, x, z, rot);
  if (!check.ok) return check;
  const cost = free || state.admin ? 0 : def.cost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  const item = {
    id: allocId(state, 'furn'),
    type,
    x,
    z,
    rot: ((rot % 4) + 4) % 4,
  };
  state.furniture.push(item);
  state.dirtyWorld = true;

  // Auto-assign idle deskless staff if this is a workstation
  if (def.workstation) {
    assignDesks(state);
  }
  if (!free) {
    pushToast(state, `Đã đặt ${def.name}${cost ? ` (-$${cost.toLocaleString()})` : ''}`, 'good');
    pushPopup(state, x, z, def.prestige ? `+${def.prestige} Uy tín` : def.name, '#0d9488');
  }
  checkGoals(state);
  return { ok: true, item, cost };
}

export function removeFurniture(state, id) {
  const idx = state.furniture.findIndex((f) => f.id === id);
  if (idx < 0) return { ok: false, reason: 'Không tìm thấy đồ để dỡ' };
  const [removed] = state.furniture.splice(idx, 1);
  const def = FURNITURE[removed.type];
  const refund = state.admin ? 0 : Math.round((def?.cost || 0) * GRID.REFUND_RATE);
  state.money += refund;

  for (const st of state.staff) {
    if (st.deskId === id) {
      st.deskId = null;
      if (st.state === 'working') st.state = 'idle';
    }
    if (st.amenityId === id) {
      st.amenityId = null;
      if (st.state === 'break') st.state = 'idle';
    }
  }
  assignDesks(state);
  state.dirtyWorld = true;
  pushToast(state, `Đã dỡ ${def?.name || 'nội thất'}${refund ? ` (+$${refund})` : ''}`, 'info');
  return { ok: true, refund };
}

export function findFurnitureAt(state, x, z) {
  for (const f of state.furniture) {
    for (const c of furnitureFootprint(f.type, f.x, f.z, f.rot)) {
      if (c.x === x && c.z === z) return f;
    }
  }
  return null;
}

export function getDeskSeatPos(item) {
  const def = FURNITURE[item.type];
  const r = ((item.rot % 4) + 4) % 4;
  const w = r % 2 === 0 ? def.w : def.d;
  const d = r % 2 === 0 ? def.d : def.w;
  const cx = item.x + (w - 1) * 0.5;
  const cz = item.z + (d - 1) * 0.5;
  const dist = def?.seatBack ? 0.14 : 0.34;
  const dirOffsets = [
    { dx: 0, dz: dist, facing: Math.PI },
    { dx: dist, dz: 0, facing: -Math.PI / 2 },
    { dx: 0, dz: -dist, facing: 0 },
    { dx: -dist, dz: 0, facing: Math.PI / 2 },
  ];
  const idx = def?.seatBack ? (r + 2) % 4 : r;
  const o = dirOffsets[idx];
  return { x: cx + o.dx, z: cz + o.dz, facing: o.facing };
}

export function assignDesks(state) {
  const taken = new Set();
  const validIds = new Set(state.furniture.filter((f) => FURNITURE[f.type]?.workstation).map((f) => f.id));

  for (const st of state.staff) {
    if (st.deskId && validIds.has(st.deskId) && !taken.has(st.deskId)) {
      taken.add(st.deskId);
    } else {
      st.deskId = null;
    }
  }

  for (const st of state.staff) {
    if (st.deskId) continue;
    const roleDef = ROLES[st.role];
    let best = null;
    let bestScore = -1;
    for (const f of state.furniture) {
      const fDef = FURNITURE[f.type];
      if (!fDef?.workstation || taken.has(f.id)) continue;
      let score = 10;
      const prefIdx = roleDef.preferredDesk.indexOf(f.type);
      if (prefIdx === 0) score += 30;
      else if (prefIdx > 0) score += 15 - prefIdx * 3;
      const rm = getRoomAt(state, f.x, f.z);
      if (rm === roleDef.preferredRoom) score += 20;
      if (score > bestScore) {
        bestScore = score;
        best = f;
      }
    }
    if (best) {
      st.deskId = best.id;
      taken.add(best.id);
    }
  }
}

function findSpawnTile(state, preferredRoom = 'reception') {
  const candidates = [];
  for (let z = 0; z < GRID.SIZE; z++) {
    for (let x = 0; x < GRID.SIZE; x++) {
      const rm = state.grid[tileIndex(x, z)];
      if (!rm) continue;
      const hasFurn = !!findFurnitureAt(state, x, z);
      candidates.push({ x, z, score: (rm === preferredRoom ? 10 : 0) + (hasFurn ? 0 : 5) });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { x: 8, z: 8 };
}

export function hireStaff(state, role, { free = false, name = null, level = 1, snapToDesk = false } = {}) {
  const roleDef = ROLES[role];
  if (!roleDef) return { ok: false, reason: 'Vai trò không hợp lệ' };
  const cost = free || state.admin ? 0 : roleDef.hireCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền tuyển dụng (cần $${cost.toLocaleString()})` };

  const usedNames = new Set(state.staff.map((s) => s.name));
  let chosenName = name || STAFF_NAMES.find((n) => !usedNames.has(n));
  if (!chosenName) chosenName = `${roleDef.short} #${state.staff.length + 1}`;

  const model = roleDef.models[state.staff.length % roleDef.models.length];
  const spawn = findSpawnTile(state, 'reception');

  state.money -= cost;
  state.stats.totalSpent += cost;

  const member = {
    id: allocId(state, 'emp'),
    name: chosenName,
    role,
    model,
    level,
    salary: Math.round(roleDef.salary * (1 + (level - 1) * 0.25)),
    x: spawn.x,
    z: spawn.z,
    targetX: spawn.x,
    targetZ: spawn.z,
    path: [],
    state: 'idle', // 'idle' | 'walking' | 'working' | 'break' | 'celebrate'
    stateTimer: 0.4,
    energy: 82 + Math.floor(Math.random() * 16),
    morale: 84 + Math.floor(Math.random() * 14),
    deskId: null,
    amenityId: null,
    facing: 0,
    xp: 0,
  };
  state.staff.push(member);
  assignDesks(state);

  if (snapToDesk && member.deskId) {
    const desk = state.furniture.find((f) => f.id === member.deskId);
    if (desk) {
      const seat = getDeskSeatPos(desk);
      member.x = seat.x;
      member.z = seat.z;
      member.targetX = seat.x;
      member.targetZ = seat.z;
      member.facing = seat.facing;
      member.state = 'working';
      member.stateTimer = 4;
    }
  }

  if (!free) {
    pushToast(state, `Chào đón ${member.name} (${roleDef.name}) gia nhập đội ngũ!`, 'good');
    pushPopup(state, member.x, member.z, `+${roleDef.short}`, roleDef.color);
  }
  checkGoals(state);
  return { ok: true, staff: member, cost };
}

export function trainStaff(state, staffId) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  if (st.level >= 5) return { ok: false, reason: 'Nhân viên đã đạt cấp tối đa (Lv.5)' };
  const cost = state.admin ? 0 : 450 * st.level;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền đào tạo (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  st.level += 1;
  st.salary = Math.round(ROLES[st.role].salary * (1 + (st.level - 1) * 0.25));
  st.morale = Math.min(100, st.morale + 14);
  st.state = 'celebrate';
  st.stateTimer = 2.0;
  pushToast(state, `${st.name} đã thăng cấp lên Lv.${st.level}!`, 'good');
  pushPopup(state, st.x, st.z, `Lv.${st.level}!`, '#8b5cf6');
  return { ok: true, level: st.level, cost };
}

export function boostStaff(state, staffId) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const cost = state.admin ? 0 : 250;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền thưởng (cần $${cost})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  st.morale = Math.min(100, st.morale + 35);
  st.energy = Math.min(100, st.energy + 25);
  st.state = 'celebrate';
  st.stateTimer = 1.8;
  pushToast(state, `Đã thưởng nóng cho ${st.name} (+Tinh thần & Năng lượng)`, 'good');
  pushPopup(state, st.x, st.z, '+Tinh thần', '#16a34a');
  return { ok: true, cost };
}

export function fireStaff(state, staffId) {
  const idx = state.staff.findIndex((s) => s.id === staffId);
  if (idx < 0) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const [removed] = state.staff.splice(idx, 1);
  assignDesks(state);
  pushToast(state, `${removed.name} đã rời công ty.`, 'info');
  return { ok: true };
}

// --- Contracts & Projects ---

export function refreshAvailableContracts(state) {
  const tier = getCompanyTier(state).tier;
  const activeTpl = new Set(state.activeProjects.map((p) => p.templateId));
  const pool = CONTRACTS.filter((c) => c.tier <= tier + 1 && !activeTpl.has(c.id));
  const chosen = [];
  // Ensure variety across accessible tiers
  const sorted = [...pool].sort((a, b) => Math.abs(a.tier - tier) - Math.abs(b.tier - tier));
  for (const tpl of sorted) {
    if (chosen.length >= 4) break;
    chosen.push({
      uid: allocId(state, 'offer'),
      templateId: tpl.id,
      tier: tpl.tier,
      name: tpl.name,
      client: tpl.client,
      need: { ...tpl.need },
      days: tpl.days,
      reward: tpl.reward,
      rep: tpl.rep,
      mrr: tpl.mrr,
      desc: tpl.desc,
    });
  }
  state.availableContracts = chosen;
}

export function acceptContract(state, offerUid) {
  const tierInfo = getCompanyTier(state);
  if (state.activeProjects.length >= tierInfo.maxProjects) {
    return {
      ok: false,
      reason: `${tierInfo.name} chỉ nhận tối đa ${tierInfo.maxProjects} dự án cùng lúc`,
    };
  }
  const idx = state.availableContracts.findIndex((c) => c.uid === offerUid);
  if (idx < 0) return { ok: false, reason: 'Hợp đồng không còn khả dụng' };
  const [offer] = state.availableContracts.splice(idx, 1);

  const project = {
    uid: allocId(state, 'proj'),
    templateId: offer.templateId,
    tier: offer.tier,
    name: offer.name,
    client: offer.client,
    need: { ...offer.need },
    progress: { code: 0, design: 0, marketing: 0 },
    daysLeft: offer.days,
    totalDays: offer.days,
    reward: offer.reward,
    rep: offer.rep,
    mrr: offer.mrr,
  };
  state.activeProjects.push(project);
  if (state.availableContracts.length < 3) refreshAvailableContracts(state);
  pushToast(state, `Đã ký hợp đồng "${project.name}" với ${project.client}!`, 'good');
  return { ok: true, project };
}

export function cancelContract(state, projectUid) {
  const idx = state.activeProjects.findIndex((p) => p.uid === projectUid);
  if (idx < 0) return { ok: false, reason: 'Không tìm thấy dự án' };
  const [proj] = state.activeProjects.splice(idx, 1);
  state.reputation = Math.max(0, state.reputation - 8);
  state.stats.failedContracts++;
  pushToast(state, `Đã hủy dự án "${proj.name}" (-8 uy tín).`, 'warn');
  refreshAvailableContracts(state);
  return { ok: true };
}

// --- A* Pathfinding on office floor grid ---

export function findPath(state, sx, sz, gx, gz) {
  const startX = Math.round(sx);
  const startZ = Math.round(sz);
  const goalX = Math.round(gx);
  const goalZ = Math.round(gz);
  if (!inBounds(goalX, goalZ) || !state.grid[tileIndex(goalX, goalZ)]) return [];
  if (startX === goalX && startZ === goalZ) return [{ x: gx, z: gz }];

  const blocked = new Set();
  for (const f of state.furniture) {
    for (const c of furnitureFootprint(f.type, f.x, f.z, f.rot)) {
      blocked.add(tileIndex(c.x, c.z));
    }
  }

  const startKey = tileIndex(startX, startZ);
  const goalKey = tileIndex(goalX, goalZ);
  const open = [startKey];
  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);
  const fScore = new Map([[startKey, Math.abs(goalX - startX) + Math.abs(goalZ - startZ)]]);
  const closed = new Set();

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let iterations = 0;

  while (open.length && iterations++ < 420) {
    let bestIdx = 0;
    let bestF = fScore.get(open[0]) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(open[i]) ?? Infinity;
      if (f < bestF) { bestF = f; bestIdx = i; }
    }
    const current = open.splice(bestIdx, 1)[0];
    if (current === goalKey) {
      const path = [];
      let cur = current;
      while (cur !== undefined && cur !== startKey) {
        const px = cur % GRID.SIZE;
        const pz = Math.floor(cur / GRID.SIZE);
        path.push({ x: px, z: pz });
        cur = cameFrom.get(cur);
      }
      path.reverse();
      if (path.length) path[path.length - 1] = { x: gx, z: gz };
      return path;
    }
    closed.add(current);
    const cx = current % GRID.SIZE;
    const cz = Math.floor(current / GRID.SIZE);

    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!inBounds(nx, nz)) continue;
      const nk = tileIndex(nx, nz);
      if (closed.has(nk)) continue;
      if (!state.grid[nk]) continue;
      // Soft penalty on occupied tiles so staff prefer clear aisles, yet never get permanently stuck
      const stepCost = nk === goalKey ? 1 : (blocked.has(nk) ? 4.5 : 1);
      const tentative = (gScore.get(current) ?? Infinity) + stepCost;
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, current);
        gScore.set(nk, tentative);
        fScore.set(nk, tentative + Math.abs(goalX - nx) + Math.abs(goalZ - nz));
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }
  // Fallback direct move if rooms are disconnected
  return [{ x: gx, z: gz }];
}

function findNearestAmenity(state, x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const f of state.furniture) {
    const def = FURNITURE[f.type];
    if (!def?.amenity) continue;
    const dist = Math.hypot(f.x - x, f.z - z);
    if (dist < bestDist) {
      bestDist = dist;
      best = f;
    }
  }
  return best;
}

function pickRandomFloorTile(state) {
  const tiles = [];
  for (let z = 0; z < GRID.SIZE; z++) {
    for (let x = 0; x < GRID.SIZE; x++) {
      if (state.grid[tileIndex(x, z)]) tiles.push({ x, z });
    }
  }
  if (!tiles.length) return { x: 8, z: 8 };
  return tiles[Math.floor(Math.random() * tiles.length)];
}

export function checkGoals(state) {
  for (const g of GOALS) {
    if (state.completedGoals.includes(g.id)) continue;
    if (g.check(state)) {
      state.completedGoals.push(g.id);
      state.money += g.reward;
      state.reputation += g.rep;
      state.stats.totalEarned += g.reward;
      pushToast(state, `Hoàn thành mục tiêu "${g.title}"! (+$${g.reward.toLocaleString()}, +${g.rep} uy tín)`, 'good');
      refreshAvailableContracts(state);
    }
  }
}

function completeProject(state, project, metrics) {
  const bonusMult = 1 + metrics.contractBonus;
  const payout = Math.round(project.reward * bonusMult);
  state.money += payout;
  state.reputation += project.rep;
  state.mrr += project.mrr;
  state.stats.completedContracts += 1;
  state.stats.totalEarned += payout;

  pushToast(
    state,
    `Bàn giao "${project.name}" thành công! +$${payout.toLocaleString()} · +$${project.mrr}/ngày MRR`,
    'good',
  );

  // Celebrate!
  for (const st of state.staff) {
    st.morale = Math.min(100, st.morale + 14);
    st.xp += 25;
    if (st.state !== 'walking') {
      st.state = 'celebrate';
      st.stateTimer = 2.4;
    }
  }
  const lead = state.staff[0];
  if (lead) pushPopup(state, lead.x, lead.z, `+$${payout.toLocaleString()}`, '#16a34a');

  refreshAvailableContracts(state);
  checkGoals(state);
}

function advanceDay(state, metrics) {
  state.day += 1;
  const revenue = metrics.totalMrr;
  const expenses = metrics.totalDailyExpenses;
  const net = revenue - expenses;
  if (!state.admin) {
    state.money += net;
  } else {
    state.money += Math.max(0, net);
  }
  if (revenue > 0) state.stats.totalEarned += revenue;
  if (expenses > 0 && !state.admin) state.stats.totalSpent += expenses;

  // Small daily reputation growth from reception + prestige
  const repGain = Math.min(8, Math.round(metrics.prestige / 35) + (state.staff.some((s) => s.role === 'reception') ? 2 : 0));
  if (repGain > 0) state.reputation += repGain;

  state.history.push({
    day: state.day,
    revenue,
    expenses,
    net,
    cash: Math.round(state.money),
  });
  if (state.history.length > 14) state.history.shift();

  // Tick project deadlines
  const remaining = [];
  for (const p of state.activeProjects) {
    p.daysLeft -= 1;
    if (p.daysLeft <= 0) {
      state.reputation = Math.max(0, state.reputation - 10);
      state.stats.failedContracts += 1;
      pushToast(state, `Trễ hạn hợp đồng "${p.name}" (-10 uy tín).`, 'warn');
    } else {
      remaining.push(p);
    }
  }
  state.activeProjects = remaining;
  if (state.availableContracts.length < 4) refreshAvailableContracts(state);

  pushToast(
    state,
    `Ngày ${state.day}: Thu $${revenue.toLocaleString()} · Chi $${expenses.toLocaleString()} (${net >= 0 ? '+' : ''}$${net.toLocaleString()})`,
    net >= 0 ? 'info' : 'warn',
  );
  checkGoals(state);
}

export function tick(state, realDt) {
  if (state.speed <= 0) return;
  const dt = Math.min(realDt, 0.1) * state.speed;
  const metrics = computeMetrics(state);

  // Day progression
  state.dayTime += dt / DAY_SECONDS;
  while (state.dayTime >= 1) {
    state.dayTime -= 1;
    advanceDay(state, metrics);
  }

  // Staff FSM & work production
  const comfortFactor = 1 - Math.min(0.42, metrics.comfort / 260);
  const completedNow = [];

  for (const st of state.staff) {
    const roleDef = ROLES[st.role];

    if (st.state === 'celebrate') {
      st.stateTimer -= dt;
      if (st.stateTimer <= 0) st.state = 'idle';
      continue;
    }

    if (st.state === 'walking') {
      if (!st.path || !st.path.length) {
        st.state = st.amenityId ? 'break' : (st.deskId ? 'working' : 'idle');
        st.stateTimer = st.state === 'break' ? 4.2 : 3.0;
        if (st.state === 'working' && st.deskId) {
          const desk = state.furniture.find((f) => f.id === st.deskId);
          if (desk) st.facing = getDeskSeatPos(desk).facing;
        }
        continue;
      }
      const next = st.path[0];
      const dx = next.x - st.x;
      const dz = next.z - st.z;
      const dist = Math.hypot(dx, dz);
      const moveSpeed = 2.45;
      if (dist <= moveSpeed * dt + 0.04) {
        st.x = next.x;
        st.z = next.z;
        st.path.shift();
      } else {
        st.x += (dx / dist) * moveSpeed * dt;
        st.z += (dz / dist) * moveSpeed * dt;
        st.facing = Math.atan2(dx, dz);
      }
      continue;
    }

    if (st.state === 'break') {
      const am = state.furniture.find((f) => f.id === st.amenityId);
      const amDef = am ? FURNITURE[am.type] : null;
      const rm = getRoomAt(state, Math.round(st.x), Math.round(st.z));
      const roomRegen = rm === 'lounge' ? 1.65 : 1.0;
      st.energy = Math.min(100, st.energy + (amDef ? amDef.energyRestore * 0.28 : 10) * roomRegen * dt);
      st.morale = Math.min(100, st.morale + (amDef ? amDef.moraleRestore * 0.25 : 7) * roomRegen * dt);
      st.stateTimer -= dt;
      if (st.stateTimer <= 0 || (st.energy >= 92 && st.morale >= 88)) {
        st.amenityId = null;
        st.state = 'idle';
        st.stateTimer = 0.2;
      }
      continue;
    }

    // Check if staff needs a break
    if (st.energy < 24 || st.morale < 28) {
      const am = findNearestAmenity(state, st.x, st.z);
      if (am) {
        st.amenityId = am.id;
        st.path = findPath(state, st.x, st.z, am.x, am.z);
        st.state = 'walking';
        continue;
      } else {
        // Rest in place slowly if no coffee/sofa yet
        st.energy = Math.min(100, st.energy + 6 * dt);
        st.morale = Math.min(100, st.morale + 3 * dt);
      }
    }

    if (st.state === 'working') {
      const desk = state.furniture.find((f) => f.id === st.deskId);
      if (!desk) {
        st.deskId = null;
        st.state = 'idle';
        continue;
      }
      const seat = getDeskSeatPos(desk);
      if (Math.hypot(st.x - seat.x, st.z - seat.z) > 0.45) {
        st.path = findPath(state, st.x, st.z, seat.x, seat.z);
        st.state = 'walking';
        continue;
      }
      st.facing = seat.facing;

      // Energy & morale drain while working
      st.energy = Math.max(5, st.energy - 1.55 * comfortFactor * dt);
      st.morale = Math.max(10, st.morale - 0.55 * comfortFactor * dt);

      // Produce points for active projects
      const targetProj = pickProjectForStaff(state, st);
      if (targetProj) {
        const rm = getRoomAt(state, desk.x, desk.z);
        const rmBuff = (rm && ROOMS[rm]?.buff) || {};
        const deskDef = FURNITURE[desk.type];
        const deskBonus = deskDef?.bonus || {};
        const roomEquipBoost = (rm && metrics.roomBoosts[rm]) || 0;
        const levelMult = 1 + (st.level - 1) * 0.24;
        const moodMult = (0.45 + 0.55 * (st.energy / 100)) * (0.5 + 0.5 * (st.morale / 100));
        const globalMult = (1 + metrics.ceoBonus + roomEquipBoost) * levelMult * moodMult;

        const baseRate = dt * 0.075 * globalMult;
        const addCode = roleDef.stats.code * baseRate * (1 + (rmBuff.code || 0) + (deskBonus.code || 0) + metrics.serverBonus);
        const addDesign = roleDef.stats.design * baseRate * (1 + (rmBuff.design || 0) + (deskBonus.design || 0));
        const addMkt = roleDef.stats.marketing * baseRate * (1 + (rmBuff.marketing || 0) + (deskBonus.marketing || 0));

        targetProj.progress.code = Math.min(targetProj.need.code, targetProj.progress.code + addCode);
        targetProj.progress.design = Math.min(targetProj.need.design, targetProj.progress.design + addDesign);
        targetProj.progress.marketing = Math.min(targetProj.need.marketing, targetProj.progress.marketing + addMkt);

        st.stateTimer -= dt;
        if (st.stateTimer <= 0) {
          st.stateTimer = 4.5 + Math.random() * 2.5;
          const label = st.role === 'dev' ? '+Code' : st.role === 'designer' ? '+Design' : st.role === 'sales' ? '+Mkt' : st.role === 'reception' ? '+Uy tín' : '+Chiến lược';
          pushPopup(state, st.x, st.z, label, roleDef.color);
        }

        if (
          targetProj.progress.code >= targetProj.need.code &&
          targetProj.progress.design >= targetProj.need.design &&
          targetProj.progress.marketing >= targetProj.need.marketing &&
          !completedNow.includes(targetProj)
        ) {
          completedNow.push(targetProj);
        }
      } else {
        // No active project: gently recharge & generate small passive rep/idea
        st.energy = Math.min(100, st.energy + 1.2 * dt);
        st.morale = Math.min(100, st.morale + 0.8 * dt);
      }
      continue;
    }

    // Idle state: head to desk if assigned, otherwise stroll around office
    st.stateTimer -= dt;
    if (st.stateTimer <= 0) {
      if (st.deskId) {
        const desk = state.furniture.find((f) => f.id === st.deskId);
        if (desk) {
          const seat = getDeskSeatPos(desk);
          st.path = findPath(state, st.x, st.z, seat.x, seat.z);
          st.state = 'walking';
          continue;
        }
      }
      // Wander to another office tile
      const tile = pickRandomFloorTile(state);
      st.path = findPath(state, st.x, st.z, tile.x, tile.z);
      st.state = 'walking';
      st.stateTimer = 3 + Math.random() * 3;
    }
  }

  for (const proj of completedNow) {
    const idx = state.activeProjects.indexOf(proj);
    if (idx >= 0) {
      state.activeProjects.splice(idx, 1);
      completeProject(state, proj, metrics);
    }
  }
}

function pickProjectForStaff(state, st) {
  if (!state.activeProjects.length) return null;
  const primary = st.role === 'dev' ? 'code' : st.role === 'designer' ? 'design' : 'marketing';
  // Prefer a project that still needs this staff member's primary discipline
  for (const p of state.activeProjects) {
    if (p.progress[primary] < p.need[primary]) return p;
  }
  return state.activeProjects[0];
}

// --- Persistence ---

export function serializeState(state) {
  const copy = { ...state, toasts: [], popups: [], dirtyWorld: true };
  return JSON.stringify(copy);
}

export function saveState(state) {
  try {
    localStorage.setItem(SAVE_KEY, serializeState(state));
  } catch { /* quota/private mode */ }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.grid) || parsed.grid.length !== GRID.SIZE * GRID.SIZE) {
      return null;
    }
    parsed.toasts = [];
    parsed.popups = [];
    parsed.dirtyWorld = true;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

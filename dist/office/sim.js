// Third's Office — Pure headless simulation engine (Zero Three.js dependency).
import {
  GRID, ROOMS, FURNITURE, ROLES, STAFF_NAMES, CONTRACTS, COMPANY_TIERS, GOALS,
  HQ_FLOORS, CITY_PROPERTIES, CITY_PROPERTY_ORDER, CITY_EVENTS, CITY_EVENT_ORDER,
  countFloorTiles, countRoomTypes, countOwnedProperties, avgMorale,
} from './data.js';

const WEATHER_MODES = ['sunny', 'cloudy', 'rain'];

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

export function createEmptyState({ admin = false, companyName = 'Third’s Studio · Vũng Tàu' } = {}) {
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
    weather: 'sunny', // 'sunny' | 'cloudy' | 'rain'
    activeEvent: null, // { id, title, desc, daysLeft }
    hqFloors: 1,     // 1..3 architectural stories of Third's Studio HQ
    properties: {},  // { [propId]: level (1..3) } owned Vung Tau city real estate
    nextId: 1,
    grid: new Array(GRID.SIZE * GRID.SIZE).fill(null),
    furniture: [],
    staff: [],
    visitors: [],
    visitorSpawnTimer: 4,
    activeProjects: [],
    availableContracts: [],
    completedGoals: [],
    history: [{ day: 1, revenue: 120, expenses: 0, net: 120, cash: 8500 }],
    stats: {
      completedContracts: 0,
      failedContracts: 0,
      totalEarned: 0,
      totalSpent: 0,
      interactions: 0,
      visitorsServed: 0,
    },
    // Ephemeral queues drained by the view/UI layer
    toasts: [],
    popups: [],
    dirtyWorld: true,
    dirtyCity: true,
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

  // Vung Tau City Business Empire & Multi-Floor HQ synergy metrics
  const hqLevel = Math.max(1, Math.min(3, state.hqFloors || 1));
  const hqDef = HQ_FLOORS[hqLevel] || HQ_FLOORS[1];
  const props = state.properties || {};
  const hasLighthouse = (props.prop_lighthouse || 0) >= 1;
  const hasTower = (props.prop_tower || 0) >= 1;
  const tourismMult = hasLighthouse ? 1.2 : 1.0;
  const empireMult = hasTower ? 1.2 : 1.0;

  const evDef = state.activeEvent ? CITY_EVENTS[state.activeEvent.id] : null;
  let propertyIncome = 0;
  let empireWorkBonus = (hqDef.workBonus || 0) + (evDef?.workBonus || 0) + (state.weather === 'rain' ? 0.05 : 0);
  let empireContractBonus = evDef?.contractBonus || 0;
  let empireRegenBonus = 0;
  let empireVisitorTipBonus = evDef?.visitorTipBonus || 0;
  let ownedProperties = 0;

  for (const id of CITY_PROPERTY_ORDER) {
    const lvl = props[id] || 0;
    if (lvl <= 0) continue;
    const pdef = CITY_PROPERTIES[id];
    if (!pdef) continue;
    ownedProperties++;
    propertyIncome += getPropertyIncome(state, id, lvl);
    const scale = 1 + (lvl - 1) * 0.35;
    if (pdef.buff?.workBonus) empireWorkBonus += pdef.buff.workBonus * scale;
    if (pdef.buff?.contractBonus) empireContractBonus += pdef.buff.contractBonus * scale;
    if (pdef.buff?.regen) empireRegenBonus += pdef.buff.regen * scale;
    if (pdef.buff?.visitorTip) empireVisitorTipBonus += pdef.buff.visitorTip * scale;
  }

  const contractBonus = (roomTypes >= 1 && state.grid.includes('ceo') ? 0.2 : 0)
    + (hasReception ? 0.1 : 0)
    + empireContractBonus;
  const studioMrr = Math.round((state.mrr + passiveMrr + salesPassive) * (1 + (hqDef.mrrBonus || 0)));
  const totalMrr = studioMrr + propertyIncome;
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
    empireWorkBonus,
    empireRegenBonus,
    empireVisitorTipBonus,
    hqLevel,
    ownedProperties,
    propertyIncome,
    studioMrr,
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

// --- Vung Tau City Business Empire & Multi-Floor HQ Actions ---

export function getPropertyIncome(state, propId, levelOverride = null) {
  const pdef = CITY_PROPERTIES[propId];
  if (!pdef) return 0;
  const lvl = levelOverride !== null ? levelOverride : ((state.properties || {})[propId] || 0);
  if (lvl <= 0) return 0;
  const props = state.properties || {};
  const isTourism = ['prop_beachbar', 'prop_cafe', 'prop_villa', 'prop_hotel'].includes(propId);
  const isIndoor = ['prop_cafe', 'prop_hotel', 'prop_cowork'].includes(propId);
  const isOutdoor = propId === 'prop_beachbar';
  const tourismMult = (props.prop_lighthouse || 0) >= 1 ? 1.2 : 1.0;
  const empireMult = (props.prop_tower || 0) >= 1 ? 1.2 : 1.0;

  // Dynamic Weather & Vung Tau City Event multipliers (realistic indoor vs outdoor demand!)
  const ev = state.activeEvent ? CITY_EVENTS[state.activeEvent.id] : null;
  let dynMult = 1.0;
  if (state.weather === 'rain') {
    if (isOutdoor) dynMult *= 0.85;
    if (isIndoor) dynMult *= 1.15;
  }
  if (ev) {
    if (ev.tourismMult && isTourism) dynMult *= ev.tourismMult;
    if (ev.allPropMult) dynMult *= ev.allPropMult;
    if (ev.indoorMult && isIndoor) dynMult *= ev.indoorMult;
    if (ev.outdoorMult && isOutdoor) dynMult *= ev.outdoorMult;
  }

  return Math.round((pdef.incomeByLevel[Math.min(lvl, 3)] || 0) * (isTourism ? tourismMult : 1) * empireMult * dynMult);
}

export function setWeather(state, mode) {
  if (!WEATHER_MODES.includes(mode)) return { ok: false };
  state.weather = mode;
  return { ok: true, weather: mode };
}

export function triggerCityEvent(state, id) {
  const def = CITY_EVENTS[id];
  if (!def) return null;
  state.activeEvent = { id: def.id, title: def.title, desc: def.desc, daysLeft: def.days };
  if (def.weather) state.weather = def.weather;
  pushToast(state, `🌊 Sự kiện Vũng Tàu: ${def.title} — ${def.desc}`, 'good');
  return state.activeEvent;
}

export function buyOrUpgradeProperty(state, propId) {
  const pdef = CITY_PROPERTIES[propId];
  if (!pdef) return { ok: false, reason: 'Không tìm thấy bất động sản' };
  if (!state.properties) state.properties = {};
  const cur = state.properties[propId] || 0;
  if (cur >= 3) return { ok: false, reason: `${pdef.name} đã đạt cấp tối đa (Lv.3)` };

  const rawCost = cur === 0 ? pdef.cost : pdef.upgradeCosts[cur];
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) {
    return { ok: false, reason: `Thiếu ngân sách (cần $${cost.toLocaleString()})` };
  }

  state.money -= cost;
  state.stats.totalSpent += cost;
  state.properties[propId] = cur + 1;
  const repGain = cur === 0 ? pdef.repOnBuy : Math.round(pdef.repOnBuy * 0.65);
  state.reputation += repGain;
  state.dirtyCity = true;
  state.dirtyWorld = true;

  const newInc = getPropertyIncome(state, propId);
  pushToast(
    state,
    cur === 0
      ? `🎉 Đã mua ${pdef.name}! +$${newInc.toLocaleString()}/ngày · +${repGain} Uy tín`
      : `⬆️ Đã nâng cấp ${pdef.name} lên Cấp ${cur + 1}! Thu $${newInc.toLocaleString()}/ngày`,
    'good',
  );
  checkGoals(state);
  return { ok: true, level: cur + 1, cost, repGain };
}

export function upgradeHqFloor(state) {
  const cur = Math.max(1, Math.min(3, state.hqFloors || 1));
  if (cur >= 3) return { ok: false, reason: 'Trụ sở chính đã đạt tối đa 3 tầng!' };
  const next = HQ_FLOORS[cur + 1];
  const cost = state.admin ? 0 : next.cost;
  if (state.money < cost) {
    return { ok: false, reason: `Thiếu ngân sách nâng tầng (cần $${cost.toLocaleString()})` };
  }
  state.money -= cost;
  state.stats.totalSpent += cost;
  state.hqFloors = cur + 1;
  state.reputation += next.rep;
  state.dirtyWorld = true;
  pushToast(state, `🏗️ Đã xây xong ${next.name}! (+${next.rep} Uy tín)`, 'good');
  checkGoals(state);
  return { ok: true, hqFloors: state.hqFloors, cost };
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
    state: 'idle', // 'idle' | 'walking' | 'working' | 'break' | 'presenting' | 'maintaining' | 'chatting' | 'celebrate'
    nextState: null, // state to enter upon finishing walking
    stateTimer: 0.4,
    autoActionTimer: 9 + Math.random() * 14,
    energy: 82 + Math.floor(Math.random() * 16),
    morale: 84 + Math.floor(Math.random() * 14),
    deskId: null,
    amenityId: null,
    partnerId: null,
    bubble: null,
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

// --- Interactive Chibi Commands (User-triggered or autonomous) ---

function findNearestFurnitureOfTypes(state, types, x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const f of state.furniture) {
    if (!types.includes(f.type)) continue;
    const d = Math.hypot(f.x - x, f.z - z);
    if (d < bestDist) { bestDist = d; best = f; }
  }
  return best;
}

function getAdjacentStandTile(state, item) {
  const candidates = [
    { x: item.x, z: item.z + 1, facing: Math.PI },
    { x: item.x + 1, z: item.z, facing: -Math.PI / 2 },
    { x: item.x, z: item.z - 1, facing: 0 },
    { x: item.x - 1, z: item.z, facing: Math.PI / 2 },
  ];
  for (const c of candidates) {
    if (inBounds(c.x, c.z) && state.grid[tileIndex(c.x, c.z)] && !findFurnitureAt(state, c.x, c.z)) {
      return c;
    }
  }
  return { x: item.x, z: item.z, facing: 0 };
}

export function setBubble(st, kind, text, ttl = 4.2) {
  st.bubble = { kind, text, ttl };
}

export function commandStaffGoTo(state, staffId, x, z) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  if (!inBounds(x, z) || !state.grid[tileIndex(x, z)]) {
    return { ok: false, reason: 'Hãy nhấp vào một ô sàn bên trong văn phòng' };
  }
  st.amenityId = null;
  st.partnerId = null;
  st.path = findPath(state, st.x, st.z, x, z);
  st.state = 'walking';
  st.nextState = 'idle';
  st.stateTimer = 4.0;
  setBubble(st, 'star', 'Đi ngay!', 2.6);
  state.stats.interactions = (state.stats.interactions || 0) + 1;
  return { ok: true };
}

export function commandStaffCoffee(state, staffId, { silent = false } = {}) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const target = findNearestFurnitureOfTypes(state, ['coffee_bar', 'vending_machine', 'lounge_sofa', 'office_fridge'], st.x, st.z);
  if (!target) return { ok: false, reason: 'Chưa có máy pha cà phê, máy bán hàng hay sofa' };
  const stand = getAdjacentStandTile(state, target);
  st.amenityId = target.id;
  st.partnerId = null;
  st.path = findPath(state, st.x, st.z, stand.x, stand.z);
  st.state = 'walking';
  st.nextState = 'break';
  st.targetFacing = stand.facing;
  setBubble(st, 'coffee', 'Đi pha cà phê', 3.4);
  if (!silent) {
    state.stats.interactions = (state.stats.interactions || 0) + 1;
    pushToast(state, `${st.name} đang đi lấy cà phê & nghỉ ngơi.`, 'info');
  }
  return { ok: true };
}

export function commandStaffPresent(state, staffId, { silent = false } = {}) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const target = findNearestFurnitureOfTypes(state, ['whiteboard', 'tv_screen', 'meeting_table'], st.x, st.z);
  if (!target) return { ok: false, reason: 'Cần Bảng trắng KPI, Màn hình 4K hoặc Bàn họp để thuyết trình' };
  const stand = getAdjacentStandTile(state, target);
  st.amenityId = target.id;
  st.partnerId = null;
  st.path = findPath(state, st.x, st.z, stand.x, stand.z);
  st.state = 'walking';
  st.nextState = 'presenting';
  st.targetFacing = stand.facing;
  setBubble(st, 'idea', 'Trình bày ý tưởng', 3.6);
  if (!silent) {
    state.stats.interactions = (state.stats.interactions || 0) + 1;
    pushToast(state, `${st.name} đang đi tới bảng thuyết trình ý tưởng!`, 'good');
  }
  return { ok: true };
}

export function commandStaffServer(state, staffId, { silent = false } = {}) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const target = findNearestFurnitureOfTypes(state, ['server_rack'], st.x, st.z);
  if (!target) return { ok: false, reason: 'Chưa có Tủ Server Rack trong văn phòng' };
  const stand = getAdjacentStandTile(state, target);
  st.amenityId = target.id;
  st.partnerId = null;
  st.path = findPath(state, st.x, st.z, stand.x, stand.z);
  st.state = 'walking';
  st.nextState = 'maintaining';
  st.targetFacing = stand.facing;
  setBubble(st, 'server', 'Kiểm tra Server', 3.6);
  if (!silent) {
    state.stats.interactions = (state.stats.interactions || 0) + 1;
    pushToast(state, `${st.name} đang sang kiểm tra & tối ưu Tủ Server Rack.`, 'good');
  }
  return { ok: true };
}

export function commandStaffChat(state, staffId, { silent = false } = {}) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const others = state.staff.filter((o) => o.id !== staffId && o.state !== 'walking');
  if (!others.length) return { ok: false, reason: 'Chưa có đồng nghiệp rảnh để trò chuyện' };
  others.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
  const partner = others[0];
  const stand = getAdjacentStandTile(state, { x: Math.round(partner.x), z: Math.round(partner.z) });
  st.amenityId = null;
  st.partnerId = partner.id;
  st.path = findPath(state, st.x, st.z, stand.x, stand.z);
  st.state = 'walking';
  st.nextState = 'chatting';
  setBubble(st, 'chat', `Hỏi ${partner.name.split(' ').pop()}`, 3.4);
  if (!silent) {
    state.stats.interactions = (state.stats.interactions || 0) + 1;
    pushToast(state, `${st.name} đang đi trao đổi công việc với ${partner.name}.`, 'info');
  }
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

  // Dynamic Vung Tau Weather & City Events lifecycle
  if (state.activeEvent) {
    state.activeEvent.daysLeft -= 1;
    if (state.activeEvent.daysLeft <= 0) {
      const ended = state.activeEvent.title;
      state.activeEvent = null;
      pushToast(state, `Sự kiện “${ended}” tại TP. Vũng Tàu đã khép lại.`, 'info');
    }
  } else if (state.day >= 2 && Math.random() < 0.45) {
    const pickId = CITY_EVENT_ORDER[Math.floor(Math.random() * CITY_EVENT_ORDER.length)];
    triggerCityEvent(state, pickId);
  } else if (Math.random() < 0.35) {
    state.weather = WEATHER_MODES[Math.floor(Math.random() * WEATHER_MODES.length)];
  }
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

  // Staff FSM & rich interactive behaviors
  const comfortFactor = 1 - Math.min(0.42, metrics.comfort / 260);
  const completedNow = [];

  for (const st of state.staff) {
    const roleDef = ROLES[st.role];
    if (st.bubble) {
      st.bubble.ttl -= dt;
      if (st.bubble.ttl <= 0) st.bubble = null;
    }

    if (st.state === 'celebrate') {
      st.stateTimer -= dt;
      if (st.stateTimer <= 0) st.state = 'idle';
      continue;
    }

    if (st.state === 'walking') {
      if (!st.path || !st.path.length) {
        const amObj = st.amenityId ? state.furniture.find((f) => f.id === st.amenityId) : null;
        const isTrueAmenity = !!(amObj && FURNITURE[amObj.type]?.amenity);
        const dest = st.nextState || (isTrueAmenity ? 'break' : (st.deskId ? 'working' : 'idle'));
        st.nextState = null;
        st.state = dest;
        if (dest === 'break') {
          st.stateTimer = 4.6;
          if (st.targetFacing !== undefined) st.facing = st.targetFacing;
          setBubble(st, 'coffee', 'Cà phê nóng!', 4.2);
        } else if (dest === 'presenting') {
          st.stateTimer = 5.2;
          if (st.targetFacing !== undefined) st.facing = st.targetFacing;
          setBubble(st, 'idea', 'Thuyết trình KPI', 4.8);
        } else if (dest === 'maintaining') {
          st.stateTimer = 4.8;
          if (st.targetFacing !== undefined) st.facing = st.targetFacing;
          setBubble(st, 'server', 'Tối ưu Cloud', 4.5);
        } else if (dest === 'chatting') {
          st.stateTimer = 4.2;
          const p = state.staff.find((o) => o.id === st.partnerId);
          if (p) {
            st.facing = Math.atan2(p.x - st.x, p.z - st.z);
            setBubble(st, 'chat', 'Trao đổi team!', 4.0);
            setBubble(p, 'chat', 'Tuyệt vời!', 3.8);
          }
        } else if (dest === 'working' && st.deskId) {
          st.stateTimer = 3.5;
          const desk = state.furniture.find((f) => f.id === st.deskId);
          if (desk) st.facing = getDeskSeatPos(desk).facing;
        } else {
          st.stateTimer = 3.0;
        }
        continue;
      }
      const next = st.path[0];
      const dx = next.x - st.x;
      const dz = next.z - st.z;
      const dist = Math.hypot(dx, dz);
      const moveSpeed = 2.55;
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

    if (st.state === 'presenting') {
      st.stateTimer -= dt;
      if (st.stateTimer <= 0) {
        const proj = state.activeProjects[0];
        if (proj) {
          proj.progress.design = Math.min(proj.need.design, proj.progress.design + 10 + st.level * 2);
          pushPopup(state, st.x, st.z, `+${10 + st.level * 2} Design`, '#0d9488');
          if (
            proj.progress.code >= proj.need.code &&
            proj.progress.design >= proj.need.design &&
            proj.progress.marketing >= proj.need.marketing &&
            !completedNow.includes(proj)
          ) completedNow.push(proj);
        } else {
          state.reputation += 4;
          pushPopup(state, st.x, st.z, '+4 Uy tín', '#0d9488');
        }
        st.morale = Math.min(100, st.morale + 10);
        st.amenityId = null;
        st.state = 'idle';
        st.stateTimer = 0.4;
      }
      continue;
    }

    if (st.state === 'maintaining') {
      st.stateTimer -= dt;
      if (st.stateTimer <= 0) {
        const proj = state.activeProjects[0];
        if (proj) {
          proj.progress.code = Math.min(proj.need.code, proj.progress.code + 12 + st.level * 2);
          pushPopup(state, st.x, st.z, `+${12 + st.level * 2} Code`, '#2563eb');
          if (
            proj.progress.code >= proj.need.code &&
            proj.progress.design >= proj.need.design &&
            proj.progress.marketing >= proj.need.marketing &&
            !completedNow.includes(proj)
          ) completedNow.push(proj);
        } else {
          state.money += 120;
          pushPopup(state, st.x, st.z, '+$120 Cloud', '#16a34a');
        }
        st.amenityId = null;
        st.state = 'idle';
        st.stateTimer = 0.4;
      }
      continue;
    }

    if (st.state === 'chatting') {
      st.stateTimer -= dt;
      if (st.stateTimer <= 0) {
        st.morale = Math.min(100, st.morale + 22);
        const p = state.staff.find((o) => o.id === st.partnerId);
        if (p) p.morale = Math.min(100, p.morale + 16);
        pushPopup(state, st.x, st.z, '+Tinh thần', '#16a34a');
        st.partnerId = null;
        st.state = 'idle';
        st.stateTimer = 0.4;
      }
      continue;
    }

    if (st.state === 'break') {
      const am = state.furniture.find((f) => f.id === st.amenityId);
      const amDef = am ? FURNITURE[am.type] : null;
      const rm = getRoomAt(state, Math.round(st.x), Math.round(st.z));
      const roomRegen = (rm === 'lounge' ? 1.65 : 1.0) * (1 + (metrics.empireRegenBonus || 0));
      const eRate = Number.isFinite(amDef?.energyRestore) ? amDef.energyRestore * 0.28 : 10;
      const mRate = Number.isFinite(amDef?.moraleRestore) ? amDef.moraleRestore * 0.25 : 7;
      if (!Number.isFinite(st.energy)) st.energy = 80;
      if (!Number.isFinite(st.morale)) st.morale = 80;
      st.energy = Math.min(100, st.energy + eRate * roomRegen * dt);
      st.morale = Math.min(100, st.morale + mRate * roomRegen * dt);
      st.stateTimer -= dt;
      if (st.stateTimer <= 0 || (st.energy >= 92 && st.morale >= 88)) {
        st.amenityId = null;
        st.state = 'idle';
        st.stateTimer = 0.2;
      }
      continue;
    }

    // Defensive guard so no employee stat can ever become NaN
    if (!Number.isFinite(st.energy)) st.energy = 80;
    if (!Number.isFinite(st.morale)) st.morale = 80;

    // Check if staff needs a break
    if (st.energy < 28 || st.morale < 32) {
      const am = findNearestAmenity(state, st.x, st.z);
      if (am) {
        commandStaffCoffee(state, st.id, { silent: true });
        continue;
      } else {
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
        st.nextState = 'working';
        continue;
      }
      st.facing = seat.facing;

      // Autonomous office life: periodically get up to present on whiteboard, inspect server, grab coffee, or chat!
      st.autoActionTimer = (st.autoActionTimer ?? 14) - dt;
      if (st.autoActionTimer <= 0) {
        st.autoActionTimer = 18 + Math.random() * 18;
        const roll = Math.random();
        if (st.role === 'dev' && roll < 0.45 && commandStaffServer(state, st.id, { silent: true }).ok) continue;
        if ((st.role === 'designer' || st.role === 'ceo') && roll < 0.45 && commandStaffPresent(state, st.id, { silent: true }).ok) continue;
        if (roll < 0.35 && commandStaffCoffee(state, st.id, { silent: true }).ok) continue;
        if (roll < 0.65 && commandStaffChat(state, st.id, { silent: true }).ok) continue;
      }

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
        const globalMult = (1 + metrics.ceoBonus + (metrics.empireWorkBonus || 0) + roomEquipBoost) * levelMult * moodMult;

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

  // Visiting Vung Tau clients walking into the Reception Lobby!
  tickVisitors(state, dt);
}

function tickVisitors(state, dt) {
  if (!Array.isArray(state.visitors)) state.visitors = [];
  state.visitorSpawnTimer = (state.visitorSpawnTimer ?? 6) - dt;

  // Spawn up to 2 visiting clients strolling in from Thuy Van coastal avenue
  if (state.visitorSpawnTimer <= 0 && state.visitors.length < 2) {
    state.visitorSpawnTimer = 14 + Math.random() * 10;
    const recDesk = state.furniture.find((f) => f.type === 'reception_desk');
    const entry = findSpawnTile(state, 'reception');
    if (recDesk || entry) {
      const targetTile = recDesk
        ? { x: Math.min(GRID.SIZE - 1, recDesk.x), z: Math.min(GRID.SIZE - 1, recDesk.z + 1) }
        : entry;
      const startTile = findSouthEntryTile(state);
      const vNames = ['Khách Bãi Sau', 'Đối tác Vũng Tàu', 'Nhà đầu tư', 'Khách du lịch'];
      const vis = {
        id: allocId(state, 'vis'),
        name: vNames[state.nextId % vNames.length],
        x: startTile.x,
        z: startTile.z,
        facing: Math.PI,
        phase: 'arriving', // 'arriving' | 'greeting' | 'leaving'
        timer: 4.5,
        path: findPath(state, startTile.x, startTile.z, targetTile.x, targetTile.z),
        exitX: startTile.x,
        exitZ: startTile.z,
        bubble: { kind: 'chat', text: 'Ghé thăm HQ!', ttl: 3.5 },
      };
      state.visitors.push(vis);
    }
  }

  for (let i = state.visitors.length - 1; i >= 0; i--) {
    const v = state.visitors[i];
    if (v.bubble) {
      v.bubble.ttl -= dt;
      if (v.bubble.ttl <= 0) v.bubble = null;
    }
    if (v.phase === 'arriving' || v.phase === 'leaving') {
      if (!v.path || !v.path.length) {
        if (v.phase === 'arriving') {
          v.phase = 'greeting';
          v.timer = 4.5;
          v.facing = Math.PI;
          v.bubble = { kind: 'star', text: 'Rất ấn tượng!', ttl: 4.0 };
        } else {
          state.visitors.splice(i, 1);
        }
        continue;
      }
      const next = v.path[0];
      const dx = next.x - v.x;
      const dz = next.z - v.z;
      const dist = Math.hypot(dx, dz);
      const spd = 2.0;
      if (dist <= spd * dt + 0.05) {
        v.x = next.x;
        v.z = next.z;
        v.path.shift();
      } else {
        v.x += (dx / dist) * spd * dt;
        v.z += (dz / dist) * spd * dt;
        v.facing = Math.atan2(dx, dz);
      }
    } else if (v.phase === 'greeting') {
      v.timer -= dt;
      if (v.timer <= 0) {
        const hasRec = state.staff.some((s) => s.role === 'reception');
        const tipBonus = 1 + (computeMetrics(state).empireVisitorTipBonus || 0);
        const tip = Math.round((hasRec ? 220 : 120) * tipBonus);
        const rep = hasRec ? 3 : 1;
        state.money += tip;
        state.reputation += rep;
        state.stats.visitorsServed = (state.stats.visitorsServed || 0) + 1;
        pushPopup(state, v.x, v.z, `+$${tip} Khách ghé`, '#d97706');
        v.phase = 'leaving';
        v.path = findPath(state, v.x, v.z, v.exitX, v.exitZ);
      }
    }
  }
}

export function findMainEntrance(state) {
  // Collect all contiguous South-facing exterior wall runs; prefer Reception facing Thuy Van Blvd (+Z).
  const runs = [];
  for (let z = GRID.SIZE - 1; z >= 0; z--) {
    let x = 0;
    while (x < GRID.SIZE) {
      const rm = state.grid[tileIndex(x, z)];
      const southOpen = z === GRID.SIZE - 1 || !state.grid[tileIndex(x, z + 1)];
      if (rm && southOpen) {
        const startX = x;
        while (
          x + 1 < GRID.SIZE
          && state.grid[tileIndex(x + 1, z)] === rm
          && (z === GRID.SIZE - 1 || !state.grid[tileIndex(x + 1, z + 1)])
        ) {
          x++;
        }
        runs.push({ x0: startX, x1: x, z, rm, len: x - startX + 1 });
      }
      x++;
    }
  }
  if (!runs.length) return { x: 8, z: 11, span: 1 };

  // Prefer Reception runs with len >= 2, then any Reception run, then south-most longest run
  runs.sort((a, b) => {
    const aRec = a.rm === 'reception' ? 1 : 0;
    const bRec = b.rm === 'reception' ? 1 : 0;
    if (aRec !== bRec) return bRec - aRec;
    const aWide = a.len >= 2 ? 1 : 0;
    const bWide = b.len >= 2 ? 1 : 0;
    if (aWide !== bWide) return bWide - aWide;
    if (a.z !== b.z) return b.z - a.z;
    return b.len - a.len;
  });

  const best = runs[0];
  const span = best.len >= 2 ? 2 : 1;
  const x = best.x0 + Math.floor((best.len - span) / 2);
  return { x, z: best.z, span };
}

function findSouthEntryTile(state) {
  const ent = findMainEntrance(state);
  return { x: ent.x, z: ent.z };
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
    if (!Array.isArray(parsed.visitors)) parsed.visitors = [];
    if (!Number.isFinite(parsed.hqFloors) || parsed.hqFloors < 1) parsed.hqFloors = 1;
    if (!parsed.properties || typeof parsed.properties !== 'object') parsed.properties = {};
    if (!WEATHER_MODES.includes(parsed.weather)) parsed.weather = 'sunny';
    if (parsed.activeEvent && !CITY_EVENTS[parsed.activeEvent.id]) parsed.activeEvent = null;
    for (const st of (parsed.staff || [])) {
      if (!Number.isFinite(st.energy)) st.energy = 85;
      if (!Number.isFinite(st.morale)) st.morale = 85;
    }
    for (const p of (parsed.activeProjects || [])) {
      if (p.progress) {
        if (!Number.isFinite(p.progress.code)) p.progress.code = 0;
        if (!Number.isFinite(p.progress.design)) p.progress.design = 0;
        if (!Number.isFinite(p.progress.marketing)) p.progress.marketing = 0;
      }
    }
    parsed.dirtyWorld = true;
    parsed.dirtyCity = true;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

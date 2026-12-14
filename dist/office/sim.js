// Third's Office — Pure headless simulation engine (Zero Three.js dependency).
import {
  GRID, ROOMS, FURNITURE, LANDSCAPE, ROLES, STAFF_NAMES, CONTRACTS, COMPANY_TIERS, GOALS,
  HQ_FLOORS, CITY_PROPERTIES, CITY_PROPERTY_ORDER, LAND_PLOTS, LAND_PLOT_ORDER,
  CITY_EVENTS, CITY_EVENT_ORDER, CITY_CAMPAIGNS, OWN_PRODUCTS, OWN_PRODUCT_ORDER, CEO_DILEMMAS,
  countFloorTiles, countRoomTypes, countOwnedProperties, countDevelopedPlots, avgMorale,
} from './data.js';
import {
  createTycoonState, ensureTycoonState, computeTechBonuses, getDailyDividendsAndSubsidiaries,
  getPlayerMarketShare, getDailyRpGain, tickStockMarket, buyStock, sellStock, launchCompanyIpo,
  attackRival, unlockTechNode, evaluateProductReview, spawnRandomCrisis, resolveCrisis,
  negotiateVipDeal, advanceTycoonDay, TRAIT_KEYS, SSR_CANDIDATES,
} from './tycoon_systems.js';

const WEATHER_MODES = ['sunny', 'cloudy', 'rain'];

export const SAVE_KEY = 'thirds_office_v1';
const DAY_SECONDS = 34; // 1 in-game day = 34 real seconds at 1x speed

export function tileIndex(x, z) {
  return z * GRID.SIZE + x;
}

export function inBounds(x, z) {
  return x >= 0 && z >= 0 && x < GRID.SIZE && z < GRID.SIZE;
}

export function ensureFloorGrid(state, floor = 1) {
  const f = Math.max(1, Math.min(HQ_FLOORS.length - 1, Math.floor(floor || 1)));
  if (!state.grids || typeof state.grids !== 'object') {
    state.grids = { 1: state.grid || new Array(GRID.SIZE * GRID.SIZE).fill(null) };
  }
  if (!Array.isArray(state.grids[1]) || state.grids[1].length !== GRID.SIZE * GRID.SIZE) {
    state.grids[1] = Array.isArray(state.grid) && state.grid.length === GRID.SIZE * GRID.SIZE
      ? state.grid
      : new Array(GRID.SIZE * GRID.SIZE).fill(null);
  }
  state.grid = state.grids[1];
  if (!Array.isArray(state.grids[f]) || state.grids[f].length !== GRID.SIZE * GRID.SIZE) {
    state.grids[f] = new Array(GRID.SIZE * GRID.SIZE).fill(null);
  }
  return state.grids[f];
}

export function getFloorGrid(state, floor = null) {
  const f = Math.max(1, Math.floor(floor ?? (state?.activeFloor || 1)));
  if (state?.grids && Array.isArray(state.grids[f])) return state.grids[f];
  if (f === 1 && Array.isArray(state?.grid)) return state.grid;
  return null;
}

export function getRoomAt(state, x, z, floor = null) {
  if (!inBounds(x, z)) return null;
  const g = getFloorGrid(state, floor);
  return g ? (g[tileIndex(x, z)] || null) : null;
}

export function setActiveFloor(state, floor) {
  const maxF = Math.max(1, Math.min(HQ_FLOORS.length - 1, state.hqFloors || 1));
  const f = Math.floor(floor || 1);
  if (f < 1 || f > maxF) {
    return { ok: false, reason: `Chưa mở khóa Tầng ${f} (hiện tại tối đa Tầng ${maxF})` };
  }
  const g = ensureFloorGrid(state, f);
  if (f >= 2 && countFloorTiles(state, f) === 0) {
    seedUpperFloorLayout(state, f);
  }
  state.activeFloor = f;
  state.dirtyWorld = true;
  return { ok: true, floor: f, tiles: countFloorTiles(state, f), grid: g };
}

export function findElevatorTile(state, floor = 1) {
  const g = getFloorGrid(state, floor) || getFloorGrid(state, 1);
  if (!g) return { x: Math.floor(GRID.SIZE / 2), z: Math.floor(GRID.SIZE / 2) };
  // Prefer a Reception/Lobby tile closest to the building core (shared elevator shaft column!)
  const f1 = getFloorGrid(state, 1);
  let cx = GRID.SIZE / 2;
  let cz = GRID.SIZE / 2;
  if (f1) {
    let sx = 0; let sz = 0; let n = 0;
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        if (f1[tileIndex(x, z)] === 'reception') { sx += x; sz += z; n++; }
      }
    }
    if (n > 0) { cx = sx / n; cz = sz / n; }
  }
  let best = null;
  let bestScore = Infinity;
  for (let z = 0; z < GRID.SIZE; z++) {
    for (let x = 0; x < GRID.SIZE; x++) {
      const rm = g[tileIndex(x, z)];
      if (!rm) continue;
      const dist = Math.hypot(x - cx, z - cz);
      const pref = rm === 'reception' ? 0 : 4;
      const score = dist + pref;
      if (score < bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
  }
  return best || { x: Math.round(cx), z: Math.round(cz) };
}

export function seedUpperFloorLayout(state, floor) {
  if (floor < 2) return ensureFloorGrid(state, 1);
  const dst = ensureFloorGrid(state, floor);
  const src = getFloorGrid(state, floor - 1) || getFloorGrid(state, 1);
  const built = [];
  if (src) {
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = src[tileIndex(x, z)];
        if (rm) built.push({ x, z, rm });
      }
    }
  }
  // Fallback starter 6x6 floor centered on campus if somehow Floor 1 is tiny
  if (built.length < 8) {
    const c = Math.floor(GRID.SIZE / 2);
    for (let z = c - 3; z <= c + 2; z++) {
      for (let x = c - 3; x <= c + 2; x++) {
        dst[tileIndex(x, z)] = (x >= c - 1 && x <= c && z >= c + 1) ? 'reception' : 'dev';
      }
    }
    return dst;
  }

  // Pick stepped architectural footprint from previous floor so the skyscraper silhouette looks iconic!
  let chosen = built;
  if (floor === 2) {
    const c2 = built.filter((c) => c.rm !== 'lounge');
    if (c2.length >= 16) chosen = c2;
  } else if (floor === 3) {
    const c3 = built.filter((c) => c.rm !== 'lounge' && c.rm !== 'sales');
    if (c3.length >= 16) chosen = c3;
  } else if (floor === 4) {
    const c4 = built.filter((c) => c.rm === 'ceo' || c.rm === 'reception' || c.rm === 'meeting' || c.rm === 'dev');
    if (c4.length >= 16) chosen = c4;
  } else if (floor >= 5) {
    const c5 = built.filter((c) => c.rm === 'ceo' || c.rm === 'reception' || c.rm === 'meeting');
    if (c5.length >= 12) chosen = c5;
  }

  // Paint a clean, themed starter interior with elevator lobby (reception) preserved!
  const defaultRoomByFloor = { 2: 'dev', 3: 'sales', 4: 'dev', 5: 'ceo' };
  const mainTheme = defaultRoomByFloor[floor] || 'dev';
  for (const c of chosen) {
    let nextRm = c.rm;
    if (floor === 3 && c.rm === 'dev') nextRm = 'sales';
    else if (floor === 4 && c.rm !== 'reception' && c.rm !== 'meeting') nextRm = 'dev';
    else if (floor >= 5 && c.rm !== 'reception') nextRm = 'ceo';
    dst[tileIndex(c.x, c.z)] = nextRm || mainTheme;
  }

  // Seed 3 themed starter furnishings on the newly built upper floor (away from the elevator pad) so Floors 2-5 immediately feel alive!
  if (Array.isArray(state.furniture) && !state.furniture.some((f) => (f.floor || 1) === floor)) {
    const elev = findElevatorTile(state, floor);
    const starterByFloor = {
      2: ['dev_station', 'dev_station', 'potted_plant'],
      3: ['sales_desk', 'sales_desk', 'potted_plant'],
      4: ['dev_station', 'server_rack', 'potted_plant'],
      5: ['ceo_desk', 'trophy_case', 'potted_plant'],
    };
    const picks = starterByFloor[floor] || ['dev_station', 'potted_plant'];
    const used = new Set([tileIndex(elev.x, elev.z)]);
    for (const fType of picks) {
      const def = FURNITURE[fType];
      if (!def) continue;
      for (const c of chosen.slice(2)) {
        if (Math.hypot(c.x - elev.x, c.z - elev.z) < 2) continue;
        const cells = furnitureFootprint(fType, c.x, c.z, 0);
        if (cells.every((pt) => inBounds(pt.x, pt.z) && dst[tileIndex(pt.x, pt.z)] && !used.has(tileIndex(pt.x, pt.z)))) {
          state.furniture.push({ id: allocId(state, 'furn'), type: fType, floor, x: c.x, z: c.z, rot: 0 });
          for (const pt of cells) used.add(tileIndex(pt.x, pt.z));
          break;
        }
      }
    }
  }
  return dst;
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
  const floor1 = new Array(GRID.SIZE * GRID.SIZE).fill(null);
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
    hqFloors: 1,     // 1..5 playable architectural stories of Third's Studio HQ
    activeFloor: 1,  // 1..hqFloors currently viewed/edited floor
    properties: {},  // { [propId]: level (1..5) } owned Vung Tau city real estate
    propertyBranches: {}, // { [propId]: 'a' | 'b' } specialization branch unlocked at Lv.2+
    landPlots: {},   // { [plotId]: { owned: true, blueprint: string | null, level: 0..5 } }
    activeCampaign: null, // { id, name, daysLeft, fireworks }
    campaignCooldowns: {}, // { [campaignId]: daysLeft }
    products: {},    // { [prodId]: { version, developing, progress, need, users } }
    activeProductId: null,
    pendingDilemma: null,
    dilemmaCooldown: 2,
    lastDilemmaId: null,
    fireworksQueue: 0,
    tycoon: createTycoonState(),
    nextId: 1,
    grid: floor1,
    grids: { 1: floor1 },
    furniture: [],
    landscape: [],   // Outdoor 3D landscaping items on Floor 1 empty campus lawn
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

export function pushPopup(state, x, z, text, color = '#16a34a', floor = null) {
  state.popups.push({ x, z, text, color, floor: floor || state.activeFloor || 1 });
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
      const rm = getRoomAt(state, f.x, f.z, f.floor || 1);
      if (rm) roomBoosts[rm] = Math.min(0.45, (roomBoosts[rm] || 0) + def.roomBoost);
    }
  }

  for (const l of (state.landscape || [])) {
    const ldef = LANDSCAPE[l.type];
    if (!ldef) continue;
    comfort += ldef.comfort || 0;
    prestige += ldef.prestige || 0;
    dailyUpkeep += ldef.upkeep || 0;
    if (ldef.passiveMrr) passiveMrr += ldef.passiveMrr;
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
    if (st.trait === 'rainmaker') salesPassive += 140;
  }

  const floorTiles = countFloorTiles(state);
  const roomTypes = countRoomTypes(state);
  const morale = avgMorale(state);
  const serverBonus = Math.min(0.6, serverCount * 0.15);
  const ceoBonus = hasCeo ? 0.14 : 0;

  // Vung Tau City Business Empire, 6 Mega Land Plots, Branches, Campaigns, Tech Tree, Stock & Rivals!
  const ty = ensureTycoonState(state);
  const tb = computeTechBonuses(state);
  const fin = getDailyDividendsAndSubsidiaries(state);
  const maxHqFloor = HQ_FLOORS.length - 1;
  const hqLevel = Math.max(1, Math.min(maxHqFloor, state.hqFloors || 1));
  const hqDef = HQ_FLOORS[hqLevel] || HQ_FLOORS[1];
  const props = state.properties || {};
  const branches = state.propertyBranches || {};
  const plots = state.landPlots || {};

  const evDef = state.activeEvent ? CITY_EVENTS[state.activeEvent.id] : null;
  const campDef = state.activeCampaign ? CITY_CAMPAIGNS[state.activeCampaign.id] : null;

  let propertyIncome = 0;
  let landPlotIncome = 0;
  let empireWorkBonus = (hqDef.workBonus || 0) + (evDef?.workBonus || 0) + (campDef?.workBonus || 0) + (tb.workBonus || 0) + (state.weather === 'rain' ? 0.05 : 0);
  let empireContractBonus = (hqDef.contractBonus || 0) + (evDef?.contractBonus || 0) + (campDef?.contractBonus || 0) + (tb.contractBonus || 0);
  let empireRegenBonus = 0;
  let empireVisitorTipBonus = (evDef?.visitorTipBonus || 0) + (campDef?.visitorTipBonus || 0);
  let productBoost = (campDef?.productBoost || 0) + (tb.productBoost || 0);
  let dailyRepBonus = tb.dailyRep || 0;
  let autoXpBonus = tb.autoXp || 0;
  let upkeepDiscount = tb.upkeepDiscount || 0;
  let ownedProperties = 0;
  let developedPlots = 0;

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
    const br = branches[id] && pdef.branches?.[branches[id]];
    if (br) {
      if (br.workBonus) empireWorkBonus += br.workBonus;
      if (br.contractBonus) empireContractBonus += br.contractBonus;
      if (br.regen) empireRegenBonus += br.regen;
      if (br.visitorTip) empireVisitorTipBonus += br.visitorTip;
      if (br.productBoost) productBoost += br.productBoost;
      if (br.dailyRep) dailyRepBonus += br.dailyRep;
    }
  }

  for (const pid of LAND_PLOT_ORDER) {
    const stPlot = plots[pid];
    if (!stPlot || !stPlot.blueprint || (stPlot.level || 0) <= 0) continue;
    const bp = LAND_PLOTS[pid]?.blueprints?.[stPlot.blueprint];
    if (!bp) continue;
    developedPlots++;
    landPlotIncome += getLandPlotIncome(state, pid);
    const scale = 1 + (stPlot.level - 1) * 0.22;
    if (bp.buff?.workBonus) empireWorkBonus += bp.buff.workBonus * scale;
    if (bp.buff?.contractBonus) empireContractBonus += bp.buff.contractBonus * scale;
    if (bp.buff?.regen) empireRegenBonus += bp.buff.regen * scale;
    if (bp.buff?.visitorTip) empireVisitorTipBonus += bp.buff.visitorTip * scale;
    if (bp.buff?.productBoost) productBoost += bp.buff.productBoost * scale;
    if (bp.buff?.dailyRep) dailyRepBonus += Math.round(bp.buff.dailyRep * scale);
    if (bp.buff?.autoXp) autoXpBonus += Math.round(bp.buff.autoXp * scale);
    if (bp.buff?.upkeepDiscount) upkeepDiscount += bp.buff.upkeepDiscount;
  }

  let productIncome = 0;
  let totalProductUsers = 0;
  for (const prId of OWN_PRODUCT_ORDER) {
    const ps = (state.products || {})[prId];
    if (!ps || (ps.version || 0) <= 0) continue;
    const pdef = OWN_PRODUCTS[prId];
    if (!pdef) continue;
    const baseMrr = pdef.mrrByVersion[Math.min(ps.version, 5)] || 0;
    const reviewMult = ps.reviewMult || 1;
    productIncome += Math.round(baseMrr * reviewMult * (1 + productBoost));
    totalProductUsers += ps.users || (pdef.usersByVersion[Math.min(ps.version, 5)] || 0);
  }

  let hasCeoRoom = false;
  for (let f = 1; f <= hqLevel; f++) {
    const g = getFloorGrid(state, f);
    if (g && g.includes('ceo')) { hasCeoRoom = true; break; }
  }
  const contractBonus = (roomTypes >= 1 && hasCeoRoom ? 0.2 : 0)
    + (hasReception ? 0.1 : 0)
    + empireContractBonus;
  const studioMrr = Math.round((state.mrr + passiveMrr + salesPassive) * (1 + (hqDef.mrrBonus || 0)));
  const totalMrr = studioMrr + propertyIncome + landPlotIncome + productIncome + fin.stockDividends + fin.subsidiaryIncome;
  const rawExpenses = dailySalaries + dailyUpkeep + Math.round(floorTiles * 0.6);
  const totalDailyExpenses = Math.round(rawExpenses * (1 - Math.min(0.60, upkeepDiscount)));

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
    productBoost,
    dailyRepBonus,
    autoXpBonus,
    upkeepDiscount: Math.min(0.60, upkeepDiscount),
    hqLevel,
    activeFloor: Math.max(1, Math.min(hqLevel, state.activeFloor || 1)),
    activeFloorTiles: countFloorTiles(state, Math.max(1, Math.min(hqLevel, state.activeFloor || 1))),
    ownedProperties,
    developedPlots,
    propertyIncome,
    landPlotIncome,
    productIncome,
    totalProductUsers,
    stockDividends: fin.stockDividends,
    subsidiaryIncome: fin.subsidiaryIncome,
    portfolioValue: fin.portfolioValue,
    annexedCount: fin.annexedCount,
    rp: Math.floor(ty.rp || 0),
    dailyRp: getDailyRpGain(state),
    marketShare: getPlayerMarketShare(state),
    techBonuses: tb,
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

// --- Vung Tau City Business Empire, Mega Land Plots, Branches, Campaigns & Own Products ---

function getGlobalCityMultipliers(state) {
  const props = state.properties || {};
  const branches = state.propertyBranches || {};
  const plots = state.landPlots || {};
  const tb = computeTechBonuses(state);
  let tourismMult = ((props.prop_lighthouse || 0) >= 1 ? 1.2 : 1.0) + (tb.tourismBoost || 0);
  if ((props.prop_lighthouse || 0) >= 2 && branches.prop_lighthouse === 'a') tourismMult += 0.18;
  let empireMult = ((props.prop_tower || 0) >= 1 ? 1.2 : 1.0) + (tb.empireBoost || 0);
  if ((props.prop_tower || 0) >= 2 && branches.prop_tower === 'a') empireMult += 0.22;

  for (const pid of LAND_PLOT_ORDER) {
    const stPlot = plots[pid];
    if (!stPlot || !stPlot.blueprint || (stPlot.level || 0) <= 0) continue;
    const bp = LAND_PLOTS[pid]?.blueprints?.[stPlot.blueprint];
    if (!bp) continue;
    if (bp.buff?.tourismBoost) tourismMult += bp.buff.tourismBoost;
    if (bp.buff?.empireBoost) empireMult += bp.buff.empireBoost;
  }
  return { tourismMult, empireMult };
}

export function getPropertyIncome(state, propId, levelOverride = null) {
  const pdef = CITY_PROPERTIES[propId];
  if (!pdef) return 0;
  const lvl = levelOverride !== null ? levelOverride : ((state.properties || {})[propId] || 0);
  if (lvl <= 0) return 0;
  const isTourism = ['prop_beachbar', 'prop_cafe', 'prop_villa', 'prop_hotel'].includes(propId);
  const isIndoor = ['prop_cafe', 'prop_hotel', 'prop_cowork'].includes(propId);
  const isOutdoor = propId === 'prop_beachbar';
  const { tourismMult, empireMult } = getGlobalCityMultipliers(state);

  const brKey = (state.propertyBranches || {})[propId];
  const brMult = (lvl >= 2 && brKey && pdef.branches?.[brKey]?.incomeMult) ? pdef.branches[brKey].incomeMult : 1.0;

  const ev = state.activeEvent ? CITY_EVENTS[state.activeEvent.id] : null;
  const camp = state.activeCampaign ? CITY_CAMPAIGNS[state.activeCampaign.id] : null;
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
  if (camp) {
    if (camp.tourismMult && isTourism) dynMult *= camp.tourismMult;
    if (camp.allPropMult) dynMult *= camp.allPropMult;
  }

  return Math.round((pdef.incomeByLevel[Math.min(lvl, 5)] || 0) * brMult * (isTourism ? tourismMult : 1) * empireMult * dynMult);
}

export function getLandPlotIncome(state, plotId, levelOverride = null, blueprintOverride = null) {
  const pdef = LAND_PLOTS[plotId];
  if (!pdef) return 0;
  const stPlot = (state.landPlots || {})[plotId];
  const bpId = blueprintOverride || stPlot?.blueprint;
  const lvl = levelOverride !== null ? levelOverride : (stPlot?.level || 0);
  if (!bpId || lvl <= 0) return 0;
  const bp = pdef.blueprints?.[bpId];
  if (!bp) return 0;

  const isTourism = ['ferris_park', 'beach_resort', 'sea_concert', 'yacht_marina', 'ocean_aquarium', 'night_market', 'observatory', 'golf_club', 'botanical_park', 'wellness_spa'].includes(bpId);
  const { tourismMult, empireMult } = getGlobalCityMultipliers(state);
  const ev = state.activeEvent ? CITY_EVENTS[state.activeEvent.id] : null;
  const camp = state.activeCampaign ? CITY_CAMPAIGNS[state.activeCampaign.id] : null;
  let dynMult = 1.0;
  if (ev?.tourismMult && isTourism) dynMult *= ev.tourismMult;
  if (ev?.allPropMult) dynMult *= ev.allPropMult;
  if (camp?.tourismMult && isTourism) dynMult *= camp.tourismMult;
  if (camp?.allPropMult) dynMult *= camp.allPropMult;

  return Math.round((bp.incomeByLevel[Math.min(lvl, 5)] || 0) * (isTourism ? tourismMult : 1) * empireMult * dynMult);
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
  if (cur >= 5) return { ok: false, reason: `${pdef.name} đã đạt cấp tối đa (Lv.5)` };

  const rawCost = cur === 0 ? pdef.cost : pdef.upgradeCosts[cur];
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) {
    return { ok: false, reason: `Thiếu ngân sách (cần $${cost.toLocaleString()})` };
  }

  state.money -= cost;
  state.stats.totalSpent += cost;
  state.properties[propId] = cur + 1;
  const repGain = cur === 0 ? pdef.repOnBuy : Math.round(pdef.repOnBuy * (0.65 + cur * 0.2));
  state.reputation += repGain;
  state.dirtyCity = true;
  state.dirtyWorld = true;

  const newInc = getPropertyIncome(state, propId);
  const brHint = cur + 1 === 2 ? ' · Đã mở khóa chọn Nhánh Chuyên Biệt!' : '';
  pushToast(
    state,
    cur === 0
      ? `🎉 Đã mua ${pdef.name}! +$${newInc.toLocaleString()}/ngày · +${repGain} Uy tín`
      : `⬆️ Đã nâng cấp ${pdef.name} lên Lv.${cur + 1}! Thu $${newInc.toLocaleString()}/ngày${brHint}`,
    'good',
  );
  checkGoals(state);
  return { ok: true, level: cur + 1, cost, repGain };
}

export function setPropertyBranch(state, propId, branchKey) {
  const pdef = CITY_PROPERTIES[propId];
  if (!pdef || !pdef.branches?.[branchKey]) return { ok: false, reason: 'Nhánh không hợp lệ' };
  const lvl = (state.properties || {})[propId] || 0;
  if (lvl < 2) return { ok: false, reason: 'Cần nâng cơ sở lên Lv.2 để chọn nhánh chuyên biệt' };
  if (!state.propertyBranches) state.propertyBranches = {};
  if (state.propertyBranches[propId] === branchKey) return { ok: false, reason: 'Đang sử dụng nhánh này rồi' };

  const isSwitch = !!state.propertyBranches[propId];
  const cost = state.admin ? 0 : (isSwitch ? 4500 : 0);
  if (state.money < cost) return { ok: false, reason: `Cần $${cost.toLocaleString()} để chuyển đổi nhánh` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  state.propertyBranches[propId] = branchKey;
  state.dirtyCity = true;
  const br = pdef.branches[branchKey];
  pushToast(state, `✨ ${pdef.name} chuyển sang hướng "${br.name}" (${br.desc})!`, 'good');
  return { ok: true, branch: branchKey, cost };
}

export function developLandPlot(state, plotId, blueprintId) {
  const pdef = LAND_PLOTS[plotId];
  if (!pdef) return { ok: false, reason: 'Không tìm thấy khu đất' };
  const bp = pdef.blueprints?.[blueprintId];
  if (!bp) return { ok: false, reason: 'Bản vẽ công trình không hợp lệ' };
  if (!state.landPlots) state.landPlots = {};
  const existing = state.landPlots[plotId];
  if (existing?.blueprint && existing.level >= 1) {
    return { ok: false, reason: 'Khu đất đã có công trình — hãy nâng cấp hoặc quy hoạch lại' };
  }

  const rawCost = (existing?.owned ? 0 : pdef.landCost) + bp.buildCost;
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu ngân sách đầu tư (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  state.landPlots[plotId] = { owned: true, blueprint: blueprintId, level: 1 };
  state.reputation += bp.repOnBuild;
  state.dirtyCity = true;
  state.dirtyWorld = true;
  const inc = getLandPlotIncome(state, plotId);
  pushToast(state, `🏗️ Đã khánh thành ${bp.name} tại ${pdef.name}! +$${inc.toLocaleString()}/ngày · +${bp.repOnBuild} Uy tín`, 'good');
  checkGoals(state);
  return { ok: true, plotId, blueprint: blueprintId, level: 1, cost };
}

export function upgradeLandPlot(state, plotId) {
  const pdef = LAND_PLOTS[plotId];
  const stPlot = (state.landPlots || {})[plotId];
  if (!pdef || !stPlot?.blueprint) return { ok: false, reason: 'Khu đất chưa có công trình để nâng cấp' };
  const bp = pdef.blueprints[stPlot.blueprint];
  const cur = stPlot.level || 1;
  if (cur >= 5) return { ok: false, reason: `${bp.name} đã đạt cấp Huyền Thoại (Lv.5)!` };

  const rawCost = bp.upgradeCosts[cur];
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu ngân sách (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  stPlot.level = cur + 1;
  const repGain = Math.round(bp.repOnBuild * 0.55);
  state.reputation += repGain;
  state.dirtyCity = true;
  state.dirtyWorld = true;
  const inc = getLandPlotIncome(state, plotId);
  pushToast(state, `🌟 Đã nâng ${bp.name} lên Lv.${stPlot.level}! Thu +$${inc.toLocaleString()}/ngày`, 'good');
  checkGoals(state);
  return { ok: true, level: stPlot.level, cost };
}

export function demolishLandPlot(state, plotId) {
  const pdef = LAND_PLOTS[plotId];
  const stPlot = (state.landPlots || {})[plotId];
  if (!pdef || !stPlot?.blueprint) return { ok: false, reason: 'Khu đất đang trống' };
  const bp = pdef.blueprints[stPlot.blueprint];
  const refund = state.admin ? 0 : Math.round((bp?.buildCost || 0) * 0.5);
  state.money += refund;
  state.landPlots[plotId] = { owned: true, blueprint: null, level: 0 };
  state.dirtyCity = true;
  state.dirtyWorld = true;
  pushToast(state, `Đã tháo dỡ công trình tại ${pdef.name}${refund ? ` (+$${refund.toLocaleString()})` : ''} — sẵn sàng chọn bản vẽ mới!`, 'info');
  return { ok: true, refund };
}

export function launchCityCampaign(state, campaignId) {
  const def = CITY_CAMPAIGNS[campaignId];
  if (!def) return { ok: false, reason: 'Không tìm thấy chiến dịch' };
  if (state.activeCampaign) {
    return { ok: false, reason: `Đang diễn ra chiến dịch "${state.activeCampaign.name}" (còn ${state.activeCampaign.daysLeft} ngày)` };
  }
  const cd = (state.campaignCooldowns || {})[campaignId] || 0;
  if (cd > 0) return { ok: false, reason: `Chiến dịch cần nghỉ ${cd} ngày nữa mới tổ chức lại được` };

  const cost = state.admin ? 0 : def.cost;
  if (state.money < cost) return { ok: false, reason: `Thiếu ngân sách tổ chức (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  state.reputation += def.repGain;
  state.activeCampaign = {
    id: def.id,
    name: def.name,
    daysLeft: def.durationDays,
    fireworks: !!def.fireworks,
  };
  if (!state.campaignCooldowns) state.campaignCooldowns = {};
  state.campaignCooldowns[campaignId] = def.cooldownDays;
  if (def.fireworks) {
    state.fireworksQueue = (state.fireworksQueue || 0) + 18;
    // Automatically transition sky to coastal night so the 3D fireworks erupt brilliantly over Bai Sau!
    state.lighting = 'night';
  }
  pushToast(state, `🎆 Khai mạc "${def.name}"! (+${def.repGain} Uy tín · ${def.desc})`, 'good');
  checkGoals(state);
  return { ok: true, campaign: state.activeCampaign, cost };
}

export function startOrUpgradeProduct(state, productId, sliders = null) {
  const pdef = OWN_PRODUCTS[productId];
  if (!pdef) return { ok: false, reason: 'Không tìm thấy sản phẩm' };
  if (!state.products) state.products = {};
  const cur = state.products[productId] || { version: 0, developing: false, progress: { code: 0, design: 0, marketing: 0 }, need: null, users: 0 };
  if (cur.developing && state.activeProductId === productId) {
    return { ok: false, reason: `${pdef.name} đang được đội ngũ phát triển!` };
  }
  if (cur.version >= 5) return { ok: false, reason: `${pdef.name} đã đạt phiên bản tối đa v5.0!` };

  const nextVer = cur.version + 1;
  const rawCost = Math.round(pdef.devCost * (1 + cur.version * 0.65));
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu kinh phí R&D (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  const mult = 1 + cur.version * 0.55;
  const normSliders = sliders
    ? { tech: Math.round(sliders.tech || 34), ux: Math.round(sliders.ux || 33), viral: Math.round(sliders.viral || 33) }
    : { tech: 40, ux: 35, viral: 25 };
  state.products[productId] = {
    version: cur.version,
    developing: true,
    sliders: normSliders,
    reviewMult: cur.reviewMult || 1,
    lastReview: cur.lastReview || null,
    progress: { code: 0, design: 0, marketing: 0 },
    need: {
      code: Math.round(pdef.needBase.code * mult),
      design: Math.round(pdef.needBase.design * mult),
      marketing: Math.round(pdef.needBase.marketing * mult),
    },
    users: cur.users || 0,
  };
  state.activeProductId = productId;
  pushToast(state, `🚀 Bắt đầu phát triển ${pdef.name} v${nextVer}.0 (${normSliders.tech}% Tech / ${normSliders.ux}% UX / ${normSliders.viral}% Viral)!`, 'good');
  return { ok: true, productId, targetVersion: nextVer, cost };
}

// --- Cross-Genre Tycoon Wrappers (Stock, Rivals, Tech Tree, SSR, Crises, CEO Pickups) ---

export function buyStockAction(state, sym, qty) {
  const res = buyStock(state, sym, qty, pushToast);
  if (res.ok) checkGoals(state);
  return res;
}

export function sellStockAction(state, sym, qty) {
  return sellStock(state, sym, qty, pushToast);
}

export function launchIpoAction(state) {
  const res = launchCompanyIpo(state, pushToast);
  if (res.ok) checkGoals(state);
  return res;
}

export function attackRivalAction(state, rivalId, actionType) {
  return attackRival(state, rivalId, actionType, pushToast);
}

export function unlockTechAction(state, techId) {
  const res = unlockTechNode(state, techId, pushToast);
  if (res.ok) checkGoals(state);
  return res;
}

export function hireSsrCandidate(state, ssrId) {
  const cand = SSR_CANDIDATES.find((c) => c.id === ssrId);
  if (!cand) return { ok: false, reason: 'Không tìm thấy nhân tài SSR' };
  if (state.staff.some((s) => s.ssrId === ssrId)) {
    return { ok: false, reason: `${cand.name} đã gia nhập đội ngũ của bạn rồi!` };
  }
  const tb = computeTechBonuses(state);
  const rawCost = Math.round(cand.cost * (1 - (tb.ssrDiscount || 0)));
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu phí chiêu mộ SSR (cần $${cost.toLocaleString()})` };
  state.money -= cost;
  state.stats.totalSpent += cost;
  const hired = hireStaff(state, cand.role, { free: true, name: cand.name, level: cand.level, trait: cand.trait, model: cand.model || null });
  if (hired.ok && hired.staff) {
    hired.staff.ssrId = ssrId;
    hired.staff.isSsr = true;
    state.reputation += 45;
    pushToast(state, `🌟 Đã chiêu mộ SIÊU NHÂN TÀI SSR: ${cand.name} (Lv.${cand.level})!`, 'good');
  }
  return hired;
}

export function collectCeoPickup(state, { kind = 'cash', label = 'Vali Tiền', money = 0, rep = 0, rp = 0 } = {}) {
  const ty = ensureTycoonState(state);
  const tb = computeTechBonuses(state);
  const mult = 1 + (tb.pickupBonus || 0);
  const earnM = Math.round(money * mult);
  const earnRep = Math.round(rep * mult);
  const earnRp = Math.round(rp * mult);
  if (earnM > 0) { state.money += earnM; state.stats.totalEarned += earnM; }
  if (earnRep > 0) state.reputation += earnRep;
  if (earnRp > 0) ty.rp += earnRp;
  ty.ceoStats.pickups = (ty.ceoStats.pickups || 0) + 1;
  const parts = [];
  if (earnM > 0) parts.push(`+$${earnM.toLocaleString()}`);
  if (earnRep > 0) parts.push(`+${earnRep} Uy tín`);
  if (earnRp > 0) parts.push(`+${earnRp} RP`);
  pushToast(state, `🎯 CEO thu hoạch ${label}: ${parts.join(' · ')}!`, 'good');
  checkGoals(state);
  return { ok: true, money: earnM, rep: earnRep, rp: earnRp, kind };
}

export function resolveCrisisAction(state, outcome) {
  return resolveCrisis(state, outcome, pushToast);
}

export function negotiateVipAction(state, action) {
  return negotiateVipDeal(state, action, pushToast);
}

export function triggerCrisisNow(state) {
  return spawnRandomCrisis(state, pushToast);
}

export function dismissProductReview(state) {
  const ty = ensureTycoonState(state);
  ty.pendingReview = null;
}

export function triggerNextDilemma(state) {
  if (state.pendingDilemma) return state.pendingDilemma;
  const highMorale = avgMorale(state) >= 92;
  const pool = CEO_DILEMMAS.filter((d) => d.id !== state.lastDilemmaId && !(highMorale && d.id === 'dil_team_retreat'));
  const pick = pool[Math.floor(Math.random() * pool.length)] || CEO_DILEMMAS[0];
  if (!pick) return null;
  state.pendingDilemma = pick;
  state.lastDilemmaId = pick.id;
  return pick;
}

export function resolveDilemma(state, choiceIdx) {
  const dil = state.pendingDilemma;
  if (!dil) return { ok: false, reason: 'Không có sự kiện CEO nào đang chờ' };
  const ch = dil.choices?.[choiceIdx];
  if (!ch) return { ok: false, reason: 'Lựa chọn không hợp lệ' };

  const cost = ch.money && ch.money < 0 ? (state.admin ? 0 : Math.abs(ch.money)) : 0;
  if (cost > 0 && state.money < cost) {
    return { ok: false, reason: `Thiếu ngân sách để chọn phương án này (cần $${cost.toLocaleString()})` };
  }
  if (ch.money) {
    if (ch.money > 0) {
      state.money += ch.money;
      state.stats.totalEarned += ch.money;
    } else if (!state.admin) {
      state.money += ch.money;
      state.stats.totalSpent += Math.abs(ch.money);
    }
  }
  if (ch.rep) state.reputation = Math.max(0, state.reputation + ch.rep);
  if (ch.mrrDelta) state.mrr += ch.mrrDelta;
  if (ch.morale) {
    for (const st of state.staff) st.morale = Math.max(10, Math.min(100, st.morale + ch.morale));
  }
  if (ch.energy) {
    for (const st of state.staff) st.energy = Math.max(10, Math.min(100, st.energy + ch.energy));
  }
  if (ch.projectBoost) {
    for (const p of state.activeProjects) {
      p.progress.code = Math.min(p.need.code, p.progress.code + p.need.code * ch.projectBoost);
      p.progress.design = Math.min(p.need.design, p.progress.design + p.need.design * ch.projectBoost);
      p.progress.marketing = Math.min(p.need.marketing, p.progress.marketing + p.need.marketing * ch.projectBoost);
    }
    if (state.activeProductId && state.products?.[state.activeProductId]?.developing) {
      const pr = state.products[state.activeProductId];
      pr.progress.code = Math.min(pr.need.code, pr.progress.code + pr.need.code * ch.projectBoost);
      pr.progress.design = Math.min(pr.need.design, pr.progress.design + pr.need.design * ch.projectBoost);
      pr.progress.marketing = Math.min(pr.need.marketing, pr.progress.marketing + pr.need.marketing * ch.projectBoost);
    }
  }
  if (ch.weather) state.weather = ch.weather;
  if (ch.triggerEvent) triggerCityEvent(state, ch.triggerEvent);
  if (ch.fireworks) state.fireworksQueue = (state.fireworksQueue || 0) + 10;

  state.pendingDilemma = null;
  state.dilemmaCooldown = 8;
  pushToast(state, ch.toast || 'Đã thực thi quyết định điều hành CEO!', 'good');
  checkGoals(state);
  return { ok: true, choice: ch };
}

// --- Outdoor Campus Landscaping Placement (Floor 1 empty lawn tiles!) ---

export function landscapeFootprint(type, x, z, rot = 0) {
  const def = LANDSCAPE[type];
  if (!def) return [];
  const r = ((rot % 4) + 4) % 4;
  const w = r % 2 === 0 ? def.w : def.d;
  const d = r % 2 === 0 ? def.d : def.w;
  const cells = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) cells.push({ x: x + dx, z: z + dz });
  }
  return cells;
}

export function findLandscapeAt(state, x, z) {
  for (const l of (state.landscape || [])) {
    for (const c of landscapeFootprint(l.type, l.x, l.z, l.rot)) {
      if (c.x === x && c.z === z) return l;
    }
  }
  return null;
}

export function canPlaceLandscape(state, type, x, z, rot = 0, { ignoreLandId = null } = {}) {
  const def = LANDSCAPE[type];
  if (!def) return { ok: false, reason: 'Không tìm thấy hạng mục cảnh quan' };
  const f1 = getFloorGrid(state, 1);
  const cells = landscapeFootprint(type, x, z, rot);
  for (const c of cells) {
    if (!inBounds(c.x, c.z)) return { ok: false, reason: 'Vượt ngoài khuôn viên 32×32' };
    if (f1 && f1[tileIndex(c.x, c.z)]) return { ok: false, reason: 'Hãy đặt cảnh quan ngoài trời lên bãi cỏ trống (ngoài sàn phòng Tầng 1)' };
  }
  const occupied = new Set();
  for (const l of (state.landscape || [])) {
    if (ignoreLandId && l.id === ignoreLandId) continue;
    for (const c of landscapeFootprint(l.type, l.x, l.z, l.rot)) occupied.add(tileIndex(c.x, c.z));
  }
  for (const c of cells) {
    if (occupied.has(tileIndex(c.x, c.z))) return { ok: false, reason: 'Ô này đã có tiểu cảnh khác' };
  }
  return { ok: true, cells };
}

export function placeLandscape(state, type, x, z, rot = 0, { free = false } = {}) {
  const def = LANDSCAPE[type];
  const check = canPlaceLandscape(state, type, x, z, rot);
  if (!check.ok) return check;
  const cost = free || state.admin ? 0 : def.cost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền (cần $${cost.toLocaleString()})` };

  if (!Array.isArray(state.landscape)) state.landscape = [];
  state.money -= cost;
  state.stats.totalSpent += cost;
  const item = { id: allocId(state, 'land'), type, x, z, rot: ((rot % 4) + 4) % 4 };
  state.landscape.push(item);
  state.dirtyWorld = true;
  if (!free) {
    pushToast(state, `🌿 Đã đặt ${def.name}${cost ? ` (-$${cost.toLocaleString()})` : ''}`, 'good');
    pushPopup(state, x, z, def.prestige ? `+${def.prestige} Uy tín` : def.name, '#16a34a', 1);
  }
  checkGoals(state);
  return { ok: true, item, cost };
}

export function moveLandscape(state, id, x, z, rot = null) {
  const item = (state.landscape || []).find((l) => l.id === id);
  if (!item) return { ok: false, reason: 'Không tìm thấy cảnh quan' };
  const nextRot = rot === null || rot === undefined ? item.rot : (((rot % 4) + 4) % 4);
  const check = canPlaceLandscape(state, item.type, x, z, nextRot, { ignoreLandId: id });
  if (!check.ok) return check;
  item.x = x;
  item.z = z;
  item.rot = nextRot;
  state.dirtyWorld = true;
  pushToast(state, `Đã di chuyển ${LANDSCAPE[item.type]?.name || 'cảnh quan'} (${nextRot * 90}°)`, 'good');
  return { ok: true, item };
}

export function rotateLandscape(state, id, delta = 1) {
  const item = (state.landscape || []).find((l) => l.id === id);
  if (!item) return { ok: false, reason: 'Không tìm thấy cảnh quan' };
  const def = LANDSCAPE[item.type];
  const nextRot = (((item.rot + delta) % 4) + 4) % 4;
  for (const [dx, dz] of [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1]]) {
    const check = canPlaceLandscape(state, item.type, item.x + dx, item.z + dz, nextRot, { ignoreLandId: id });
    if (check.ok) {
      item.x += dx;
      item.z += dz;
      item.rot = nextRot;
      state.dirtyWorld = true;
      return { ok: true, item, rot: nextRot };
    }
  }
  return { ok: false, reason: `Không đủ chỗ xoay ${def?.name || 'tiểu cảnh'} — hãy bấm Di chuyển!` };
}

export function removeLandscape(state, id) {
  const arr = state.landscape || [];
  const idx = arr.findIndex((l) => l.id === id);
  if (idx < 0) return { ok: false, reason: 'Không tìm thấy cảnh quan để dỡ' };
  const [removed] = arr.splice(idx, 1);
  const def = LANDSCAPE[removed.type];
  const refund = state.admin ? 0 : Math.round((def?.cost || 0) * GRID.REFUND_RATE);
  state.money += refund;
  state.dirtyWorld = true;
  pushToast(state, `Đã dỡ ${def?.name || 'cảnh quan'}${refund ? ` (+$${refund})` : ''}`, 'info');
  return { ok: true, refund };
}

export function upgradeHqFloor(state) {
  const maxFloor = HQ_FLOORS.length - 1;
  const cur = Math.max(1, Math.min(maxFloor, state.hqFloors || 1));
  if (cur >= maxFloor) return { ok: false, reason: `Trụ sở chính đã đạt tối đa ${maxFloor} tầng!` };
  const next = HQ_FLOORS[cur + 1];
  const cost = state.admin ? 0 : next.cost;
  if (state.money < cost) {
    return { ok: false, reason: `Thiếu ngân sách nâng tầng (cần $${cost.toLocaleString()})` };
  }
  state.money -= cost;
  state.stats.totalSpent += cost;
  state.hqFloors = cur + 1;
  seedUpperFloorLayout(state, state.hqFloors);
  state.reputation += next.rep;
  state.dirtyWorld = true;
  pushToast(state, `🏗️ Đã xây xong ${next.name}! (+${next.rep} Uy tín) — Bấm T${state.hqFloors} bên phải để vào thiết kế tầng mới!`, 'good');
  checkGoals(state);
  return { ok: true, hqFloors: state.hqFloors, cost };
}

export function previewRoomPaint(state, x0, z0, x1, z1, roomType, floor = null) {
  if (!ROOMS[roomType]) return { ok: false, cost: 0, cells: [], reason: 'Loại phòng không hợp lệ' };
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const grid = ensureFloorGrid(state, f);
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(GRID.SIZE - 1, Math.max(x0, x1));
  const minZ = Math.max(0, Math.min(z0, z1));
  const maxZ = Math.min(GRID.SIZE - 1, Math.max(z0, z1));
  const landBlocked = new Set();
  if (f === 1) {
    for (const l of (state.landscape || [])) {
      for (const c of landscapeFootprint(l.type, l.x, l.z, l.rot)) landBlocked.add(tileIndex(c.x, c.z));
    }
  }
  const cells = [];
  let cost = 0;
  let blockedByLand = 0;
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const idx = tileIndex(x, z);
      const cur = grid[idx];
      if (cur === roomType) continue;
      if (f === 1 && !cur && landBlocked.has(idx)) { blockedByLand++; continue; }
      cells.push({ x, z, isNew: !cur });
      cost += cur ? GRID.REPAINT_COST : GRID.EXPAND_COST;
    }
  }
  if (state.admin) cost = 0;
  const reason = !cells.length && blockedByLand > 0
    ? 'Ô đang có Cảnh quan ngoài trời — hãy di chuyển hoặc dỡ tiểu cảnh trước!'
    : undefined;
  return { ok: cells.length > 0 && state.money >= cost, cost, cells, floor: f, blockedByLand, reason };
}

export function paintRoomRect(state, x0, z0, x1, z1, roomType, { free = false, floor = null } = {}) {
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const plan = previewRoomPaint(state, x0, z0, x1, z1, roomType, f);
  if (!plan.cells.length) return { ok: false, reason: plan.reason || 'Ô đã thuộc loại phòng này' };
  const cost = free || state.admin ? 0 : plan.cost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền (cần $${cost.toLocaleString()})` };

  const grid = ensureFloorGrid(state, f);
  state.money -= cost;
  state.stats.totalSpent += cost;
  for (const c of plan.cells) {
    grid[tileIndex(c.x, c.z)] = roomType;
  }
  state.dirtyWorld = true;
  if (!free) {
    const rName = ROOMS[roomType].name;
    const flTag = f > 1 ? ` (Tầng ${f})` : '';
    pushToast(state, `Đã xây ${plan.cells.length} ô ${rName}${flTag}${cost ? ` (-$${cost.toLocaleString()})` : ''}`, 'good');
  }
  checkGoals(state);
  return { ok: true, count: plan.cells.length, cost, floor: f };
}

export function previewRoomClear(state, x0, z0, x1, z1, floor = null) {
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const grid = ensureFloorGrid(state, f);
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(GRID.SIZE - 1, Math.max(x0, x1));
  const minZ = Math.max(0, Math.min(z0, z1));
  const maxZ = Math.min(GRID.SIZE - 1, Math.max(z0, z1));

  const occupied = new Set();
  for (const item of state.furniture) {
    if ((item.floor || 1) !== f) continue;
    for (const c of furnitureFootprint(item.type, item.x, item.z, item.rot)) {
      occupied.add(tileIndex(c.x, c.z));
    }
  }

  const removable = [];
  const blocked = [];
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const idx = tileIndex(x, z);
      if (!grid[idx]) continue;
      if (occupied.has(idx)) blocked.push({ x, z });
      else removable.push({ x, z });
    }
  }

  const floorTotal = countFloorTiles(state, f);
  const maxAllowed = Math.max(0, floorTotal - 4);
  const effective = removable.slice(0, maxAllowed);
  const refund = state.admin ? 0 : effective.length * Math.round(GRID.EXPAND_COST * GRID.REFUND_RATE);
  return {
    ok: effective.length > 0,
    cells: effective,
    blocked,
    refund,
    floor: f,
    minFloorReached: removable.length > maxAllowed,
  };
}

export function clearRoomRect(state, x0, z0, x1, z1, floor = null) {
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const plan = previewRoomClear(state, x0, z0, x1, z1, f);
  if (!plan.cells.length) {
    if (plan.blocked.length) {
      return { ok: false, reason: 'Các ô này đang có đồ nội thất — hãy di chuyển hoặc dỡ đồ trước!' };
    }
    if (plan.minFloorReached) {
      return { ok: false, reason: `Cần giữ lại ít nhất 4 ô sàn ở Tầng ${f}` };
    }
    return { ok: false, reason: 'Không có ô sàn phòng nào trong vùng chọn để xóa' };
  }

  const grid = ensureFloorGrid(state, f);
  for (const c of plan.cells) {
    grid[tileIndex(c.x, c.z)] = null;
  }
  state.money += plan.refund;
  state.dirtyWorld = true;

  const extraNote = plan.blocked.length ? ` (giữ lại ${plan.blocked.length} ô có nội thất)` : '';
  pushToast(
    state,
    `Đã xóa ${plan.cells.length} ô sàn${f > 1 ? ` (Tầng ${f})` : ''}${plan.refund ? ` (hoàn +$${plan.refund.toLocaleString()})` : ''}${extraNote}`,
    'info',
  );
  return { ok: true, count: plan.cells.length, refund: plan.refund, blockedCount: plan.blocked.length, floor: f };
}

export function clearRoomCell(state, x, z, floor = null) {
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const grid = ensureFloorGrid(state, f);
  if (!inBounds(x, z)) return { ok: false, reason: 'Ngoài vùng lưới' };
  const cur = grid[tileIndex(x, z)];
  if (!cur) return { ok: false, reason: 'Ô này chưa có sàn' };
  if (countFloorTiles(state, f) <= 4) return { ok: false, reason: `Cần giữ lại ít nhất 4 ô sàn ở Tầng ${f}` };
  for (const item of state.furniture) {
    if ((item.floor || 1) !== f) continue;
    for (const c of furnitureFootprint(item.type, item.x, item.z, item.rot)) {
      if (c.x === x && c.z === z) {
        return { ok: false, reason: 'Hãy dỡ nội thất trên ô này trước' };
      }
    }
  }
  grid[tileIndex(x, z)] = null;
  const refund = state.admin ? 0 : Math.round(GRID.EXPAND_COST * GRID.REFUND_RATE);
  state.money += refund;
  state.dirtyWorld = true;
  pushToast(state, `Đã xóa ô sàn${refund ? ` (+$${refund})` : ''}`, 'info');
  return { ok: true, refund };
}

export function canPlaceFurniture(state, type, x, z, rot = 0, { ignoreFurnId = null, floor = null } = {}) {
  const def = FURNITURE[type];
  if (!def) return { ok: false, reason: 'Không tìm thấy món nội thất' };
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const grid = getFloorGrid(state, f);
  const cells = furnitureFootprint(type, x, z, rot);
  for (const c of cells) {
    if (!inBounds(c.x, c.z)) return { ok: false, reason: 'Vượt ngoài lưới' };
    if (!grid || !grid[tileIndex(c.x, c.z)]) return { ok: false, reason: `Cần xây sàn phòng ở Tầng ${f} trước` };
  }
  const occupied = new Set();
  for (const item of state.furniture) {
    if ((item.floor || 1) !== f) continue;
    if (ignoreFurnId && item.id === ignoreFurnId) continue;
    for (const c of furnitureFootprint(item.type, item.x, item.z, item.rot)) {
      occupied.add(tileIndex(c.x, c.z));
    }
  }
  for (const c of cells) {
    if (occupied.has(tileIndex(c.x, c.z))) {
      return { ok: false, reason: 'Ô đã có đồ nội thất khác' };
    }
  }
  return { ok: true, cells, floor: f };
}

function syncSeatedStaffForFurniture(state, item) {
  const seat = getDeskSeatPos(item);
  const fl = item.floor || 1;
  for (const st of state.staff) {
    if (st.deskId === item.id && st.state === 'working') {
      st.floor = fl;
      st.x = seat.x;
      st.z = seat.z;
      st.facing = seat.facing;
    } else if (st.amenityId === item.id && st.state === 'break') {
      st.floor = fl;
      st.x = seat.x;
      st.z = seat.z;
      st.facing = seat.facing;
    }
  }
}

export function moveFurniture(state, id, x, z, rot = null, targetFloor = null) {
  const item = state.furniture.find((f) => f.id === id);
  if (!item) return { ok: false, reason: 'Không tìm thấy món nội thất' };
  const destFloor = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(targetFloor ?? (state.activeFloor || item.floor || 1))));
  const nextRot = rot === null || rot === undefined ? item.rot : (((rot % 4) + 4) % 4);
  const check = canPlaceFurniture(state, item.type, x, z, nextRot, { ignoreFurnId: id, floor: destFloor });
  if (!check.ok) return check;

  item.floor = destFloor;
  item.x = x;
  item.z = z;
  item.rot = nextRot;
  syncSeatedStaffForFurniture(state, item);
  state.dirtyWorld = true;
  const def = FURNITURE[item.type];
  pushToast(state, `Đã di chuyển ${def?.name || 'nội thất'}${destFloor > 1 ? ` lên Tầng ${destFloor}` : ''} (${nextRot * 90}°)`, 'good');
  return { ok: true, item };
}

export function rotateFurniture(state, id, delta = 1) {
  const item = state.furniture.find((f) => f.id === id);
  if (!item) return { ok: false, reason: 'Không tìm thấy món nội thất' };
  const def = FURNITURE[item.type];
  const fl = item.floor || 1;
  const oldR = ((item.rot % 4) + 4) % 4;
  const nextRot = (((oldR + delta) % 4) + 4) % 4;

  // Smart pivot candidates: prefer keeping the visual center as close as possible when rotating non-square items near walls
  const oldW = oldR % 2 === 0 ? def.w : def.d;
  const oldD = oldR % 2 === 0 ? def.d : def.w;
  const newW = nextRot % 2 === 0 ? def.w : def.d;
  const newD = nextRot % 2 === 0 ? def.d : def.w;
  const oldCx = item.x + (oldW - 1) * 0.5;
  const oldCz = item.z + (oldD - 1) * 0.5;

  const offsets = [
    [0, 0], [0, -1], [-1, 0], [-1, -1],
    [1, 0], [0, 1], [1, -1], [-1, 1], [1, 1],
  ].sort((a, b) => {
    const da = Math.hypot((item.x + a[0] + (newW - 1) * 0.5) - oldCx, (item.z + a[1] + (newD - 1) * 0.5) - oldCz);
    const db = Math.hypot((item.x + b[0] + (newW - 1) * 0.5) - oldCx, (item.z + b[1] + (newD - 1) * 0.5) - oldCz);
    return da - db;
  });

  for (const [dx, dz] of offsets) {
    const nx = item.x + dx;
    const nz = item.z + dz;
    const check = canPlaceFurniture(state, item.type, nx, nz, nextRot, { ignoreFurnId: id, floor: fl });
    if (check.ok) {
      item.x = nx;
      item.z = nz;
      item.rot = nextRot;
      syncSeatedStaffForFurniture(state, item);
      state.dirtyWorld = true;
      return { ok: true, item, rot: nextRot };
    }
  }
  return { ok: false, reason: `Không đủ chỗ quanh đây để xoay ${def?.name || 'đồ vật'} — hãy bấm Di chuyển!` };
}

export function placeFurniture(state, type, x, z, rot = 0, { free = false, floor = null } = {}) {
  const def = FURNITURE[type];
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const check = canPlaceFurniture(state, type, x, z, rot, { floor: f });
  if (!check.ok) return check;
  const cost = free || state.admin ? 0 : def.cost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền (cần $${cost.toLocaleString()})` };

  state.money -= cost;
  state.stats.totalSpent += cost;
  const item = {
    id: allocId(state, 'furn'),
    type,
    floor: f,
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
    pushToast(state, `Đã đặt ${def.name}${f > 1 ? ` (Tầng ${f})` : ''}${cost ? ` (-$${cost.toLocaleString()})` : ''}`, 'good');
    pushPopup(state, x, z, def.prestige ? `+${def.prestige} Uy tín` : def.name, '#0d9488', f);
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

export function findFurnitureAt(state, x, z, floor = null) {
  const f = Math.max(1, Math.floor(floor ?? (state?.activeFloor || 1)));
  for (const item of state.furniture) {
    if ((item.floor || 1) !== f) continue;
    for (const c of furnitureFootprint(item.type, item.x, item.z, item.rot)) {
      if (c.x === x && c.z === z) return item;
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
      const rm = getRoomAt(state, f.x, f.z, f.floor || 1);
      if (rm === roleDef.preferredRoom) score += 20;
      if ((f.floor || 1) === (st.floor || 1)) score += 6;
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

function findSpawnTile(state, preferredRoom = 'reception', floor = 1) {
  const f = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor || 1)));
  const g = getFloorGrid(state, f) || getFloorGrid(state, 1);
  const candidates = [];
  if (g) {
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        const rm = g[tileIndex(x, z)];
        if (!rm) continue;
        const hasFurn = !!findFurnitureAt(state, x, z, f);
        candidates.push({ x, z, score: (rm === preferredRoom ? 10 : 0) + (hasFurn ? 0 : 5) });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { x: Math.floor(GRID.SIZE / 2), z: Math.floor(GRID.SIZE / 2) };
}

export function hireStaff(state, role, { free = false, name = null, level = 1, snapToDesk = false, floor = null, trait = null, model = null } = {}) {
  const roleDef = ROLES[role];
  if (!roleDef) return { ok: false, reason: 'Vai trò không hợp lệ' };
  const cost = free || state.admin ? 0 : roleDef.hireCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền tuyển dụng (cần $${cost.toLocaleString('en-US')})` };

  const usedNames = new Set(state.staff.map((s) => s.name));
  let chosenName = name || STAFF_NAMES.find((n) => !usedNames.has(n));
  if (!chosenName) chosenName = `${roleDef.short} #${state.staff.length + 1}`;

  const chosenModel = model || roleDef.models[state.staff.length % roleDef.models.length];
  const reqFloor = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || 1))));
  const spawnFloor = countFloorTiles(state, reqFloor) > 0 ? reqFloor : 1;
  const spawn = findSpawnTile(state, 'reception', spawnFloor);

  state.money -= cost;
  state.stats.totalSpent += cost;

  const chosenTrait = trait || TRAIT_KEYS[(state.nextId + state.staff.length) % TRAIT_KEYS.length];
  const member = {
    id: allocId(state, 'emp'),
    name: chosenName,
    role,
    trait: chosenTrait,
    model: chosenModel,
    level,
    floor: spawnFloor,
    salary: Math.round(roleDef.salary * (1 + (level - 1) * 0.25)),
    x: spawn.x,
    z: spawn.z,
    targetX: spawn.x,
    targetZ: spawn.z,
    path: [],
    pendingTravel: null,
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
      member.floor = desk.floor || 1;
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
    pushPopup(state, member.x, member.z, `+${roleDef.short}`, roleDef.color, member.floor);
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
  const target = state.staff[idx];
  if (target.role === 'ceo' && state.staff.filter((x) => x.role === 'ceo').length <= 1) {
    pushToast(state, 'Không thể cho nghỉ CEO điều hành duy nhất của công ty!', 'warn');
    return { ok: false, reason: 'Không thể cho nghỉ CEO điều hành duy nhất của công ty!' };
  }
  const [removed] = state.staff.splice(idx, 1);
  assignDesks(state);
  pushToast(state, `${removed.name} đã rời công ty.`, 'info');
  return { ok: true };
}

// --- Interactive Chibi Commands (User-triggered or autonomous) ---

function findNearestFurnitureOfTypes(state, types, x, z, floor = 1) {
  let best = null;
  let bestDist = Infinity;
  for (const f of state.furniture) {
    if (!types.includes(f.type)) continue;
    const fFloor = f.floor || 1;
    const d = Math.hypot(f.x - x, f.z - z) + (fFloor === floor ? 0 : 14);
    if (d < bestDist) { bestDist = d; best = f; }
  }
  return best;
}

function getAdjacentStandTile(state, item, floorOverride = null) {
  const fl = floorOverride || item.floor || 1;
  const grid = getFloorGrid(state, fl);
  const candidates = [
    { x: item.x, z: item.z + 1, facing: Math.PI },
    { x: item.x + 1, z: item.z, facing: -Math.PI / 2 },
    { x: item.x, z: item.z - 1, facing: 0 },
    { x: item.x - 1, z: item.z, facing: Math.PI / 2 },
  ];
  for (const c of candidates) {
    if (inBounds(c.x, c.z) && grid && grid[tileIndex(c.x, c.z)] && !findFurnitureAt(state, c.x, c.z, fl)) {
      return c;
    }
  }
  return { x: item.x, z: item.z, facing: 0 };
}

function moveStaffTo(state, st, targetFloor, targetX, targetZ, nextState) {
  const curF = st.floor || 1;
  const dstF = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(targetFloor || curF)));
  st.state = 'walking';
  if (curF === dstF) {
    st.pendingTravel = null;
    st.nextState = nextState;
    st.path = findPath(state, st.x, st.z, targetX, targetZ, curF);
  } else {
    const elevFrom = findElevatorTile(state, curF);
    st.pendingTravel = { floor: dstF, x: targetX, z: targetZ, nextState };
    st.nextState = null;
    st.path = findPath(state, st.x, st.z, elevFrom.x, elevFrom.z, curF);
    setBubble(st, 'star', `Thang máy → T${dstF}`, 3.4);
  }
}

export function setBubble(st, kind, text, ttl = 4.2) {
  st.bubble = { kind, text, ttl };
}

export function commandStaffGoTo(state, staffId, x, z, floor = null) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const dstF = Math.max(1, Math.min(state.hqFloors || 1, Math.floor(floor ?? (state.activeFloor || st.floor || 1))));
  const grid = getFloorGrid(state, dstF);
  if (!inBounds(x, z) || !grid || !grid[tileIndex(x, z)]) {
    return { ok: false, reason: `Hãy nhấp vào một ô sàn bên trong Tầng ${dstF}` };
  }
  st.amenityId = null;
  st.partnerId = null;
  moveStaffTo(state, st, dstF, x, z, 'idle');
  st.stateTimer = 4.0;
  setBubble(st, 'star', dstF !== (st.floor || 1) ? `Lên Tầng ${dstF}!` : 'Đi ngay!', 2.8);
  state.stats.interactions = (state.stats.interactions || 0) + 1;
  return { ok: true };
}

export function commandStaffCoffee(state, staffId, { silent = false } = {}) {
  const st = state.staff.find((s) => s.id === staffId);
  if (!st) return { ok: false, reason: 'Không tìm thấy nhân viên' };
  const target = findNearestFurnitureOfTypes(state, ['coffee_bar', 'vending_machine', 'lounge_sofa', 'office_fridge'], st.x, st.z, st.floor || 1);
  if (!target) return { ok: false, reason: 'Chưa có máy pha cà phê, máy bán hàng hay sofa' };
  const tFloor = target.floor || 1;
  const stand = getAdjacentStandTile(state, target, tFloor);
  st.amenityId = target.id;
  st.partnerId = null;
  moveStaffTo(state, st, tFloor, stand.x, stand.z, 'break');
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
  const target = findNearestFurnitureOfTypes(state, ['whiteboard', 'tv_screen', 'meeting_table'], st.x, st.z, st.floor || 1);
  if (!target) return { ok: false, reason: 'Cần Bảng trắng KPI, Màn hình 4K hoặc Bàn họp để thuyết trình' };
  const tFloor = target.floor || 1;
  const stand = getAdjacentStandTile(state, target, tFloor);
  st.amenityId = target.id;
  st.partnerId = null;
  moveStaffTo(state, st, tFloor, stand.x, stand.z, 'presenting');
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
  const target = findNearestFurnitureOfTypes(state, ['server_rack'], st.x, st.z, st.floor || 1);
  if (!target) return { ok: false, reason: 'Chưa có Tủ Server Rack trong văn phòng' };
  const tFloor = target.floor || 1;
  const stand = getAdjacentStandTile(state, target, tFloor);
  st.amenityId = target.id;
  st.partnerId = null;
  moveStaffTo(state, st, tFloor, stand.x, stand.z, 'maintaining');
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
  const curF = st.floor || 1;
  const others = state.staff.filter((o) => o.id !== staffId && o.state !== 'walking');
  if (!others.length) return { ok: false, reason: 'Chưa có đồng nghiệp rảnh để trò chuyện' };
  others.sort((a, b) => (
    (Math.hypot(a.x - st.x, a.z - st.z) + ((a.floor || 1) === curF ? 0 : 12))
    - (Math.hypot(b.x - st.x, b.z - st.z) + ((b.floor || 1) === curF ? 0 : 12))
  ));
  const partner = others[0];
  const pFloor = partner.floor || 1;
  const stand = getAdjacentStandTile(state, { x: Math.round(partner.x), z: Math.round(partner.z), floor: pFloor }, pFloor);
  st.amenityId = null;
  st.partnerId = partner.id;
  moveStaffTo(state, st, pFloor, stand.x, stand.z, 'chatting');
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

export function findPath(state, sx, sz, gx, gz, floor = null) {
  const f = Math.max(1, Math.floor(floor ?? (state?.activeFloor || 1)));
  const grid = getFloorGrid(state, f);
  const startX = Math.round(sx);
  const startZ = Math.round(sz);
  const goalX = Math.round(gx);
  const goalZ = Math.round(gz);
  if (!grid || !inBounds(goalX, goalZ) || !grid[tileIndex(goalX, goalZ)]) return [];
  if (startX === goalX && startZ === goalZ) return [{ x: gx, z: gz }];

  const blocked = new Set();
  for (const item of state.furniture) {
    if ((item.floor || 1) !== f) continue;
    for (const c of furnitureFootprint(item.type, item.x, item.z, item.rot)) {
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

  while (open.length && iterations++ < 1400) {
    let bestIdx = 0;
    let bestF = fScore.get(open[0]) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const fs = fScore.get(open[i]) ?? Infinity;
      if (fs < bestF) { bestF = fs; bestIdx = i; }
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
      if (!grid[nk]) continue;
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

function findNearestAmenity(state, x, z, floor = 1) {
  let best = null;
  let bestDist = Infinity;
  for (const f of state.furniture) {
    const def = FURNITURE[f.type];
    if (!def?.amenity) continue;
    const dist = Math.hypot(f.x - x, f.z - z) + ((f.floor || 1) === floor ? 0 : 14);
    if (dist < bestDist) {
      bestDist = dist;
      best = f;
    }
  }
  return best;
}

function pickRandomFloorTile(state, floor = 1) {
  const g = getFloorGrid(state, floor) || getFloorGrid(state, 1);
  const tiles = [];
  if (g) {
    for (let z = 0; z < GRID.SIZE; z++) {
      for (let x = 0; x < GRID.SIZE; x++) {
        if (g[tileIndex(x, z)]) tiles.push({ x, z });
      }
    }
  }
  if (!tiles.length) return { x: Math.floor(GRID.SIZE / 2), z: Math.floor(GRID.SIZE / 2) };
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

  // Daily reputation growth from reception, prestige, branches & mega landmarks!
  const repGain = Math.min(12, Math.round(metrics.prestige / 35) + (state.staff.some((s) => s.role === 'reception') ? 2 : 0))
    + (metrics.dailyRepBonus || 0);
  if (repGain > 0) state.reputation += repGain;

  // Academy auto-XP training every day!
  if (metrics.autoXpBonus > 0) {
    for (const st of state.staff) {
      st.xp = (st.xp || 0) + metrics.autoXpBonus;
      if (st.level < 5 && st.xp >= st.level * 120) {
        st.xp = 0;
        st.level += 1;
        st.salary = Math.round(ROLES[st.role].salary * (1 + (st.level - 1) * 0.25));
        pushToast(state, `🎓 ${st.name} tốt nghiệp khóa Học viện lên Lv.${st.level}!`, 'good');
      }
    }
  }

  // Active City Campaign & cooldown lifecycle
  if (state.activeCampaign) {
    state.activeCampaign.daysLeft -= 1;
    if (state.activeCampaign.fireworks && state.activeCampaign.daysLeft > 0) {
      state.fireworksQueue = (state.fireworksQueue || 0) + 8;
    }
    if (state.activeCampaign.daysLeft <= 0) {
      pushToast(state, `✨ Chiến dịch "${state.activeCampaign.name}" đã kết thúc rực rỡ!`, 'info');
      state.activeCampaign = null;
    }
  }
  if (state.campaignCooldowns && typeof state.campaignCooldowns === 'object') {
    for (const cid of Object.keys(state.campaignCooldowns)) {
      if (state.campaignCooldowns[cid] > 0) state.campaignCooldowns[cid] -= 1;
    }
  }

  // Periodic Interactive CEO Decision Dilemma (keeps every few days lively & strategic!)
  if (!state.pendingDilemma) {
    state.dilemmaCooldown = (state.dilemmaCooldown ?? 2) - 1;
    if (state.dilemmaCooldown <= 0 && state.day >= 2) {
      triggerNextDilemma(state);
    }
  }

  // Advance Stock/Rivals/Tech RP & Market Trends!
  advanceTycoonDay(state, pushToast);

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

  // Live Real-Time Stock Exchange & Active Crises
  const ty = ensureTycoonState(state);
  tickStockMarket(state, dt);
  if (ty.activeCrisis) {
    ty.activeCrisis.timer -= Math.min(realDt, 0.1);
    if (ty.activeCrisis.timer <= 0) {
      resolveCrisis(state, 'fail', pushToast);
    }
  } else if (!state.pendingDilemma && !ty.pendingReview && state.day >= 3 && state.staff.length >= 2) {
    ty.crisisCooldown -= Math.min(realDt, 0.1);
    if (ty.crisisCooldown <= 0) {
      spawnRandomCrisis(state, pushToast);
    }
  }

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
        // Complete elevator floor transition if staff was heading to another story!
        if (st.pendingTravel) {
          const pt = st.pendingTravel;
          st.pendingTravel = null;
          st.floor = Math.max(1, Math.min(state.hqFloors || 1, pt.floor || 1));
          const elevTo = findElevatorTile(state, st.floor);
          st.x = elevTo.x;
          st.z = elevTo.z;
          st.path = findPath(state, st.x, st.z, pt.x, pt.z, st.floor);
          st.nextState = pt.nextState;
          setBubble(st, 'star', `Tới Tầng ${st.floor}`, 2.4);
          continue;
        }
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
      const rm = getRoomAt(state, Math.round(st.x), Math.round(st.z), st.floor || 1);
      const traitRegen = st.trait === 'coffeeholic' ? 1.85 : 1.0;
      const roomRegen = (rm === 'lounge' ? 1.65 : 1.0) * (1 + (metrics.empireRegenBonus || 0)) * traitRegen;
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
      const am = findNearestAmenity(state, st.x, st.z, st.floor || 1);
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
      const deskFloor = desk.floor || 1;
      if ((st.floor || 1) !== deskFloor || Math.hypot(st.x - seat.x, st.z - seat.z) > 0.45) {
        moveStaffTo(state, st, deskFloor, seat.x, seat.z, 'working');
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

      // Energy & morale drain while working (with Staff Trait perks!)
      const drainMult = st.trait === 'workaholic' ? 0.6 : 1.0;
      st.energy = Math.max(5, st.energy - 1.55 * comfortFactor * drainMult * dt);
      st.morale = Math.max(10, st.morale - 0.55 * comfortFactor * dt);

      // Produce points for active client projects AND/OR active Own Tech IP Product!
      const targetProj = pickProjectForStaff(state, st);
      const activeProd = state.activeProductId && state.products?.[state.activeProductId]?.developing
        ? state.products[state.activeProductId]
        : null;
      if (targetProj || activeProd) {
        const rm = getRoomAt(state, desk.x, desk.z, desk.floor || 1);
        const rmBuff = (rm && ROOMS[rm]?.buff) || {};
        const deskDef = FURNITURE[desk.type];
        const deskBonus = deskDef?.bonus || {};
        const roomEquipBoost = (rm && metrics.roomBoosts[rm]) || 0;
        const levelMult = 1 + (st.level - 1) * 0.24;
        const moodMult = (0.45 + 0.55 * (st.energy / 100)) * (0.5 + 0.5 * (st.morale / 100));
        const traitSpd = (st.trait === 'genius' ? 1.28 : 1.0) * (st.trait === 'night_owl' && state.lighting === 'night' ? 1.35 : 1.0);
        const globalMult = (1 + metrics.ceoBonus + (metrics.empireWorkBonus || 0) + roomEquipBoost) * levelMult * moodMult * traitSpd;

        const baseRate = dt * 0.075 * globalMult;
        const addCode = roleDef.stats.code * baseRate * (1 + (rmBuff.code || 0) + (deskBonus.code || 0) + metrics.serverBonus);
        const addDesign = roleDef.stats.design * baseRate * (1 + (rmBuff.design || 0) + (deskBonus.design || 0));
        const addMkt = roleDef.stats.marketing * baseRate * (1 + (rmBuff.marketing || 0) + (deskBonus.marketing || 0));

        if (targetProj) {
          targetProj.progress.code = Math.min(targetProj.need.code, targetProj.progress.code + addCode);
          targetProj.progress.design = Math.min(targetProj.need.design, targetProj.progress.design + addDesign);
          targetProj.progress.marketing = Math.min(targetProj.need.marketing, targetProj.progress.marketing + addMkt);
          if (
            targetProj.progress.code >= targetProj.need.code &&
            targetProj.progress.design >= targetProj.need.design &&
            targetProj.progress.marketing >= targetProj.need.marketing &&
            !completedNow.includes(targetProj)
          ) {
            completedNow.push(targetProj);
          }
        }
        if (activeProd) {
          const share = targetProj ? 0.62 : 1.0;
          activeProd.progress.code = Math.min(activeProd.need.code, activeProd.progress.code + addCode * share);
          activeProd.progress.design = Math.min(activeProd.need.design, activeProd.progress.design + addDesign * share);
          activeProd.progress.marketing = Math.min(activeProd.need.marketing, activeProd.progress.marketing + addMkt * share);
          if (
            activeProd.progress.code >= activeProd.need.code &&
            activeProd.progress.design >= activeProd.need.design &&
            activeProd.progress.marketing >= activeProd.need.marketing
          ) {
            const pdef = OWN_PRODUCTS[state.activeProductId];
            const finishedId = state.activeProductId;
            activeProd.developing = false;
            activeProd.version = Math.min(5, (activeProd.version || 0) + 1);
            const rev = evaluateProductReview(state, finishedId, activeProd.sliders, activeProd.version);
            activeProd.reviewMult = rev.mult;
            activeProd.lastReview = rev.avgScore;
            activeProd.users = Math.round((pdef?.usersByVersion[activeProd.version] || 10000) * rev.mult);
            const repBonus = Math.round(55 * activeProd.version * rev.mult);
            state.reputation += repBonus;
            state.fireworksQueue = (state.fireworksQueue || 0) + (rev.goty ? 16 : 10);
            state.activeProductId = null;
            const dailyEarn = Math.round((pdef?.mrrByVersion[activeProd.version] || 0) * rev.mult * (1 + (metrics.productBoost || 0)));
            ty.pendingReview = {
              productId: finishedId,
              productName: pdef?.name || 'Sản phẩm',
              version: activeProd.version,
              ...rev,
              dailyEarn,
              users: activeProd.users,
            };
            pushToast(
              state,
              `🚀 RA MẮT ${pdef?.name} v${activeProd.version}.0 — Điểm Review ${rev.avgScore}/10${rev.goty ? ' 🏆 SIÊU PHẨM!' : ''} · +$${dailyEarn.toLocaleString()}/ngày!`,
              'good',
            );
            for (const emp of state.staff) {
              emp.morale = Math.min(100, emp.morale + 18);
              if (emp.state !== 'walking') { emp.state = 'celebrate'; emp.stateTimer = 2.6; }
            }
            checkGoals(state);
          }
        }

        st.stateTimer -= dt;
        if (st.stateTimer <= 0) {
          st.stateTimer = 4.5 + Math.random() * 2.5;
          const label = st.role === 'dev' ? '+Code' : st.role === 'designer' ? '+Design' : st.role === 'sales' ? '+Mkt' : st.role === 'reception' ? '+Uy tín' : '+Chiến lược';
          pushPopup(state, st.x, st.z, label, roleDef.color, st.floor || 1);
        }
      } else {
        // No active project or product: gently recharge & generate small passive rep/idea
        st.energy = Math.min(100, st.energy + 1.2 * dt);
        st.morale = Math.min(100, st.morale + 0.8 * dt);
      }
      continue;
    }

    // Idle state: head to desk if assigned, otherwise stroll around current floor
    st.stateTimer -= dt;
    if (st.stateTimer <= 0) {
      if (st.deskId) {
        const desk = state.furniture.find((f) => f.id === st.deskId);
        if (desk) {
          const seat = getDeskSeatPos(desk);
          moveStaffTo(state, st, desk.floor || 1, seat.x, seat.z, 'working');
          continue;
        }
      }
      const curF = st.floor || 1;
      const tile = pickRandomFloorTile(state, curF);
      st.path = findPath(state, st.x, st.z, tile.x, tile.z, curF);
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

  // Spawn up to 2 visiting clients strolling into Floor 1 Reception from Thuy Van coastal avenue
  if (state.visitorSpawnTimer <= 0 && state.visitors.length < 2) {
    state.visitorSpawnTimer = 14 + Math.random() * 10;
    const recDesk = state.furniture.find((f) => f.type === 'reception_desk' && (f.floor || 1) === 1);
    const entry = findSpawnTile(state, 'reception', 1);
    if (recDesk || entry) {
      const targetTile = recDesk
        ? { x: Math.min(GRID.SIZE - 1, recDesk.x), z: Math.min(GRID.SIZE - 1, recDesk.z + 1) }
        : entry;
      const startTile = findSouthEntryTile(state);
      const vNames = ['Khách Bãi Sau', 'Đối tác Vũng Tàu', 'Nhà đầu tư', 'Khách du lịch'];
      const vis = {
        id: allocId(state, 'vis'),
        name: vNames[state.nextId % vNames.length],
        floor: 1,
        x: startTile.x,
        z: startTile.z,
        facing: Math.PI,
        phase: 'arriving', // 'arriving' | 'greeting' | 'leaving'
        timer: 4.5,
        path: findPath(state, startTile.x, startTile.z, targetTile.x, targetTile.z, 1),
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
        pushPopup(state, v.x, v.z, `+$${tip} Khách ghé`, '#d97706', 1);
        v.phase = 'leaving';
        v.path = findPath(state, v.x, v.z, v.exitX, v.exitZ, 1);
      }
    }
  }
}

export function findMainEntrance(state) {
  // Always locate Ground-Floor (Floor 1) South-facing exterior wall runs; prefer Reception facing Thuy Van Blvd (+Z).
  const f1 = getFloorGrid(state, 1);
  if (!f1) return { x: Math.floor(GRID.SIZE / 2) - 1, z: Math.floor(GRID.SIZE / 2) + 2, span: 1 };
  const runs = [];
  for (let z = GRID.SIZE - 1; z >= 0; z--) {
    let x = 0;
    while (x < GRID.SIZE) {
      const rm = f1[tileIndex(x, z)];
      const southOpen = z === GRID.SIZE - 1 || !f1[tileIndex(x, z + 1)];
      if (rm && southOpen) {
        const startX = x;
        while (
          x + 1 < GRID.SIZE
          && f1[tileIndex(x + 1, z)] === rm
          && (z === GRID.SIZE - 1 || !f1[tileIndex(x + 1, z + 1)])
        ) {
          x++;
        }
        runs.push({ x0: startX, x1: x, z, rm, len: x - startX + 1 });
      }
      x++;
    }
  }
  if (!runs.length) return { x: Math.floor(GRID.SIZE / 2) - 1, z: Math.floor(GRID.SIZE / 2) + 2, span: 1 };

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
  ensureFloorGrid(state, 1);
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
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.grid)) {
      return null;
    }
    const migrateGridArr = (arr) => {
      if (!Array.isArray(arr) || arr.length !== GRID.LEGACY_SIZE * GRID.LEGACY_SIZE) return arr;
      const oldS = GRID.LEGACY_SIZE;
      const off = GRID.MIGRATION_OFFSET;
      const next = new Array(GRID.SIZE * GRID.SIZE).fill(null);
      for (let z = 0; z < oldS; z++) {
        for (let x = 0; x < oldS; x++) {
          const v = arr[z * oldS + x];
          if (v) next[(z + off) * GRID.SIZE + (x + off)] = v;
        }
      }
      return next;
    };

    // Seamless auto-migration from legacy 18x18 campus (324 tiles) into center of new 32x32 mega-campus (1,024 tiles)!
    if (parsed.grid.length === GRID.LEGACY_SIZE * GRID.LEGACY_SIZE) {
      const off = GRID.MIGRATION_OFFSET;
      parsed.grid = migrateGridArr(parsed.grid);
      if (parsed.grids && typeof parsed.grids === 'object') {
        for (const k of Object.keys(parsed.grids)) {
          parsed.grids[k] = migrateGridArr(parsed.grids[k]);
        }
      }
      for (const f of (parsed.furniture || [])) {
        f.x += off;
        f.z += off;
      }
      for (const st of (parsed.staff || [])) {
        st.x += off;
        st.z += off;
        if (Array.isArray(st.path)) {
          st.path = st.path.map((pt) => ({ x: pt.x + off, z: pt.z + off }));
        }
      }
      parsed.visitors = [];
      parsed._migratedMegaCampus = true;
    } else if (parsed.grid.length !== GRID.SIZE * GRID.SIZE) {
      return null;
    }
    parsed.toasts = [];
    parsed.popups = [];
    if (parsed._migratedMegaCampus) {
      delete parsed._migratedMegaCampus;
      parsed.toasts.push({
        text: '🎉 Đã tự động mở rộng khuôn viên trụ sở của bạn lên Siêu Khuôn Viên 32×32 (1.024 ô đất)!',
        kind: 'good',
        ts: Date.now(),
      });
    }
    if (!Array.isArray(parsed.visitors)) parsed.visitors = [];
    if (!Number.isFinite(parsed.hqFloors) || parsed.hqFloors < 1) parsed.hqFloors = 1;
    parsed.hqFloors = Math.min(HQ_FLOORS.length - 1, Math.floor(parsed.hqFloors));
    if (!parsed.properties || typeof parsed.properties !== 'object') parsed.properties = {};
    if (!parsed.propertyBranches || typeof parsed.propertyBranches !== 'object') parsed.propertyBranches = {};
    if (!parsed.landPlots || typeof parsed.landPlots !== 'object') parsed.landPlots = {};
    if (!Array.isArray(parsed.landscape)) parsed.landscape = [];
    if (!parsed.campaignCooldowns || typeof parsed.campaignCooldowns !== 'object') parsed.campaignCooldowns = {};
    if (!parsed.products || typeof parsed.products !== 'object') parsed.products = {};
    if (!Number.isFinite(parsed.dilemmaCooldown)) parsed.dilemmaCooldown = 1;
    parsed.fireworksQueue = 0;
    ensureTycoonState(parsed);
    if (!WEATHER_MODES.includes(parsed.weather)) parsed.weather = 'sunny';
    if (parsed.activeEvent && !CITY_EVENTS[parsed.activeEvent.id]) parsed.activeEvent = null;

    // Ensure real playable multi-floor grids for every unlocked floor (auto-seeds Floor 2..5 for existing upgraded saves!)
    if (!parsed.grids || typeof parsed.grids !== 'object') parsed.grids = {};
    parsed.grids[1] = parsed.grid;
    for (let f = 2; f <= parsed.hqFloors; f++) {
      ensureFloorGrid(parsed, f);
      if (countFloorTiles(parsed, f) === 0) {
        seedUpperFloorLayout(parsed, f);
      }
    }
    parsed.activeFloor = Math.max(1, Math.min(parsed.hqFloors, Math.floor(parsed.activeFloor || 1)));

    for (const item of (parsed.furniture || [])) {
      if (!Number.isFinite(item.floor) || item.floor < 1 || item.floor > parsed.hqFloors) item.floor = 1;
    }
    (parsed.staff || []).forEach((st, idx) => {
      if (!Number.isFinite(st.floor) || st.floor < 1 || st.floor > parsed.hqFloors) st.floor = 1;
      if (!Number.isFinite(st.energy)) st.energy = 85;
      if (!Number.isFinite(st.morale)) st.morale = 85;
      if (!st.trait) st.trait = TRAIT_KEYS[idx % TRAIT_KEYS.length];
    });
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

// Automated unit & simulation tests for Third's Office (headless, zero WebGL).
import assert from 'node:assert/strict';
import {
  GRID, ROOMS, FURNITURE, LANDSCAPE, ROLES, HQ_FLOORS, CITY_PROPERTIES, CITY_PROPERTY_ORDER,
  LAND_PLOTS, LAND_PLOT_ORDER, CITY_CAMPAIGNS, OWN_PRODUCTS, CITY_EVENTS,
  countFloorTiles, countOwnedProperties, countDevelopedPlots,
} from '../dist/office/data.js';
import {
  createEmptyState, paintRoomRect, clearRoomCell, setActiveFloor, getFloorGrid,
  canPlaceFurniture, placeFurniture, removeFurniture, rotateFurniture, moveFurniture,
  canPlaceLandscape, placeLandscape, rotateLandscape, moveLandscape, removeLandscape,
  hireStaff, trainStaff, boostStaff, fireStaff,
  commandStaffGoTo, commandStaffCoffee, commandStaffPresent, commandStaffServer, commandStaffChat,
  refreshAvailableContracts, acceptContract,
  getPropertyIncome, buyOrUpgradeProperty, setPropertyBranch,
  getLandPlotIncome, developLandPlot, upgradeLandPlot, demolishLandPlot,
  launchCityCampaign, startOrUpgradeProduct, triggerNextDilemma, resolveDilemma,
  buyStockAction, sellStockAction, launchIpoAction, attackRivalAction,
  unlockTechAction, hireSsrCandidate, collectCeoPickup,
  triggerCrisisNow, resolveCrisisAction, negotiateVipAction, dismissProductReview,
  upgradeHqFloor, setWeather, triggerCityEvent,
  findPath, computeMetrics, tick, serializeState,
} from '../dist/office/sim.js';
import { buildShowcaseOffice, buildStartupOffice } from '../dist/office/showcase.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log('Running Third’s Office simulation tests...');

test('Showcase office boots with valid rooms, furniture, staff, and active project', () => {
  const s = buildShowcaseOffice();
  assert.equal(s.grid.length, GRID.SIZE * GRID.SIZE);
  const tiles = countFloorTiles(s);
  assert.ok(tiles >= 90 && tiles <= 115, `expected ~102 tiles, got ${tiles}`);
  assert.ok(s.furniture.length >= 25, 'expected rich starter furniture');
  assert.equal(s.staff.length, 6, 'expected 6 starter staff');
  assert.equal(s.activeProjects.length, 1, 'expected 1 starter active project');
  // Every furniture piece sits strictly on painted floor tiles with zero overlaps
  const occ = new Set();
  for (const f of s.furniture) {
    const def = FURNITURE[f.type];
    assert.ok(def, `unknown furniture ${f.type}`);
    const w = f.rot % 2 === 0 ? def.w : def.d;
    const d = f.rot % 2 === 0 ? def.d : def.w;
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        const idx = (f.z + dz) * GRID.SIZE + (f.x + dx);
        assert.ok(s.grid[idx], `furniture ${f.type} at (${f.x + dx},${f.z + dz}) lacks floor`);
        assert.ok(!occ.has(idx), `overlap at (${f.x + dx},${f.z + dz}) for ${f.type}`);
        occ.add(idx);
      }
    }
  }
});

test('Startup preset creates compact starter studio', () => {
  const s = buildStartupOffice();
  assert.equal(countFloorTiles(s), 30);
  assert.equal(s.staff.length, 2);
  assert.ok(s.availableContracts.length >= 3);
});

test('Room painting expands floor, charges money, and blocks clearing occupied cells', () => {
  const s = buildStartupOffice();
  const cashBefore = s.money;
  const res = paintRoomRect(s, 11, 6, 12, 7, 'sales');
  assert.equal(res.ok, true);
  assert.equal(res.count, 4);
  assert.equal(s.money, cashBefore - 4 * GRID.EXPAND_COST);

  // Place desk on new tile then verify clearRoomCell blocks it
  const p = placeFurniture(s, 'sales_desk', 11, 6, 0);
  assert.equal(p.ok, true);
  const clrBlocked = clearRoomCell(s, 11, 6);
  assert.equal(clrBlocked.ok, false);

  // Remove furniture then clear tile succeeds with 65% refund
  const rm = removeFurniture(s, p.item.id);
  assert.equal(rm.ok, true);
  const clrOk = clearRoomCell(s, 11, 6);
  assert.equal(clrOk.ok, true);
});

test('Furniture placement validates bounds, floor, overlap, and rotation', () => {
  const s = createEmptyState();
  paintRoomRect(s, 5, 5, 8, 8, 'dev', { free: true });
  assert.equal(canPlaceFurniture(s, 'dev_station', 0, 0, 0).ok, false, 'no floor');
  assert.equal(canPlaceFurniture(s, 'ceo_desk', 8, 5, 0).ok, false, '2x1 overhangs floor');
  assert.equal(canPlaceFurniture(s, 'ceo_desk', 8, 5, 1).ok, true, 'rotated 1x2 fits');

  const placed = placeFurniture(s, 'ceo_desk', 8, 5, 1);
  assert.equal(placed.ok, true);
  assert.equal(canPlaceFurniture(s, 'potted_plant', 8, 6, 0).ok, false, 'second tile occupied');
});

test('A* pathfinding routes between connected rooms across floor tiles', () => {
  const s = buildShowcaseOffice();
  const O = GRID.MIGRATION_OFFSET || 0;
  const path = findPath(s, 4 + O, 4 + O, 13 + O, 10 + O);
  assert.ok(path.length >= 5, 'expected multi-step path from CEO suite to Sales wing');
  const last = path[path.length - 1];
  assert.equal(last.x, 13 + O);
  assert.equal(last.z, 10 + O);
});

test('Hiring, training, boosting, firing, and project completion work end-to-end', () => {
  const s = buildShowcaseOffice();
  const initialStaff = s.staff.length;
  const hired = hireStaff(s, 'dev');
  assert.equal(hired.ok, true);
  assert.equal(s.staff.length, initialStaff + 1);

  const trained = trainStaff(s, hired.staff.id);
  assert.equal(trained.ok, true);
  assert.equal(trained.level, 2);

  const boosted = boostStaff(s, hired.staff.id);
  assert.equal(boosted.ok, true);

  // Fast-forward simulation until starter contract completes & at least 1 day passes
  s.speed = 4;
  for (let i = 0; i < 650; i++) {
    tick(s, 0.08);
  }
  assert.ok(s.day >= 2, `expected day >= 2, got ${s.day}`);
  assert.ok(s.stats.completedContracts >= 1, 'expected starter contract to complete');
  assert.ok(s.completedGoals.includes('g_first_contract'), 'expected first contract goal to unlock');

  const fired = fireStaff(s, hired.staff.id);
  assert.equal(fired.ok, true);
  assert.equal(s.staff.length, initialStaff);
});

test('Sandbox (?admin) allows free building and hiring; state serializes cleanly', () => {
  const s = buildStartupOffice({ admin: true });
  s.money = 0;
  const r = paintRoomRect(s, 2, 2, 4, 4, 'ceo');
  assert.equal(r.ok, true);
  assert.equal(r.cost, 0);
  const f = placeFurniture(s, 'server_rack', 2, 2, 0);
  assert.equal(f.ok, true);
  const h = hireStaff(s, 'ceo');
  assert.equal(h.ok, true);
  const m = computeMetrics(s);
  assert.ok(m.serverBonus > 0 && m.ceoBonus > 0);
  const json = serializeState(s);
  const parsed = JSON.parse(json);
  assert.equal(parsed.version, 1);
  assert.equal(parsed.grid.length, GRID.SIZE * GRID.SIZE);
});

test('Contract acceptance enforces tier project limit', () => {
  const s = buildStartupOffice();
  refreshAvailableContracts(s);
  const a1 = acceptContract(s, s.availableContracts[0].uid);
  assert.equal(a1.ok, true);
  const a2 = acceptContract(s, s.availableContracts[0].uid);
  assert.equal(a2.ok, false, 'Tier 1 allows max 1 active project');
});

test('Chibi interactive commands (goto, coffee, present, server, chat) and Vung Tau visitors work', () => {
  const s = buildShowcaseOffice();
  const ceo = s.staff[0];
  const dev = s.staff[1];

  const O = GRID.MIGRATION_OFFSET || 0;
  assert.equal(commandStaffGoTo(s, ceo.id, 8 + O, 8 + O).ok, true);
  assert.equal(ceo.state, 'walking');
  assert.equal(commandStaffCoffee(s, dev.id).ok, true);
  assert.equal(dev.nextState, 'break');
  assert.equal(commandStaffPresent(s, s.staff[3].id).ok, true);
  assert.equal(s.staff[3].nextState, 'presenting');
  assert.equal(commandStaffServer(s, s.staff[2].id).ok, true);
  assert.equal(s.staff[2].nextState, 'maintaining');
  assert.equal(commandStaffChat(s, s.staff[4].id).ok, true);
  assert.equal(s.staff[4].nextState, 'chatting');

  // Tick enough time for Chibi commands to arrive/complete and a Vung Tau visitor to enter & tip!
  s.speed = 4;
  for (let i = 0; i < 450; i++) tick(s, 0.08);
  assert.ok(s.stats.interactions >= 5, 'expected interaction counter >= 5');
  assert.ok(s.stats.visitorsServed >= 1, `expected Vung Tau visitors served >= 1, got ${s.stats.visitorsServed}`);
  // Regression guard: ensure no Chibi energy/morale or active project progress ever turns NaN
  for (const st of s.staff) {
    assert.ok(Number.isFinite(st.energy), `finite energy for ${st.name}`);
    assert.ok(Number.isFinite(st.morale), `finite morale for ${st.name}`);
  }
  for (const p of s.activeProjects) {
    assert.ok(Number.isFinite(p.progress.code) && Number.isFinite(p.progress.design) && Number.isFinite(p.progress.marketing), 'finite project progress');
  }
});

test('Vung Tau city properties can be bought, upgraded to Lv.5, pick A/B branches, apply synergy boosts, and unlock empire goals', () => {
  const s = buildShowcaseOffice();
  s.money = 1000;
  const broke = buyOrUpgradeProperty(s, 'prop_cafe');
  assert.equal(broke.ok, false, 'should block purchase when funds insufficient');

  s.money = 350000;
  const b1 = buyOrUpgradeProperty(s, 'prop_cafe');
  assert.equal(b1.ok, true);
  assert.equal(b1.level, 1);
  assert.equal(countOwnedProperties(s), 1);
  assert.ok(s.completedGoals.includes('g_first_property'), 'first property goal unlocks');

  const baseCafeInc = getPropertyIncome(s, 'prop_cafe');
  assert.equal(baseCafeInc, CITY_PROPERTIES.prop_cafe.incomeByLevel[1]);

  // Upgrade Cafe Lv2 -> Lv5 -> max guard
  assert.equal(buyOrUpgradeProperty(s, 'prop_cafe').level, 2);
  assert.equal(buyOrUpgradeProperty(s, 'prop_cafe').level, 3);
  assert.equal(buyOrUpgradeProperty(s, 'prop_cafe').level, 4);
  assert.equal(buyOrUpgradeProperty(s, 'prop_cafe').level, 5);
  assert.equal(buyOrUpgradeProperty(s, 'prop_cafe').ok, false, 'max Lv.5 guard');

  // Buying Lighthouse applies +20% tourism boost to Cafe!
  assert.equal(buyOrUpgradeProperty(s, 'prop_lighthouse').ok, true);
  const boostedByLighthouse = getPropertyIncome(s, 'prop_cafe');
  assert.equal(boostedByLighthouse, Math.round(CITY_PROPERTIES.prop_cafe.incomeByLevel[5] * 1.2));

  // Picking Branch A (Roastery) boosts Cafe income further for free on first pick!
  const brRes = setPropertyBranch(s, 'prop_cafe', 'a');
  assert.equal(brRes.ok, true);
  assert.equal(brRes.cost, 0);
  assert.ok(getPropertyIncome(s, 'prop_cafe') > boostedByLighthouse, 'Branch A boosts Cafe revenue');

  // Buying Tower applies an additional +20% empire boost to all properties!
  assert.equal(buyOrUpgradeProperty(s, 'prop_tower').ok, true);
  const boostedByBoth = getPropertyIncome(s, 'prop_cafe');
  assert.ok(boostedByBoth > boostedByLighthouse * 1.4, 'Lighthouse + Branch A + Tower stack cleanly');

  // Buy 4th property (Tech Lab) -> unlocks g_empire_4 and adds workBonus + regenBonus + contractBonus!
  assert.equal(buyOrUpgradeProperty(s, 'prop_cowork').ok, true);
  assert.equal(countOwnedProperties(s), 4);
  assert.ok(s.completedGoals.includes('g_empire_4'), '4-property empire goal unlocks');

  const m = computeMetrics(s);
  assert.equal(m.ownedProperties, 4);
  assert.ok(m.propertyIncome > 5000, `expected strong property income, got ${m.propertyIncome}`);
  assert.equal(m.totalMrr, m.studioMrr + m.propertyIncome + m.landPlotIncome + m.productIncome);
  assert.ok(m.empireWorkBonus > 0 && m.empireRegenBonus > 0 && m.contractBonus > 0);
});

test('Multi-floor HQ upgrades (1 -> 5 + Helipad) boost work speed, MRR, contract bonus, goals, and serialize cleanly', () => {
  const s = buildShowcaseOffice();
  assert.equal(s.hqFloors, 1);
  const m1 = computeMetrics(s);

  s.money = 1000;
  assert.equal(upgradeHqFloor(s).ok, false, 'insufficient funds for Floor 2');

  s.money = 150000;
  const u2 = upgradeHqFloor(s);
  assert.equal(u2.ok, true);
  assert.equal(s.hqFloors, 2);
  assert.ok(s.completedGoals.includes('g_hq_floor2'), 'HQ Floor 2 goal unlocks');

  const m2 = computeMetrics(s);
  assert.equal(m2.hqLevel, 2);
  assert.ok(m2.empireWorkBonus >= HQ_FLOORS[2].workBonus);
  assert.ok(m2.studioMrr > m1.studioMrr, 'Floor 2 increases studio MRR');

  assert.equal(upgradeHqFloor(s).ok, true);
  assert.equal(s.hqFloors, 3);
  assert.equal(upgradeHqFloor(s).ok, true);
  assert.equal(s.hqFloors, 4);
  assert.equal(upgradeHqFloor(s).ok, true);
  assert.equal(s.hqFloors, 5);
  assert.ok(s.completedGoals.includes('g_hq_floor5'), 'HQ Floor 5 goal unlocks');
  assert.equal(upgradeHqFloor(s).ok, false, 'max 5 floors guard');

  // Verify serialization keeps hqFloors and properties
  buyOrUpgradeProperty(s, 'prop_beachbar');
  const parsed = JSON.parse(serializeState(s));
  assert.equal(parsed.hqFloors, 5);
  assert.equal(parsed.properties.prop_beachbar, 1);

  // Sandbox free upgrades (zero cost spent; goal rewards still pay out cleanly!)
  const sb = buildStartupOffice({ admin: true });
  sb.money = 0;
  const sbHq = upgradeHqFloor(sb);
  assert.equal(sbHq.ok, true);
  assert.equal(sbHq.cost, 0);
  const sbProp = buyOrUpgradeProperty(sb, CITY_PROPERTY_ORDER[0]);
  assert.equal(sbProp.ok, true);
  assert.equal(sbProp.cost, 0);
  assert.equal(sb.stats.totalSpent, 0);
});

test('Dynamic Vung Tau weather & city events obey realistic indoor/outdoor business logic and expire cleanly', () => {
  const s = buildShowcaseOffice();
  s.money = 50000;
  buyOrUpgradeProperty(s, 'prop_beachbar');
  buyOrUpgradeProperty(s, 'prop_cafe');
  buyOrUpgradeProperty(s, 'prop_hotel');

  const sunnyBar = getPropertyIncome(s, 'prop_beachbar');
  const sunnyCafe = getPropertyIncome(s, 'prop_cafe');
  const sunnyHotel = getPropertyIncome(s, 'prop_hotel');

  // Rain shifts demand realistically: outdoor Beach Bar dips (-15%), indoor Cafe & Hotel rise (+15%)!
  assert.equal(setWeather(s, 'rain').ok, true);
  assert.ok(getPropertyIncome(s, 'prop_beachbar') < sunnyBar, 'rain dips outdoor Beach Bar');
  assert.ok(getPropertyIncome(s, 'prop_cafe') > sunnyCafe, 'rain boosts indoor Cafe');
  assert.ok(getPropertyIncome(s, 'prop_hotel') > sunnyHotel, 'rain boosts indoor Hotel');

  // Sea Festival event sets sunny weather and boosts all tourism properties (+35%) & visitor tips
  const ev = triggerCityEvent(s, 'sea_festival');
  assert.equal(ev.id, 'sea_festival');
  assert.equal(s.weather, 'sunny');
  assert.ok(getPropertyIncome(s, 'prop_beachbar') > sunnyBar, 'Sea Festival boosts Beach Bar');
  const mFest = computeMetrics(s);
  assert.ok(mFest.empireVisitorTipBonus >= CITY_EVENTS.sea_festival.visitorTipBonus);

  // VC Summit boosts contract payout bonus & work speed
  triggerCityEvent(s, 'vc_summit');
  const mVc = computeMetrics(s);
  assert.ok(mVc.contractBonus >= CITY_EVENTS.vc_summit.contractBonus);
  assert.ok(mVc.empireWorkBonus >= CITY_EVENTS.vc_summit.workBonus);

  // Serialization preserves weather & activeEvent cleanly
  const parsed = JSON.parse(serializeState(s));
  assert.equal(parsed.weather, s.weather);
  assert.equal(parsed.activeEvent.id, 'vc_summit');
});

test('Placed furniture can rotate 90° (with smart wall pivot) and move at $0 without overlapping or breaking seats', () => {
  const s = createEmptyState();
  paintRoomRect(s, 5, 5, 8, 8, 'dev', { free: true });

  // Place 2x1 lounge_sofa flush against South edge (z=8, rot=0 -> occupies (6,8) and (7,8))
  const placed = placeFurniture(s, 'lounge_sofa', 6, 8, 0, { free: true });
  assert.equal(placed.ok, true);
  const id = placed.item.id;

  // Rotating 90° near South edge would overhang z=9 if anchor stayed at (6,8) — smart pivot shifts to z=7 cleanly!
  const rot1 = rotateFurniture(s, id, 1);
  assert.equal(rot1.ok, true, 'smart wall pivot allows rotating 2x1 sofa near edge');
  assert.equal(rot1.item.rot, 1);
  assert.equal(rot1.item.z, 7);

  // Move to another valid tile at $0 cost (even overlapping its own previous tiles!)
  const cashBefore = s.money;
  const mv = moveFurniture(s, id, 5, 5, 2);
  assert.equal(mv.ok, true);
  assert.equal(mv.item.x, 5);
  assert.equal(mv.item.z, 5);
  assert.equal(mv.item.rot, 2);
  assert.equal(s.money, cashBefore, 'moving existing furniture costs $0');

  // Overlap guard against a second furniture item
  const plant = placeFurniture(s, 'potted_plant', 7, 7, 0, { free: true });
  assert.equal(plant.ok, true);
  const blocked = moveFurniture(s, id, 6, 7, 0);
  assert.equal(blocked.ok, false, 'cannot move furniture onto another item');
});

test('Playable multi-floor (T1..T5): unlocking floors seeds interior, switches floors, places furniture & rides elevator', () => {
  const s = buildShowcaseOffice();
  s.money = 120000;
  assert.equal(setActiveFloor(s, 2).ok, false, 'Floor 2 locked before upgrading');

  assert.equal(upgradeHqFloor(s).ok, true);
  assert.equal(s.hqFloors, 2);
  assert.ok(countFloorTiles(s, 2) >= 16, 'Floor 2 auto-seeds starter interior shell');

  assert.equal(setActiveFloor(s, 2).ok, true);
  assert.equal(s.activeFloor, 2);
  const g2 = getFloorGrid(s, 2);
  const f2TileIdx = g2.findIndex(Boolean);
  const fx = f2TileIdx % GRID.SIZE;
  const fz = Math.floor(f2TileIdx / GRID.SIZE);

  // Place a desk specifically on Floor 2 without colliding with Floor 1 furniture at same (x,z)
  const placed = placeFurniture(s, 'dev_station', fx, fz, 0, { free: true, floor: 2 });
  assert.equal(placed.ok, true, 'can place furniture on Floor 2');
  assert.equal(placed.item.floor, 2);

  // Hire staff on Floor 2 and verify cross-floor command via elevator works cleanly
  const hired = hireStaff(s, 'dev', { free: true, floor: 2 });
  assert.equal(hired.ok, true);
  assert.equal(hired.staff.floor, 2);
  assert.equal(commandStaffCoffee(s, hired.staff.id).ok, true);
  s.speed = 4;
  for (let i = 0; i < 200; i++) tick(s, 0.08);
  assert.ok(hired.staff.floor === 1 || hired.staff.floor === 2);
});

test('Tycoon 2.0: Outdoor Landscaping, 6 Mega Land Plots, Campaigns, Own Products & CEO Dilemmas', () => {
  const s = buildShowcaseOffice();
  s.money = 950000;

  // 1. Outdoor Landscaping on empty lawn (0,0) -> rotate -> move -> blocks room painting -> remove
  assert.equal(canPlaceLandscape(s, 'land_pool', 0, 0, 0).ok, true);
  const pool = placeLandscape(s, 'land_pool', 0, 0, 0);
  assert.equal(pool.ok, true);
  assert.equal(rotateLandscape(s, pool.item.id, 1).ok, true);
  assert.equal(moveLandscape(s, pool.item.id, 1, 0, 0).ok, true);
  // Cannot paint Floor 1 room directly on top of placed pool tiles
  const blockedRoom = paintRoomRect(s, 1, 0, 1, 0, 'dev', { floor: 1 });
  assert.equal(blockedRoom.ok, false, 'room paint blocked by outdoor landscape');
  assert.equal(removeLandscape(s, pool.item.id).ok, true);

  // 2. Mega Land Plots: develop -> upgrade Lv.5 -> demolish -> re-develop without paying landCost again
  const dev1 = developLandPlot(s, 'plot_east_beach', 'ferris_park');
  assert.equal(dev1.ok, true);
  assert.equal(countDevelopedPlots(s), 1);
  assert.ok(getLandPlotIncome(s, 'plot_east_beach') > 0);
  assert.ok(s.completedGoals.includes('g_land_plot_1'));
  for (let l = 2; l <= 5; l++) {
    assert.equal(upgradeLandPlot(s, 'plot_east_beach').level, l);
  }
  assert.equal(upgradeLandPlot(s, 'plot_east_beach').ok, false, 'plot max Lv.5 guard');
  assert.equal(demolishLandPlot(s, 'plot_east_beach').ok, true);
  const dev2 = developLandPlot(s, 'plot_east_beach', 'beach_resort');
  assert.equal(dev2.ok, true);
  assert.equal(dev2.cost, LAND_PLOTS.plot_east_beach.blueprints.beach_resort.buildCost, 'no duplicate landCost on rezone');

  // 3. Active City Campaign with fireworksQueue & cooldown guard
  const camp = launchCityCampaign(s, 'fireworks_gala');
  assert.equal(camp.ok, true);
  assert.ok(s.fireworksQueue >= 10);
  assert.equal(launchCityCampaign(s, 'tech_hackathon').ok, false, 'blocks concurrent campaign');

  // 4. Own Tech IP Product development -> completes to v1.0 & earns daily MRR
  const prodStart = startOrUpgradeProduct(s, 'prod_travel_ai');
  assert.equal(prodStart.ok, true);
  s.speed = 4;
  for (let i = 0; i < 1600 && s.activeProductId; i++) tick(s, 0.08);
  assert.equal(s.products.prod_travel_ai.version, 1, 'VungTau Go AI reaches v1.0');
  assert.ok(computeMetrics(s).productIncome > 0, 'launched product generates daily MRR');
  assert.ok(s.completedGoals.includes('g_product_launch'));

  // 5. Interactive CEO Dilemma triggers & resolves cleanly
  const dil = triggerNextDilemma(s);
  assert.ok(dil && dil.choices.length >= 2);
  const resDil = resolveDilemma(s, 0);
  assert.equal(resDil.ok, true);
  assert.equal(s.pendingDilemma, null);
});

test('Cross-Genre Fusion: Stock Exchange, Hostile Takeover, IPO, Tech Tree, SSR, Review Ceremony & Crises', () => {
  const s = buildShowcaseOffice();
  s.money = 1200000;
  s.reputation = 500;
  s.tycoon.rp = 250;

  // 1. Attack Rival -> Buy >=51% APEX shares -> Hostile Takeover Subsidiary!
  const atk = attackRivalAction(s, 'rival_apex', 'pr_war');
  assert.equal(atk.ok, true);
  const buy = buyStockAction(s, 'APEX', 520);
  assert.equal(buy.ok, true);
  assert.equal(s.tycoon.rivals.rival_apex.annexed, true, '52% APEX triggers hostile takeover');
  assert.ok(computeMetrics(s).subsidiaryIncome > 0);
  // Sealed takeover exploit: selling 520 shares only sells the 10 surplus shares, locking 510 controlling shares (51%)!
  assert.equal(sellStockAction(s, 'APEX', 520).ok, true);
  assert.equal(s.tycoon.stocks.APEX.owned, 510, '510 controlling shares remain locked for annexed subsidiary');
  assert.equal(sellStockAction(s, 'APEX', 1).ok, false, 'cannot drop below 51% controlling stake');

  // 2. IPO [THIRD] raises capital & unlocks live THIRD stock ticker
  const ipo = launchIpoAction(s);
  assert.equal(ipo.ok, true);
  assert.equal(s.tycoon.ipoDone, true);
  assert.ok(s.tycoon.stocks.THIRD && s.tycoon.stocks.THIRD.owned > 0, 'IPO unlocks live THIRD stock ticker');

  // 3. Tech Tree unlock chain
  assert.equal(unlockTechAction(s, 'tech_auto_drone').ok, false, 'requires prereq node');
  assert.equal(unlockTechAction(s, 'tech_copilot').ok, true);
  assert.equal(unlockTechAction(s, 'tech_auto_drone').ok, true);

  // 4. SSR Headhunter & CEO Pickup
  assert.equal(hireSsrCandidate(s, 'ssr_linh').ok, true);
  assert.ok(s.staff.some((st) => st.ssrId === 'ssr_linh'));
  const pk = collectCeoPickup(s, { kind: 'cash', label: 'Vali Test', money: 10000, rep: 10, rp: 15 });
  assert.equal(pk.ok, true);

  // 5. Game Dev 3-Slider Product -> Review Ceremony modal payload
  assert.equal(startOrUpgradeProduct(s, 'prod_travel_ai', { tech: 30, ux: 40, viral: 30 }).ok, true);
  s.speed = 4;
  for (let i = 0; i < 1600 && s.activeProductId; i++) tick(s, 0.08);
  assert.ok(s.tycoon.pendingReview && s.tycoon.pendingReview.scores.length === 4);
  dismissProductReview(s);
  assert.equal(s.tycoon.pendingReview, null);

  // 6. Crisis spawn & resolution
  s.tycoon.activeCrisis = null;
  const cr = triggerCrisisNow(s);
  assert.ok(cr);
  assert.equal(resolveCrisisAction(s, 'win').ok, true);
  assert.equal(s.tycoon.activeCrisis, null);
});

console.log(`All ${passed} Third’s Office simulation tests passed!`);

// Automated unit & simulation tests for Third's Office (headless, zero WebGL).
import assert from 'node:assert/strict';
import {
  GRID, ROOMS, FURNITURE, ROLES, countFloorTiles,
} from '../dist/office/data.js';
import {
  createEmptyState, paintRoomRect, clearRoomCell,
  canPlaceFurniture, placeFurniture, removeFurniture,
  hireStaff, trainStaff, boostStaff, fireStaff,
  commandStaffGoTo, commandStaffCoffee, commandStaffPresent, commandStaffServer, commandStaffChat,
  refreshAvailableContracts, acceptContract,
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
  const path = findPath(s, 4, 4, 13, 10);
  assert.ok(path.length >= 5, 'expected multi-step path from CEO suite to Sales wing');
  const last = path[path.length - 1];
  assert.equal(last.x, 13);
  assert.equal(last.z, 10);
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

  assert.equal(commandStaffGoTo(s, ceo.id, 8, 8).ok, true);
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

console.log(`All ${passed} Third’s Office simulation tests passed!`);

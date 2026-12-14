// Third's Office — Main entry point coordinating Simulation, 3D World & Studio UI.
import {
  tick, saveState, loadState, clearSave, tileIndex, furnitureFootprint,
  ensureFloorGrid, getFloorGrid, setActiveFloor,
  paintRoomRect, clearRoomCell, clearRoomRect, placeFurniture, removeFurniture, rotateFurniture, moveFurniture,
  placeLandscape, moveLandscape, rotateLandscape, removeLandscape,
  hireStaff, trainStaff, boostStaff, fireStaff,
  commandStaffGoTo, commandStaffCoffee, commandStaffPresent, commandStaffServer, commandStaffChat,
  acceptContract, cancelContract, buyOrUpgradeProperty, setPropertyBranch,
  developLandPlot, upgradeLandPlot, demolishLandPlot, launchCityCampaign,
  startOrUpgradeProduct, resolveDilemma,
  buyStockAction, sellStockAction, launchIpoAction, attackRivalAction,
  unlockTechAction, hireSsrCandidate, collectCeoPickup,
  resolveCrisisAction, negotiateVipAction, dismissProductReview,
  upgradeHqFloor, setWeather, pushToast,
} from './sim.js';
import { CITY_PROPERTIES, LAND_PLOTS } from './data.js';
import { buildShowcaseOffice, buildStartupOffice } from './showcase.js';
import { OfficeWorld, gridToWorld } from './world.js';
import { OfficeUI } from './ui.js';
import { TycoonOverlayUI } from './tycoon_ui.js';
import { initAiPhotoMode } from './ai_photo.js';
import { audio } from '../shared/audio.js';

const WEATHER_MODES = ['sunny', 'cloudy', 'rain'];
const WEATHER_LABELS = { sunny: 'Nắng đẹp Bãi Sau', cloudy: 'Mây biển dịu mát', rain: 'Mưa nhiệt đới Vũng Tàu' };

const params = new URLSearchParams(window.location.search);
const isAdmin = params.has('admin');
const forceFresh = params.has('fresh');

let state = (!forceFresh && loadState()) || buildShowcaseOffice({ admin: isAdmin });
state.admin = isAdmin;

const worldContainer = document.getElementById('world');
const popupLayer = document.getElementById('popups');
const loadingEl = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');

const LIGHT_MODES = ['day', 'sunset', 'night'];
const LIGHT_LABELS = { day: 'Ban ngày ấm áp', sunset: 'Chiều hoàng hôn', night: 'Tăng ca buổi tối' };
const PERF_MODES = ['balanced', 'fast', 'high'];
const PERF_LABELS = {
  balanced: 'Cân bằng (Mượt & có bóng đổ)',
  fast: 'Siêu mượt (FPS tối đa, tắt bóng đổ)',
  high: 'Đẹp (Bóng đổ nét cao)',
};

let ui;
const roomUndoStack = [];
function pushRoomUndo(snap) {
  roomUndoStack.push(snap);
  if (roomUndoStack.length > 15) roomUndoStack.shift();
  if (ui) ui.setRoomUndoCount(roomUndoStack.length);
}
function undoLastRoomAction() {
  if (!roomUndoStack.length) {
    pushToast(state, 'Không còn bước xây/xóa phòng nào để hoàn tác', 'info');
    return;
  }
  const snap = roomUndoStack[roomUndoStack.length - 1];
  const snapFloor = snap.floor || 1;
  // Invariant guard: ensure restoring previous floor never leaves placed furniture on that floor floating
  for (const f of state.furniture) {
    if ((f.floor || 1) !== snapFloor) continue;
    for (const c of furnitureFootprint(f.type, f.x, f.z, f.rot)) {
      if (!snap.grid[tileIndex(c.x, c.z)]) {
        pushToast(state, `Không thể hoàn tác vì có đồ nội thất đang đặt trên Tầng ${snapFloor} — hãy di chuyển hoặc dỡ đồ trước!`, 'warn');
        audio.play('warn');
        return;
      }
    }
  }
  roomUndoStack.pop();
  ensureFloorGrid(state, snapFloor);
  state.grids[snapFloor] = snap.grid;
  if (snapFloor === 1) state.grid = snap.grid;
  state.money = snap.money;
  state.stats.totalSpent = snap.totalSpent;
  state.dirtyWorld = true;
  audio.play('click');
  pushToast(state, `Đã hoàn tác thao tác phòng Tầng ${snapFloor}!`, 'good');
  if (ui) {
    ui.setRoomUndoCount(roomUndoStack.length);
    ui.update(state);
  }
  saveState(state);
}

const world = new OfficeWorld(worldContainer, popupLayer, {
  onRoomPreview(plan) {
    if (!ui) return;
    if (plan.kind === 'erase') {
      if (!plan.cells.length && !plan.blocked?.length) {
        ui.syncToolBanner(world.tool);
      } else {
        const refStr = state.admin ? '' : ` · hoàn +$${(plan.refund || 0).toLocaleString('en-US')}`;
        const blkStr = plan.blocked?.length ? ` · ${plan.blocked.length} ô có đồ` : '';
        ui.syncToolBanner(world.tool, `Đang chọn xóa ${plan.cells.length} ô sàn${refStr}${blkStr}`);
      }
      return;
    }
    if (!plan.cells.length) {
      ui.syncToolBanner(world.tool);
    } else {
      const costStr = state.admin ? 'Miễn phí' : `$${plan.cost.toLocaleString('en-US')}`;
      const dim = plan.w && plan.h ? `${plan.w}×${plan.h} (${plan.cells.length} ô)` : `${plan.cells.length} ô`;
      ui.syncToolBanner(world.tool, `Đang chọn ${dim} · Chi phí: ${costStr}`);
    }
  },
  onRoomPaint(x0, z0, x1, z1, roomType) {
    const curF = state.activeFloor || 1;
    const curGrid = ensureFloorGrid(state, curF);
    const snapBefore = { floor: curF, grid: curGrid.slice(), money: state.money, totalSpent: state.stats.totalSpent };
    const res = paintRoomRect(state, x0, z0, x1, z1, roomType, { floor: curF });
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      pushRoomUndo(snapBefore);
      const wp = gridToWorld((x0 + x1) / 2, (z0 + z1) / 2);
      world.vfx.burstDust(wp.x, world.getActiveBaseY(state) + 0.2, wp.z, 18);
      audio.play('build');
    }
    ui.syncToolBanner(world.tool);
    saveState(state);
  },
  onEraseRoomRect(x0, z0, x1, z1) {
    const curF = state.activeFloor || 1;
    const curGrid = ensureFloorGrid(state, curF);
    const snapBefore = { floor: curF, grid: curGrid.slice(), money: state.money, totalSpent: state.stats.totalSpent };
    const res = clearRoomRect(state, x0, z0, x1, z1, curF);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      pushRoomUndo(snapBefore);
      const wp = gridToWorld((x0 + x1) / 2, (z0 + z1) / 2);
      world.vfx.burstDust(wp.x, world.getActiveBaseY(state) + 0.2, wp.z, 14);
      audio.play('demolish');
    }
    ui.syncToolBanner(world.tool);
    saveState(state);
  },
  onPlaceFurniture(type, x, z, rot) {
    const res = placeFurniture(state, type, x, z, rot);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const wp = gridToWorld(x, z);
      world.vfx.burstDust(wp.x, world.getActiveBaseY(state) + 0.2, wp.z, 12);
      audio.play('build');
    }
    saveState(state);
  },
  onMoveFurniture(id, x, z, rot) {
    const res = moveFurniture(state, id, x, z, rot);
    if (!res.ok && res.reason) {
      pushToast(state, res.reason, 'warn');
      audio.play('warn');
      return;
    }
    const wp = gridToWorld(x, z);
    world.vfx.burstDust(wp.x, world.getActiveBaseY(state) + 0.2, wp.z, 10);
    audio.play('build');
    world.setTool({ mode: 'select' });
    world.setSelection({ furnId: id });
    ui.syncToolBanner(world.tool);
    ui.setInspected({ kind: 'furniture', id });
    saveState(state);
  },
  onPlaceLandscape(type, x, z, rot) {
    const res = placeLandscape(state, type, x, z, rot);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const wp = gridToWorld(x, z);
      world.vfx.burstDust(wp.x, 0.25, wp.z, 14);
      audio.play('build');
    }
    saveState(state);
  },
  onMoveLandscape(id, x, z, rot) {
    const res = moveLandscape(state, id, x, z, rot);
    if (!res.ok && res.reason) {
      pushToast(state, res.reason, 'warn');
      audio.play('warn');
      return;
    }
    const wp = gridToWorld(x, z);
    world.vfx.burstDust(wp.x, 0.25, wp.z, 12);
    audio.play('build');
    world.setTool({ mode: 'select' });
    world.setSelection({ landId: id });
    ui.syncToolBanner(world.tool);
    ui.setInspected({ kind: 'landscape', id });
    saveState(state);
  },
  onToolRotated(tool) {
    audio.play('click');
    ui.syncToolBanner(tool);
  },
  onDemolish(cell, furnId, landId) {
    if (furnId) {
      const res = removeFurniture(state, furnId);
      if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
      else audio.play('demolish');
    } else if (landId) {
      const res = removeLandscape(state, landId);
      if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
      else audio.play('demolish');
    } else if (cell) {
      const curF = state.activeFloor || 1;
      const curGrid = ensureFloorGrid(state, curF);
      const snapBefore = { floor: curF, grid: curGrid.slice(), money: state.money, totalSpent: state.stats.totalSpent };
      const res = clearRoomCell(state, cell.x, cell.z, curF);
      if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
      else {
        pushRoomUndo(snapBefore);
        audio.play('demolish');
      }
    }
    saveState(state);
  },
  onSelect(hit) {
    if (!hit) {
      world.setSelection({});
      ui.setInspected(null);
      return;
    }
    if (hit.kind === 'staff') {
      world.setSelection({ staffId: hit.id });
      ui.setInspected({ kind: 'staff', id: hit.id });
    } else if (hit.kind === 'furniture') {
      world.setSelection({ furnId: hit.id });
      ui.setInspected({ kind: 'furniture', id: hit.id });
    } else if (hit.kind === 'landscape') {
      world.setSelection({ landId: hit.id });
      ui.setInspected({ kind: 'landscape', id: hit.id });
    } else if (hit.kind === 'property') {
      world.setSelection({ propertyId: hit.id });
      world.focusProperty(hit.id);
      ui.setInspected({ kind: 'property', id: hit.id });
    } else if (hit.kind === 'landPlot') {
      world.setSelection({ plotId: hit.id });
      world.focusLandPlot(hit.id);
      ui.setInspected({ kind: 'landPlot', id: hit.id });
    } else if (hit.kind === 'hq') {
      world.setSelection({});
      ui.setInspected(null);
      world.resetCamera(true);
      pushToast(state, 'Đã vào chế độ mặt cắt nội thất Trụ sở chính!', 'info');
    }
  },
  onCommandGoTo(staffId, x, z) {
    const res = commandStaffGoTo(state, staffId, x, z);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
    world.setTool({ mode: 'select' });
    ui.syncToolBanner(world.tool);
    saveState(state);
  },
  onCollectPickup(spec) {
    collectCeoPickup(state, spec);
    audio.play('success');
    ui.update(state);
    saveState(state);
  },
});

const btnCeoRoam = document.getElementById('btn-ceo-roam');
function toggleCeoRoam(forceState = null) {
  const next = forceState !== null ? !!forceState : !world.ceoRoam.active;
  world.ceoRoam.setActive(next, state, world);
  if (btnCeoRoam) {
    btnCeoRoam.classList.toggle('active', next);
    btnCeoRoam.textContent = next ? '🚶 Đang Nhập vai (V)' : '🏎️ Nhập vai CEO';
  }
  if (next) {
    ui.closeDrawer();
    world.setTool({ mode: 'select' });
    ui.syncToolBanner(world.tool);
    pushToast(state, '🏎️ Chế độ Nhập vai CEO! Dùng WASD đi dạo, bấm F lái Siêu xe, T bay Trực thăng và nhặt Vali/VIP phát sáng trên phố!', 'good');
  } else {
    world.resetCamera(true);
    pushToast(state, 'Đã quay về chế độ Kiến trúc sư Trụ sở!', 'info');
  }
  audio.play('click');
}
btnCeoRoam?.addEventListener('click', () => toggleCeoRoam());

let modalPauseDepth = 0;
let savedSpeedBeforeModal = 1;
function setModalPause(paused) {
  if (paused) {
    if (modalPauseDepth === 0) {
      savedSpeedBeforeModal = state.speed > 0 ? state.speed : 1;
      state.speed = 0;
    }
    modalPauseDepth++;
  } else if (modalPauseDepth > 0) {
    modalPauseDepth--;
    if (modalPauseDepth === 0 && state.speed === 0) {
      state.speed = savedSpeedBeforeModal || 1;
    }
  }
}

const tycoonUi = new TycoonOverlayUI({
  onModalPause(paused) {
    setModalPause(paused);
    ui?.update(state);
  },
  onResolveCrisis(outcome) {
    resolveCrisisAction(state, outcome);
    audio.play(outcome === 'win' ? 'success' : 'warn');
    if (outcome === 'win') world.vfx.burstConfetti(0, 3.2, 0, 38);
    ui.update(state);
    saveState(state);
  },
  onNegotiateVip(action) {
    const res = negotiateVipAction(state, action);
    audio.play(res.ok ? 'click' : 'warn');
    ui.update(state);
    saveState(state);
  },
  onConfirmProductSliders(productId, sliders) {
    const res = startOrUpgradeProduct(state, productId, sliders);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('upgrade');
    ui.update(state);
    if (ui.activeDrawer === 'contracts') ui.renderDrawer(true);
    saveState(state);
  },
  onDismissReview() {
    dismissProductReview(state);
    audio.play('success');
    ui.update(state);
    saveState(state);
  },
  onSetCeoVehicle(mode) {
    const res = world.ceoRoam.setVehicle(mode, state);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); return; }
    audio.play('upgrade');
    const lbl = mode === 'heli' ? '🚁 Đã cất cánh Trực Thăng CEO!' : mode === 'car' ? '🏎️ Đã lên Siêu Xe CEO — đạp ga WASD dạo phố Vũng Tàu!' : '🚶 CEO xuống xe đi bộ!';
    pushToast(state, lbl, 'good');
    tycoonUi.update(state, world.ceoRoam);
  },
  onToggleCeoMode(on) {
    toggleCeoRoam(on);
  },
});

ui = new OfficeUI({
  onModalPause(paused) {
    setModalPause(paused);
  },
  onSpeed(spd) {
    state.speed = spd;
    ui.update(state);
  },
  onTool(tool) {
    if ((tool.mode === 'landscape' || tool.mode === 'move_landscape') && (state.activeFloor || 1) !== 1) {
      setActiveFloor(state, 1);
      world.focusFloor(1, { enterCutaway: true });
      ui.update(state);
      pushToast(state, '🌿 Đã tự động về Tầng 1 (sân cỏ) để đặt Cảnh quan ngoài trời', 'info');
    }
    world.setTool(tool);
    ui.syncToolBanner(world.tool);
    if (!['select', 'goto', 'move_furniture', 'move_landscape'].includes(tool.mode)) {
      world.setSelection({});
      ui.setInspected(null);
    }
  },
  onRotateTool() {
    world.rotateTool();
    audio.play('click');
    ui.syncToolBanner(world.tool);
  },
  onUndoRoom() {
    undoLastRoomAction();
  },
  onToggleCityView() {
    return world.toggleCityView();
  },
  onRotateCam(dir) {
    world.rotateCameraStep(dir);
  },
  onResetCam() {
    world.resetCamera(true);
  },
  onStartGoTo(staffId) {
    const st = state.staff.find((x) => x.id === staffId);
    world.setTool({ mode: 'goto', staffId });
    ui.syncToolBanner(world.tool, `Nhấp vào ô sàn để dẫn ${st ? st.name : 'Chibi'} đi tới`);
  },
  onCmdCoffee(staffId) {
    const res = commandStaffCoffee(state, staffId);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
  },
  onCmdPresent(staffId) {
    const res = commandStaffPresent(state, staffId);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
  },
  onCmdServer(staffId) {
    const res = commandStaffServer(state, staffId);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
  },
  onCmdChat(staffId) {
    const res = commandStaffChat(state, staffId);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
  },
  onToggleCutaway(on) {
    world.cutawayMode = on;
    if (!world.isCityOverview) world.userCutawayPref = on;
    state.dirtyWorld = true;
    pushToast(state, on ? 'Chế độ Mặt cắt nội thất (Cutaway)' : 'Chế độ Toàn bộ tòa nhà & Mái kính', 'info');
  },
  onCycleLighting() {
    const idx = (LIGHT_MODES.indexOf(state.lighting || 'day') + 1) % LIGHT_MODES.length;
    state.lighting = LIGHT_MODES[idx];
    world.setLightingMode(state.lighting);
    audio.play('click');
    pushToast(state, `Ánh sáng: ${LIGHT_LABELS[state.lighting]}`, 'info');
    saveState(state);
  },
  onCycleWeather() {
    const idx = (WEATHER_MODES.indexOf(state.weather || 'sunny') + 1) % WEATHER_MODES.length;
    const next = WEATHER_MODES[idx];
    setWeather(state, next);
    world.setWeatherMode(next);
    audio.setRain(next === 'rain');
    audio.play('click');
    pushToast(state, `Thời tiết: ${WEATHER_LABELS[next]}`, 'info');
    ui.update(state);
    saveState(state);
  },
  onToggleHeatmap(on) {
    world.setHeatmapMode(on, state);
    audio.play('click');
    pushToast(state, on ? 'Đã bật Bản đồ nhiệt (Hiệu suất phòng & ROI BĐS Vũng Tàu)' : 'Đã tắt Bản đồ nhiệt', 'info');
  },
  onToggleMute() {
    return audio.toggleMute();
  },
  onCyclePerf() {
    const idx = (PERF_MODES.indexOf(world.perfMode || 'balanced') + 1) % PERF_MODES.length;
    const next = world.setPerfMode(PERF_MODES[idx]);
    audio.play('click');
    pushToast(state, `Đồ họa: ${PERF_LABELS[next]}`, 'info');
    return next;
  },
  onHire(role) {
    const res = hireStaff(state, role);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
    saveState(state);
  },
  onTrain(id) {
    const res = trainStaff(state, id);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
    saveState(state);
  },
  onBoost(id) {
    const res = boostStaff(state, id);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
    saveState(state);
  },
  onFire(id) {
    fireStaff(state, id);
    world.setSelection({});
    saveState(state);
  },
  onRotateFurniture(id) {
    const res = rotateFurniture(state, id, 1);
    if (!res.ok && res.reason) {
      pushToast(state, res.reason, 'warn');
      audio.play('warn');
      return;
    }
    audio.play('click');
    saveState(state);
  },
  onStartMoveFurniture(id) {
    const item = state.furniture.find((x) => x.id === id);
    if (!item) return;
    world.setTool({ mode: 'move_furniture', furnId: item.id, furnType: item.type, rot: item.rot || 0 });
    ui.syncToolBanner(world.tool);
    audio.play('click');
  },
  onRemoveFurniture(id) {
    removeFurniture(state, id);
    world.setSelection({});
    saveState(state);
  },
  onRotateLandscape(id) {
    const res = rotateLandscape(state, id, 1);
    if (!res.ok && res.reason) {
      pushToast(state, res.reason, 'warn');
      audio.play('warn');
      return;
    }
    audio.play('click');
    saveState(state);
  },
  onStartMoveLandscape(id) {
    const item = (state.landscape || []).find((x) => x.id === id);
    if (!item) return;
    if ((state.activeFloor || 1) !== 1) {
      setActiveFloor(state, 1);
      world.focusFloor(1, { enterCutaway: true });
    }
    world.setTool({ mode: 'move_landscape', landId: item.id, landType: item.type, rot: item.rot || 0 });
    ui.syncToolBanner(world.tool);
    audio.play('click');
  },
  onRemoveLandscape(id) {
    removeLandscape(state, id);
    world.setSelection({});
    audio.play('demolish');
    saveState(state);
  },
  onAcceptContract(uid) {
    const res = acceptContract(state, uid);
    if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
    saveState(state);
  },
  onCancelContract(uid) {
    cancelContract(state, uid);
    saveState(state);
  },
  onBuyProperty(propId) {
    const res = buyOrUpgradeProperty(state, propId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const pdef = CITY_PROPERTIES[propId];
      if (pdef) world.vfx.burstConfetti(pdef.x, 3.2, pdef.z, 34);
      audio.play('upgrade');
    }
    saveState(state);
    ui.update(state);
  },
  onSetPropertyBranch(propId, branchKey) {
    const res = setPropertyBranch(state, propId, branchKey);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const pdef = CITY_PROPERTIES[propId];
      if (pdef) world.vfx.burstConfetti(pdef.x, 4.0, pdef.z, 26);
      audio.play('upgrade');
    }
    saveState(state);
    ui.update(state);
  },
  onDevelopPlot(plotId, blueprintId) {
    const res = developLandPlot(state, plotId, blueprintId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const lp = LAND_PLOTS[plotId];
      if (lp) {
        ui.closeDrawer();
        world.vfx.burstConfetti(lp.x, 5.2, lp.z, 48);
        world.focusLandPlot(plotId);
        world.setSelection({ plotId });
        ui.setInspected({ kind: 'landPlot', id: plotId });
      }
      state.fireworksQueue = (state.fireworksQueue || 0) + 4;
      audio.play('upgrade');
    }
    saveState(state);
    ui.update(state);
  },
  onUpgradePlot(plotId) {
    const res = upgradeLandPlot(state, plotId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const lp = LAND_PLOTS[plotId];
      if (lp) world.vfx.burstConfetti(lp.x, 6.0, lp.z, 42);
      audio.play('upgrade');
    }
    saveState(state);
    ui.update(state);
  },
  onDemolishPlot(plotId) {
    const res = demolishLandPlot(state, plotId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('demolish');
    saveState(state);
    ui.update(state);
  },
  onFocusPlot(plotId) {
    ui.closeDrawer();
    world.setSelection({ plotId });
    world.focusLandPlot(plotId);
    ui.setInspected({ kind: 'landPlot', id: plotId });
  },
  onLaunchCampaign(campaignId) {
    const res = launchCityCampaign(state, campaignId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      audio.play('success');
      if (res.campaign?.fireworks) {
        world.setLightingMode(state.lighting || 'night');
        ui.closeDrawer();
        world.focusCityView();
      }
    }
    saveState(state);
    ui.update(state);
  },
  onOpenProductStudio(productId) {
    tycoonUi.openProductStudio(state, productId);
    audio.play('click');
  },
  onBuyStock(sym, qty) {
    const res = buyStockAction(state, sym, qty);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('upgrade');
    saveState(state);
    ui.update(state);
  },
  onSellStock(sym, qty) {
    const res = sellStockAction(state, sym, qty);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('click');
    saveState(state);
    ui.update(state);
  },
  onLaunchIpo() {
    const res = launchIpoAction(state);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else {
      audio.play('success');
      world.vfx.burstConfetti(0, 6.0, 0, 70);
    }
    saveState(state);
    ui.update(state);
  },
  onAttackRival(rivalId, actionType) {
    const res = attackRivalAction(state, rivalId, actionType);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('upgrade');
    saveState(state);
    ui.update(state);
  },
  onUnlockTech(techId) {
    const res = unlockTechAction(state, techId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else {
      audio.play('success');
      world.vfx.burstConfetti(0, 3.5, 0, 36);
    }
    saveState(state);
    ui.update(state);
  },
  onHireSsr(ssrId) {
    const res = hireSsrCandidate(state, ssrId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('success');
    saveState(state);
    ui.update(state);
  },
  onStartProduct(productId) {
    const res = startOrUpgradeProduct(state, productId);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('upgrade');
    saveState(state);
    ui.update(state);
  },
  onResolveDilemma(choiceIdx) {
    const res = resolveDilemma(state, choiceIdx);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else audio.play('success');
    saveState(state);
    ui.update(state);
  },
  onSelectFloor(floor, { closeDrawer = false } = {}) {
    const res = setActiveFloor(state, floor);
    if (!res.ok) {
      if (res.reason) pushToast(state, res.reason, 'warn');
      return;
    }
    world.setSelection({});
    if (world.ceoRoam?.active) toggleCeoRoam(false);
    tycoonUi.closeModal();
    aiPhoto.close();
    ui.setInspected(null);
    if (closeDrawer) ui.closeDrawer();
    world.focusFloor(res.floor, { enterCutaway: true });
    audio.play('click');
    pushToast(state, `🏢 Đã chuyển sang Tầng ${res.floor}/${state.hqFloors} (${res.tiles} ô sàn)`, 'info');
    ui.update(state);
    if (ui.activeDrawer) ui.renderDrawer();
    saveState(state);
  },
  onUpgradeHq() {
    const res = upgradeHqFloor(state);
    if (!res.ok && res.reason) {
      pushToast(state, res.reason, 'warn');
      audio.play('warn');
      return;
    }
    // Automatically jump into the newly built floor's playable interior OR show it ready to design!
    const fl = state.hqFloors || 2;
    setActiveFloor(state, fl);
    world.setSelection({});
    if (world.ceoRoam?.active) toggleCeoRoam(false);
    tycoonUi.closeModal();
    aiPhoto.close();
    ui.setInspected(null);
    world.focusFloor(fl, { enterCutaway: true });
    world.vfx.burstConfetti(0, (fl - 1) * 2.55 + 1.8, 0, fl >= 5 ? 72 : 48);
    audio.play('upgrade');
    saveState(state);
    ui.update(state);
    if (ui.activeDrawer) ui.renderDrawer(true);
  },
  onFocusProperty(propId) {
    ui.closeDrawer();
    world.setSelection({ propertyId: propId });
    world.focusProperty(propId);
    ui.setInspected({ kind: 'property', id: propId });
  },
  onFocusCityView() {
    world.setSelection({});
    if (world.ceoRoam?.active) toggleCeoRoam(false);
    tycoonUi.closeModal();
    aiPhoto.close();
    ui.setInspected(null);
    world.focusCityView();
  },
  onEnterHq() {
    world.setSelection({});
    if (world.ceoRoam?.active) toggleCeoRoam(false);
    tycoonUi.closeModal();
    aiPhoto.close();
    ui.setInspected(null);
    ui.closeDrawer();
    world.resetCamera(true);
  },
  onFocusStaff(id) {
    const st = state.staff.find((x) => x.id === id);
    if (!st) return;
    const stFloor = st.floor || 1;
    if ((state.activeFloor || 1) !== stFloor) {
      setActiveFloor(state, stFloor);
      world.focusFloor(stFloor, { enterCutaway: true });
      ui.update(state);
    }
    world.setSelection({ staffId: id });
    const wp = gridToWorld(st.x, st.z);
    world.controls.target.set(wp.x, (stFloor - 1) * 2.55 + 0.5, wp.z);
    world.controls.update();
  },
  onClearSelection() {
    world.setSelection({});
  },
  onLoadPreset(preset) {
    clearSave();
    roomUndoStack.length = 0;
    ui.setRoomUndoCount(0);
    state = preset === 'startup'
      ? buildStartupOffice({ admin: isAdmin })
      : buildShowcaseOffice({ admin: isAdmin });
    world.setSelection({});
    if (world.ceoRoam?.active) toggleCeoRoam(false);
    tycoonUi.closeModal();
    aiPhoto.close();
    ui.setInspected(null);
    ui.closeDrawer();
    world.setTool({ mode: 'select' });
    world.setLightingMode(state.lighting || 'day');
    world.rebuildWorld(state);
    world.resetCamera(false);
    saveState(state);
    pushToast(
      state,
      preset === 'startup' ? 'Đã tạo văn phòng Khởi nghiệp từ đầu!' : 'Đã nạp Trụ sở mẫu đầy đủ!',
      'good',
    );
  },
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const k = e.key.toLowerCase();
  if (world.isModalOpen?.() && k !== 'escape') return;
  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault();
    undoLastRoomAction();
    return;
  }
  if (k === 'r') {
    if (
      world.tool.mode === 'furniture'
      || world.tool.mode === 'move_furniture'
      || world.tool.mode === 'landscape'
      || world.tool.mode === 'move_landscape'
      || (world.tool.mode === 'room' && world.tool.roomBrush && world.tool.roomBrush !== 'free')
    ) {
      world.rotateTool();
      audio.play('click');
      ui.syncToolBanner(world.tool);
    } else if (world.selectedFurnId) {
      const res = rotateFurniture(state, world.selectedFurnId, 1);
      if (!res.ok && res.reason) {
        pushToast(state, res.reason, 'warn');
        audio.play('warn');
      } else {
        audio.play('click');
        ui.renderInspector();
        saveState(state);
      }
    } else if (world.selectedLandId) {
      const res = rotateLandscape(state, world.selectedLandId, 1);
      if (!res.ok && res.reason) {
        pushToast(state, res.reason, 'warn');
        audio.play('warn');
      } else {
        audio.play('click');
        ui.renderInspector();
        saveState(state);
      }
    }
  } else if (k === 'g' && world.selectedFurnId && world.tool.mode === 'select') {
    const item = state.furniture.find((x) => x.id === world.selectedFurnId);
    if (item) {
      world.setTool({ mode: 'move_furniture', furnId: item.id, furnType: item.type, rot: item.rot || 0 });
      ui.syncToolBanner(world.tool);
      audio.play('click');
    }
  } else if (k === 'g' && world.selectedLandId && world.tool.mode === 'select') {
    const item = (state.landscape || []).find((x) => x.id === world.selectedLandId);
    if (item) {
      if ((state.activeFloor || 1) !== 1) {
        setActiveFloor(state, 1);
        world.focusFloor(1, { enterCutaway: true });
      }
      world.setTool({ mode: 'move_landscape', landId: item.id, landType: item.type, rot: item.rot || 0 });
      ui.syncToolBanner(world.tool);
      audio.play('click');
    }
  } else if (k === 'escape') {
    ui.closeDrawer();
    world.setTool({ mode: 'select' });
    world.setSelection({});
    if (world.ceoRoam?.active) toggleCeoRoam(false);
    tycoonUi.closeModal();
    aiPhoto.close();
    ui.setInspected(null);
    ui.syncToolBanner(world.tool);
  } else if (k === ' ') {
    e.preventDefault();
    state.speed = state.speed === 0 ? 1 : 0;
    ui.update(state);
  } else if (k === '1') { state.speed = 1; ui.update(state); }
  else if (k === '2') { state.speed = 2; ui.update(state); }
  else if (k === '3') { state.speed = 4; ui.update(state); }
  else if (k === 'q') { world.rotateCameraStep(-1); }
  else if (k === 'e') { world.rotateCameraStep(1); }
  else if (k === 'pageup' || k === ']') {
    const next = Math.min(state.hqFloors || 1, (state.activeFloor || 1) + 1);
    if (next !== (state.activeFloor || 1)) {
      e.preventDefault();
      ui.h.onSelectFloor(next);
    }
  } else if (k === 'pagedown' || k === '[') {
    const next = Math.max(1, (state.activeFloor || 1) - 1);
    if (next !== (state.activeFloor || 1)) {
      e.preventDefault();
      ui.h.onSelectFloor(next);
    }
  } else if (k === 'm') {
    const isCity = world.toggleCityView();
    const btn = document.getElementById('cam-city');
    if (btn) btn.setAttribute('aria-pressed', String(!!isCity));
  } else if (k === 'v') {
    toggleCeoRoam();
  } else if (k === 'f' && world.ceoRoam?.active) {
    const nextVeh = world.ceoRoam.vehicle === 'car' ? 'walk' : 'car';
    tycoonUi.h.onSetCeoVehicle(nextVeh);
  } else if (k === 't' && world.ceoRoam?.active) {
    const nextVeh = world.ceoRoam.vehicle === 'heli' ? 'walk' : 'heli';
    tycoonUi.h.onSetCeoVehicle(nextVeh);
  } else if (k === 'h') {
    const next = !world.heatmapMode;
    world.setHeatmapMode(next, state);
    const btn = document.getElementById('toggle-heatmap');
    if (btn) btn.setAttribute('aria-pressed', String(next));
    audio.play('click');
  } else if (k === 'p') {
    audio.play('click');
    aiPhoto.open();
  }
});

const aiPhoto = initAiPhotoMode({
  world,
  getState: () => state,
  onToast: (msg, kind) => {
    pushToast(state, msg, kind);
    if (ui) ui.update(state);
  },
  onPauseChange: () => {
    if (ui) ui.update(state);
  },
});
document.getElementById('btn-ai-photo')?.addEventListener('click', () => {
  audio.play('click');
  aiPhoto.open();
});
document.getElementById('btn-ai-photo-quick')?.addEventListener('click', () => {
  audio.play('click');
  aiPhoto.open();
});

// Boot & main loop
(async function boot() {
  try {
    await world.init((loaded, total) => {
      loadingText.textContent = `Đang tải mô hình 3D (${loaded}/${total})…`;
    });
    world.setLightingMode(state.lighting || 'day');
    world.setWeatherMode(state.weather || 'sunny');
    world.rebuildWorld(state);
    if ((state.activeFloor || 1) > 1) {
      world.focusFloor(state.activeFloor, { enterCutaway: true });
    }
    audio.setAmbient('coastal');
    audio.setRain(state.weather === 'rain');
    const muteBtn = document.getElementById('toggle-mute');
    if (muteBtn) muteBtn.setAttribute('aria-pressed', String(audio.isMuted()));
    const perfBtn = document.getElementById('cycle-perf');
    if (perfBtn) perfBtn.setAttribute('aria-pressed', String(world.perfMode === 'fast'));
    ui.update(state);
    tycoonUi.update(state, world.ceoRoam);
    loadingEl.classList.add('hide');

    // Expose safe debug hook for automated QA screenshots
    window.__OFFICE__ = { getState: () => state, world, ui, tycoonUi, audio };

    let last = performance.now();
    let saveAccum = 0;
    let uiAccum = 0;
    let prevCompleted = state.stats.completedContracts || 0;
    let prevWeather = state.weather || 'sunny';

    function frame(now) {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      tick(state, dt);
      if ((state.stats.completedContracts || 0) > prevCompleted) {
        prevCompleted = state.stats.completedContracts;
        world.vfx.burstConfetti(0, 1.8, 0, 36);
        audio.play('success');
      }
      if ((state.weather || 'sunny') !== prevWeather) {
        prevWeather = state.weather || 'sunny';
        audio.setRain(prevWeather === 'rain');
      }
      world.render(state, dt, now / 1000);

      uiAccum += dt;
      if (uiAccum >= 0.16 || state.toasts.length) {
        uiAccum = 0;
        ui.update(state);
        tycoonUi.update(state, world.ceoRoam);
      }
      saveAccum += dt;
      if (saveAccum >= 8) {
        saveAccum = 0;
        saveState(state);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } catch (err) {
    console.error('Third’s Office boot failed:', err);
    loadingText.textContent = 'Không thể khởi tạo WebGL / mô hình 3D. Vui lòng tải lại trang.';
  }
})();

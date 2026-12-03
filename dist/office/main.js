// Third's Office — Main entry point coordinating Simulation, 3D World & Studio UI.
import {
  tick, saveState, loadState, clearSave,
  paintRoomRect, clearRoomCell, placeFurniture, removeFurniture,
  hireStaff, trainStaff, boostStaff, fireStaff,
  commandStaffGoTo, commandStaffCoffee, commandStaffPresent, commandStaffServer, commandStaffChat,
  acceptContract, cancelContract, buyOrUpgradeProperty, upgradeHqFloor, setWeather, pushToast,
} from './sim.js';
import { CITY_PROPERTIES } from './data.js';
import { buildShowcaseOffice, buildStartupOffice } from './showcase.js';
import { OfficeWorld, gridToWorld } from './world.js';
import { OfficeUI } from './ui.js';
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

let ui;
const world = new OfficeWorld(worldContainer, popupLayer, {
  onRoomPreview(plan) {
    if (!ui) return;
    if (!plan.cells.length) {
      ui.syncToolBanner(world.tool);
    } else {
      const costStr = state.admin ? 'Miễn phí' : `$${plan.cost.toLocaleString('en-US')}`;
      ui.syncToolBanner(world.tool, `Đang chọn ${plan.cells.length} ô · Chi phí: ${costStr}`);
    }
  },
  onRoomPaint(x0, z0, x1, z1, roomType) {
    const res = paintRoomRect(state, x0, z0, x1, z1, roomType);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const wp = gridToWorld((x0 + x1) / 2, (z0 + z1) / 2);
      world.vfx.burstDust(wp.x, 0.2, wp.z, 18);
      audio.play('build');
    }
    ui.syncToolBanner(world.tool);
    saveState(state);
  },
  onPlaceFurniture(type, x, z, rot) {
    const res = placeFurniture(state, type, x, z, rot);
    if (!res.ok && res.reason) { pushToast(state, res.reason, 'warn'); audio.play('warn'); }
    else if (res.ok) {
      const wp = gridToWorld(x, z);
      world.vfx.burstDust(wp.x, 0.2, wp.z, 12);
      audio.play('build');
    }
    saveState(state);
  },
  onDemolish(cell, furnId) {
    if (furnId) {
      const res = removeFurniture(state, furnId);
      if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
      else audio.play('demolish');
    } else if (cell) {
      const res = clearRoomCell(state, cell.x, cell.z);
      if (!res.ok && res.reason) pushToast(state, res.reason, 'warn');
      else audio.play('demolish');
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
    } else if (hit.kind === 'property') {
      world.setSelection({ propertyId: hit.id });
      world.focusProperty(hit.id);
      ui.setInspected({ kind: 'property', id: hit.id });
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
});

ui = new OfficeUI({
  onSpeed(spd) {
    state.speed = spd;
    ui.update(state);
  },
  onTool(tool) {
    world.setTool(tool);
    ui.syncToolBanner(world.tool);
    if (tool.mode !== 'select' && tool.mode !== 'goto') {
      world.setSelection({});
      ui.setInspected(null);
    }
  },
  onRotateTool() {
    world.rotateTool();
    ui.syncToolBanner(world.tool);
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
  onRemoveFurniture(id) {
    removeFurniture(state, id);
    world.setSelection({});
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
  onUpgradeHq() {
    const res = upgradeHqFloor(state);
    if (!res.ok && res.reason) {
      pushToast(state, res.reason, 'warn');
      audio.play('warn');
      return;
    }
    // Frame the newly constructed multi-story HQ exterior cleanly so the player immediately sees the new floor!
    world.cutawayMode = false;
    world.isCityOverview = true;
    world.lastZoomZone = 'far';
    world.syncCutawayButton();
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) cityBtn.setAttribute('aria-pressed', 'true');
    world.controls.target.set(0, 2.2, 0.5);
    world.applyIsoAngle(0, 0.46);
    state.dirtyWorld = true;
    world.vfx.burstConfetti(0, (state.hqFloors || 2) * 2.55 + 1.0, 0, 44);
    audio.play('upgrade');
    saveState(state);
    ui.update(state);
  },
  onFocusProperty(propId) {
    ui.closeDrawer();
    world.setSelection({ propertyId: propId });
    world.focusProperty(propId);
    ui.setInspected({ kind: 'property', id: propId });
  },
  onFocusCityView() {
    world.setSelection({});
    ui.setInspected(null);
    world.focusCityView();
  },
  onEnterHq() {
    world.setSelection({});
    ui.setInspected(null);
    ui.closeDrawer();
    world.resetCamera(true);
  },
  onFocusStaff(id) {
    const st = state.staff.find((x) => x.id === id);
    if (!st) return;
    world.setSelection({ staffId: id });
    const wp = gridToWorld(st.x, st.z);
    world.controls.target.set(wp.x, 0.5, wp.z);
    world.controls.update();
  },
  onClearSelection() {
    world.setSelection({});
  },
  onLoadPreset(preset) {
    clearSave();
    state = preset === 'startup'
      ? buildStartupOffice({ admin: isAdmin })
      : buildShowcaseOffice({ admin: isAdmin });
    world.setSelection({});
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
  if (k === 'r' && world.tool.mode === 'furniture') {
    world.rotateTool();
    ui.syncToolBanner(world.tool);
  } else if (k === 'escape') {
    ui.closeDrawer();
    world.setTool({ mode: 'select' });
    world.setSelection({});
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
  else if (k === 'm') {
    const isCity = world.toggleCityView();
    const btn = document.getElementById('cam-city');
    if (btn) btn.setAttribute('aria-pressed', String(!!isCity));
  } else if (k === 'h') {
    const next = !world.heatmapMode;
    world.setHeatmapMode(next, state);
    const btn = document.getElementById('toggle-heatmap');
    if (btn) btn.setAttribute('aria-pressed', String(next));
    audio.play('click');
  }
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
    audio.setAmbient('coastal');
    audio.setRain(state.weather === 'rain');
    const muteBtn = document.getElementById('toggle-mute');
    if (muteBtn) muteBtn.setAttribute('aria-pressed', String(audio.isMuted()));
    ui.update(state);
    loadingEl.classList.add('hide');

    // Expose safe debug hook for automated QA screenshots
    window.__OFFICE__ = { getState: () => state, world, ui, audio };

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

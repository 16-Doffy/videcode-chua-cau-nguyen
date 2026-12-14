// Third's Office — Studio Glass UI controller (drawers, inspector, HUD, charts, toasts).
import {
  GRID, ROOMS, ROOM_ORDER, FURNITURE, FURNITURE_CATS, LANDSCAPE, LANDSCAPE_CATS,
  ROLES, ROLE_ORDER, GOALS, HQ_FLOORS, CITY_PROPERTIES, CITY_PROPERTY_ORDER,
  LAND_PLOTS, LAND_PLOT_ORDER, CITY_CAMPAIGNS, CITY_CAMPAIGN_ORDER,
  OWN_PRODUCTS, OWN_PRODUCT_ORDER,
} from './data.js';
import { computeMetrics, getFloorGrid, getRoomAt, getPropertyIncome, getLandPlotIncome } from './sim.js';
import { renderMarketDrawerHtml, renderSsrHeadhunterHtml } from './tycoon_ui.js';
import { STAFF_TRAITS, ensureTycoonState } from './tycoon_systems.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function moneyFmt(n) {
  const v = Math.round(n);
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`;
}

function starSvg(filled) {
  return `<svg viewBox="0 0 24 24" fill="${filled ? '#f59e0b' : 'rgba(120,94,68,0.22)'}"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
}

const CLOSE_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`;

const STATE_LABELS = {
  working: 'Đang gõ máy làm việc tại bàn',
  walking: 'Đang di chuyển trong trụ sở',
  break: 'Đang thưởng thức cà phê / nghỉ ngơi',
  presenting: 'Đang thuyết trình ý tưởng trước bảng',
  maintaining: 'Đang kiểm tra & tối ưu Tủ Server',
  chatting: 'Đang trao đổi ý tưởng cùng đồng nghiệp',
  celebrate: 'Đang nhảy ăn mừng thành tích!',
  idle: 'Đang thư giãn / sẵn sàng nhận lệnh',
};

export class OfficeUI {
  constructor(handlers) {
    this.h = handlers;
    this.activeDrawer = null;
    this.furnCat = 'work';
    this.landCat = 'nature';
    this.staffTab = 'team'; // 'team' | 'hire' | 'ssr'
    this.cityTab = 'plots'; // 'plots' | 'props' | 'campaigns'
    this.marketTab = 'stocks'; // 'stocks' | 'rivals' | 'tech'
    this.contractTab = 'contracts'; // 'contracts' | 'products'
    this.selectedRoomType = 'dev';
    this.roomBrush = 'free'; // 'free' | '3x3' | '4x3' | 'erase'
    this.roomUndoCount = 0;
    this.selectedFurnType = 'dev_station';
    this.selectedLandType = 'land_palm';
    this.inspected = null; // { kind: 'staff' | 'furniture' | 'landscape' | 'property' | 'landPlot', id }

    this.$money = document.getElementById('hud-money');
    this.$net = document.getElementById('hud-net');
    this.$rep = document.getElementById('hud-rep');
    this.$staff = document.getElementById('hud-staff');
    this.$stars = document.getElementById('hud-stars');
    this.$day = document.getElementById('hud-day');
    this.$name = document.getElementById('company-name');
    this.$tier = document.getElementById('company-tier');
    this.$btnStudioUp = document.getElementById('btn-studio-upgrade');
    this.$adminTag = document.getElementById('admin-tag');
    this.$sandboxLink = document.getElementById('btn-sandbox');

    this.$tracker = document.getElementById('project-tracker');
    this.$eventPill = document.getElementById('city-event-pill');
    this.$drawer = document.getElementById('drawer');
    this.$inspector = document.getElementById('inspector');
    this.$floorSwitcher = document.getElementById('floor-switcher');
    this.$toasts = document.getElementById('toasts');
    this.$modeBanner = document.getElementById('mode-banner');
    this.$modeText = document.getElementById('mode-text');
    this.$btnTogglePalette = document.getElementById('btn-toggle-palette');
    this.$btnRotate = document.getElementById('btn-rotate-tool');
    this.lastBuildDrawer = null; // 'rooms' | 'furniture' | 'landscape' so user can toggle panel on/off without canceling tool!
    this.$dilemma = document.getElementById('dilemma-modal');
    this.$tips = document.getElementById('tips');

    this.bindStaticEvents();
  }

  bindStaticEvents() {
    // Speed controls
    document.querySelectorAll('.speed button[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const spd = Number(btn.dataset.speed);
        this.h.onSpeed(spd);
      });
    });

    // Top HUD 1-click Studio HQ Upgrade button
    this.$btnStudioUp?.addEventListener('click', () => {
      if (this.activeDrawer === 'studio') {
        this.closeDrawer();
        this.h.onTool({ mode: 'select' });
      } else {
        this.openDrawer('studio');
      }
    });

    // Floating Multi-Floor Switcher (T1..T5)
    this.$floorSwitcher?.addEventListener('click', (e) => {
      const stepBtn = e.target.closest('[data-floor-step]');
      if (stepBtn && this.state) {
        const delta = Number(stepBtn.dataset.floorStep);
        const cur = this.state.activeFloor || 1;
        const maxF = this.state.hqFloors || 1;
        const next = Math.max(1, Math.min(maxF, cur + delta));
        if (next !== cur) this.h.onSelectFloor(next);
        return;
      }
      const flBtn = e.target.closest('[data-floor-pick]');
      if (flBtn && this.state) {
        const f = Number(flBtn.dataset.floorPick);
        if (f <= (this.state.hqFloors || 1)) {
          this.h.onSelectFloor(f);
        } else {
          this.openDrawer('studio');
        }
      }
    });

    // Bottom dock buttons
    document.querySelectorAll('.dock button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const drawer = btn.dataset.drawer;
        const action = btn.dataset.action;
        if (action === 'select') {
          this.closeDrawer();
          this.h.onTool({ mode: 'select' });
        } else if (action === 'demolish') {
          this.closeDrawer();
          this.h.onTool({ mode: 'demolish' });
        } else if (drawer) {
          if (this.activeDrawer === drawer) {
            this.closeDrawer();
            this.h.onTool({ mode: 'select' });
          } else {
            this.openDrawer(drawer);
          }
        }
      });
    });

    // Mode banner buttons
    this.$btnTogglePalette?.addEventListener('click', () => {
      if (this.activeDrawer === 'rooms' || this.activeDrawer === 'furniture' || this.activeDrawer === 'landscape') {
        this.hideBuildPanelOnly();
      } else if (this.lastBuildDrawer) {
        this.showBuildPanelOnly(this.lastBuildDrawer);
      }
    });
    this.$btnRotate.addEventListener('click', () => this.h.onRotateTool());
    document.getElementById('btn-cancel-tool').addEventListener('click', () => {
      this.closeDrawer();
      this.h.onTool({ mode: 'select' });
    });

    // Camera & lighting buttons
    const cityBtn = document.getElementById('cam-city');
    if (cityBtn) {
      cityBtn.addEventListener('click', () => {
        const isCity = this.h.onToggleCityView();
        cityBtn.setAttribute('aria-pressed', String(!!isCity));
      });
    }
    document.getElementById('cam-rot-l').addEventListener('click', () => this.h.onRotateCam(-1));
    document.getElementById('cam-rot-r').addEventListener('click', () => this.h.onRotateCam(1));
    document.getElementById('cam-reset').addEventListener('click', () => {
      if (cityBtn) cityBtn.setAttribute('aria-pressed', 'false');
      this.h.onResetCam();
    });
    document.getElementById('toggle-cutaway').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const next = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(next));
      this.h.onToggleCutaway(next);
    });
    document.getElementById('cycle-lighting').addEventListener('click', () => this.h.onCycleLighting());
    document.getElementById('cycle-weather')?.addEventListener('click', () => this.h.onCycleWeather());
    document.getElementById('toggle-heatmap')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const next = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(next));
      this.h.onToggleHeatmap(next);
    });
    document.getElementById('toggle-mute')?.addEventListener('click', (e) => {
      const muted = this.h.onToggleMute();
      e.currentTarget.setAttribute('aria-pressed', String(!!muted));
    });
    document.getElementById('cycle-perf')?.addEventListener('click', (e) => {
      const mode = this.h.onCyclePerf();
      e.currentTarget.setAttribute('aria-pressed', String(mode === 'fast'));
    });

    // Footer & Tips buttons
    document.getElementById('btn-showcase').addEventListener('click', () => this.h.onLoadPreset('showcase'));
    document.getElementById('btn-startup').addEventListener('click', () => this.h.onLoadPreset('startup'));
    document.getElementById('btn-help').addEventListener('click', () => { this.$tips.hidden = false; });
    document.getElementById('tips-close').addEventListener('click', () => {
      this.$tips.hidden = true;
      try { localStorage.setItem('thirds_office_seen_tips', '1'); } catch {}
    });

    // Project tracker click delegation
    this.$tracker.addEventListener('click', (e) => {
      const prodBtn = e.target.closest('[data-open-products]');
      if (prodBtn) {
        this.contractTab = 'products';
        this.openDrawer('contracts');
        return;
      }
      const openBtn = e.target.closest('[data-open-contracts]');
      if (openBtn) this.openDrawer('contracts');
    });

    // CEO Dilemma modal click delegation
    this.$dilemma?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dilemma-choice]');
      if (btn) {
        this.h.onResolveDilemma(Number(btn.dataset.dilemmaChoice));
      }
    });

    // Drawer event delegation
    this.$drawer.addEventListener('click', (e) => {
      if (e.target.closest('.drawer-close')) {
        this.closeDrawer();
        this.h.onTool({ mode: 'select' });
        return;
      }

      const roomBrushBtn = e.target.closest('[data-room-brush]');
      if (roomBrushBtn) {
        this.roomBrush = roomBrushBtn.dataset.roomBrush;
        if (this.roomBrush === 'erase') {
          this.h.onTool({ mode: 'erase_room', roomBrush: 'free' });
        } else {
          this.h.onTool({ mode: 'room', roomType: this.selectedRoomType, roomBrush: this.roomBrush });
        }
        this.renderDrawer();
        return;
      }

      if (e.target.closest('[data-room-undo]')) {
        this.h.onUndoRoom();
        this.renderDrawer();
        return;
      }

      const roomBtn = e.target.closest('[data-pick-room]');
      if (roomBtn) {
        this.selectedRoomType = roomBtn.dataset.pickRoom;
        if (this.roomBrush === 'erase') this.roomBrush = 'free';
        this.h.onTool({ mode: 'room', roomType: this.selectedRoomType, roomBrush: this.roomBrush });
        this.renderDrawer();
        return;
      }

      const fCatBtn = e.target.closest('[data-fcat]');
      if (fCatBtn) {
        this.furnCat = fCatBtn.dataset.fcat;
        this.renderDrawer();
        return;
      }

      const furnBtn = e.target.closest('[data-pick-furn]');
      if (furnBtn) {
        this.selectedFurnType = furnBtn.dataset.pickFurn;
        this.lastBuildDrawer = 'furniture';
        this.h.onTool({ mode: 'furniture', furnType: this.selectedFurnType });
        // Auto-collapse panel right after picking an item so 100% of the 3D floor is unobstructed!
        this.hideBuildPanelOnly();
        return;
      }

      const lCatBtn = e.target.closest('[data-lcat]');
      if (lCatBtn) {
        this.landCat = lCatBtn.dataset.lcat;
        this.renderDrawer();
        return;
      }

      const landBtn = e.target.closest('[data-pick-land]');
      if (landBtn) {
        this.selectedLandType = landBtn.dataset.pickLand;
        this.lastBuildDrawer = 'landscape';
        this.h.onTool({ mode: 'landscape', landType: this.selectedLandType });
        this.hideBuildPanelOnly();
        return;
      }

      const cityTabBtn = e.target.closest('[data-city-tab]');
      if (cityTabBtn) {
        this.cityTab = cityTabBtn.dataset.cityTab;
        this.renderDrawer();
        return;
      }

      const cTabBtn = e.target.closest('[data-ctab]');
      if (cTabBtn) {
        this.contractTab = cTabBtn.dataset.ctab;
        this.renderDrawer();
        return;
      }

      const devPlotBtn = e.target.closest('[data-develop-plot]');
      if (devPlotBtn) {
        const [plotId, bpId] = devPlotBtn.dataset.developPlot.split('|');
        this.h.onDevelopPlot(plotId, bpId);
        this.renderDrawer(true);
        return;
      }

      const upPlotBtn = e.target.closest('[data-upgrade-plot]');
      if (upPlotBtn) {
        this.h.onUpgradePlot(upPlotBtn.dataset.upgradePlot);
        this.renderDrawer(true);
        return;
      }

      const delPlotBtn = e.target.closest('[data-demolish-plot]');
      if (delPlotBtn) {
        this.h.onDemolishPlot(delPlotBtn.dataset.demolishPlot);
        this.renderDrawer(true);
        return;
      }

      const focusPlotBtn = e.target.closest('[data-focus-plot]');
      if (focusPlotBtn) {
        this.h.onFocusPlot(focusPlotBtn.dataset.focusPlot);
        return;
      }

      const branchBtn = e.target.closest('[data-prop-branch]');
      if (branchBtn) {
        const [propId, brKey] = branchBtn.dataset.propBranch.split('|');
        this.h.onSetPropertyBranch(propId, brKey);
        this.renderDrawer(true);
        return;
      }

      const campBtn = e.target.closest('[data-launch-campaign]');
      if (campBtn) {
        this.h.onLaunchCampaign(campBtn.dataset.launchCampaign);
        this.renderDrawer(true);
        return;
      }

      const startProdBtn = e.target.closest('[data-start-product]');
      if (startProdBtn) {
        this.h.onOpenProductStudio(startProdBtn.dataset.startProduct);
        return;
      }

      const mTabBtn = e.target.closest('[data-mtab]');
      if (mTabBtn) {
        this.marketTab = mTabBtn.dataset.mtab;
        this.renderDrawer();
        return;
      }

      const buyStk = e.target.closest('[data-buy-stock]');
      if (buyStk) {
        const [sym, qty] = buyStk.dataset.buyStock.split('|');
        this.h.onBuyStock(sym, Number(qty));
        this.renderDrawer(true);
        return;
      }

      const sellStk = e.target.closest('[data-sell-stock]');
      if (sellStk) {
        const [sym, qty] = sellStk.dataset.sellStock.split('|');
        this.h.onSellStock(sym, Number(qty));
        this.renderDrawer(true);
        return;
      }

      if (e.target.closest('[data-launch-ipo]')) {
        this.h.onLaunchIpo();
        this.renderDrawer(true);
        return;
      }

      const atkRiv = e.target.closest('[data-attack-rival]');
      if (atkRiv) {
        const [rid, act] = atkRiv.dataset.attackRival.split('|');
        this.h.onAttackRival(rid, act);
        this.renderDrawer(true);
        return;
      }

      const techBtn = e.target.closest('[data-unlock-tech]');
      if (techBtn) {
        this.h.onUnlockTech(techBtn.dataset.unlockTech);
        this.renderDrawer(true);
        return;
      }

      const ssrBtn = e.target.closest('[data-hire-ssr]');
      if (ssrBtn) {
        this.h.onHireSsr(ssrBtn.dataset.hireSsr);
        this.renderDrawer(true);
        return;
      }

      const sTabBtn = e.target.closest('[data-stab]');
      if (sTabBtn) {
        this.staffTab = sTabBtn.dataset.stab;
        this.renderDrawer();
        return;
      }

      const hireBtn = e.target.closest('[data-hire-role]');
      if (hireBtn) {
        this.h.onHire(hireBtn.dataset.hireRole);
        this.renderDrawer();
        return;
      }

      const trainBtn = e.target.closest('[data-train-id]');
      if (trainBtn) {
        this.h.onTrain(trainBtn.dataset.trainId);
        this.renderDrawer();
        return;
      }

      const boostBtn = e.target.closest('[data-boost-id]');
      if (boostBtn) {
        this.h.onBoost(boostBtn.dataset.boostId);
        this.renderDrawer();
        return;
      }

      const fireBtn = e.target.closest('[data-fire-id]');
      if (fireBtn) {
        this.h.onFire(fireBtn.dataset.fireId);
        this.renderDrawer();
        return;
      }

      const acceptBtn = e.target.closest('[data-accept-offer]');
      if (acceptBtn) {
        this.h.onAcceptContract(acceptBtn.dataset.acceptOffer);
        this.renderDrawer();
        return;
      }

      const cancelBtn = e.target.closest('[data-cancel-proj]');
      if (cancelBtn) {
        this.h.onCancelContract(cancelBtn.dataset.cancelProj);
        this.renderDrawer();
        return;
      }

      const focusStaffBtn = e.target.closest('[data-inspect-staff]');
      if (focusStaffBtn) {
        this.setInspected({ kind: 'staff', id: focusStaffBtn.dataset.inspectStaff });
        this.h.onFocusStaff(focusStaffBtn.dataset.inspectStaff);
        return;
      }

      if (e.target.closest('[data-upgrade-hq]')) {
        this.h.onUpgradeHq();
        this.renderDrawer(true);
        return;
      }

      if (e.target.closest('[data-open-studio-drawer]')) {
        this.openDrawer('studio');
        return;
      }

      if (e.target.closest('[data-open-rooms-drawer]')) {
        this.openDrawer('rooms');
        return;
      }

      const gotoFloorBtn = e.target.closest('[data-goto-floor]');
      if (gotoFloorBtn) {
        const f = Number(gotoFloorBtn.dataset.gotoFloor);
        this.h.onSelectFloor(f, { closeDrawer: true });
        return;
      }

      if (e.target.closest('[data-enter-hq]')) {
        this.h.onEnterHq();
        return;
      }

      if (e.target.closest('[data-open-city-view]')) {
        this.h.onFocusCityView();
        return;
      }

      const focusPropBtn = e.target.closest('[data-focus-prop]');
      if (focusPropBtn) {
        this.h.onFocusProperty(focusPropBtn.dataset.focusProp);
        return;
      }

      const buyPropBtn = e.target.closest('[data-buy-prop]');
      if (buyPropBtn) {
        this.h.onBuyProperty(buyPropBtn.dataset.buyProp);
        this.renderDrawer(true);
      }
    });

    // Inspector event delegation
    this.$inspector.addEventListener('click', (e) => {
      if (e.target.closest('.drawer-close')) {
        this.setInspected(null);
        this.h.onClearSelection();
        return;
      }
      const cmdGoto = e.target.closest('[data-cmd-goto]');
      if (cmdGoto) { this.h.onStartGoTo(cmdGoto.dataset.cmdGoto); return; }
      const cmdCoffee = e.target.closest('[data-cmd-coffee]');
      if (cmdCoffee) { this.h.onCmdCoffee(cmdCoffee.dataset.cmdCoffee); return; }
      const cmdPresent = e.target.closest('[data-cmd-present]');
      if (cmdPresent) { this.h.onCmdPresent(cmdPresent.dataset.cmdPresent); return; }
      const cmdServer = e.target.closest('[data-cmd-server]');
      if (cmdServer) { this.h.onCmdServer(cmdServer.dataset.cmdServer); return; }
      const cmdChat = e.target.closest('[data-cmd-chat]');
      if (cmdChat) { this.h.onCmdChat(cmdChat.dataset.cmdChat); return; }

      const trainBtn = e.target.closest('[data-train-id]');
      if (trainBtn) { this.h.onTrain(trainBtn.dataset.trainId); this.renderInspector(); return; }
      const boostBtn = e.target.closest('[data-boost-id]');
      if (boostBtn) { this.h.onBoost(boostBtn.dataset.boostId); this.renderInspector(); return; }
      const fireBtn = e.target.closest('[data-fire-id]');
      if (fireBtn) {
        this.h.onFire(fireBtn.dataset.fireId);
        this.setInspected(null);
        return;
      }
      const rotFurn = e.target.closest('[data-rot-furn]');
      if (rotFurn) {
        this.h.onRotateFurniture(rotFurn.dataset.rotFurn);
        this.renderInspector();
        return;
      }
      const moveFurn = e.target.closest('[data-move-furn]');
      if (moveFurn) {
        this.h.onStartMoveFurniture(moveFurn.dataset.moveFurn);
        return;
      }
      const delFurn = e.target.closest('[data-del-furn]');
      if (delFurn) {
        this.h.onRemoveFurniture(delFurn.dataset.delFurn);
        this.setInspected(null);
        return;
      }
      const rotLand = e.target.closest('[data-rot-land]');
      if (rotLand) {
        this.h.onRotateLandscape(rotLand.dataset.rotLand);
        this.renderInspector();
        return;
      }
      const moveLand = e.target.closest('[data-move-land]');
      if (moveLand) {
        this.h.onStartMoveLandscape(moveLand.dataset.moveLand);
        return;
      }
      const delLand = e.target.closest('[data-del-land]');
      if (delLand) {
        this.h.onRemoveLandscape(delLand.dataset.delLand);
        this.setInspected(null);
        return;
      }
      const buyProp = e.target.closest('[data-buy-prop]');
      if (buyProp) {
        this.h.onBuyProperty(buyProp.dataset.buyProp);
        this.renderInspector();
        if (this.activeDrawer === 'city') this.renderDrawer(true);
        return;
      }
      const branchBtn = e.target.closest('[data-prop-branch]');
      if (branchBtn) {
        const [propId, brKey] = branchBtn.dataset.propBranch.split('|');
        this.h.onSetPropertyBranch(propId, brKey);
        this.renderInspector();
        if (this.activeDrawer === 'city') this.renderDrawer(true);
        return;
      }
      const devPlot = e.target.closest('[data-develop-plot]');
      if (devPlot) {
        const [plotId, bpId] = devPlot.dataset.developPlot.split('|');
        this.h.onDevelopPlot(plotId, bpId);
        this.renderInspector();
        if (this.activeDrawer === 'city') this.renderDrawer(true);
        return;
      }
      const upPlot = e.target.closest('[data-upgrade-plot]');
      if (upPlot) {
        this.h.onUpgradePlot(upPlot.dataset.upgradePlot);
        this.renderInspector();
        if (this.activeDrawer === 'city') this.renderDrawer(true);
        return;
      }
      const delPlot = e.target.closest('[data-demolish-plot]');
      if (delPlot) {
        this.h.onDemolishPlot(delPlot.dataset.demolishPlot);
        this.renderInspector();
        if (this.activeDrawer === 'city') this.renderDrawer(true);
        return;
      }
      if (e.target.closest('[data-open-plots-drawer]')) {
        this.cityTab = 'plots';
        this.openDrawer('city');
        return;
      }
      if (e.target.closest('[data-open-city-drawer]')) {
        this.cityTab = 'props';
        this.openDrawer('city');
        return;
      }
      if (e.target.closest('[data-enter-hq]')) {
        this.h.onEnterHq();
      }
    });
  }

  hideBuildPanelOnly() {
    this.activeDrawer = null;
    this.$drawer.hidden = true;
    this.$drawer.classList.remove('rooms-compact', 'furn-compact');
    document.body.classList.remove('side-build-open');
    if (this.$btnTogglePalette) this.$btnTogglePalette.querySelector('span').textContent = 'Mở danh mục';
  }

  showBuildPanelOnly(name) {
    this.activeDrawer = name;
    this.lastBuildDrawer = name;
    this.$drawer.hidden = false;
    const isFurnSide = name === 'furniture' || name === 'landscape';
    this.$drawer.classList.toggle('rooms-compact', name === 'rooms');
    this.$drawer.classList.toggle('furn-compact', isFurnSide);
    document.body.classList.toggle('side-build-open', name === 'rooms' || isFurnSide);
    if (this.$btnTogglePalette) this.$btnTogglePalette.querySelector('span').textContent = 'Ẩn bảng';
    this.renderDrawer();
  }

  openDrawer(name) {
    this.activeDrawer = name;
    const isFurnSide = name === 'furniture' || name === 'landscape';
    if (name === 'rooms' || isFurnSide) this.lastBuildDrawer = name;
    this.$drawer.hidden = false;
    this.$drawer.classList.toggle('rooms-compact', name === 'rooms');
    this.$drawer.classList.toggle('furn-compact', isFurnSide);
    document.body.classList.toggle('side-build-open', name === 'rooms' || isFurnSide);
    // Close floating inspector when opening a bottom drawer so panels never overlap
    if (this.inspected) this.setInspected(null);
    if (name === 'rooms') {
      if (this.roomBrush === 'erase') {
        this.h.onTool({ mode: 'erase_room', roomBrush: 'free' });
      } else {
        this.h.onTool({ mode: 'room', roomType: this.selectedRoomType, roomBrush: this.roomBrush });
      }
    } else if (name === 'furniture') {
      this.h.onTool({ mode: 'furniture', furnType: this.selectedFurnType });
    } else if (name === 'landscape') {
      this.h.onTool({ mode: 'landscape', landType: this.selectedLandType });
    } else {
      this.h.onTool({ mode: 'select' });
    }
    this.syncDockActive();
    this.renderDrawer();
  }

  closeDrawer() {
    this.activeDrawer = null;
    this.$drawer.hidden = true;
    this.$drawer.classList.remove('rooms-compact', 'furn-compact');
    document.body.classList.remove('side-build-open');
    this.syncDockActive();
  }

  setRoomUndoCount(n) {
    this.roomUndoCount = n || 0;
    if (this.activeDrawer === 'rooms') this.renderDrawer();
  }

  setInspected(item) {
    this.inspected = item;
    this.renderInspector();
  }

  syncToolBanner(tool, previewText = null) {
    const canTogglePalette = tool.mode === 'room' || tool.mode === 'erase_room' || tool.mode === 'furniture' || tool.mode === 'landscape';
    if (this.$btnTogglePalette) {
      this.$btnTogglePalette.hidden = !canTogglePalette;
      if (canTogglePalette) {
        const isOpen = this.activeDrawer === 'rooms' || this.activeDrawer === 'furniture' || this.activeDrawer === 'landscape';
        this.$btnTogglePalette.querySelector('span').textContent = isOpen ? 'Ẩn bảng' : 'Mở danh mục';
      }
    }
    if (tool.mode === 'room') {
      const rm = ROOMS[tool.roomType];
      const isStamp = tool.roomBrush && tool.roomBrush !== 'free';
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = !isStamp;
      const hint = isStamp
        ? `Đặt mẫu ${rm.name} (${tool.roomBrush}) — Nhấp sàn để đặt nhanh · R / Chuột phải để xoay ngang/dọc`
        : `Vẽ ${rm.name}: kéo chuột trên sàn ($${GRID.EXPAND_COST}/ô mới · $${GRID.REPAINT_COST}/ô đổi màu phòng)`;
      this.$modeText.textContent = previewText || hint;
    } else if (tool.mode === 'erase_room') {
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = true;
      this.$modeText.textContent = previewText || 'Xóa ô phòng: nhấp hoặc kéo chuột trên vùng sàn đặt nhầm để xóa sạch (hoàn 65%) · Ctrl+Z hoàn tác';
    } else if (tool.mode === 'furniture') {
      const f = FURNITURE[tool.furnType];
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = false;
      this.$modeText.textContent = `Đặt ${f.name} (${f.w}×${f.d}) · Góc ${((tool.rot % 4) + 4) % 4 * 90}° — Nhấp sàn để đặt · R / Chuột phải để xoay`;
    } else if (tool.mode === 'move_furniture') {
      const f = FURNITURE[tool.furnType];
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = false;
      this.$modeText.textContent = `Di chuyển ${f ? f.name : 'nội thất'} · Góc ${((tool.rot % 4) + 4) % 4 * 90}° — Nhấp ô mới để đặt ($0) · R / Chuột phải để xoay`;
    } else if (tool.mode === 'landscape') {
      const l = LANDSCAPE[tool.landType];
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = false;
      this.$modeText.textContent = `Đặt Cảnh quan: ${l ? l.name : 'Tiểu cảnh'} (${l ? `${l.w}×${l.d}` : '1×1'}) · Góc ${((tool.rot % 4) + 4) % 4 * 90}° — Nhấp bãi cỏ trống · R / Chuột phải xoay`;
    } else if (tool.mode === 'move_landscape') {
      const l = LANDSCAPE[tool.landType];
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = false;
      this.$modeText.textContent = `Di chuyển ${l ? l.name : 'cảnh quan'} · Góc ${((tool.rot % 4) + 4) % 4 * 90}° — Nhấp bãi cỏ trống ($0) · R / Chuột phải xoay`;
    } else if (tool.mode === 'demolish') {
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = true;
      this.$modeText.textContent = previewText || 'Dỡ bỏ: nhấp vào đồ/ô sàn để xóa, hoặc KÉO chuột để xóa cả mảng phòng đặt nhầm (hoàn 65%)';
    } else if (tool.mode === 'goto') {
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = true;
      this.$modeText.textContent = previewText || 'Dẫn Chibi đi tới: nhấp vào một ô sàn bất kỳ trong văn phòng';
    } else {
      this.$modeBanner.hidden = true;
    }
    document.body.classList.toggle('tool-active', !this.$modeBanner.hidden);
    this.syncDockActive(tool.mode);
  }

  syncDockActive(toolMode = 'select') {
    document.querySelectorAll('.dock button').forEach((btn) => {
      const d = btn.dataset.drawer;
      const a = btn.dataset.action;
      let isActive = false;
      if (this.activeDrawer && d === this.activeDrawer) isActive = true;
      else if (!this.activeDrawer && a === toolMode) isActive = true;
      btn.classList.toggle('active', isActive);
    });
  }

  showToast(text, kind = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.$toasts.appendChild(el);
    setTimeout(() => { el.remove(); }, 4000);
    while (this.$toasts.children.length > 3) {
      this.$toasts.firstChild.remove();
    }
  }

  update(state) {
    this.state = state;
    const m = computeMetrics(state);
    const cache = this._hudCache || (this._hudCache = {});

    if (cache.name !== state.companyName) { cache.name = state.companyName; this.$name.textContent = state.companyName; }
    if (cache.tier !== m.tier.name) { cache.tier = m.tier.name; this.$tier.textContent = m.tier.name; }
    if (this.$btnStudioUp) {
      const maxFl = HQ_FLOORS.length - 1;
      const nextFl = m.hqLevel < maxFl ? HQ_FLOORS[m.hqLevel + 1] : null;
      const canUp = !!(nextFl && (state.admin || state.money >= nextFl.cost));
      const lbl = nextFl
        ? (canUp ? `⬆ Nâng Tầng ${m.hqLevel + 1}/${maxFl}` : `⬆ Studio T${m.hqLevel}/${maxFl}`)
        : `★ Tháp ${maxFl} Tầng`;
      if (cache.studioLbl !== lbl) { cache.studioLbl = lbl; this.$btnStudioUp.textContent = lbl; }
      if (cache.studioReady !== canUp) { cache.studioReady = canUp; this.$btnStudioUp.classList.toggle('ready', canUp); }
      const isMax = !nextFl;
      if (cache.studioMax !== isMax) { cache.studioMax = isMax; this.$btnStudioUp.classList.toggle('maxed', isMax); }
    }
    this.renderFloorSwitcher(state, m);
    if (cache.admin !== !!state.admin) {
      cache.admin = !!state.admin;
      this.$adminTag.hidden = !state.admin;
      this.$sandboxLink.textContent = state.admin ? 'Thoát Sandbox' : 'Chế độ Sandbox';
      this.$sandboxLink.href = state.admin ? './' : './?admin';
    }

    const moneyTxt = state.admin ? 'Miễn phí' : moneyFmt(state.money);
    if (cache.money !== moneyTxt) { cache.money = moneyTxt; this.$money.textContent = moneyTxt; }

    const netSign = m.netDaily >= 0 ? '+' : '';
    const netTxt = `${netSign}${moneyFmt(m.netDaily)}`;
    const netCls = m.netDaily >= 0 ? 'pos' : 'neg';
    if (cache.net !== netTxt) { cache.net = netTxt; this.$net.textContent = netTxt; }
    if (cache.netCls !== netCls) { cache.netCls = netCls; this.$net.className = netCls; }

    const repTxt = Math.round(state.reputation).toLocaleString('en-US');
    if (cache.rep !== repTxt) { cache.rep = repTxt; this.$rep.textContent = repTxt; }

    const staffTxt = `${state.staff.length} · ${m.morale}%`;
    if (cache.staff !== staffTxt) { cache.staff = staffTxt; this.$staff.textContent = staffTxt; }

    const dayTxt = `Ngày ${state.day}`;
    if (cache.day !== dayTxt) { cache.day = dayTxt; this.$day.textContent = dayTxt; }

    if (cache.stars !== m.stars) {
      cache.stars = m.stars;
      let starsHtml = '';
      for (let i = 1; i <= 5; i++) starsHtml += starSvg(i <= m.stars);
      this.$stars.innerHTML = starsHtml;
      this.$stars.setAttribute('aria-label', `${m.stars} trên 5 sao`);
    }

    if (cache.speed !== state.speed) {
      cache.speed = state.speed;
      document.querySelectorAll('.speed button[data-speed]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(Number(btn.dataset.speed) === state.speed));
      });
    }

    // Drain simulation toasts
    while (state.toasts.length) {
      const t = state.toasts.shift();
      this.showToast(t.text, t.kind);
    }

    // Update live active projects tracker (only redraw when displayed values change)
    this.renderProjectTracker(state);

    // Sync Vung Tau City Campaign, Event & Weather pill (memoized)
    if (this.$eventPill) {
      const camp = state.activeCampaign;
      const campDef = camp ? CITY_CAMPAIGNS[camp.id] : null;
      const ev = state.activeEvent;
      const wMap = { sunny: 'Nắng đẹp', cloudy: 'Nhiều mây', rain: 'Mưa nhiệt đới' };
      const parts = [];
      if (camp && campDef) parts.push(`🎆 ${camp.name} (${camp.daysLeft} ngày)`);
      if (ev) parts.push(`${ev.title} (${ev.daysLeft} ngày)${!camp ? ` · ${ev.desc}` : ''}`);
      else if (!camp && state.weather && state.weather !== 'sunny') {
        parts.push(`Thời tiết TP. Vũng Tàu: ${wMap[state.weather] || state.weather}${state.weather === 'rain' ? ' (+15% Café/Hotel trong nhà, +5% tập trung)' : ''}`);
      }
      const pillText = parts.join('  ·  ');
      if (cache.pillText !== pillText) {
        cache.pillText = pillText;
        this.$eventPill.hidden = !pillText;
        if (pillText) {
          this.$eventPill.textContent = pillText;
          this.$eventPill.title = pillText;
        }
      }
    }
    this.renderDilemma(state);
    const isRain = state.weather === 'rain';
    if (cache.isRain !== isRain) {
      cache.isRain = isRain;
      const wBtn = document.getElementById('cycle-weather');
      if (wBtn) wBtn.setAttribute('aria-pressed', String(isRain));
    }

    // Refresh inspector if open and displayed values changed
    if (this.inspected) this.renderInspector();

    // Refresh live dynamic drawers gently, never wiping static tabs or scroll position
    const isDynamicDrawer = this.activeDrawer && (
      ['city', 'market', 'contracts', 'finance', 'goals'].includes(this.activeDrawer) ||
      (this.activeDrawer === 'staff' && this.staffTab === 'team')
    );
    if (isDynamicDrawer && state.speed > 0) {
      const now = performance.now();
      if (!this._lastDrawerRefresh || now - this._lastDrawerRefresh > 2400) {
        this._lastDrawerRefresh = now;
        this.renderDrawer(true);
      }
    }
  }

  renderFloorSwitcher(state, m) {
    if (!this.$floorSwitcher) return;
    const maxFl = HQ_FLOORS.length - 1;
    const unlocked = m.hqLevel || 1;
    const active = m.activeFloor || 1;
    const key = `${unlocked}:${active}`;
    if (this._floorSwKey === key) return;
    this._floorSwKey = key;

    // Show all unlocked floors plus the next locked floor as a subtle upgrade hint (up to maxFl)
    const topShown = Math.min(maxFl, Math.max(2, unlocked + 1));
    let btns = '';
    for (let f = topShown; f >= 1; f--) {
      const isUnlocked = f <= unlocked;
      const isActive = f === active;
      const cls = isActive ? 'floor-btn active' : isUnlocked ? 'floor-btn' : 'floor-btn locked';
      const tip = isUnlocked
        ? `Vào thiết kế & xem nội thất Tầng ${f} (Phím [ / ] hoặc PgUp/PgDn)`
        : `Tầng ${f} chưa xây — Nhấp để mở bảng Nâng cấp Studio`;
      btns += `<button type="button" class="${cls}" data-floor-pick="${f}" title="${tip}">${isUnlocked ? `T${f}` : `🔒T${f}`}</button>`;
    }

    this.$floorSwitcher.innerHTML = `
      <div class="floor-sw-head">T${active}/${unlocked}</div>
      <button type="button" class="floor-step-btn" data-floor-step="1" ${active >= unlocked ? 'disabled' : ''} title="Lên tầng trên (PgUp / ])">▲</button>
      ${btns}
      <button type="button" class="floor-step-btn" data-floor-step="-1" ${active <= 1 ? 'disabled' : ''} title="Xuống tầng dưới (PgDn / [)">▼</button>`;
  }

  renderDilemma(state) {
    if (!this.$dilemma) return;
    const dil = state.pendingDilemma;
    if (!dil) {
      if (this._dilemmaKey !== null) {
        this._dilemmaKey = null;
        this.$dilemma.hidden = true;
        this.$dilemma.innerHTML = '';
        if (this._dilemmaPaused) {
          this._dilemmaPaused = false;
          if (this.h.onModalPause) this.h.onModalPause(false);
        }
      }
      return;
    }
    // Freeze modal DOM once displayed (only re-render if affordability mask changes — never on day ticks!)
    const affordMask = (dil.choices || []).map((ch) => {
      const need = ch.money && ch.money < 0 ? (state.admin ? 0 : Math.abs(ch.money)) : 0;
      return need > 0 && state.money < need ? '0' : '1';
    }).join('');
    const dKey = `${dil.id}:${affordMask}`;
    if (dKey === this._dilemmaKey) return;
    this._dilemmaKey = dKey;
    if (!this._dilemmaPaused) {
      this._dilemmaPaused = true;
      if (this.h.onModalPause) this.h.onModalPause(true);
    }

    const btns = (dil.choices || []).map((ch, idx) => {
      const needCost = ch.money && ch.money < 0 ? (state.admin ? 0 : Math.abs(ch.money)) : 0;
      const cantAfford = needCost > 0 && state.money < needCost;
      return `
        <button type="button" class="dilemma-btn" data-dilemma-choice="${idx}" ${cantAfford ? 'disabled' : ''}>
          ${idx === 0 ? '① ' : '② '}${esc(ch.label)}${cantAfford ? ' (Chưa đủ tiền)' : ''}
        </button>`;
    }).join('');

    this.$dilemma.hidden = false;
    this.$dilemma.innerHTML = `
      <div class="dilemma-card" role="dialog" aria-modal="true" aria-label="Quyết định điều hành CEO">
        <div class="dilemma-top">
          <span class="dilemma-badge">⚡ ${esc(dil.badge || 'QUYẾT ĐỊNH CEO')}</span>
          <span class="chip">Ngày ${state.day}</span>
        </div>
        <h3>${esc(dil.title)}</h3>
        <p>${esc(dil.desc)}</p>
        <div class="dilemma-choices">${btns}</div>
      </div>`;
  }

  renderProjectTracker(state) {
    const activeProd = state.activeProductId && state.products?.[state.activeProductId]?.developing
      ? { id: state.activeProductId, def: OWN_PRODUCTS[state.activeProductId], st: state.products[state.activeProductId] }
      : null;

    const prodKey = activeProd
      ? `pr:${activeProd.id}:${activeProd.st.version}:${Math.floor(activeProd.st.progress.code)}:${Math.floor(activeProd.st.progress.design)}:${Math.floor(activeProd.st.progress.marketing)}`
      : 'pr:none';
    const projKey = !state.activeProjects.length
      ? 'empty'
      : state.activeProjects.map((p) => `${p.uid}:${p.daysLeft}:${Math.floor(p.progress.code)}:${Math.floor(p.progress.design)}:${Math.floor(p.progress.marketing)}`).join('|');
    const key = `${projKey}||${prodKey}`;
    if (key === this._trackerKey) return;
    this._trackerKey = key;

    if (!state.activeProjects.length && !activeProd) {
      this.$tracker.innerHTML = `
        <button type="button" class="proj-empty-cta" data-open-contracts="1">
          <strong>Chưa có dự án / sản phẩm đang chạy</strong>
          <span>Bấm để ký hợp đồng hoặc tự làm Sản Phẩm Công Nghệ Riêng</span>
        </button>`;
      return;
    }

    let html = '';
    if (activeProd && activeProd.def) {
      const pr = activeProd.st;
      const pctC = Math.min(100, Math.round((pr.progress.code / Math.max(1, pr.need.code)) * 100));
      const pctD = Math.min(100, Math.round((pr.progress.design / Math.max(1, pr.need.design)) * 100));
      const pctM = Math.min(100, Math.round((pr.progress.marketing / Math.max(1, pr.need.marketing)) * 100));
      html += `
        <div class="proj-mini product-mini" data-open-products="1" style="cursor:pointer" title="Nhấp để mở bảng Sản Phẩm Công Nghệ Riêng">
          <div class="proj-mini-head">
            <span class="proj-mini-title">🚀 ${esc(activeProd.def.name)}</span>
            <span class="proj-mini-days">v${(pr.version || 0) + 1}.0</span>
          </div>
          <div class="proj-bars">
            <div class="pbar-row"><span>Code</span><div class="pbar-track"><div class="pbar-fill code" style="width:${pctC}%"></div></div><span class="pbar-num">${Math.floor(pr.progress.code)}/${pr.need.code}</span></div>
            <div class="pbar-row"><span>Design</span><div class="pbar-track"><div class="pbar-fill design" style="width:${pctD}%"></div></div><span class="pbar-num">${Math.floor(pr.progress.design)}/${pr.need.design}</span></div>
            <div class="pbar-row"><span>Mkt</span><div class="pbar-track"><div class="pbar-fill marketing" style="width:${pctM}%"></div></div><span class="pbar-num">${Math.floor(pr.progress.marketing)}/${pr.need.marketing}</span></div>
          </div>
        </div>`;
    }

    html += state.activeProjects.map((p) => {
      const pctC = Math.min(100, Math.round((p.progress.code / Math.max(1, p.need.code)) * 100));
      const pctD = Math.min(100, Math.round((p.progress.design / Math.max(1, p.need.design)) * 100));
      const pctM = Math.min(100, Math.round((p.progress.marketing / Math.max(1, p.need.marketing)) * 100));
      return `
        <div class="proj-mini">
          <div class="proj-mini-head">
            <span class="proj-mini-title" title="${esc(p.name)}">${esc(p.name)}</span>
            <span class="proj-mini-days">${p.daysLeft} ngày</span>
          </div>
          <div class="proj-bars">
            <div class="pbar-row"><span>Code</span><div class="pbar-track"><div class="pbar-fill code" style="width:${pctC}%"></div></div><span class="pbar-num">${Math.floor(p.progress.code)}/${p.need.code}</span></div>
            <div class="pbar-row"><span>Design</span><div class="pbar-track"><div class="pbar-fill design" style="width:${pctD}%"></div></div><span class="pbar-num">${Math.floor(p.progress.design)}/${p.need.design}</span></div>
            <div class="pbar-row"><span>Mkt</span><div class="pbar-track"><div class="pbar-fill marketing" style="width:${pctM}%"></div></div><span class="pbar-num">${Math.floor(p.progress.marketing)}/${p.need.marketing}</span></div>
          </div>
        </div>`;
    }).join('');
    this.$tracker.innerHTML = html;
  }

  renderDrawer(preserveScroll = false) {
    const s = this.state;
    if (!s || !this.activeDrawer) return;
    const prevBody = preserveScroll ? this.$drawer.querySelector('.drawer-body') : null;
    const prevScroll = prevBody ? prevBody.scrollTop : 0;

    if (preserveScroll) {
      const fp = this.getDrawerFingerprint(s);
      if (fp === this._drawerFp) return;
      this._drawerFp = fp;
    } else {
      this._drawerFp = this.getDrawerFingerprint(s);
    }

    this._renderDrawerInner(s);
    if (preserveScroll && prevScroll > 0) {
      const nextBody = this.$drawer.querySelector('.drawer-body');
      if (nextBody) nextBody.scrollTop = prevScroll;
    }
  }

  getDrawerFingerprint(s) {
    if (this.activeDrawer === 'studio') {
      return `studio:${s.hqFloors || 1}:${s.activeFloor || 1}:${s.admin ? 1 : 0}:${Math.floor(s.money / 100)}:${s.grid.filter(Boolean).length}`;
    }
    if (this.activeDrawer === 'rooms') {
      const f = s.activeFloor || 1;
      const g = getFloorGrid(s, f);
      return `rooms:${f}:${s.hqFloors || 1}:${this.roomBrush}:${this.selectedRoomType}:${this.roomUndoCount}:${g ? g.filter(Boolean).length : 0}`;
    }
    if (this.activeDrawer === 'landscape') {
      return `landscape:${this.landCat}:${this.selectedLandType}:${(s.landscape || []).length}:${s.admin ? 1 : 0}`;
    }
    if (this.activeDrawer === 'city') {
      const pKey = CITY_PROPERTY_ORDER.map((id) => `${id}:${(s.properties || {})[id] || 0}:${(s.propertyBranches || {})[id] || ''}`).join(',');
      const lpKey = LAND_PLOT_ORDER.map((id) => {
        const pl = (s.landPlots || {})[id];
        return `${id}:${pl?.blueprint || ''}:${pl?.level || 0}`;
      }).join(',');
      const cKey = `${s.activeCampaign?.id || ''}:${s.activeCampaign?.daysLeft || 0}:${JSON.stringify(s.campaignCooldowns || {})}`;
      return `city:${this.cityTab}:${s.hqFloors || 1}:${s.admin ? 1 : 0}:${Math.floor(s.money / 100)}:${pKey}:${lpKey}:${cKey}`;
    }
    if (this.activeDrawer === 'market') {
      const ty = ensureTycoonState(s);
      const sKey = Object.values(ty.stocks).map((x) => `${x.price}:${x.owned}`).join(',');
      const rKey = Object.values(ty.rivals).map((x) => `${x.share}:${x.annexed ? 1 : 0}:${x.cooldown}`).join(',');
      return `market:${this.marketTab}:${Math.floor(ty.rp)}:${Object.keys(ty.unlockedTech).length}:${ty.ipoDone ? 1 : 0}:${Math.floor(s.money / 100)}:${sKey}:${rKey}`;
    }
    if (this.activeDrawer === 'staff') {
      return `staff:${this.staffTab}:${s.staff.map((x) => `${x.id}:${x.level}:${x.state}:${Math.round(x.energy / 10)}:${Math.round(x.morale / 10)}:${x.deskId}`).join(',')}`;
    }
    if (this.activeDrawer === 'contracts') {
      const prKey = OWN_PRODUCT_ORDER.map((id) => {
        const pr = (s.products || {})[id];
        return `${id}:${pr?.version || 0}:${pr?.developing ? Math.floor((pr.progress?.code || 0) + (pr.progress?.design || 0) + (pr.progress?.marketing || 0)) : 0}`;
      }).join(',');
      return `contracts:${this.contractTab}:${s.activeProductId || ''}:${s.activeProjects.map((p) => `${p.uid}:${p.daysLeft}:${Math.floor(p.progress.code + p.progress.design + p.progress.marketing)}`).join(',')}:${s.availableContracts.map((c) => c.uid).join(',')}:${prKey}`;
    }
    if (this.activeDrawer === 'finance') {
      const pCount = Object.values(s.properties || {}).reduce((a, b) => a + (b || 0), 0);
      const lpCount = Object.values(s.landPlots || {}).reduce((a, b) => a + (b?.level || 0), 0);
      return `finance:${s.day}:${Math.round(s.money)}:${s.history.length}:${s.staff.length}:${s.furniture.length}:${(s.landscape || []).length}:${s.hqFloors || 1}:${pCount}:${lpCount}`;
    }
    if (this.activeDrawer === 'goals') {
      const pCount = Object.values(s.properties || {}).reduce((a, b) => a + (b || 0), 0);
      const lpCount = Object.values(s.landPlots || {}).reduce((a, b) => a + (b?.level || 0), 0);
      return `goals:${s.completedGoals.length}:${s.stats.completedContracts}:${s.staff.length}:${Math.round(s.reputation)}:${Math.round(s.mrr)}:${s.hqFloors || 1}:${pCount}:${lpCount}:${(s.landscape || []).length}`;
    }
    return `${this.activeDrawer}:${this.furnCat}:${this.selectedRoomType}:${this.selectedFurnType}`;
  }

  _renderDrawerInner(s) {
    const m = computeMetrics(s);

    if (this.activeDrawer === 'rooms') {
      const activeF = m.activeFloor || 1;
      const activeGrid = getFloorGrid(s, activeF) || s.grid;
      const tileCounts = {};
      for (const cell of activeGrid) {
        if (cell) tileCounts[cell] = (tileCounts[cell] || 0) + 1;
      }
      const shortBuffs = {
        dev: '+28% Code',
        meeting: '+28% Design',
        sales: '+28% Marketing',
        reception: '+25% Uy tín',
        ceo: '+20% Thưởng HĐ',
        lounge: '+65% Hồi lực',
      };
      const cards = ROOM_ORDER.map((id) => {
        const r = ROOMS[id];
        const sel = this.roomBrush !== 'erase' && this.selectedRoomType === id ? 'selected' : '';
        const cnt = tileCounts[id] || 0;
        return `
          <button type="button" class="room-tile-card ${sel}" data-pick-room="${id}" style="--rc:${r.badgeColor}" title="${esc(r.desc)}">
            <div class="room-tile-top">
              <span class="room-tile-name"><span class="room-dot" style="background:${r.floorColor};border:1.5px solid ${r.badgeColor}"></span>${esc(r.short)}</span>
              <span class="room-count-pill">${cnt} ô</span>
            </div>
            <div class="room-buff-line">${esc(shortBuffs[id] || r.buffText)}</div>
            <div class="room-cost-line">${s.admin ? 'Miễn phí' : `$${GRID.EXPAND_COST}/ô mới · $${GRID.REPAINT_COST} đổi`}</div>
          </button>`;
      }).join('');

      const b = this.roomBrush || 'free';
      const maxFl = HQ_FLOORS.length - 1;
      const maxTiles = GRID.SIZE * GRID.SIZE;
      const undoTxt = this.roomUndoCount > 0 ? `Hoàn tác (${this.roomUndoCount})` : 'Hoàn tác';
      this.$drawer.innerHTML = `
        <div class="room-builder-bar">
          <div class="room-builder-top">
            <div class="room-builder-title">
              <h3>Xây Phòng · T${activeF}</h3>
              <span class="chip blue" title="Số ô sàn đã xây trên Tầng ${activeF} (tối đa 1.024 ô/tầng)">${m.activeFloorTiles}/${maxTiles} ô</span>
            </div>
            <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
          </div>
          <div class="room-brush-group" role="group" aria-label="Chế độ vẽ và xóa phòng">
            <button type="button" class="brush-btn ${b === 'free' ? 'active' : ''}" data-room-brush="free">Kéo tự do</button>
            <button type="button" class="brush-btn ${b === '3x3' ? 'active' : ''}" data-room-brush="3x3">Mẫu 3×3</button>
            <button type="button" class="brush-btn ${b === '4x3' ? 'active' : ''}" data-room-brush="4x3">Mẫu 4×3</button>
            <button type="button" class="brush-btn erase ${b === 'erase' ? 'active' : ''}" data-room-brush="erase">Tẩy xóa</button>
          </div>
          <div class="room-sub-actions">
            <button type="button" class="undo-btn" data-room-undo="1" ${this.roomUndoCount > 0 ? '' : 'disabled'} title="Hoàn tác thao tác phòng vừa rồi (Ctrl+Z)">${undoTxt}</button>
            <button type="button" class="studio-mini-btn" data-open-studio-drawer="1" title="Nâng tầng Trụ sở Studio (lên tới 5 tầng + Helipad)">⬆ Nâng Tầng (${m.hqLevel}/${maxFl})</button>
          </div>
        </div>
        <div class="room-palette-strip">${cards}</div>`;
      return;
    }

    if (this.activeDrawer === 'studio') {
      const maxFl = HQ_FLOORS.length - 1;
      const hqCur = HQ_FLOORS[m.hqLevel] || HQ_FLOORS[1];
      const hqNext = m.hqLevel < maxFl ? HQ_FLOORS[m.hqLevel + 1] : null;
      const hqCost = hqNext ? (s.admin ? 0 : hqNext.cost) : 0;
      const canUpHq = !!(hqNext && (s.admin || s.money >= hqCost));
      const maxTiles = GRID.SIZE * GRID.SIZE;
      const floorPills = Array.from({ length: maxFl }, (_, i) => i + 1).map((n) => (
        `<span class="level-pill ${n <= m.hqLevel ? 'hq-on' : ''}">T${n}</span>`
      )).join('');

      const tierRows = Array.from({ length: maxFl }, (_, i) => i + 1).map((lvl) => {
        const def = HQ_FLOORS[lvl];
        const done = lvl <= m.hqLevel;
        const isNext = lvl === m.hqLevel + 1;
        const isCurView = lvl === (m.activeFloor || 1);
        const stateCls = done ? 'done' : isNext ? 'next' : 'locked';
        const statusBadge = done
          ? `<span class="chip good">Đã xây ✓</span><button type="button" class="${isCurView ? 'btn-secondary' : 'btn-primary'}" data-goto-floor="${lvl}">${isCurView ? `Đang ở T${lvl}` : `Vào Tầng ${lvl}`}</button>`
          : isNext
            ? `<button type="button" class="btn-primary" data-upgrade-hq="1" ${canUpHq ? '' : 'disabled'}>Xây ngay (${s.admin ? 'Miễn phí' : moneyFmt(def.cost)})</button>`
            : `<span class="chip">${s.admin ? 'Miễn phí' : moneyFmt(def.cost)}</span>`;
        return `
          <div class="studio-tier-row ${stateCls}">
            <div class="studio-tier-left">
              <div class="studio-tier-title">
                <span class="studio-lvl-badge">T${lvl}</span>
                <strong>${esc(def.name)}</strong>
              </div>
              <p class="item-desc">${esc(def.desc)}</p>
              <div class="item-meta" style="margin-top:5px">
                ${def.workBonus ? `<span class="chip blue">+${Math.round(def.workBonus * 100)}% Tốc độ</span>` : '<span class="chip">Trụ sở khởi đầu</span>'}
                ${def.mrrBonus ? `<span class="chip good">+${Math.round(def.mrrBonus * 100)}% MRR</span>` : ''}
                ${def.contractBonus ? `<span class="chip warn">+${Math.round(def.contractBonus * 100)}% Thưởng HĐ</span>` : ''}
                ${def.rep ? `<span class="chip">+${def.rep} Uy tín</span>` : ''}
              </div>
            </div>
            <div class="studio-tier-right">${statusBadge}</div>
          </div>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Nâng Cấp Trụ Sở Studio · Tầng ${m.hqLevel}/${maxFl}</h3>
            <p>Mỗi tầng mở khóa đều có mặt bằng riêng 32×32 (1.024 ô) để xây phòng, đặt nội thất 3D &amp; kết nối thang máy! Đang xem <b>Tầng ${m.activeFloor}</b>.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body">
          <div class="hq-hero">
            <div class="hq-hero-info">
              <div class="hq-hero-title">
                <span>${esc(hqCur.name)}</span>
                <span class="level-pills">${floorPills}</span>
              </div>
              <p class="hq-hero-desc">${esc(hqNext ? `Cấp tiếp theo: ${hqNext.name} — ${hqNext.desc}` : 'Chúc mừng! Trụ sở của bạn đã đạt đỉnh cao 5 Tầng + Helipad biểu tượng của TP. Vũng Tàu!')}</p>
              <div class="item-meta">
                <span class="chip blue">Tổng mặt bằng: ${m.floorTiles} ô (${m.hqLevel} tầng)</span>
                <span class="chip blue">+${Math.round((hqCur.workBonus || 0) * 100)}% tốc độ dự án</span>
                <span class="chip good">+${Math.round((hqCur.mrrBonus || 0) * 100)}% MRR</span>
                <span class="chip warn">+${Math.round((hqCur.contractBonus || 0) * 100)}% thưởng HĐ</span>
              </div>
            </div>
            <div class="hq-hero-actions">
              ${hqNext
                ? `<button type="button" class="btn-primary" data-upgrade-hq="1" ${canUpHq ? '' : 'disabled'}>Xây Tầng ${m.hqLevel + 1} (${s.admin ? 'Miễn phí' : moneyFmt(hqNext.cost)})</button>`
                : '<span class="chip good" style="text-align:center;padding:7px 10px">★ Đạt cấp tối đa 5 Tầng + Helipad</span>'}
              <div class="hq-hero-subbtns">
                <button type="button" class="btn-secondary" data-goto-floor="${m.hqLevel}">Vào Tầng ${m.hqLevel}</button>
                <button type="button" class="btn-secondary" data-open-city-view="1">Ngắm Tháp 3D</button>
              </div>
            </div>
          </div>
          <div class="studio-tier-list">${tierRows}</div>
        </div>`;
      return;
    }

    if (this.activeDrawer === 'furniture') {
      const tabs = FURNITURE_CATS.map((c) => `
        <button type="button" class="tab-btn ${this.furnCat === c.id ? 'active' : ''}" data-fcat="${c.id}">${esc(c.name)}</button>
      `).join('');

      const items = Object.values(FURNITURE).filter((f) => f.cat === this.furnCat);
      const cards = items.map((f) => {
        const sel = this.selectedFurnType === f.id ? 'selected' : '';
        const chips = [];
        chips.push(`<span class="chip">${f.w}×${f.d} ô</span>`);
        if (f.workstation) chips.push('<span class="chip blue">Chỗ ngồi làm việc</span>');
        if (f.prestige) chips.push(`<span class="chip good">+${f.prestige} Uy tín</span>`);
        if (f.comfort > 0) chips.push(`<span class="chip good">+${f.comfort} Tiện nghi</span>`);
        if (f.serverPower) chips.push('<span class="chip blue">+15% Code · +$45/ngày</span>');
        else {
          if (f.roomBoost) chips.push(`<span class="chip blue">+${Math.round(f.roomBoost * 100)}% Hiệu suất phòng</span>`);
          if (f.passiveMrr) chips.push(`<span class="chip good">+$${f.passiveMrr}/ngày</span>`);
        }
        if (f.amenity) chips.push(`<span class="chip warn">Hồi +${f.energyRestore} Năng lượng</span>`);
        return `
          <button type="button" class="item-card ${sel}" data-pick-furn="${f.id}">
            <div>
              <div class="item-top">
                <span class="item-name">${esc(f.name)}</span>
                <span class="price-tag">${s.admin ? 'Miễn phí' : moneyFmt(f.cost)}</span>
              </div>
              <p class="item-desc">${esc(f.desc)}</p>
            </div>
            <div class="item-meta">${chips.join('')}</div>
          </button>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Danh mục Nội thất 3D (${s.furniture.length} món · ${m.workstations} chỗ ngồi)</h3>
            <p>Chọn món đồ rồi nhấp vào sàn phòng. Bấm phím R để xoay 90° trước khi đặt.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">${tabs}</div>
        <div class="drawer-body"><div class="card-grid">${cards}</div></div>`;
      return;
    }

    if (this.activeDrawer === 'landscape') {
      const tabs = LANDSCAPE_CATS.map((c) => `
        <button type="button" class="tab-btn ${this.landCat === c.id ? 'active' : ''}" data-lcat="${c.id}">${esc(c.name)}</button>
      `).join('');

      const items = Object.values(LANDSCAPE).filter((l) => l.cat === this.landCat);
      const cards = items.map((l) => {
        const sel = this.selectedLandType === l.id ? 'selected' : '';
        const chips = [];
        chips.push(`<span class="chip">${l.w}×${l.d} ô</span>`);
        if (l.prestige) chips.push(`<span class="chip good">+${l.prestige} Uy tín</span>`);
        if (l.comfort > 0) chips.push(`<span class="chip good">+${l.comfort} Tiện nghi</span>`);
        if (l.passiveMrr) chips.push(`<span class="chip blue">+$${l.passiveMrr}/ngày</span>`);
        if (l.upkeep > 0) chips.push(`<span class="chip">Bảo trì $${l.upkeep}/ngày</span>`);
        return `
          <button type="button" class="item-card ${sel}" data-pick-land="${l.id}">
            <div>
              <div class="item-top">
                <span class="item-name">${esc(l.name)}</span>
                <span class="price-tag">${s.admin ? 'Miễn phí' : moneyFmt(l.cost)}</span>
              </div>
              <p class="item-desc">${esc(l.desc)}</p>
            </div>
            <div class="item-meta">${chips.join('')}</div>
          </button>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Cảnh Quan Khuôn Viên (${(s.landscape || []).length} tiểu cảnh)</h3>
            <p>Đặt cây xanh, hồ bơi, hồ Koi, sân Pickleball, tượng Kỳ Lân ra bãi cỏ trống 32×32 quanh trụ sở.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">${tabs}</div>
        <div class="drawer-body"><div class="card-grid">${cards}</div></div>`;
      return;
    }

    if (this.activeDrawer === 'city') {
      const maxFl = HQ_FLOORS.length - 1;
      const hqCur = HQ_FLOORS[m.hqLevel] || HQ_FLOORS[1];
      const hqNext = m.hqLevel < maxFl ? HQ_FLOORS[m.hqLevel + 1] : null;
      const hqCost = hqNext ? (s.admin ? 0 : hqNext.cost) : 0;
      const canUpHq = !!(hqNext && (s.admin || s.money >= hqCost));

      const floorPills = Array.from({ length: maxFl }, (_, i) => i + 1).map((n) => (
        `<span class="level-pill ${n <= m.hqLevel ? 'hq-on' : ''}">T${n}</span>`
      )).join('');

      const tab = this.cityTab || 'plots';
      let bodyHtml = '';

      if (tab === 'plots') {
        const plots = s.landPlots || {};
        const plotCards = LAND_PLOT_ORDER.map((pid) => {
          const lp = LAND_PLOTS[pid];
          const stPlot = plots[pid];
          const hasBuilt = !!(stPlot?.blueprint && (stPlot.level || 0) >= 1);

          if (!hasBuilt) {
            const ownedLand = !!stPlot?.owned;
            const bpRows = Object.values(lp.blueprints).map((bp) => {
              const rawTotal = (ownedLand ? 0 : lp.landCost) + bp.buildCost;
              const cost = s.admin ? 0 : rawTotal;
              const canBuild = s.admin || s.money >= cost;
              const estInc = getLandPlotIncome(s, pid, 1, bp.id);
              return `
                <div class="bp-opt">
                  <div class="bp-opt-head">
                    <strong>${esc(bp.name)}</strong>
                    <span class="chip good">+${moneyFmt(estInc)}/ngày</span>
                  </div>
                  <p class="bp-opt-desc">${esc(bp.buffText)}</p>
                  <div class="bp-opt-foot">
                    <span class="chip warn">+${bp.repOnBuild} Uy tín</span>
                    <button type="button" class="btn-primary" data-develop-plot="${pid}|${bp.id}" ${canBuild ? '' : 'disabled'}>Xây (${s.admin ? 'Miễn phí' : moneyFmt(rawTotal)})</button>
                  </div>
                </div>`;
            }).join('');

            return `
              <div class="plot-card">
                <span class="prop-accent" style="background:${lp.color}"></span>
                <div>
                  <div class="item-top">
                    <span class="item-name">${esc(lp.name)}</span>
                    <span class="chip warn">${ownedLand ? 'Đất đã mua' : `Đất ${moneyFmt(lp.landCost)}`}</span>
                  </div>
                  <div class="prop-addr">${esc(lp.zone)} · Chọn 1 trong 3 đại công trình 3D để đầu tư:</div>
                </div>
                <div class="bp-list">${bpRows}</div>
                <div class="prop-actions">
                  <button type="button" class="btn-secondary" style="flex:1" data-focus-plot="${pid}">Xem vị trí khu đất 3D</button>
                </div>
              </div>`;
          }

          const bp = lp.blueprints[stPlot.blueprint];
          const lvl = stPlot.level || 1;
          const curInc = getLandPlotIncome(s, pid, lvl);
          const nextInc = lvl < 5 ? getLandPlotIncome(s, pid, lvl + 1) : curInc;
          const rawUp = lvl < 5 ? bp.upgradeCosts[lvl] : 0;
          const canUp = lvl < 5 && (s.admin || s.money >= rawUp);
          const lvlPills = [1, 2, 3, 4, 5].map((n) => (
            `<span class="level-pill ${n <= lvl ? 'on' : ''}">Lv.${n}</span>`
          )).join('');

          return `
            <div class="plot-card developed">
              <span class="prop-accent" style="background:${lp.color}"></span>
              <div>
                <div class="item-top">
                  <span class="item-name">${esc(bp.name)}</span>
                  <span class="chip good">+${moneyFmt(curInc)}/ngày</span>
                </div>
                <div class="prop-addr">${esc(lp.name)} · ${esc(lp.zone)}</div>
                <p class="item-desc">${esc(bp.desc)}</p>
              </div>
              <div>
                <div class="item-meta" style="margin-bottom:6px">
                  <span class="level-pills">${lvlPills}</span>
                  <span class="chip blue">${lvl < 5 ? `Lv.${lvl + 1}: +${moneyFmt(nextInc)}/ngày` : '★ Huyền thoại Lv.5'}</span>
                </div>
                <div class="item-meta" style="margin-bottom:8px">
                  <span class="chip good">${esc(bp.buffText)}</span>
                </div>
                <div class="prop-actions">
                  <button type="button" class="btn-secondary" data-focus-plot="${pid}">Xem 3D</button>
                  <button type="button" class="btn-primary" data-upgrade-plot="${pid}" ${lvl >= 5 || !canUp ? 'disabled' : ''}>${lvl >= 5 ? 'Tối đa Lv.5' : `Nâng Lv.${lvl + 1} (${s.admin ? 'Miễn phí' : moneyFmt(rawUp)})`}</button>
                  <button type="button" class="btn-danger" data-demolish-plot="${pid}" title="Tháo dỡ hoàn 50% chi phí xây để đổi sang bản vẽ khác">Đổi</button>
                </div>
              </div>
            </div>`;
        }).join('');

        bodyHtml = `<div class="plot-grid">${plotCards}</div>`;
      } else if (tab === 'props') {
        const props = s.properties || {};
        const branches = s.propertyBranches || {};
        const cards = CITY_PROPERTY_ORDER.map((id) => {
          const p = CITY_PROPERTIES[id];
          const lvl = props[id] || 0;
          const curInc = lvl > 0 ? getPropertyIncome(s, id, lvl) : 0;
          const nextInc = lvl < 5 ? getPropertyIncome(s, id, lvl + 1) : curInc;
          const rawCost = lvl === 0 ? p.cost : (lvl < 5 ? p.upgradeCosts[lvl] : 0);
          const cost = s.admin ? 0 : rawCost;
          const canAfford = lvl < 5 && (s.admin || s.money >= cost);
          const lvlPills = [1, 2, 3, 4, 5].map((n) => (
            `<span class="level-pill ${n <= lvl ? 'on' : ''}">Lv.${n}</span>`
          )).join('');

          let actLabel = 'Tối đa Lv.5';
          if (lvl === 0) actLabel = `Mua (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;
          else if (lvl < 5) actLabel = `Nâng Lv.${lvl + 1} (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;

          const curBr = branches[id] || null;
          let branchHtml = '';
          if (p.branches) {
            if (lvl >= 2) {
              const swNote = curBr ? 'Đổi nhánh: $4,500' : 'Chọn nhánh lần đầu miễn phí!';
              branchHtml = `
                <div class="branch-box">
                  <div class="branch-label">Nhánh Chuyên Biệt · ${swNote}</div>
                  <div class="branch-row">
                    <button type="button" class="branch-btn ${curBr === 'a' ? 'active' : ''}" data-prop-branch="${id}|a">
                      <strong>${curBr === 'a' ? '✓ ' : 'A · '}${esc(p.branches.a.name)}</strong>
                      <span>${esc(p.branches.a.desc)}</span>
                    </button>
                    <button type="button" class="branch-btn ${curBr === 'b' ? 'active' : ''}" data-prop-branch="${id}|b">
                      <strong>${curBr === 'b' ? '✓ ' : 'B · '}${esc(p.branches.b.name)}</strong>
                      <span>${esc(p.branches.b.desc)}</span>
                    </button>
                  </div>
                </div>`;
            } else if (lvl === 1) {
              branchHtml = `<div class="branch-box"><div class="branch-label" style="margin:0">🔒 Nâng lên Lv.2 để mở khóa 2 Nhánh Chuyên Biệt A / B</div></div>`;
            }
          }

          return `
            <div class="item-card prop-card ${lvl > 0 ? 'owned' : ''}">
              <span class="prop-accent" style="background:${p.color}"></span>
              <div>
                <div class="item-top">
                  <span class="item-name">${esc(p.name)}</span>
                  <span class="chip ${lvl > 0 ? 'good' : 'warn'}">${lvl > 0 ? `+${moneyFmt(curInc)}/ngày` : esc(p.category)}</span>
                </div>
                <div class="prop-addr">${esc(p.address)}</div>
                <p class="item-desc">${esc(p.desc)}</p>
              </div>
              <div>
                <div class="item-meta" style="margin-bottom:6px">
                  <span class="level-pills">${lvlPills}</span>
                  <span class="chip blue">${lvl === 0 ? `Thu +${moneyFmt(nextInc)}/ngày` : (lvl < 5 ? `Lv.${lvl + 1}: +${moneyFmt(nextInc)}/ngày` : '★ Huyền thoại Lv.5')}</span>
                </div>
                <div class="item-meta" style="margin-bottom:6px">
                  <span class="chip good">${esc(p.buffText)}</span>
                </div>
                ${branchHtml}
                <div class="prop-actions">
                  <button type="button" class="btn-secondary" data-focus-prop="${id}">Xem 3D</button>
                  <button type="button" class="btn-primary" data-buy-prop="${id}" ${lvl >= 5 || !canAfford ? 'disabled' : ''}>${actLabel}</button>
                </div>
              </div>
            </div>`;
        }).join('');

        bodyHtml = `
          <div class="hq-hero">
            <div class="hq-hero-info">
              <div class="hq-hero-title">
                <span>Trụ sở chính · ${esc(hqCur.name)}</span>
                <span class="level-pills">${floorPills}</span>
              </div>
              <p class="hq-hero-desc">${esc(hqNext ? `Kế tiếp: ${hqNext.name} — ${hqNext.desc}` : hqCur.desc)}</p>
              <div class="item-meta">
                <span class="chip blue">+${Math.round((hqCur.workBonus || 0) * 100)}% tốc độ dự án</span>
                <span class="chip good">+${Math.round((hqCur.mrrBonus || 0) * 100)}% MRR Studio</span>
                ${hqCur.contractBonus ? `<span class="chip warn">+${Math.round(hqCur.contractBonus * 100)}% thưởng HĐ</span>` : ''}
              </div>
            </div>
            <div class="hq-hero-actions">
              ${hqNext
                ? `<button type="button" class="btn-primary" data-upgrade-hq="1" ${canUpHq ? '' : 'disabled'}>Xây Tầng ${m.hqLevel + 1} (${s.admin ? 'Miễn phí' : moneyFmt(hqNext.cost)})</button>`
                : '<span class="chip good" style="text-align:center;padding:7px 10px">★ Đạt 5 tầng tối đa + Helipad</span>'}
              <div class="hq-hero-subbtns">
                <button type="button" class="btn-secondary" data-open-city-view="1">Toàn cảnh 3D</button>
                <button type="button" class="btn-secondary" data-enter-hq="1">Vào nội thất</button>
              </div>
            </div>
          </div>
          <div class="card-grid">${cards}</div>`;
      } else {
        const activeC = s.activeCampaign;
        const activeBanner = activeC ? `
          <div class="campaign-active-banner">
            <div>
              <strong>🎆 Đang diễn ra: ${esc(activeC.name)}</strong><br>
              <span>${esc(CITY_CAMPAIGNS[activeC.id]?.desc || '')}</span>
            </div>
            <span class="chip warn">Còn ${activeC.daysLeft} ngày</span>
          </div>` : '';

        const campCards = CITY_CAMPAIGN_ORDER.map((cid) => {
          const c = CITY_CAMPAIGNS[cid];
          const isRunning = activeC?.id === cid;
          const cd = (s.campaignCooldowns || {})[cid] || 0;
          const cost = s.admin ? 0 : c.cost;
          const canLaunch = !activeC && cd <= 0 && (s.admin || s.money >= cost);
          let btnLbl = `Phát động (${s.admin ? 'Miễn phí' : moneyFmt(c.cost)})`;
          if (isRunning) btnLbl = `Đang diễn ra (${activeC.daysLeft} ngày)`;
          else if (activeC) btnLbl = 'Đang có chiến dịch khác';
          else if (cd > 0) btnLbl = `Hồi chiêu (còn ${cd} ngày)`;

          return `
            <div class="campaign-card ${isRunning ? 'running' : ''}">
              <div>
                <div class="item-top">
                  <span class="item-name">${c.fireworks ? '🎆 ' : '⚡ '}${esc(c.name)}</span>
                  <span class="price-tag">${s.admin ? 'Miễn phí' : moneyFmt(c.cost)}</span>
                </div>
                <p class="item-desc" style="margin-top:5px">${esc(c.desc)}</p>
              </div>
              <div class="item-meta">
                <span class="chip blue">Hiệu lực ${c.durationDays} ngày</span>
                <span class="chip good">+${c.repGain} Uy tín</span>
                <span class="chip">Hồi ${c.cooldownDays} ngày</span>
                ${c.fireworks ? '<span class="chip warn">Pháo hoa 3D bầu trời!</span>' : ''}
              </div>
              <button type="button" class="btn-primary" data-launch-campaign="${cid}" ${canLaunch ? '' : 'disabled'}>${btnLbl}</button>
            </div>`;
        }).join('');

        bodyHtml = `${activeBanner}<div class="card-grid">${campCards}</div>`;
      }

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Đế chế TP. Vũng Tàu (${m.developedPlots}/${LAND_PLOT_ORDER.length} Khu đất · ${m.ownedProperties}/${CITY_PROPERTY_ORDER.length} Cơ sở · +${moneyFmt(m.propertyIncome + m.landPlotIncome)}/ngày)</h3>
            <p>Quy hoạch 6 Đại Khu Đất 3D quanh thành phố, nâng 7 Cơ sở lên Lv.5 + Nhánh Chuyên Biệt A/B và phát động Lễ hội Pháo hoa!</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">
          <button type="button" class="tab-btn ${tab === 'plots' ? 'active' : ''}" data-city-tab="plots">🏗️ 6 Khu Đất Đầu Tư (${m.developedPlots}/6)</button>
          <button type="button" class="tab-btn ${tab === 'props' ? 'active' : ''}" data-city-tab="props">🏙️ 7 Cơ Sở Biểu Tượng (Lv.5)</button>
          <button type="button" class="tab-btn ${tab === 'campaigns' ? 'active' : ''}" data-city-tab="campaigns">🎆 Chiến Dịch Phố Biển</button>
        </div>
        <div class="drawer-body">${bodyHtml}</div>`;
      return;
    }

    if (this.activeDrawer === 'market') {
      this.$drawer.innerHTML = renderMarketDrawerHtml(s, m, this.marketTab, CLOSE_SVG);
      return;
    }

    if (this.activeDrawer === 'staff') {
      const teamActive = this.staffTab === 'team' ? 'active' : '';
      const hireActive = this.staffTab === 'hire' ? 'active' : '';
      const ssrActive = this.staffTab === 'ssr' ? 'active' : '';

      let bodyHtml = '';
      if (this.staffTab === 'ssr') {
        bodyHtml = renderSsrHeadhunterHtml(s, m);
      } else if (this.staffTab === 'hire') {
        bodyHtml = `<div class="card-grid">${ROLE_ORDER.map((rid) => {
          const r = ROLES[rid];
          const canAfford = s.admin || s.money >= r.hireCost;
          return `
            <div class="item-card">
              <div>
                <div class="item-top">
                  <span class="item-name"><span class="role-dot" style="background:${r.color}"></span>${esc(r.name)}</span>
                  <span class="price-tag">${s.admin ? 'Miễn phí' : moneyFmt(r.hireCost)}</span>
                </div>
                <p class="item-desc">${esc(r.desc)}</p>
              </div>
              <div class="item-meta">
                <span class="chip">Lương $${r.salary}/ngày</span>
                ${r.stats.code ? `<span class="chip blue">Code ${r.stats.code}</span>` : ''}
                ${r.stats.design ? `<span class="chip good">Design ${r.stats.design}</span>` : ''}
                ${r.stats.marketing ? `<span class="chip warn">Mkt ${r.stats.marketing}</span>` : ''}
              </div>
              <button type="button" class="btn-primary" data-hire-role="${rid}" ${canAfford ? '' : 'disabled'}>Tuyển ngay</button>
            </div>`;
        }).join('')}</div>`;
      } else {
        bodyHtml = s.staff.length ? s.staff.map((st) => {
          const r = ROLES[st.role];
          const tr = st.trait && STAFF_TRAITS[st.trait];
          const trainCost = 450 * st.level;
          const deskNote = st.deskId ? '' : ' · <span style="color:#dc2626;font-weight:700">Thiếu bàn làm việc</span>';
          return `
            <div class="staff-row">
              <div class="staff-info">
                <div class="staff-title">
                  <span class="role-dot" style="background:${r.color}"></span>
                  <span>${st.isSsr ? '🌟 ' : ''}${esc(st.name)}</span>
                  <span class="chip">${esc(r.short)} · Lv.${st.level}</span>
                  ${tr ? `<span class="chip warn" title="${esc(tr.desc)}">${esc(tr.badge)}</span>` : ''}
                  <span class="chip">$${st.salary}/ngày</span>
                </div>
                <div class="staff-sub">${esc(STATE_LABELS[st.state] || st.state)}${deskNote}</div>
                <div class="meter-row">
                  <div class="meter">
                    <label><span>Năng lượng</span><span>${Math.round(st.energy)}%</span></label>
                    <div class="meter-bar"><span style="width:${Math.round(st.energy)}%;background:#2563eb"></span></div>
                  </div>
                  <div class="meter">
                    <label><span>Tinh thần</span><span>${Math.round(st.morale)}%</span></label>
                    <div class="meter-bar"><span style="width:${Math.round(st.morale)}%;background:#16a34a"></span></div>
                  </div>
                </div>
              </div>
              <div class="staff-actions">
                <button type="button" class="btn-secondary" data-inspect-staff="${st.id}">Soi 3D</button>
                <button type="button" class="btn-secondary" data-boost-id="${st.id}" title="Thưởng nóng +35 tinh thần, +25 năng lượng">Thưởng ($250)</button>
                ${st.level < 5 ? `<button type="button" class="btn-primary" data-train-id="${st.id}">Đào tạo ($${trainCost})</button>` : '<span class="chip good">Max Lv.5</span>'}
                ${st.role === 'ceo' && s.staff.filter((x) => x.role === 'ceo').length <= 1 ? '<span class="chip blue" title="Không thể cho nghỉ CEO điều hành duy nhất">CEO Sáng lập</span>' : `<button type="button" class="btn-danger" data-fire-id="${st.id}">Cho nghỉ</button>`}
              </div>
            </div>`;
        }).join('') : '<p class="item-desc">Chưa có nhân viên nào. Hãy chuyển sang mục Tuyển dụng để chiêu mộ đội ngũ đầu tiên.</p>';
      }

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Quản lý Nhân sự (${s.staff.length} người · ${m.workstations} bàn làm việc)</h3>
            <p>Tổng lương: ${moneyFmt(m.dailySalaries)}/ngày · Tinh thần trung bình: ${m.morale}% · Mỗi người đều có Đặc tính riêng!</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">
          <button type="button" class="tab-btn ${teamActive}" data-stab="team">Đội ngũ hiện tại (${s.staff.length})</button>
          <button type="button" class="tab-btn ${hireActive}" data-stab="hire">Tuyển dụng mới</button>
          <button type="button" class="tab-btn ${ssrActive}" data-stab="ssr">🌟 Săn Nhân Tài SSR</button>
        </div>
        <div class="drawer-body">${bodyHtml}</div>`;
      return;
    }

    if (this.activeDrawer === 'contracts') {
      const cTab = this.contractTab || 'contracts';
      const launchedCount = OWN_PRODUCT_ORDER.filter((id) => ((s.products || {})[id]?.version || 0) >= 1).length;
      let bodyHtml = '';

      if (cTab === 'products') {
        const prodCards = OWN_PRODUCT_ORDER.map((prId) => {
          const def = OWN_PRODUCTS[prId];
          const ps = (s.products || {})[prId] || { version: 0, developing: false, users: 0 };
          const ver = ps.version || 0;
          const isDev = !!(ps.developing && s.activeProductId === prId);
          const nextVer = ver + 1;
          const rawCost = Math.round(def.devCost * (1 + ver * 0.65));
          const cost = s.admin ? 0 : rawCost;
          const canStart = !isDev && ver < 5 && (s.admin || s.money >= cost);
          const curMrr = ver > 0 ? Math.round((def.mrrByVersion[ver] || 0) * (1 + (m.productBoost || 0))) : 0;
          const nextMrr = ver < 5 ? Math.round((def.mrrByVersion[nextVer] || 0) * (1 + (m.productBoost || 0))) : curMrr;
          const verPills = [1, 2, 3, 4, 5].map((n) => (
            `<span class="level-pill ${n <= ver ? 'on' : ''}">v${n}</span>`
          )).join('');

          let devProgressHtml = '';
          if (isDev && ps.need) {
            const pC = Math.min(100, Math.round((ps.progress.code / Math.max(1, ps.need.code)) * 100));
            const pD = Math.min(100, Math.round((ps.progress.design / Math.max(1, ps.need.design)) * 100));
            const pM = Math.min(100, Math.round((ps.progress.marketing / Math.max(1, ps.need.marketing)) * 100));
            devProgressHtml = `
              <div class="prod-prog-wrap">
                <div class="pbar-row"><span>Code</span><div class="pbar-track"><div class="pbar-fill code" style="width:${pC}%"></div></div><span class="pbar-num">${Math.floor(ps.progress.code)}/${ps.need.code}</span></div>
                <div class="pbar-row"><span>Design</span><div class="pbar-track"><div class="pbar-fill design" style="width:${pD}%"></div></div><span class="pbar-num">${Math.floor(ps.progress.design)}/${ps.need.design}</span></div>
                <div class="pbar-row"><span>Mkt</span><div class="pbar-track"><div class="pbar-fill marketing" style="width:${pM}%"></div></div><span class="pbar-num">${Math.floor(ps.progress.marketing)}/${ps.need.marketing}</span></div>
              </div>`;
          }

          let btnLabel = '★ Đạt đỉnh v5.0';
          if (isDev) btnLabel = `Đang phát triển v${nextVer}.0…`;
          else if (ver === 0) btnLabel = `Khởi động v1.0 (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;
          else if (ver < 5) btnLabel = `Nâng cấp v${nextVer}.0 (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;

          return `
            <div class="product-card ${ver > 0 ? 'live' : ''} ${isDev ? 'dev-now' : ''}">
              <span class="prop-accent" style="background:${def.color}"></span>
              <div>
                <div class="item-top">
                  <span class="item-name">${esc(def.name)}</span>
                  <span class="chip ${ver > 0 ? 'good' : 'blue'}">${ver > 0 ? `+${moneyFmt(curMrr)}/ngày` : esc(def.genre)}</span>
                </div>
                <div class="prop-addr">${ver > 0 ? `Phiên bản v${ver}.0${ps.lastReview ? ` · Review ${ps.lastReview}/10` : ''} · ${(ps.users || 0).toLocaleString('en-US')} người dùng` : 'Chưa phát hành · Bấm để mở Xưởng 3 Thanh Trượt'}</div>
                <p class="item-desc">${esc(def.desc)}</p>
              </div>
              ${devProgressHtml}
              <div>
                <div class="item-meta" style="margin-bottom:7px">
                  <span class="level-pills">${verPills}</span>
                  <span class="chip blue">${ver < 5 ? `v${nextVer}.0: +${moneyFmt(nextMrr)}/ngày` : 'Siêu phẩm Toàn cầu'}</span>
                </div>
                <button type="button" class="btn-primary" style="width:100%" data-start-product="${prId}" ${canStart ? '' : 'disabled'}>${btnLabel}</button>
              </div>
            </div>`;
        }).join('');

        bodyHtml = `
          <div class="fin-grid" style="margin-bottom:10px">
            <div class="fin-box"><small>Tổng người dùng (MAU)</small><b style="color:#6d28d9">${m.totalProductUsers.toLocaleString('en-US')}</b></div>
            <div class="fin-box"><small>Doanh thu Sản phẩm / ngày</small><b style="color:#15803d">+${moneyFmt(m.productIncome)}</b></div>
            <div class="fin-box"><small>Buff doanh thu IP</small><b style="color:#0284c7">+${Math.round((m.productBoost || 0) * 100)}%</b></div>
            <div class="fin-box"><small>Sản phẩm đã ra mắt</small><b>${launchedCount}/${OWN_PRODUCT_ORDER.length}</b></div>
          </div>
          <div class="card-grid">${prodCards}</div>`;
      } else {
        const activeHtml = s.activeProjects.length ? `
          <h4 style="margin:0 0 8px;font-size:13px;color:#475569">Đang triển khai (${s.activeProjects.length}/${m.tier.maxProjects} slot)</h4>
          ${s.activeProjects.map((p) => {
            const pct = Math.round(((p.progress.code + p.progress.design + p.progress.marketing) / Math.max(1, p.need.code + p.need.design + p.need.marketing)) * 100);
            return `
              <div class="staff-row">
                <div class="staff-info">
                  <div class="staff-title">${esc(p.name)} <span class="chip blue">${pct}%</span> <span class="chip warn">Còn ${p.daysLeft} ngày</span></div>
                  <div class="staff-sub">Khách hàng: ${esc(p.client)} · Thưởng ${moneyFmt(p.reward)} (+${Math.round(m.contractBonus * 100)}% thưởng) · +$${p.mrr}/ngày MRR</div>
                </div>
                <button type="button" class="btn-danger" data-cancel-proj="${p.uid}">Hủy</button>
              </div>`;
          }).join('')}
          <h4 style="margin:14px 0 8px;font-size:13px;color:#475569">Hợp đồng chờ ký kết</h4>
        ` : '';

        const full = s.activeProjects.length >= m.tier.maxProjects;
        const offersHtml = `<div class="card-grid">${s.availableContracts.map((o) => `
          <div class="item-card">
            <div>
              <div class="item-top">
                <span class="item-name">${esc(o.name)}</span>
                <span class="price-tag">${moneyFmt(o.reward)}</span>
              </div>
              <p class="item-desc"><b>${esc(o.client)}</b> — ${esc(o.desc)}</p>
            </div>
            <div class="item-meta">
              <span class="chip blue">Code ${o.need.code}</span>
              <span class="chip good">Design ${o.need.design}</span>
              <span class="chip warn">Mkt ${o.need.marketing}</span>
              <span class="chip">Hạn ${o.days} ngày</span>
              <span class="chip good">+$${o.mrr}/ngày MRR</span>
            </div>
            <button type="button" class="btn-primary" data-accept-offer="${o.uid}" ${full ? 'disabled' : ''}>${full ? 'Đã đầy slot dự án' : 'Ký hợp đồng'}</button>
          </div>`).join('')}</div>`;
        bodyHtml = `${activeHtml}${offersHtml}`;
      }

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Dự án &amp; Sản Phẩm Công Nghệ (${s.stats.completedContracts} HĐ · ${launchedCount}/${OWN_PRODUCT_ORDER.length} SP riêng)</h3>
            <p>Ký hợp đồng nhận tiền nhanh hoặc đầu tư làm Sản Phẩm Công Nghệ Riêng (v1–v5) thu hàng chục ngàn USD/ngày!</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">
          <button type="button" class="tab-btn ${cTab === 'contracts' ? 'active' : ''}" data-ctab="contracts">📄 Hợp đồng khách hàng (${s.activeProjects.length}/${m.tier.maxProjects})</button>
          <button type="button" class="tab-btn ${cTab === 'products' ? 'active' : ''}" data-ctab="products">🚀 Sản Phẩm Riêng (${launchedCount}/${OWN_PRODUCT_ORDER.length})</button>
        </div>
        <div class="drawer-body">${bodyHtml}</div>`;
      return;
    }

    if (this.activeDrawer === 'finance') {
      const hist = s.history.slice(-10);
      const maxVal = Math.max(200, ...hist.map((h) => Math.max(h.revenue, h.expenses)));
      const bw = 56;
      const chartW = Math.max(360, hist.length * bw + 32);
      const bars = hist.map((h, i) => {
        const x = 18 + i * bw;
        const rh = Math.max(4, Math.round((h.revenue / maxVal) * 96));
        const eh = Math.max(4, Math.round((h.expenses / maxVal) * 96));
        return `
          <rect x="${x}" y="${110 - rh}" width="18" height="${rh}" rx="4" fill="#16a34a" opacity="0.88"/>
          <rect x="${x + 21}" y="${110 - eh}" width="18" height="${eh}" rx="4" fill="#ea580c" opacity="0.85"/>
          <text x="${x + 19}" y="128" text-anchor="middle" font-size="10" fill="#475569">N${h.day}</text>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Báo cáo Tài chính &amp; Đế chế Vũng Tàu</h3>
            <p>Tổng hợp dòng tiền hàng ngày từ Studio, 7 Cơ sở Phố Biển, 6 Đại Khu Đất Đầu Tư và Sản Phẩm Công Nghệ Riêng.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body">
          <div class="fin-grid">
            <div class="fin-box"><small>MRR Studio &amp; Cảnh quan / ngày</small><b style="color:#15803d">+${moneyFmt(m.studioMrr)}</b></div>
            <div class="fin-box"><small>7 Cơ sở Vũng Tàu / ngày</small><b style="color:#0284c7">+${moneyFmt(m.propertyIncome)}</b></div>
            <div class="fin-box"><small>6 Khu Đất Đầu Tư / ngày</small><b style="color:#7c3aed">+${moneyFmt(m.landPlotIncome)}</b></div>
            <div class="fin-box"><small>Sản Phẩm Riêng / ngày</small><b style="color:#d97706">+${moneyFmt(m.productIncome)}</b></div>
            <div class="fin-box"><small>Cổ tức &amp; Công ty con / ngày</small><b style="color:#0d9488">+${moneyFmt((m.stockDividends || 0) + (m.subsidiaryIncome || 0))}</b></div>
            <div class="fin-box"><small>Tổng chi vận hành / ngày</small><b style="color:#dc2626">-${moneyFmt(m.totalDailyExpenses)}${m.upkeepDiscount ? ` (-${Math.round(m.upkeepDiscount * 100)}%)` : ''}</b></div>
            <div class="fin-box"><small>Lợi nhuận ròng / ngày</small><b style="color:${m.netDaily >= 0 ? '#15803d' : '#dc2626'}">${m.netDaily >= 0 ? '+' : ''}${moneyFmt(m.netDaily)}</b></div>
            <div class="fin-box"><small>Thị phần · RP Nghiên cứu</small><b>${m.marketShare}% · ${m.rp} RP (+${m.dailyRp}/d)</b></div>
            <div class="fin-box"><small>Trụ sở · BĐS · Khu đất · Cty con</small><b>T${m.hqLevel}/5 · ${m.ownedProperties}/7 · ${m.developedPlots}/6 · ${m.annexedCount}/3</b></div>
          </div>
          <div class="fin-chart-wrap">
            <h4>Thu (xanh) vs Chi (cam) theo ngày</h4>
            <svg viewBox="0 0 ${chartW} 138" width="100%" height="138" role="img" aria-label="Biểu đồ thu chi theo ngày">
              <line x1="10" y1="110" x2="${chartW - 10}" y2="110" stroke="rgba(120,94,68,0.22)" stroke-width="1"/>
              ${bars}
            </svg>
          </div>
        </div>`;
      return;
    }

    if (this.activeDrawer === 'goals') {
      const doneCount = s.completedGoals.length;
      const list = GOALS.map((g) => {
        const done = s.completedGoals.includes(g.id);
        return `
          <div class="goal-item ${done ? 'done' : ''}">
            <div>
              <h4>${esc(g.title)}</h4>
              <p>${esc(g.desc)}</p>
            </div>
            <div style="text-align:right;flex-shrink:0">
              <span class="chip ${done ? 'good' : 'blue'}">${done ? 'Hoàn thành' : esc(g.progress(s))}</span>
              <div style="font-size:11px;font-weight:700;color:#b45309;margin-top:4px">+${moneyFmt(g.reward)} · +${g.rep} uy tín</div>
            </div>
          </div>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Lộ trình Phát triển &amp; Mục tiêu 5 Sao (${doneCount}/${GOALS.length})</h3>
            <p>Hoàn thành mục tiêu để nhận thưởng tiền mặt và nâng tầm công ty lên Kỳ Lân Công Nghệ.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body">${list}</div>`;
    }
  }

  renderInspector() {
    const s = this.state;
    if (!s || !this.inspected) {
      this.$inspector.hidden = true;
      this._inspKey = null;
      return;
    }

    if (this.inspected.kind === 'staff') {
      const st = s.staff.find((x) => x.id === this.inspected.id);
      if (!st) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const ikey = `s:${st.id}:${st.floor || 1}:${st.level}:${st.state}:${Math.round(st.energy)}:${Math.round(st.morale)}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;
      const r = ROLES[st.role];
      const tr = st.trait && STAFF_TRAITS[st.trait];
      const trainCost = 450 * st.level;
      this.$inspector.hidden = false;
      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${st.isSsr ? '🌟 ' : ''}${esc(st.name)}</h4>
            <div class="insp-sub"><span class="role-dot" style="display:inline-block;background:${r.color};margin-right:5px"></span>Tầng ${st.floor || 1} · ${esc(r.name)} · Lv.${st.level} · $${st.salary}/ngày</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        ${tr ? `<div class="item-meta" style="margin-bottom:6px"><span class="chip warn" title="${esc(tr.desc)}">${esc(tr.badge)} — ${esc(tr.desc)}</span></div>` : ''}
        <div class="staff-sub" style="margin-bottom:8px">${esc(STATE_LABELS[st.state] || st.state)}</div>
        <div class="meter-row" style="flex-direction:column;gap:8px">
          <div class="meter" style="max-width:none">
            <label><span>Năng lượng</span><span>${Math.round(st.energy)}%</span></label>
            <div class="meter-bar"><span style="width:${Math.round(st.energy)}%;background:#2563eb"></span></div>
          </div>
          <div class="meter" style="max-width:none">
            <label><span>Tinh thần</span><span>${Math.round(st.morale)}%</span></label>
            <div class="meter-bar"><span style="width:${Math.round(st.morale)}%;background:#16a34a"></span></div>
          </div>
        </div>
        <div class="cmd-label">Tương tác &amp; Thao tác Chibi</div>
        <div class="cmd-grid">
          <button type="button" class="cmd-btn wide" data-cmd-goto="${st.id}">Dẫn đi tới vị trí trên sàn…</button>
          <button type="button" class="cmd-btn" data-cmd-coffee="${st.id}">Pha cà phê</button>
          <button type="button" class="cmd-btn" data-cmd-present="${st.id}">Thuyết trình</button>
          <button type="button" class="cmd-btn" data-cmd-server="${st.id}">Kiểm tra Server</button>
          <button type="button" class="cmd-btn" data-cmd-chat="${st.id}">Nói chuyện team</button>
        </div>
        <div class="insp-actions">
          <button type="button" class="btn-secondary" data-boost-id="${st.id}">Thưởng ($250)</button>
          ${st.level < 5 ? `<button type="button" class="btn-primary" data-train-id="${st.id}">Đào tạo ($${trainCost})</button>` : '<span class="chip good">Max Lv.5</span>'}
          ${st.role === 'ceo' && s.staff.filter((x) => x.role === 'ceo').length <= 1 ? '' : `<button type="button" class="btn-danger" data-fire-id="${st.id}">Nghỉ việc</button>`}
        </div>`;
      return;
    }

    if (this.inspected.kind === 'furniture') {
      const f = s.furniture.find((x) => x.id === this.inspected.id);
      if (!f) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const rotDeg = (((f.rot || 0) % 4) + 4) % 4 * 90;
      const fFloor = f.floor || 1;
      const ikey = `f:${f.id}:${fFloor}:${f.x}:${f.z}:${rotDeg}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;
      const def = FURNITURE[f.type];
      const rm = getRoomAt(s, f.x, f.z, fFloor);
      const rmName = rm && ROOMS[rm] ? ROOMS[rm].name : 'Không rõ';
      const refund = Math.round(def.cost * GRID.REFUND_RATE);
      this.$inspector.hidden = false;
      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${esc(def.name)}</h4>
            <div class="insp-sub">Tầng ${fFloor} · ${esc(rmName)} · Hướng ${rotDeg}° · Bảo trì $${def.upkeep}/ngày</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <p class="item-desc">${esc(def.desc)}</p>
        <div class="item-meta" style="margin-top:8px">
          ${def.prestige ? `<span class="chip good">+${def.prestige} Uy tín</span>` : ''}
          ${def.comfort > 0 ? `<span class="chip good">+${def.comfort} Tiện nghi</span>` : ''}
          ${def.serverPower ? '<span class="chip blue">+15% Code · +$45/ngày</span>' : ''}
        </div>
        <div class="insp-actions" style="flex-direction:column;align-items:stretch;gap:6px">
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-primary" style="flex:1" data-rot-furn="${f.id}">Xoay 90° (R)</button>
            <button type="button" class="btn-secondary" style="flex:1" data-move-furn="${f.id}">Di chuyển (G)</button>
          </div>
          <button type="button" class="btn-danger" data-del-furn="${f.id}">Dỡ bỏ (hoàn ${moneyFmt(refund)})</button>
        </div>`;
      return;
    }

    if (this.inspected.kind === 'landscape') {
      const l = (s.landscape || []).find((x) => x.id === this.inspected.id);
      if (!l) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const rotDeg = (((l.rot || 0) % 4) + 4) % 4 * 90;
      const ikey = `l:${l.id}:${l.x}:${l.z}:${rotDeg}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;
      const def = LANDSCAPE[l.type];
      const refund = Math.round((def?.cost || 0) * GRID.REFUND_RATE);
      this.$inspector.hidden = false;
      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${esc(def.name)}</h4>
            <div class="insp-sub">Cảnh quan ngoài trời · ${def.w}×${def.d} ô · Hướng ${rotDeg}°</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <p class="item-desc">${esc(def.desc)}</p>
        <div class="item-meta" style="margin-top:8px">
          ${def.prestige ? `<span class="chip good">+${def.prestige} Uy tín</span>` : ''}
          ${def.comfort > 0 ? `<span class="chip good">+${def.comfort} Tiện nghi</span>` : ''}
          ${def.passiveMrr ? `<span class="chip blue">+$${def.passiveMrr}/ngày</span>` : ''}
        </div>
        <div class="insp-actions" style="flex-direction:column;align-items:stretch;gap:6px">
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-primary" style="flex:1" data-rot-land="${l.id}">Xoay 90° (R)</button>
            <button type="button" class="btn-secondary" style="flex:1" data-move-land="${l.id}">Di chuyển (G)</button>
          </div>
          <button type="button" class="btn-danger" data-del-land="${l.id}">Dỡ bỏ (hoàn ${moneyFmt(refund)})</button>
        </div>`;
      return;
    }

    if (this.inspected.kind === 'property') {
      const p = CITY_PROPERTIES[this.inspected.id];
      if (!p) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const lvl = (s.properties || {})[p.id] || 0;
      const curBr = (s.propertyBranches || {})[p.id] || '';
      const curInc = lvl > 0 ? getPropertyIncome(s, p.id, lvl) : 0;
      const nextInc = lvl < 5 ? getPropertyIncome(s, p.id, lvl + 1) : curInc;
      const rawCost = lvl === 0 ? p.cost : (lvl < 5 ? p.upgradeCosts[lvl] : 0);
      const cost = s.admin ? 0 : rawCost;
      const canAfford = lvl < 5 && (s.admin || s.money >= cost);
      const ikey = `p:${p.id}:${lvl}:${curBr}:${curInc}:${nextInc}:${canAfford ? 1 : 0}:${s.admin ? 1 : 0}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;

      const lvlPills = [1, 2, 3, 4, 5].map((n) => (
        `<span class="level-pill ${n <= lvl ? 'on' : ''}">Lv.${n}</span>`
      )).join('');
      let actLabel = '★ Đạt cấp Huyền thoại Lv.5';
      if (lvl === 0) actLabel = `Mua cơ sở (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;
      else if (lvl < 5) actLabel = `Nâng lên Lv.${lvl + 1} (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;

      let branchHtml = '';
      if (p.branches && lvl >= 2) {
        branchHtml = `
          <div class="branch-box">
            <div class="branch-label">Nhánh Chuyên Biệt ${curBr ? '(Đổi $4,500)' : '(Chọn miễn phí!)'}</div>
            <div class="branch-row">
              <button type="button" class="branch-btn ${curBr === 'a' ? 'active' : ''}" data-prop-branch="${p.id}|a">
                <strong>${curBr === 'a' ? '✓ ' : 'A · '}${esc(p.branches.a.name)}</strong>
                <span>${esc(p.branches.a.desc)}</span>
              </button>
              <button type="button" class="branch-btn ${curBr === 'b' ? 'active' : ''}" data-prop-branch="${p.id}|b">
                <strong>${curBr === 'b' ? '✓ ' : 'B · '}${esc(p.branches.b.name)}</strong>
                <span>${esc(p.branches.b.desc)}</span>
              </button>
            </div>
          </div>`;
      }

      this.$inspector.hidden = false;
      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${esc(p.name)}</h4>
            <div class="insp-sub"><span class="role-dot" style="display:inline-block;background:${p.color};margin-right:5px"></span>${esc(p.category)} · ${esc(p.address)}</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="item-meta" style="margin-bottom:8px">
          <span class="level-pills">${lvlPills}</span>
          <span class="chip ${lvl > 0 ? 'good' : 'warn'}">${lvl > 0 ? 'Đã sở hữu' : 'Đang rao bán'}</span>
        </div>
        <p class="item-desc">${esc(p.desc)}</p>
        <div class="insp-income-box">
          <div class="insp-stat">
            <small>Thu nhập hiện tại</small>
            <b style="color:${lvl > 0 ? '#15803d' : '#64748b'}">${lvl > 0 ? `+${moneyFmt(curInc)}/ngày` : '$0/ngày'}</b>
          </div>
          <div class="insp-stat">
            <small>${lvl < 5 ? `Sau khi nâng Lv.${lvl + 1}` : 'Hiệu suất tối đa'}</small>
            <b style="color:#0284c7">+${moneyFmt(nextInc)}/ngày</b>
          </div>
        </div>
        <div class="item-meta">
          <span class="chip good">${esc(p.buffText)}</span>
        </div>
        ${branchHtml}
        <div class="insp-actions" style="flex-direction:column;align-items:stretch">
          <button type="button" class="btn-primary" data-buy-prop="${p.id}" ${lvl >= 5 || !canAfford ? 'disabled' : ''}>${actLabel}</button>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-secondary" style="flex:1" data-open-city-drawer="1">Danh sách Phố</button>
            <button type="button" class="btn-secondary" style="flex:1" data-enter-hq="1">Về Trụ sở HQ</button>
          </div>
        </div>`;
      return;
    }

    if (this.inspected.kind === 'landPlot') {
      const lp = LAND_PLOTS[this.inspected.id];
      if (!lp) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const stPlot = (s.landPlots || {})[lp.id];
      const hasBuilt = !!(stPlot?.blueprint && (stPlot.level || 0) >= 1);
      const lvl = stPlot?.level || 0;
      const bp = hasBuilt ? lp.blueprints[stPlot.blueprint] : null;
      const curInc = hasBuilt ? getLandPlotIncome(s, lp.id, lvl) : 0;
      const ikey = `lp:${lp.id}:${stPlot?.owned ? 1 : 0}:${stPlot?.blueprint || ''}:${lvl}:${curInc}:${Math.floor(s.money / 500)}:${s.admin ? 1 : 0}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;

      this.$inspector.hidden = false;
      if (!hasBuilt) {
        const ownedLand = !!stPlot?.owned;
        const bpBtns = Object.values(lp.blueprints).map((b) => {
          const rawTotal = (ownedLand ? 0 : lp.landCost) + b.buildCost;
          const canB = s.admin || s.money >= rawTotal;
          const estInc = getLandPlotIncome(s, lp.id, 1, b.id);
          return `
            <button type="button" class="insp-bp-btn" data-develop-plot="${lp.id}|${b.id}" ${canB ? '' : 'disabled'}>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <strong>🏗️ ${esc(b.name)}</strong>
                <span class="chip good" style="font-size:10px">+${moneyFmt(estInc)}/d</span>
              </div>
              <small>${esc(b.buffText)}</small>
              <small style="color:#b45309;font-weight:800">Đầu tư: ${s.admin ? 'Miễn phí' : moneyFmt(rawTotal)} · +${b.repOnBuild} Uy tín</small>
            </button>`;
        }).join('');

        this.$inspector.innerHTML = `
          <div class="insp-head">
            <div>
              <h4>${esc(lp.name)}</h4>
              <div class="insp-sub"><span class="role-dot" style="display:inline-block;background:${lp.color};margin-right:5px"></span>${esc(lp.zone)}</div>
            </div>
            <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
          </div>
          <div class="item-meta">
            <span class="chip warn">${ownedLand ? 'Đã mua đất · Chờ xây' : `Giá lô đất ${moneyFmt(lp.landCost)}`}</span>
            <span class="chip blue">3 bản vẽ 3D</span>
          </div>
          <div class="insp-bp-list">${bpBtns}</div>
          <div class="insp-actions" style="margin-top:8px">
            <button type="button" class="btn-secondary" style="flex:1" data-open-plots-drawer="1">Xem 6 Khu đất</button>
            <button type="button" class="btn-secondary" style="flex:1" data-enter-hq="1">Về Trụ sở</button>
          </div>`;
        return;
      }

      const nextInc = lvl < 5 ? getLandPlotIncome(s, lp.id, lvl + 1) : curInc;
      const rawUp = lvl < 5 ? bp.upgradeCosts[lvl] : 0;
      const canUp = lvl < 5 && (s.admin || s.money >= rawUp);
      const lvlPills = [1, 2, 3, 4, 5].map((n) => (
        `<span class="level-pill ${n <= lvl ? 'on' : ''}">Lv.${n}</span>`
      )).join('');

      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${esc(bp.name)}</h4>
            <div class="insp-sub"><span class="role-dot" style="display:inline-block;background:${lp.color};margin-right:5px"></span>${esc(lp.name)}</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="item-meta" style="margin-bottom:8px">
          <span class="level-pills">${lvlPills}</span>
          <span class="chip good">Đang vận hành</span>
        </div>
        <p class="item-desc">${esc(bp.desc)}</p>
        <div class="insp-income-box">
          <div class="insp-stat">
            <small>Thu nhập hiện tại</small>
            <b style="color:#15803d">+${moneyFmt(curInc)}/ngày</b>
          </div>
          <div class="insp-stat">
            <small>${lvl < 5 ? `Sau khi nâng Lv.${lvl + 1}` : 'Hiệu suất tối đa'}</small>
            <b style="color:#0284c7">+${moneyFmt(nextInc)}/ngày</b>
          </div>
        </div>
        <div class="item-meta">
          <span class="chip good">${esc(bp.buffText)}</span>
        </div>
        <div class="insp-actions" style="flex-direction:column;align-items:stretch;gap:6px">
          <button type="button" class="btn-primary" data-upgrade-plot="${lp.id}" ${lvl >= 5 || !canUp ? 'disabled' : ''}>${lvl >= 5 ? '★ Đạt đỉnh Huyền thoại Lv.5' : `Nâng lên Lv.${lvl + 1} (${s.admin ? 'Miễn phí' : moneyFmt(rawUp)})`}</button>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-secondary" style="flex:1" data-open-plots-drawer="1">6 Khu đất</button>
            <button type="button" class="btn-danger" style="flex:1" data-demolish-plot="${lp.id}">Quy hoạch lại</button>
          </div>
        </div>`;
    }
  }
}

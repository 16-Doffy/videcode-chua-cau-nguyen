// Third's Office — Studio Glass UI controller (drawers, inspector, HUD, charts, toasts).
import {
  GRID, ROOMS, ROOM_ORDER, FURNITURE, FURNITURE_CATS, ROLES, ROLE_ORDER, GOALS,
  HQ_FLOORS, CITY_PROPERTIES, CITY_PROPERTY_ORDER,
} from './data.js';
import { computeMetrics, getRoomAt, getPropertyIncome } from './sim.js';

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
    this.staffTab = 'team'; // 'team' | 'hire'
    this.selectedRoomType = 'dev';
    this.selectedFurnType = 'dev_station';
    this.inspected = null; // { kind: 'staff' | 'furniture', id }

    this.$money = document.getElementById('hud-money');
    this.$net = document.getElementById('hud-net');
    this.$rep = document.getElementById('hud-rep');
    this.$staff = document.getElementById('hud-staff');
    this.$stars = document.getElementById('hud-stars');
    this.$day = document.getElementById('hud-day');
    this.$name = document.getElementById('company-name');
    this.$tier = document.getElementById('company-tier');
    this.$adminTag = document.getElementById('admin-tag');
    this.$sandboxLink = document.getElementById('btn-sandbox');

    this.$tracker = document.getElementById('project-tracker');
    this.$eventPill = document.getElementById('city-event-pill');
    this.$drawer = document.getElementById('drawer');
    this.$inspector = document.getElementById('inspector');
    this.$toasts = document.getElementById('toasts');
    this.$modeBanner = document.getElementById('mode-banner');
    this.$modeText = document.getElementById('mode-text');
    this.$btnRotate = document.getElementById('btn-rotate-tool');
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
      const openBtn = e.target.closest('[data-open-contracts]');
      if (openBtn) this.openDrawer('contracts');
    });

    // Drawer event delegation
    this.$drawer.addEventListener('click', (e) => {
      if (e.target.closest('.drawer-close')) {
        this.closeDrawer();
        this.h.onTool({ mode: 'select' });
        return;
      }

      const roomBtn = e.target.closest('[data-pick-room]');
      if (roomBtn) {
        this.selectedRoomType = roomBtn.dataset.pickRoom;
        this.h.onTool({ mode: 'room', roomType: this.selectedRoomType });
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
        this.h.onTool({ mode: 'furniture', furnType: this.selectedFurnType });
        this.renderDrawer();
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
      const delFurn = e.target.closest('[data-del-furn]');
      if (delFurn) {
        this.h.onRemoveFurniture(delFurn.dataset.delFurn);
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
      if (e.target.closest('[data-open-city-drawer]')) {
        this.openDrawer('city');
        return;
      }
      if (e.target.closest('[data-enter-hq]')) {
        this.h.onEnterHq();
      }
    });
  }

  openDrawer(name) {
    this.activeDrawer = name;
    this.$drawer.hidden = false;
    // Close floating inspector when opening a bottom drawer so panels never overlap
    if (this.inspected) this.setInspected(null);
    if (name === 'rooms') {
      this.h.onTool({ mode: 'room', roomType: this.selectedRoomType });
    } else if (name === 'furniture') {
      this.h.onTool({ mode: 'furniture', furnType: this.selectedFurnType });
    } else {
      this.h.onTool({ mode: 'select' });
    }
    this.syncDockActive();
    this.renderDrawer();
  }

  closeDrawer() {
    this.activeDrawer = null;
    this.$drawer.hidden = true;
    this.syncDockActive();
  }

  setInspected(item) {
    this.inspected = item;
    this.renderInspector();
  }

  syncToolBanner(tool, previewText = null) {
    if (tool.mode === 'room') {
      const rm = ROOMS[tool.roomType];
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = true;
      this.$modeText.textContent = previewText || `Xây ${rm.name}: kéo trên lưới để mở rộng ($${GRID.EXPAND_COST}/ô mới · $${GRID.REPAINT_COST}/ô đổi phòng)`;
    } else if (tool.mode === 'furniture') {
      const f = FURNITURE[tool.furnType];
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = false;
      this.$modeText.textContent = `Đặt ${f.name} (${f.w}×${f.d}) · Góc ${tool.rot * 90}° — Nhấp vào sàn phòng để đặt`;
    } else if (tool.mode === 'demolish') {
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = true;
      this.$modeText.textContent = 'Chế độ Dỡ bỏ: nhấp vào đồ nội thất hoặc ô sàn trống để dỡ (hoàn 65%)';
    } else if (tool.mode === 'goto') {
      this.$modeBanner.hidden = false;
      this.$btnRotate.hidden = true;
      this.$modeText.textContent = previewText || 'Dẫn Chibi đi tới: nhấp vào một ô sàn bất kỳ trong văn phòng';
    } else {
      this.$modeBanner.hidden = true;
    }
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
    setTimeout(() => { el.remove(); }, 4200);
    while (this.$toasts.children.length > 4) {
      this.$toasts.firstChild.remove();
    }
  }

  update(state) {
    this.state = state;
    const m = computeMetrics(state);

    this.$name.textContent = state.companyName;
    this.$tier.textContent = m.tier.name;
    this.$adminTag.hidden = !state.admin;
    if (state.admin) {
      this.$sandboxLink.textContent = 'Thoát Sandbox';
      this.$sandboxLink.href = './';
    } else {
      this.$sandboxLink.textContent = 'Chế độ Sandbox';
      this.$sandboxLink.href = './?admin';
    }

    this.$money.textContent = state.admin ? 'Miễn phí' : moneyFmt(state.money);
    const netSign = m.netDaily >= 0 ? '+' : '';
    this.$net.textContent = `${netSign}${moneyFmt(m.netDaily)}`;
    this.$net.className = m.netDaily >= 0 ? 'pos' : 'neg';
    this.$rep.textContent = Math.round(state.reputation).toLocaleString('en-US');
    this.$staff.textContent = `${state.staff.length} · ${m.morale}%`;
    this.$day.textContent = `Ngày ${state.day}`;

    let starsHtml = '';
    for (let i = 1; i <= 5; i++) starsHtml += starSvg(i <= m.stars);
    this.$stars.innerHTML = starsHtml;
    this.$stars.setAttribute('aria-label', `${m.stars} trên 5 sao`);

    // Speed buttons sync
    document.querySelectorAll('.speed button[data-speed]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.speed) === state.speed));
    });

    // Drain simulation toasts
    while (state.toasts.length) {
      const t = state.toasts.shift();
      this.showToast(t.text, t.kind);
    }

    // Update live active projects tracker (only redraw when displayed values change)
    this.renderProjectTracker(state);

    // Sync Vung Tau City Event & Weather pill
    if (this.$eventPill) {
      const ev = state.activeEvent;
      const wMap = { sunny: 'Nắng đẹp', cloudy: 'Nhiều mây', rain: 'Mưa nhiệt đới' };
      if (ev) {
        this.$eventPill.hidden = false;
        this.$eventPill.textContent = `${ev.title} (${ev.daysLeft} ngày) · ${ev.desc}`;
      } else if (state.weather && state.weather !== 'sunny') {
        this.$eventPill.hidden = false;
        this.$eventPill.textContent = `Thời tiết TP. Vũng Tàu: ${wMap[state.weather] || state.weather}${state.weather === 'rain' ? ' (+15% Café/Hotel trong nhà, +5% tập trung)' : ''}`;
      } else {
        this.$eventPill.hidden = true;
      }
    }
    const wBtn = document.getElementById('cycle-weather');
    if (wBtn) wBtn.setAttribute('aria-pressed', String(state.weather === 'rain'));

    // Refresh inspector if open and displayed values changed
    if (this.inspected) this.renderInspector();

    // Refresh live dynamic drawers gently, never wiping static tabs or scroll position
    const isDynamicDrawer = this.activeDrawer && (
      ['city', 'contracts', 'finance', 'goals'].includes(this.activeDrawer) ||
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

  renderProjectTracker(state) {
    const key = !state.activeProjects.length
      ? 'empty'
      : state.activeProjects.map((p) => `${p.uid}:${p.daysLeft}:${Math.floor(p.progress.code)}:${Math.floor(p.progress.design)}:${Math.floor(p.progress.marketing)}`).join('|');
    if (key === this._trackerKey) return;
    this._trackerKey = key;

    if (!state.activeProjects.length) {
      this.$tracker.innerHTML = `
        <button type="button" class="proj-empty-cta" data-open-contracts="1">
          <strong>Chưa có dự án đang chạy</strong>
          <span>Bấm để ký hợp đồng mới và bắt đầu kiếm doanh thu</span>
        </button>`;
      return;
    }

    this.$tracker.innerHTML = state.activeProjects.map((p) => {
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
    if (this.activeDrawer === 'city') {
      const pKey = CITY_PROPERTY_ORDER.map((id) => `${id}:${(s.properties || {})[id] || 0}`).join(',');
      return `city:${s.hqFloors || 1}:${s.admin ? 1 : 0}:${Math.floor(s.money / 100)}:${pKey}`;
    }
    if (this.activeDrawer === 'staff') {
      return `staff:${this.staffTab}:${s.staff.map((x) => `${x.id}:${x.level}:${x.state}:${Math.round(x.energy / 10)}:${Math.round(x.morale / 10)}:${x.deskId}`).join(',')}`;
    }
    if (this.activeDrawer === 'contracts') {
      return `contracts:${s.activeProjects.map((p) => `${p.uid}:${p.daysLeft}:${Math.floor(p.progress.code + p.progress.design + p.progress.marketing)}`).join(',')}:${s.availableContracts.map((c) => c.uid).join(',')}`;
    }
    if (this.activeDrawer === 'finance') {
      const pCount = Object.values(s.properties || {}).reduce((a, b) => a + (b || 0), 0);
      return `finance:${s.day}:${Math.round(s.money)}:${s.history.length}:${s.staff.length}:${s.furniture.length}:${s.hqFloors || 1}:${pCount}`;
    }
    if (this.activeDrawer === 'goals') {
      const pCount = Object.values(s.properties || {}).reduce((a, b) => a + (b || 0), 0);
      return `goals:${s.completedGoals.length}:${s.stats.completedContracts}:${s.staff.length}:${Math.round(s.reputation)}:${Math.round(s.mrr)}:${s.hqFloors || 1}:${pCount}`;
    }
    return `${this.activeDrawer}:${this.furnCat}:${this.selectedRoomType}:${this.selectedFurnType}`;
  }

  _renderDrawerInner(s) {
    const m = computeMetrics(s);

    if (this.activeDrawer === 'rooms') {
      const cards = ROOM_ORDER.map((id) => {
        const r = ROOMS[id];
        const sel = this.selectedRoomType === id ? 'selected' : '';
        return `
          <button type="button" class="item-card ${sel}" data-pick-room="${id}">
            <div>
              <div class="item-top">
                <span class="item-name"><span class="swatch" style="background:${r.floorColor}"></span>${esc(r.name)}</span>
                <span class="price-tag">$${GRID.EXPAND_COST}/ô</span>
              </div>
              <p class="item-desc">${esc(r.desc)}</p>
            </div>
            <div class="item-meta">
              <span class="chip good">${esc(r.buffText)}</span>
            </div>
          </button>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Xây &amp; Mở rộng Phòng (${m.floorTiles} ô sàn)</h3>
            <p>Chọn loại phòng rồi kéo chuột trên lưới trắng để mở rộng. Vách kính và cửa tự động sinh ra.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body"><div class="card-grid">${cards}</div></div>`;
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
            <h3>Danh mục Nội thất 3D (${s.furniture.length} món đã đặt · ${m.workstations} chỗ ngồi)</h3>
            <p>Chọn món đồ rồi nhấp vào sàn phòng. Bấm phím R để xoay 90° trước khi đặt.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">${tabs}</div>
        <div class="drawer-body"><div class="card-grid">${cards}</div></div>`;
      return;
    }

    if (this.activeDrawer === 'city') {
      const hqCur = HQ_FLOORS[m.hqLevel] || HQ_FLOORS[1];
      const hqNext = m.hqLevel < 3 ? HQ_FLOORS[m.hqLevel + 1] : null;
      const hqCost = hqNext ? (s.admin ? 0 : hqNext.cost) : 0;
      const canUpHq = !!(hqNext && (s.admin || s.money >= hqCost));

      const floorPills = [1, 2, 3].map((n) => (
        `<span class="level-pill ${n <= m.hqLevel ? 'hq-on' : ''}">Tầng ${n}</span>`
      )).join('');

      const props = s.properties || {};
      const cards = CITY_PROPERTY_ORDER.map((id) => {
        const p = CITY_PROPERTIES[id];
        const lvl = props[id] || 0;
        const curInc = lvl > 0 ? getPropertyIncome(s, id, lvl) : 0;
        const nextInc = lvl < 3 ? getPropertyIncome(s, id, lvl + 1) : curInc;
        const rawCost = lvl === 0 ? p.cost : (lvl < 3 ? p.upgradeCosts[lvl] : 0);
        const cost = s.admin ? 0 : rawCost;
        const canAfford = lvl < 3 && (s.admin || s.money >= cost);
        const lvlPills = [1, 2, 3].map((n) => (
          `<span class="level-pill ${n <= lvl ? 'on' : ''}">Lv.${n}</span>`
        )).join('');

        let actLabel = 'Tối đa Lv.3';
        if (lvl === 0) actLabel = `Mua (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;
        else if (lvl < 3) actLabel = `Nâng Lv.${lvl + 1} (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;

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
                <span class="chip blue">${lvl === 0 ? `Thu +${moneyFmt(nextInc)}/ngày` : (lvl < 3 ? `Lv.${lvl + 1}: +${moneyFmt(nextInc)}/ngày` : 'Hiệu suất tối đa')}</span>
              </div>
              <div class="item-meta" style="margin-bottom:8px">
                <span class="chip good">${esc(p.buffText)}</span>
              </div>
              <div class="prop-actions">
                <button type="button" class="btn-secondary" data-focus-prop="${id}">Xem 3D</button>
                <button type="button" class="btn-primary" data-buy-prop="${id}" ${lvl >= 3 || !canAfford ? 'disabled' : ''}>${actLabel}</button>
              </div>
            </div>
          </div>`;
      }).join('');

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Đế chế TP. Vũng Tàu (${m.ownedProperties}/${CITY_PROPERTY_ORDER.length} cơ sở · +${moneyFmt(m.propertyIncome)}/ngày)</h3>
            <p>Nâng tầng Trụ sở chính và mua lại 7 công trình biểu tượng quanh phố biển để tăng dòng tiền &amp; buff toàn công ty.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body">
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
                ${hqNext ? `<span class="chip warn">Nâng tầng thưởng +${hqNext.rep} Uy tín</span>` : '<span class="chip good">Cao ốc biểu tượng 3 tầng</span>'}
              </div>
            </div>
            <div class="hq-hero-actions">
              ${hqNext
                ? `<button type="button" class="btn-primary" data-upgrade-hq="1" ${canUpHq ? '' : 'disabled'}>Xây Tầng ${m.hqLevel + 1} (${s.admin ? 'Miễn phí' : moneyFmt(hqNext.cost)})</button>`
                : '<span class="chip good" style="text-align:center;padding:7px 10px">Trụ sở đã đạt 3 tầng tối đa</span>'}
              <div class="hq-hero-subbtns">
                <button type="button" class="btn-secondary" data-open-city-view="1">Toàn cảnh 3D</button>
                <button type="button" class="btn-secondary" data-enter-hq="1">Vào nội thất</button>
              </div>
            </div>
          </div>
          <div class="card-grid">${cards}</div>
        </div>`;
      return;
    }

    if (this.activeDrawer === 'staff') {
      const teamActive = this.staffTab === 'team' ? 'active' : '';
      const hireActive = this.staffTab === 'hire' ? 'active' : '';

      let bodyHtml = '';
      if (this.staffTab === 'hire') {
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
          const trainCost = 450 * st.level;
          const deskNote = st.deskId ? '' : ' · <span style="color:#dc2626;font-weight:700">Thiếu bàn làm việc</span>';
          return `
            <div class="staff-row">
              <div class="staff-info">
                <div class="staff-title">
                  <span class="role-dot" style="background:${r.color}"></span>
                  <span>${esc(st.name)}</span>
                  <span class="chip">${esc(r.short)} · Lv.${st.level}</span>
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
                <button type="button" class="btn-danger" data-fire-id="${st.id}">Cho nghỉ</button>
              </div>
            </div>`;
        }).join('') : '<p class="item-desc">Chưa có nhân viên nào. Hãy chuyển sang mục Tuyển dụng để chiêu mộ đội ngũ đầu tiên.</p>';
      }

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Quản lý Nhân sự (${s.staff.length} người · ${m.workstations} bàn làm việc)</h3>
            <p>Tổng lương: ${moneyFmt(m.dailySalaries)}/ngày · Tinh thần trung bình: ${m.morale}%</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-tabs">
          <button type="button" class="tab-btn ${teamActive}" data-stab="team">Đội ngũ hiện tại (${s.staff.length})</button>
          <button type="button" class="tab-btn ${hireActive}" data-stab="hire">Tuyển dụng mới</button>
        </div>
        <div class="drawer-body">${bodyHtml}</div>`;
      return;
    }

    if (this.activeDrawer === 'contracts') {
      const activeHtml = s.activeProjects.length ? `
        <h4 style="margin:0 0 8px;font-size:13px;color:#475569">Đang triển khai (${s.activeProjects.length}/${m.tier.maxProjects} slot)</h4>
        ${s.activeProjects.map((p) => {
          const pct = Math.round(((p.progress.code + p.progress.design + p.progress.marketing) / Math.max(1, p.need.code + p.need.design + p.need.marketing)) * 100);
          return `
            <div class="staff-row">
              <div class="staff-info">
                <div class="staff-title">${esc(p.name)} <span class="chip blue">${pct}%</span> <span class="chip warn">Còn ${p.daysLeft} ngày</span></div>
                <div class="staff-sub">Khách hàng: ${esc(p.client)} · Thưởng ${moneyFmt(p.reward)} (+${Math.round(m.contractBonus * 100)}% thưởng CEO/Lễ tân) · +$${p.mrr}/ngày MRR</div>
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

      this.$drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <h3>Hợp đồng &amp; Dự án (${s.stats.completedContracts} đã bàn giao)</h3>
            <p>Cấp ${esc(m.tier.name)} cho phép chạy tối đa ${m.tier.maxProjects} dự án song song. Nâng uy tín để mở khóa hợp đồng lớn.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body">${activeHtml}${offersHtml}</div>`;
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
            <h3>Báo cáo Tài chính &amp; Hiệu suất</h3>
            <p>Thu nhập thụ động (MRR) từ sản phẩm đã bàn giao + tủ Server + đội Kinh doanh giúp công ty tăng trưởng bền vững.</p>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <div class="drawer-body">
          <div class="fin-grid">
            <div class="fin-box"><small>MRR Studio &amp; Server / ngày</small><b style="color:#15803d">+${moneyFmt(m.studioMrr)}</b></div>
            <div class="fin-box"><small>Thu BĐS Vũng Tàu / ngày</small><b style="color:#0284c7">+${moneyFmt(m.propertyIncome)}</b></div>
            <div class="fin-box"><small>Lương nhân sự / ngày</small><b style="color:#dc2626">-${moneyFmt(m.dailySalaries)}</b></div>
            <div class="fin-box"><small>Bảo trì &amp; điện / ngày</small><b style="color:#b45309">-${moneyFmt(m.totalDailyExpenses - m.dailySalaries)}</b></div>
            <div class="fin-box"><small>Lợi nhuận ròng / ngày</small><b style="color:${m.netDaily >= 0 ? '#15803d' : '#dc2626'}">${m.netDaily >= 0 ? '+' : ''}${moneyFmt(m.netDaily)}</b></div>
            <div class="fin-box"><small>Trụ sở · BĐS Vũng Tàu</small><b>Tầng ${m.hqLevel}/3 · ${m.ownedProperties}/${CITY_PROPERTY_ORDER.length}</b></div>
            <div class="fin-box"><small>Tiện nghi · Uy tín nội thất</small><b>${m.comfort} · ${m.prestige}</b></div>
            <div class="fin-box"><small>Buff tiến độ · Hợp đồng</small><b>+${Math.round((m.serverBonus + m.ceoBonus + m.empireWorkBonus) * 100)}% · +${Math.round(m.contractBonus * 100)}%</b></div>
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
      const ikey = `s:${st.id}:${st.level}:${st.state}:${Math.round(st.energy)}:${Math.round(st.morale)}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;
      const r = ROLES[st.role];
      const trainCost = 450 * st.level;
      this.$inspector.hidden = false;
      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${esc(st.name)}</h4>
            <div class="insp-sub"><span class="role-dot" style="display:inline-block;background:${r.color};margin-right:5px"></span>${esc(r.name)} · Lv.${st.level} · $${st.salary}/ngày</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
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
          <button type="button" class="btn-danger" data-fire-id="${st.id}">Nghỉ việc</button>
        </div>`;
      return;
    }

    if (this.inspected.kind === 'furniture') {
      const f = s.furniture.find((x) => x.id === this.inspected.id);
      if (!f) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const ikey = `f:${f.id}:${f.x}:${f.z}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;
      const def = FURNITURE[f.type];
      const rm = getRoomAt(s, f.x, f.z);
      const rmName = rm && ROOMS[rm] ? ROOMS[rm].name : 'Không rõ';
      const refund = Math.round(def.cost * GRID.REFUND_RATE);
      this.$inspector.hidden = false;
      this.$inspector.innerHTML = `
        <div class="insp-head">
          <div>
            <h4>${esc(def.name)}</h4>
            <div class="insp-sub">Vị trí: ${esc(rmName)} · Bảo trì $${def.upkeep}/ngày</div>
          </div>
          <button type="button" class="drawer-close" aria-label="Đóng">${CLOSE_SVG}</button>
        </div>
        <p class="item-desc">${esc(def.desc)}</p>
        <div class="item-meta" style="margin-top:8px">
          ${def.prestige ? `<span class="chip good">+${def.prestige} Uy tín</span>` : ''}
          ${def.comfort > 0 ? `<span class="chip good">+${def.comfort} Tiện nghi</span>` : ''}
          ${def.serverPower ? '<span class="chip blue">+15% Code · +$45/ngày</span>' : ''}
        </div>
        <div class="insp-actions">
          <button type="button" class="btn-danger" data-del-furn="${f.id}">Dỡ bỏ (hoàn ${moneyFmt(refund)})</button>
        </div>`;
      return;
    }

    if (this.inspected.kind === 'property') {
      const p = CITY_PROPERTIES[this.inspected.id];
      if (!p) { this.$inspector.hidden = true; this._inspKey = null; return; }
      const lvl = (s.properties || {})[p.id] || 0;
      const curInc = lvl > 0 ? getPropertyIncome(s, p.id, lvl) : 0;
      const nextInc = lvl < 3 ? getPropertyIncome(s, p.id, lvl + 1) : curInc;
      const rawCost = lvl === 0 ? p.cost : (lvl < 3 ? p.upgradeCosts[lvl] : 0);
      const cost = s.admin ? 0 : rawCost;
      const canAfford = lvl < 3 && (s.admin || s.money >= cost);
      const ikey = `p:${p.id}:${lvl}:${curInc}:${nextInc}:${canAfford ? 1 : 0}:${s.admin ? 1 : 0}`;
      if (ikey === this._inspKey) return;
      this._inspKey = ikey;

      const lvlPills = [1, 2, 3].map((n) => (
        `<span class="level-pill ${n <= lvl ? 'on' : ''}">Lv.${n}</span>`
      )).join('');
      let actLabel = 'Đã đạt cấp tối đa Lv.3';
      if (lvl === 0) actLabel = `Mua cơ sở (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;
      else if (lvl < 3) actLabel = `Nâng lên Lv.${lvl + 1} (${s.admin ? 'Miễn phí' : moneyFmt(rawCost)})`;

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
            <small>${lvl < 3 ? `Sau khi nâng Lv.${lvl + 1}` : 'Hiệu suất tối đa'}</small>
            <b style="color:#0284c7">+${moneyFmt(nextInc)}/ngày</b>
          </div>
        </div>
        <div class="item-meta">
          <span class="chip good">${esc(p.buffText)}</span>
          <span class="chip warn">+${lvl === 0 ? p.repOnBuy : Math.round(p.repOnBuy * 0.65)} Uy tín khi ${lvl === 0 ? 'mua' : 'nâng'}</span>
        </div>
        <div class="insp-actions" style="flex-direction:column;align-items:stretch">
          <button type="button" class="btn-primary" data-buy-prop="${p.id}" ${lvl >= 3 || !canAfford ? 'disabled' : ''}>${actLabel}</button>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-secondary" style="flex:1" data-open-city-drawer="1">Danh sách Phố</button>
            <button type="button" class="btn-secondary" style="flex:1" data-enter-hq="1">Về Trụ sở HQ</button>
          </div>
        </div>`;
    }
  }
}

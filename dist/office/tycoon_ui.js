// Third's Office — Cross-Genre Tycoon UI Renderers & Interactive Minigame Overlays
// (Stock Exchange, AI Rival Warfare, 12-Node R&D Tech Tree, Game Dev 3-Slider Studio,
//  4-Critic Review Ceremony, DDoS Firewall Minigame, VIP Push-Your-Luck Deal & CEO Roam HUD).

import {
  STOCK_TICKERS, STOCK_ORDER, AI_RIVALS, RIVAL_ORDER,
  TECH_TREE, TECH_BRANCHES, TECH_ORDER,
  PRODUCT_PROFILES, MARKET_TRENDS, SSR_CANDIDATES, STAFF_TRAITS,
  ensureTycoonState, getPlayerMarketShare,
} from './tycoon_systems.js';
import { OWN_PRODUCTS, ROLES } from './data.js';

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

function buildSparklineSvg(history, color) {
  const pts = history && history.length >= 2 ? history : [10, 10];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(0.5, max - min);
  const w = 148;
  const h = 38;
  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * (w - 6) + 3;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const up = pts[pts.length - 1] >= pts[0];
  const stroke = up ? '#16a34a' : '#dc2626';
  return `<svg class="stock-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <polyline fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/>
  </svg>`;
}

export function renderMarketDrawerHtml(s, m, activeTab, closeSvg) {
  const ty = ensureTycoonState(s);
  const tab = activeTab || 'stocks';
  const trend = MARKET_TRENDS[ty.marketTrendIdx % MARKET_TRENDS.length];
  let bodyHtml = '';

  if (tab === 'stocks') {
    const canIpo = !ty.ipoDone && (s.admin || s.reputation >= 350);
    const ipoHtml = ty.ipoDone
      ? `<span class="chip good">🔔 Đã niêm yết [THIRD] · Định giá ${moneyFmt(ty.ipoValuation)}</span>`
      : `<button type="button" class="btn-primary" data-launch-ipo="1" ${canIpo ? '' : 'disabled'} title="Cần 350 Uy tín để lên sàn gọi vốn lớn">🔔 Lên Sàn IPO [THIRD]${s.reputation < 350 && !s.admin ? ` (${Math.round(s.reputation)}/350 Uy tín)` : ''}</button>`;

    const visibleStocks = STOCK_ORDER.filter((sym) => !STOCK_TICKERS[sym].isPlayerStock || ty.ipoDone);
    const stockCards = visibleStocks.map((sym) => {
      const def = STOCK_TICKERS[sym];
      const st = ty.stocks[sym];
      const delta = st.price - (st.prevPrice || st.price);
      const deltaPct = st.prevPrice ? ((delta / st.prevPrice) * 100) : 0;
      const up = delta >= 0;
      const pnl = st.owned > 0 ? Math.round((st.price - st.avgCost) * st.owned) : 0;
      const rival = def.rivalId ? AI_RIVALS[def.rivalId] : null;
      const rivalSt = def.rivalId ? ty.rivals[def.rivalId] : null;
      const ownPct = rival ? Math.min(100, Math.round((st.owned / rival.totalShares) * 100)) : 0;
      const minHold = (rival && rivalSt?.annexed) ? Math.ceil(rival.totalShares * 0.51) : 0;
      const sellable = Math.max(0, st.owned - minHold);

      return `
        <div class="stock-card ${rivalSt?.annexed || def.isPlayerStock ? 'annexed' : ''}">
          <span class="prop-accent" style="background:${def.color}"></span>
          <div class="stock-top">
            <div>
              <div class="stock-sym">${sym} <span class="stock-sector">${esc(def.sector)}</span></div>
              <div class="stock-name">${esc(def.name)}</div>
            </div>
            <div style="text-align:right">
              <div class="stock-price">$${st.price.toFixed(1)}</div>
              <span class="chip ${up ? 'good' : 'warn'}" style="font-size:10px">${up ? '▲' : '▼'} ${Math.abs(deltaPct).toFixed(1)}%</span>
            </div>
          </div>
          <div class="stock-chart-row">
            ${buildSparklineSvg(st.history, def.color)}
            <div class="stock-pos">
              <div>Đang giữ: <b>${st.owned.toLocaleString('en-US')} CP</b></div>
              ${st.owned > 0 ? `<div style="color:${pnl >= 0 ? '#15803d' : '#dc2626'};font-weight:700">${pnl >= 0 ? '+' : ''}${moneyFmt(pnl)}</div>` : '<div style="color:#64748b">Chưa đầu tư</div>'}
              ${rival ? `<div class="chip ${rivalSt?.annexed ? 'good' : 'blue'}" style="margin-top:3px;font-size:10px">${rivalSt?.annexed ? '🏆 Khóa 510 CP (Cty con)' : `Nắm ${ownPct}% / 51%`}</div>` : ''}
            </div>
          </div>
          <p class="item-desc" style="font-size:11px">${esc(def.desc)}</p>
          <div class="stock-actions">
            <button type="button" class="btn-primary" data-buy-stock="${sym}|10" ${!s.admin && s.money < st.price * 10 ? 'disabled' : ''}>Mua 10</button>
            <button type="button" class="btn-primary" data-buy-stock="${sym}|50" ${!s.admin && s.money < st.price * 50 ? 'disabled' : ''}>Mua 50</button>
            <button type="button" class="btn-secondary" data-sell-stock="${sym}|10" ${sellable < 10 ? 'disabled' : ''}>Bán 10</button>
            <button type="button" class="btn-danger" data-sell-stock="${sym}|${sellable}" ${sellable <= 0 ? 'disabled' : ''} title="${minHold > 0 ? 'Chỉ bán được phần CP dư trên mức kiểm soát 510 CP (51%)' : 'Bán toàn bộ cổ phiếu đang giữ'}">${minHold > 0 ? 'Bán dư' : 'Bán hết'}</button>
          </div>
        </div>`;
    }).join('');

    const showTrendInline = ty.marketNews !== trend.label;
    bodyHtml = `
      <div class="market-banner">
        <div class="market-news">📰 <b>Tin Sàn:</b> ${esc(ty.marketNews)}${showTrendInline ? ` · <span>${esc(trend.label)}</span>` : ''}</div>
        <div class="market-banner-right">
          <span class="chip blue">Danh mục: ${moneyFmt(m.portfolioValue)}</span>
          <span class="chip good">Cổ tức: +${moneyFmt(m.stockDividends)}/ngày</span>
          ${ipoHtml}
        </div>
      </div>
      <div class="card-grid">${stockCards}</div>`;
  } else if (tab === 'rivals') {
    const pShare = getPlayerMarketShare(s);
    const barSegs = [
      `<div class="share-seg" style="width:${pShare}%;background:#16a34a" title="Third's Studio: ${pShare}%">Bạn ${pShare}%</div>`,
      ...RIVAL_ORDER.map((rid) => {
        const r = ty.rivals[rid];
        const def = AI_RIVALS[rid];
        if (!r || r.annexed || r.share <= 0) return '';
        return `<div class="share-seg" style="width:${r.share}%;background:${def.color}" title="${def.name}: ${r.share}%">${def.ticker} ${r.share}%</div>`;
      }),
    ].join('');

    const rivalCards = RIVAL_ORDER.map((rid) => {
      const def = AI_RIVALS[rid];
      const r = ty.rivals[rid];
      const st = ty.stocks[def.ticker];
      const ownPct = Math.min(100, Math.round(((st?.owned || 0) / def.totalShares) * 100));
      const subDaily = Math.round(def.subsidiaryDaily * (m.techBonuses?.subsidiaryMult || 1));

      return `
        <div class="rival-card ${r.annexed ? 'annexed' : ''}">
          <span class="prop-accent" style="background:${def.color}"></span>
          <div>
            <div class="item-top">
              <span class="item-name">${esc(def.name)}</span>
              <span class="chip ${r.annexed ? 'good' : 'warn'}">${r.annexed ? '🏆 CÔNG TY CON' : `Thị phần ${r.share}%`}</span>
            </div>
            <div class="prop-addr">CEO: ${esc(def.ceo)} · ${esc(def.specialty)} · Mã [${def.ticker}] $${st?.price.toFixed(1)}</div>
            <p class="item-desc">${esc(def.desc)}</p>
          </div>
          <div class="item-meta">
            <span class="chip blue">Sở hữu CP: ${ownPct}% / 51%</span>
            <span class="chip good">Thâu tóm: +${moneyFmt(subDaily)}/ngày</span>
          </div>
          <div class="item-meta" style="margin-top:4px"><span class="chip warn">${esc(def.buffText)}</span></div>
          ${r.annexed
            ? `<div class="chip good" style="text-align:center;padding:8px;margin-top:6px">✅ Đã sáp nhập vào Tập đoàn Third’s Holdings!</div>`
            : `<div class="prop-actions" style="margin-top:8px;flex-wrap:wrap">
                <button type="button" class="btn-secondary" data-attack-rival="${rid}|pr_war" ${r.cooldown > 0 || (!s.admin && s.money < 14000) ? 'disabled' : ''}>📢 Đánh PR ($14K)</button>
                <button type="button" class="btn-danger" data-attack-rival="${rid}|price_war" ${r.cooldown > 0 || (!s.admin && s.money < 22000) ? 'disabled' : ''}>💥 Phá Giá ($22K)</button>
                <button type="button" class="btn-primary" data-buy-stock="${def.ticker}|100" ${!s.admin && s.money < (st?.price || 100) * 100 ? 'disabled' : ''}>📈 Gom 100 CP</button>
              </div>
              ${r.cooldown > 0 ? `<div style="font-size:10.5px;color:#b45309;margin-top:4px">⏳ Hồi chiêu tác chiến: còn ${r.cooldown} ngày</div>` : ''}`
          }
        </div>`;
    }).join('');

    bodyHtml = `
      <div class="share-box">
        <div class="share-head">
          <strong>⚔️ Bản Đồ Thị Phần Toàn TP. Vũng Tàu</strong>
          <span class="chip good">Thị phần của bạn: ${pShare}% · Công ty con: ${m.annexedCount}/3 (+${moneyFmt(m.subsidiaryIncome)}/ngày)</span>
        </div>
        <div class="share-bar">${barSegs}</div>
        <p class="item-desc" style="margin-top:5px">Mẹo: Dùng <b>Đánh PR / Phá Giá</b> làm sập giá cổ phiếu đối thủ, rồi gom đủ <b>51% cổ phiếu</b> để Thâu Tóm làm công ty con vĩnh viễn!</p>
      </div>
      <div class="card-grid">${rivalCards}</div>`;
  } else {
    // 12-Node R&D Tech Tree
    const cols = TECH_BRANCHES.map((br) => {
      const nodes = TECH_ORDER.filter((id) => TECH_TREE[id].branch === br.id).map((id) => {
        const n = TECH_TREE[id];
        const owned = !!ty.unlockedTech[id];
        const reqOk = !n.req || !!ty.unlockedTech[n.req];
        const canBuy = !owned && reqOk && (s.admin || (ty.rp >= n.rpCost && s.money >= n.moneyCost));
        return `
          <div class="tech-node ${owned ? 'owned' : reqOk ? 'avail' : 'locked'}">
            <div class="item-top">
              <strong style="font-size:12.5px">${owned ? '✅ ' : reqOk ? '🧬 ' : '🔒 '}${esc(n.name)}</strong>
            </div>
            <p class="item-desc" style="font-size:11px;margin:4px 0 6px">${esc(n.desc)}</p>
            ${owned
              ? '<span class="chip good">Đã nghiên cứu</span>'
              : `<button type="button" class="btn-primary" style="width:100%" data-unlock-tech="${id}" ${canBuy ? '' : 'disabled'}>${reqOk ? `Nghiên cứu (${s.admin ? 'Free' : `${n.rpCost} RP · ${moneyFmt(n.moneyCost)}`})` : `Cần: ${esc(TECH_TREE[n.req]?.name)}`}</button>`}
          </div>`;
      }).join('');
      return `<div class="tech-col"><h4 style="color:${br.color}">${esc(br.name)}</h4>${nodes}</div>`;
    }).join('');

    bodyHtml = `
      <div class="market-banner">
        <div>🧬 <b>Điểm Nghiên Cứu (RP):</b> <b style="color:#2563eb;font-size:15px">${m.rp} RP</b> <span class="chip blue">+${m.dailyRp} RP/ngày</span></div>
        <span style="font-size:11.5px;color:#475569">Dev, Tủ Server, Buồng VR, Tech Lab & nhặt Ổ cứng AI trong chế độ Nhập vai CEO đều tăng RP!</span>
      </div>
      <div class="tech-grid">${cols}</div>`;
  }

  return `
    <div class="drawer-head">
      <div>
        <h3>Sàn Chứng Khoán, Đối Thủ AI &amp; Công Nghệ R&amp;D</h3>
        <p>Lướt sóng cổ phiếu, tung đòn đánh sập 3 tập đoàn đối thủ để thâu tóm làm công ty con, và mở khóa 12 công nghệ tối thượng!</p>
      </div>
      <button type="button" class="drawer-close" aria-label="Đóng">${closeSvg}</button>
    </div>
    <div class="drawer-tabs">
      <button type="button" class="tab-btn ${tab === 'stocks' ? 'active' : ''}" data-mtab="stocks">📈 Sàn Cổ Phiếu (${ty.ipoDone ? 7 : 6} mã)</button>
      <button type="button" class="tab-btn ${tab === 'rivals' ? 'active' : ''}" data-mtab="rivals">⚔️ 3 Đối Thủ AI (${m.annexedCount}/3)</button>
      <button type="button" class="tab-btn ${tab === 'tech' ? 'active' : ''}" data-mtab="tech">🧬 Cây Công Nghệ (${m.rp} RP)</button>
    </div>
    <div class="drawer-body">${bodyHtml}</div>`;
}

export function renderSsrHeadhunterHtml(s, m) {
  const disc = m.techBonuses?.ssrDiscount || 0;
  return `<div class="card-grid">${SSR_CANDIDATES.map((c) => {
    const hired = s.staff.some((st) => st.ssrId === c.id);
    const r = ROLES[c.role];
    const tr = STAFF_TRAITS[c.trait];
    const rawCost = Math.round(c.cost * (1 - disc));
    const estSalary = Math.round(r.salary * (1 + (c.level - 1) * 0.25));
    const canBuy = !hired && (s.admin || s.money >= rawCost);
    return `
      <div class="item-card ssr-card ${hired ? 'owned' : ''}">
        <span class="prop-accent" style="background:linear-gradient(90deg,#f59e0b,#ec4899)"></span>
        <div>
          <div class="item-top">
            <span class="item-name">🌟 ${esc(c.name)}</span>
            <span class="price-tag">${hired ? 'Đã gia nhập' : (s.admin ? 'Miễn phí' : moneyFmt(rawCost))}</span>
          </div>
          <div class="prop-addr">${esc(c.title)}</div>
          <p class="item-desc">${tr ? esc(tr.desc) : ''}</p>
        </div>
        <div class="item-meta">
          <span class="chip blue">${esc(r.name)} · Lv.${c.level}</span>
          <span class="chip">Lương $${estSalary}/ngày</span>
          ${tr ? `<span class="chip warn">${esc(tr.badge)}</span>` : ''}
        </div>
        <button type="button" class="btn-primary" data-hire-ssr="${c.id}" ${canBuy ? '' : 'disabled'}>${hired ? '✓ Đang làm tại Studio' : 'Chiêu mộ Huyền thoại SSR'}</button>
      </div>`;
  }).join('')}</div>`;
}

export class TycoonOverlayUI {
  constructor(handlers) {
    this.h = handlers;
    this.$crisisBar = document.getElementById('crisis-bar');
    this.$modal = document.getElementById('tycoon-modal');
    this.$ceoBar = document.getElementById('ceo-bar');

    this.activeModal = null; // null | 'ddos' | 'vip_deal' | 'slider_studio' | 'review'
    this.sliderProdId = null;
    this.sliders = { tech: 40, ux: 35, viral: 25 };
    this.ddosHits = 0;
    this.ddosTimer = 0;
    this.ddosInterval = null;
    this._crisisId = null;
    this._reviewKey = null;
    this._pausedModal = false;

    this.bindEvents();
  }

  _setPaused(on) {
    if (this._pausedModal === !!on) return;
    this._pausedModal = !!on;
    if (this.h.onModalPause) this.h.onModalPause(this._pausedModal);
  }

  bindEvents() {
    this.$crisisBar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-crisis]');
      if (!btn || !this.state) return;
      const cr = this.state.tycoon?.activeCrisis;
      if (!cr) return;
      if (cr.type === 'server_fire') {
        this.h.onResolveCrisis('win');
      } else if (cr.type === 'ddos') {
        this.openDdosMinigame();
      } else if (cr.type === 'vip_deal') {
        this.openVipNegotiation();
      }
    });

    this.$ceoBar?.addEventListener('click', (e) => {
      const vBtn = e.target.closest('[data-ceo-veh]');
      if (vBtn) { this.h.onSetCeoVehicle(vBtn.dataset.ceoVeh); return; }
      if (e.target.closest('[data-ceo-exit]')) { this.h.onToggleCeoMode(false); }
    });

    this.$modal?.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-tycoon-modal]')) {
        this.closeModal();
        return;
      }
      if (e.target.closest('[data-dismiss-review]')) {
        this.h.onDismissReview();
        this.closeModal();
        return;
      }
      const vipAct = e.target.closest('[data-vip-act]');
      if (vipAct) {
        this.h.onNegotiateVip(vipAct.dataset.vipAct);
        if (!this.state?.tycoon?.activeCrisis) this.closeModal();
        else this.renderVipModal();
        return;
      }
      const pkt = e.target.closest('[data-ddos-pkt]');
      if (pkt) {
        pkt.remove();
        this.ddosHits++;
        const counter = this.$modal.querySelector('#ddos-count');
        if (counter) counter.textContent = `${this.ddosHits}/5`;
        if (this.ddosHits >= 5) {
          this.stopDdosLoop();
          this.closeModal();
          this.h.onResolveCrisis('win');
        }
        return;
      }
      if (e.target.closest('[data-confirm-sliders]')) {
        const pid = this.sliderProdId;
        const sl = { ...this.sliders };
        this.closeModal();
        this.h.onConfirmProductSliders(pid, sl);
      }
    });

    this.$modal?.addEventListener('input', (e) => {
      const sl = e.target.closest('[data-prod-slider]');
      if (!sl) return;
      const key = sl.dataset.prodSlider;
      // Strict 100% invariant balancer: each slider in [10..80], tech + ux + viral === 100 ALWAYS!
      const val = Math.max(10, Math.min(80, Math.round(Number(sl.value))));
      const others = ['tech', 'ux', 'viral'].filter((k) => k !== key);
      const rem = 100 - val;
      const sumOther = Math.max(1, this.sliders[others[0]] + this.sliders[others[1]]);
      const minV0 = Math.max(10, rem - 80);
      const maxV0 = Math.min(80, rem - 10);
      const rawV0 = Math.round((this.sliders[others[0]] / sumOther) * rem);
      const v0 = Math.max(minV0, Math.min(maxV0, rawV0));
      const v1 = rem - v0;
      this.sliders[key] = val;
      this.sliders[others[0]] = v0;
      this.sliders[others[1]] = v1;
      this.syncSliderReadouts();
    });
  }

  openProductStudio(state, productId) {
    this.state = state;
    this.sliderProdId = productId;
    this.sliders = { tech: 40, ux: 35, viral: 25 };
    this.activeModal = 'slider_studio';
    this._setPaused(true);
    const pdef = OWN_PRODUCTS[productId];
    const cur = (state.products || {})[productId] || { version: 0 };
    const nextVer = (cur.version || 0) + 1;
    const rawCost = Math.round(pdef.devCost * (1 + (cur.version || 0) * 0.65));
    const prof = PRODUCT_PROFILES[productId] || { trendTag: '', hint: '' };
    const ty = ensureTycoonState(state);
    const activeTrend = MARKET_TRENDS[ty.marketTrendIdx % MARKET_TRENDS.length];
    const isHot = activeTrend?.id === prof.trendTag;

    this.$modal.hidden = false;
    this.$modal.innerHTML = `
      <div class="dilemma-card" role="dialog" aria-modal="true">
        <div class="dilemma-top">
          <span class="dilemma-badge">🎮 XƯỞNG PHÁT TRIỂN SẢN PHẨM</span>
          <span class="chip ${isHot ? 'good' : 'blue'}">${isHot ? '🔥 ĐÚNG HOT TREND (+35%)' : `Trend: ${esc(activeTrend?.id)}`}</span>
        </div>
        <h3>${esc(pdef.name)} · Phiên bản v${nextVer}.0</h3>
        <p>${esc(prof.hint)} Phân bổ 100% nguồn lực hợp lý để đạt <b>Review 9.0–10/10 Siêu Phẩm</b> (nhân 2.15× doanh thu!)</p>
        <div class="slider-studio">
          <label class="sl-row">
            <span>⚙️ Công nghệ lõi (Tech)</span>
            <input type="range" min="10" max="80" value="${this.sliders.tech}" data-prod-slider="tech">
            <b id="sl-val-tech">${this.sliders.tech}%</b>
          </label>
          <label class="sl-row">
            <span>🎨 Trải nghiệm UI / UX</span>
            <input type="range" min="10" max="80" value="${this.sliders.ux}" data-prod-slider="ux">
            <b id="sl-val-ux">${this.sliders.ux}%</b>
          </label>
          <label class="sl-row">
            <span>📣 Marketing &amp; Viral</span>
            <input type="range" min="10" max="80" value="${this.sliders.viral}" data-prod-slider="viral">
            <b id="sl-val-viral">${this.sliders.viral}%</b>
          </label>
        </div>
        <div class="prop-actions" style="margin-top:8px">
          <button type="button" class="btn-secondary" data-close-tycoon-modal="1">Để sau</button>
          <button type="button" class="btn-primary" style="flex:1" data-confirm-sliders="1">🚀 Bắt đầu làm v${nextVer}.0 (${state.admin ? 'Miễn phí' : moneyFmt(rawCost)})</button>
        </div>
      </div>`;
  }

  syncSliderReadouts() {
    for (const k of ['tech', 'ux', 'viral']) {
      const inp = this.$modal?.querySelector(`[data-prod-slider="${k}"]`);
      const out = this.$modal?.querySelector(`#sl-val-${k}`);
      if (inp) inp.value = String(this.sliders[k]);
      if (out) out.textContent = `${this.sliders[k]}%`;
    }
  }

  openDdosMinigame() {
    this.stopDdosLoop();
    this.activeModal = 'ddos';
    this._setPaused(true);
    this.ddosHits = 0;
    this.ddosTimer = 10;
    this.$modal.hidden = false;
    this.$modal.innerHTML = `
      <div class="dilemma-card" role="dialog" aria-modal="true">
        <div class="dilemma-top">
          <span class="dilemma-badge" style="background:#dc2626">🛡️ TƯỜNG LỬA PHÒNG THỦ DDOS</span>
          <span class="chip warn">Còn <b id="ddos-time">10</b>s · Đã chặn <b id="ddos-count">0/5</b></span>
        </div>
        <h3>Bấm tiêu diệt 5 gói tin Hacker màu đỏ ngay!</h3>
        <div id="ddos-arena" class="ddos-arena"></div>
      </div>`;

    const arena = this.$modal.querySelector('#ddos-arena');
    for (let i = 0; i < 5; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ddos-pkt';
      btn.dataset.ddosPkt = String(i);
      btn.textContent = '👾';
      btn.style.left = `${10 + Math.random() * 76}%`;
      btn.style.top = `${12 + Math.random() * 72}%`;
      arena.appendChild(btn);
    }

    this.ddosInterval = setInterval(() => {
      this.ddosTimer -= 1;
      const tEl = this.$modal?.querySelector('#ddos-time');
      if (tEl) tEl.textContent = String(Math.max(0, this.ddosTimer));
      // Jump remaining packets slightly for excitement
      this.$modal?.querySelectorAll('.ddos-pkt').forEach((p) => {
        p.style.left = `${8 + Math.random() * 78}%`;
        p.style.top = `${10 + Math.random() * 74}%`;
      });
      if (this.ddosTimer <= 0) {
        this.stopDdosLoop();
        this.closeModal();
        this.h.onResolveCrisis('fail');
      }
    }, 1000);
  }

  stopDdosLoop() {
    if (this.ddosInterval) {
      clearInterval(this.ddosInterval);
      this.ddosInterval = null;
    }
  }

  openVipNegotiation() {
    this.activeModal = 'vip_deal';
    this._setPaused(true);
    this.renderVipModal();
  }

  renderVipModal() {
    const cr = this.state?.tycoon?.activeCrisis;
    if (!cr || cr.type !== 'vip_deal' || !cr.deal) {
      this.closeModal();
      return;
    }
    const d = cr.deal;
    const risk = 100 - d.patience;
    this.$modal.hidden = false;
    this.$modal.innerHTML = `
      <div class="dilemma-card" role="dialog" aria-modal="true">
        <div class="dilemma-top">
          <span class="dilemma-badge">🤝 ĐÀM PHÁN THƯƠNG VỤ TỶ PHÚ</span>
          <span class="chip blue">Vòng ${d.round}/${d.maxRounds}</span>
        </div>
        <h3>Giá đề nghị hiện tại: <span style="color:#15803d">${moneyFmt(d.offer)}</span></h3>
        <p>Độ kiên nhẫn của đối tác: <b>${d.patience}%</b> (Rủi ro bỏ đi nếu ép giá: <b style="color:#dc2626">${risk}%</b>)</p>
        <div class="meter-bar" style="height:10px"><span style="width:${d.patience}%;background:${d.patience > 55 ? '#16a34a' : '#ef4444'}"></span></div>
        <div class="dilemma-choices" style="margin-top:8px">
          <button type="button" class="dilemma-btn" data-vip-act="accept">✅ Chốt Kèo Ngay — Nhận chắc ${moneyFmt(d.offer)} + 40 Uy tín!</button>
          <button type="button" class="dilemma-btn" data-vip-act="push">🔥 Ép Giá Thêm +38% (Lên ${moneyFmt(d.offer * 1.38)} · Rủi ro ${risk}%)</button>
        </div>
      </div>`;
  }

  renderReviewModal(rev) {
    this.activeModal = 'review';
    this._setPaused(true);
    const cards = (rev.scores || []).map((sc) => `
      <div class="review-box ${sc.score >= 9 ? 'goty' : ''}">
        <div class="review-score">${sc.score.toFixed(1)}<span>/10</span></div>
        <div>
          <strong>${esc(sc.critic)}</strong>
          <p>${esc(sc.quote)}</p>
        </div>
      </div>`).join('');

    this.$modal.hidden = false;
    this.$modal.innerHTML = `
      <div class="dilemma-card" role="dialog" aria-modal="true" style="width:min(560px,calc(100vw - 24px))">
        <div class="dilemma-top">
          <span class="dilemma-badge">${rev.goty ? '🏆 SIÊU PHẨM GOTY!' : '📰 HỘI ĐỒNG ĐÁNH GIÁ REVIEW'}</span>
          <span class="chip good">Trung bình: ${rev.avgScore}/10 (×${rev.mult} doanh thu)</span>
        </div>
        <h3>${esc(rev.productName)} v${rev.version}.0 chính thức ra mắt!</h3>
        <div class="review-grid">${cards}</div>
        <div class="item-meta" style="margin-top:4px">
          <span class="chip blue">${rev.users.toLocaleString('en-US')} người dùng mới</span>
          <span class="chip good">+${moneyFmt(rev.dailyEarn)}/ngày MRR</span>
          ${rev.trendHit ? '<span class="chip warn">🔥 Bắt trúng Hot Trend!</span>' : ''}
        </div>
        <button type="button" class="btn-primary" style="width:100%;margin-top:6px" data-dismiss-review="1">Tuyệt vời! Thu doanh thu ngay</button>
      </div>`;
  }

  closeModal() {
    this.stopDdosLoop();
    this.activeModal = null;
    this._setPaused(false);
    if (this.$modal) {
      this.$modal.hidden = true;
      this.$modal.innerHTML = '';
    }
  }

  update(state, ceoRoam) {
    this.state = state;
    const ty = ensureTycoonState(state);

    // 1. Pending Product Review Ceremony Modal
    if (ty.pendingReview && this.activeModal !== 'review') {
      const rKey = `${ty.pendingReview.productId}:${ty.pendingReview.version}`;
      if (rKey !== this._reviewKey) {
        this._reviewKey = rKey;
        this.renderReviewModal(ty.pendingReview);
      }
    } else if (!ty.pendingReview) {
      this._reviewKey = null;
    }

    // 2. Live Crisis Banner (zero DOM churn on 1s ticks — only updates countdown span so clicks never drop!)
    if (this.$crisisBar) {
      const cr = ty.activeCrisis;
      if (!cr) {
        if (this._crisisId !== null) {
          this._crisisId = null;
          this.$crisisBar.hidden = true;
          this.$crisisBar.innerHTML = '';
        }
      } else {
        const secs = Math.max(1, Math.ceil(cr.timer));
        if (cr.id !== this._crisisId) {
          this._crisisId = cr.id;
          this.$crisisBar.hidden = false;
          const btnTxt = cr.type === 'server_fire' ? '🔧 Sửa Server Ngay' : cr.type === 'ddos' ? '🛡️ Bật Tường Lửa' : '🤝 Đàm Phán Ngay';
          this.$crisisBar.innerHTML = `
            <span class="crisis-title">${esc(cr.title)} (<span id="crisis-sec">${secs}</span>s)</span>
            <button type="button" class="crisis-btn" data-open-crisis="1">${btnTxt}</button>`;
        } else {
          const secEl = this.$crisisBar.querySelector('#crisis-sec');
          if (secEl && secEl.textContent !== String(secs)) secEl.textContent = String(secs);
        }
      }
    }

    // 3. CEO Free-Roam Bottom Bar
    if (this.$ceoBar && ceoRoam) {
      const on = !!ceoRoam.active;
      const veh = ceoRoam.vehicle || 'walk';
      const ceoKey = `${on ? 1 : 0}:${veh}:${ty.ceoStats?.pickups || 0}`;
      if (ceoKey !== this._ceoKey) {
        this._ceoKey = ceoKey;
        this.$ceoBar.hidden = !on;
        if (on) {
          this.$ceoBar.innerHTML = `
            <span class="ceo-hint"><b>WASD</b> di chuyển · Chạy xuyên cột sáng vàng/xanh/hồng trên phố để thu hoạch!</span>
            <div class="ceo-btns">
              <button type="button" class="ceo-vbtn ${veh === 'walk' ? 'active' : ''}" data-ceo-veh="walk">🚶 Đi bộ</button>
              <button type="button" class="ceo-vbtn ${veh === 'car' ? 'active' : ''}" data-ceo-veh="car">🏎️ Siêu xe (F)</button>
              <button type="button" class="ceo-vbtn ${veh === 'heli' ? 'active' : ''}" data-ceo-veh="heli">🚁 Trực thăng (T)</button>
              <button type="button" class="ceo-exit" data-ceo-exit="1">Thoát (V)</button>
            </div>`;
        }
      }
    }
  }
}

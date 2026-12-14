// Third's Banana Studio — Real-Time Hot-Trend Image Style Engine, Blindbox/Editorial Composer,
// WebM Motion Exporter & Direct Google Nano Banana 3 (Gemini Image API) BYOK Integration.

const LS_KEY = 'thirds_banana_api_key';
const LS_MODEL = 'thirds_banana_model';
const VALID_API_MODELS = ['gemini-nano-banana-2.1', 'gemini-3-pro-image', 'gemini-3.1-flash-lite-image'];
const MODEL_LABELS = {
  'gemini-nano-banana-2.1': 'Nano Banana 2.1',
  'gemini-3-pro-image': 'Nano Banana Pro',
  'gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite',
};

const STYLES = [
  { id: 'original', name: 'Ảnh Gốc', swatch: 'linear-gradient(135deg,#94a3b8,#e2e8f0)' },
  { id: 'inversion', name: 'Inversion Grid 2×2', swatch: 'linear-gradient(135deg,#0f172a,#f8fafc)' },
  { id: 'cyberpunk', name: 'Cyberpunk Neon', swatch: 'linear-gradient(135deg,#06b6d4,#ec4899)' },
  { id: 'kodak', name: 'Film Kodak 400', swatch: 'linear-gradient(135deg,#f59e0b,#78350f)' },
  { id: 'halftone', name: 'Halftone Pop-Art', swatch: 'linear-gradient(135deg,#ef4444,#fde047)' },
  { id: 'riso', name: 'Riso Editorial', swatch: 'linear-gradient(135deg,#2563eb,#fb7185)' },
  { id: 'chrome', name: 'Chrome Prism', swatch: 'linear-gradient(135deg,#cbd5e1,#6366f1)' },
  { id: 'vhs', name: 'VHS Glitch 1998', swatch: 'linear-gradient(135deg,#22d3ee,#a855f7)' },
];

const FRAMES = [
  { id: 'none', name: 'Không khung' },
  { id: 'blindbox', name: 'Hộp Blindbox 3D' },
  { id: 'magazine', name: 'Bìa Tạp Chí' },
];

const MOTIONS = [
  { id: 'static', name: 'Ảnh tĩnh' },
  { id: 'kenburns', name: 'Ken Burns Zoom' },
  { id: 'parallax', name: '3D Parallax Nổi' },
  { id: 'hologram', name: 'Hologram Pulse' },
];

const SHOWCASE_ITEMS = [
  {
    id: 'sc_inversion',
    cat: ['featured', 'style', 'design'],
    title: 'Inversion Grid 2×2',
    sub: 'Lưới âm bản 4 khung phong cách bìa nhạc Editorial',
    badge: 'Hot Trend',
    img: './assets/chrome-editorial.jpg',
    cardClass: 'tall filter-invert',
    preset: { style: 'inversion', frame: 'none', motion: 'static', headline: 'NITROUS · 2026', subline: 'INVERSION GRID EDITION', intensity: 95, contrast: 118, bright: 100, grain: 28 },
  },
  {
    id: 'sc_blindbox',
    cat: ['featured', 'creator', 'design'],
    title: 'Blindbox CEO 3D',
    sub: 'Trend hộp mô hình đồ chơi sưu tầm Nano Banana 3',
    badge: 'Người sáng tạo',
    img: './assets/blindbox-ceo.jpg',
    cardClass: 'tall',
    preset: { style: 'original', frame: 'blindbox', motion: 'parallax', headline: 'FOUNDER PACK', subline: 'LIMITED SERIES 01 · VŨNG TÀU', intensity: 85, contrast: 106, bright: 102, grain: 8 },
  },
  {
    id: 'sc_vungtau',
    cat: ['featured', 'design', 'motion'],
    title: 'Vũng Tàu 2077 Motion',
    sub: 'Diorama phố biển tương lai + hiệu ứng Ken Burns',
    badge: 'Tạo ảnh động',
    img: './assets/vungtau-future.jpg',
    cardClass: 'filter-cyber',
    preset: { style: 'cyberpunk', frame: 'magazine', motion: 'kenburns', headline: 'VŨNG TÀU 2077', subline: 'FUTURE BAY · THIRD’S STUDIO', intensity: 72, contrast: 112, bright: 102, grain: 14 },
  },
  {
    id: 'sc_pagoda',
    cat: ['featured', 'illustration', 'motion'],
    title: 'Chùa Đêm Neon',
    sub: 'Minh họa Anime ánh sáng đèn lồng & Hologram',
    badge: 'Minh họa',
    img: './assets/pagoda-neon.jpg',
    cardClass: '',
    preset: { style: 'original', frame: 'none', motion: 'hologram', headline: 'NEON PAGODA', subline: 'COSMIC SANCTUARY · 2026', intensity: 85, contrast: 108, bright: 100, grain: 12 },
  },
  {
    id: 'sc_riso',
    cat: ['style', 'illustration', 'design'],
    title: 'Riso Print Tạp Chí',
    sub: 'Kỹ thuật in 2 màu Xanh Cobalt – San Hô độc bản',
    badge: 'Đổi phong cách',
    img: './assets/chrome-editorial.jpg',
    cardClass: '',
    preset: { style: 'riso', frame: 'magazine', motion: 'static', headline: 'THIRD EDITORIAL', subline: 'ISSUE 12 · RISOGRAPH STUDIO', intensity: 92, contrast: 114, bright: 102, grain: 24 },
  },
  {
    id: 'sc_halftone',
    cat: ['style', 'illustration', 'creator'],
    title: 'Halftone Comic Pop',
    sub: 'Chấm tram truyện tranh cổ điển sắc nét',
    badge: 'Minh họa',
    img: './assets/blindbox-ceo.jpg',
    cardClass: '',
    preset: { style: 'halftone', frame: 'none', motion: 'parallax', headline: 'POP COLLECTOR', subline: 'HALFTONE EDITION', intensity: 90, contrast: 115, bright: 104, grain: 10 },
  },
];

const QUICK_PROMPTS = [
  { label: 'Inversion Grid 2×2', text: 'Biến ảnh này thành Inversion Grid 2x2 âm bản nghệ thuật bìa album' },
  { label: 'Hộp Blindbox 3D', text: 'Đóng gói nhân vật thành hộp đồ chơi Blindbox 3D sưu tầm cực nét' },
  { label: 'Cyberpunk Vũng Tàu', text: 'Phong cách Cyberpunk Neon rực sáng phố biển Vũng Tàu 2077' },
  { label: 'Bìa Tạp Chí Riso', text: 'Thiết kế bìa tạp chí thời trang Riso Print xanh cam tối giản' },
  { label: 'Ảnh động Hologram', text: 'Tạo ảnh động 3D Hologram ánh kim tương lai để xuất video' },
];

// --- App State ---
const state = {
  view: 'explore', // 'explore' | 'editor'
  cat: 'featured',
  sourceImg: null,
  sourceUrl: null,
  style: 'inversion',
  frame: 'none',
  motion: 'static',
  intensity: 85,
  contrast: 108,
  bright: 100,
  grain: 18,
  headline: 'THIRD’S EDITION',
  subline: 'VŨNG TÀU · SERIES 2026',
  splitMode: false,
  splitRatio: 0.5,
  pointerX: 0,
  pointerY: 0,
  recording: false,
  history: [],
  activeHistIdx: -1,
  apiKey: '',
  apiModel: 'gemini-nano-banana-2.1',
};

try {
  state.apiKey = localStorage.getItem(LS_KEY) || '';
  const savedModel = localStorage.getItem(LS_MODEL) || '';
  state.apiModel = VALID_API_MODELS.includes(savedModel) ? savedModel : 'gemini-nano-banana-2.1';
} catch { /* ignore private storage */ }

// --- DOM Refs ---
const $explore = document.getElementById('explore-view');
const $editor = document.getElementById('editor-view');
const $showcaseStrip = document.getElementById('showcase-strip');
const $dropzone = document.getElementById('dropzone-card');
const $fileInput = document.getElementById('file-input');
const $canvasFrame = document.getElementById('canvas-frame');
const $canvas = document.getElementById('studio-canvas');
const ctx = $canvas.getContext('2d', { willReadFrequently: true });
const $splitDiv = document.getElementById('split-divider');
const $btnSplit = document.getElementById('btn-toggle-split');
const $aiLoading = document.getElementById('ai-loading');
const $aiTitle = document.getElementById('ai-loading-title');
const $aiSub = document.getElementById('ai-loading-sub');
const $historyStrip = document.getElementById('history-strip');
const $styleGrid = document.getElementById('style-grid');
const $frameGrid = document.getElementById('frame-grid');
const $motionGrid = document.getElementById('motion-grid');
const $inpHeadline = document.getElementById('inp-headline');
const $inpSubline = document.getElementById('inp-subline');
const $slIntensity = document.getElementById('sl-intensity');
const $slContrast = document.getElementById('sl-contrast');
const $slBright = document.getElementById('sl-bright');
const $slGrain = document.getElementById('sl-grain');
const $valIntensity = document.getElementById('val-intensity');
const $valContrast = document.getElementById('val-contrast');
const $valBright = document.getElementById('val-bright');
const $valGrain = document.getElementById('val-grain');
const $promptForm = document.getElementById('prompt-form');
const $promptInput = document.getElementById('prompt-input');
const $promptChips = document.getElementById('prompt-chips');
const $lblPromptGo = document.getElementById('lbl-prompt-go');
const $btnQuickExport = document.getElementById('btn-quick-export');
const $btnExportVideo = document.getElementById('btn-export-video');
const $lblExportVideo = document.getElementById('lbl-export-video');
const $apiModal = document.getElementById('api-modal');
const $inpApiKey = document.getElementById('inp-api-key');
const $selApiModel = document.getElementById('sel-api-model');
const $apiDot = document.getElementById('api-status-dot');
const $navModelChip = document.getElementById('nav-model-chip');
const $toasts = document.getElementById('toast-stack');

// Offscreen caches for silky 60fps rendering even during motion playback!
const baseOff = document.createElement('canvas');
baseOff.width = $canvas.width;
baseOff.height = $canvas.height;
const baseCtx = baseOff.getContext('2d', { willReadFrequently: true });

const styledOff = document.createElement('canvas');
styledOff.width = $canvas.width;
styledOff.height = $canvas.height;
const styledCtx = styledOff.getContext('2d', { willReadFrequently: true });

let cacheDirty = true;

function showToast(text, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  $toasts.appendChild(el);
  setTimeout(() => el.remove(), 3800);
  while ($toasts.children.length > 3) $toasts.firstChild.remove();
}

function syncApiStatusUI() {
  const hasKey = !!state.apiKey.trim();
  const label = MODEL_LABELS[state.apiModel] || 'Nano Banana 2.1';
  $apiDot.classList.toggle('on', hasKey);
  $navModelChip.textContent = hasKey ? `${label} Live` : 'Instant Engine';
  $navModelChip.classList.toggle('live', hasKey);
  $lblPromptGo.textContent = hasKey ? `Tạo bằng ${label}` : 'Biến hóa ngay';
}

function renderShowcase() {
  const items = SHOWCASE_ITEMS.filter((it) => state.cat === 'featured' || it.cat.includes(state.cat));
  $showcaseStrip.innerHTML = items.map((it) => `
    <button type="button" class="art-card ${it.cardClass}" data-showcase-id="${it.id}">
      <img src="${it.img}" alt="${it.title}" loading="lazy">
      <div class="art-card-overlay">
        <span class="art-badge">${it.badge}</span>
        <div class="art-meta">
          <strong>${it.title}</strong>
          <span>${it.sub}</span>
        </div>
      </div>
    </button>`).join('');
}

function renderControls() {
  $styleGrid.innerHTML = STYLES.map((st) => `
    <button type="button" class="preset-btn ${state.style === st.id ? 'active' : ''}" data-style="${st.id}">
      <span class="swatch" style="background:${st.swatch}"></span>
      <span>${st.name}</span>
    </button>`).join('');

  $frameGrid.innerHTML = FRAMES.map((fr) => `
    <button type="button" class="chip-btn ${state.frame === fr.id ? 'active' : ''}" data-frame="${fr.id}">${fr.name}</button>
  `).join('');

  $motionGrid.innerHTML = MOTIONS.map((mo) => `
    <button type="button" class="chip-btn ${state.motion === mo.id ? 'active' : ''}" data-motion="${mo.id}">${mo.name}</button>
  `).join('');

  $inpHeadline.value = state.headline;
  $inpSubline.value = state.subline;
  $slIntensity.value = String(state.intensity);
  $slContrast.value = String(state.contrast);
  $slBright.value = String(state.bright);
  $slGrain.value = String(state.grain);
  $valIntensity.textContent = `${state.intensity}%`;
  $valContrast.textContent = `${state.contrast}%`;
  $valBright.textContent = `${state.bright}%`;
  $valGrain.textContent = `${state.grain}%`;
}

function renderPromptChips() {
  $promptChips.innerHTML = QUICK_PROMPTS.map((q, i) => `
    <button type="button" class="p-chip" data-qprompt="${i}">${q.label}</button>
  `).join('');
}

function renderHistory() {
  if (!state.history.length) {
    $historyStrip.innerHTML = '';
    return;
  }
  $historyStrip.innerHTML = state.history.map((h, i) => `
    <button type="button" class="hist-thumb ${i === state.activeHistIdx ? 'active' : ''}" data-hist-idx="${i}" title="${h.label}">
      <img src="${h.url}" alt="${h.label}">
    </button>`).join('');
}

function switchView(view) {
  state.view = view;
  $explore.hidden = view !== 'explore';
  $editor.hidden = view !== 'editor';
  $btnQuickExport.hidden = view !== 'editor';
}

function loadImageUrl(url, label = 'Tác phẩm mới', pushToHistory = true) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      state.sourceImg = img;
      state.sourceUrl = url;
      if (pushToHistory) {
        const existingIdx = state.history.findIndex((h) => h.url === url);
        if (existingIdx >= 0) {
          state.activeHistIdx = existingIdx;
        } else {
          state.history.unshift({ url, label });
          if (state.history.length > 10) state.history.pop();
          state.activeHistIdx = 0;
        }
        renderHistory();
      }
      cacheDirty = true;
      switchView('editor');
      resolve(img);
    };
    img.onerror = () => reject(new Error('Không thể tải ảnh này'));
    img.src = url;
  });
}

function drawCover(targetCtx, img, w, h, zoom = 1, panX = 0, panY = 0) {
  const ir = img.width / Math.max(1, img.height);
  const cr = w / h;
  let dw = w * zoom;
  let dh = h * zoom;
  if (ir > cr) dw = dh * ir;
  else dh = dw / ir;
  const dx = (w - dw) / 2 + panX;
  const dy = (h - dh) / 2 + panY;
  targetCtx.drawImage(img, dx, dy, dw, dh);
}

// --- Core Pixel & Editorial Style Engine ---

function rebuildStyledCache() {
  if (!state.sourceImg) return;
  const W = $canvas.width;
  const H = $canvas.height;

  // 1. Render untouched source into baseOff
  baseCtx.clearRect(0, 0, W, H);
  baseCtx.fillStyle = '#070b16';
  baseCtx.fillRect(0, 0, W, H);
  drawCover(baseCtx, state.sourceImg, W, H, 1, 0, 0);

  // 2. Render style pass into styledOff
  styledCtx.clearRect(0, 0, W, H);
  styledCtx.fillStyle = '#070b16';
  styledCtx.fillRect(0, 0, W, H);

  const mix = state.intensity / 100;
  const cFactor = state.contrast / 100;
  const bFactor = state.bright / 100;

  if (state.style === 'inversion') {
    // Iconic 2x2 Photographic Inversion Grid (Don Toliver / Editorial Contact Sheet aesthetic!)
    const pad = 18;
    const cellW = (W - pad * 3) / 2;
    const cellH = (H - pad * 3) / 2;
    const crops = [
      { z: 1.08, px: -12, py: -14 },
      { z: 1.15, px: 16, py: -8 },
      { z: 1.12, px: -10, py: 16 },
      { z: 1.22, px: 12, py: 12 },
    ];
    styledCtx.fillStyle = '#090b10';
    styledCtx.fillRect(0, 0, W, H);

    crops.forEach((cr, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = pad + col * (cellW + pad);
      const y = pad + row * (cellH + pad);
      styledCtx.save();
      styledCtx.beginPath();
      styledCtx.rect(x, y, cellW, cellH);
      styledCtx.clip();
      styledCtx.translate(x, y);
      drawCover(styledCtx, state.sourceImg, cellW, cellH, cr.z, cr.px, cr.py);
      styledCtx.restore();
    });

    // Apply crisp monochrome solarized inversion on pixel buffer
    const imgData = styledCtx.getImageData(0, 0, W, H);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const inv = 255 - lum;
      let v = lum * (1 - mix) + inv * mix;
      v = ((v / 255 - 0.5) * cFactor * 1.25 + 0.5) * 255 * bFactor;
      const cl = Math.max(0, Math.min(255, v));
      d[i] = cl * 0.96;
      d[i + 1] = cl * 0.98;
      d[i + 2] = Math.min(255, cl * 1.03);
    }
    styledCtx.putImageData(imgData, 0, 0);

    // Subtle editorial crosshair gridlines & center typographic mark
    styledCtx.strokeStyle = 'rgba(255,255,255,0.32)';
    styledCtx.lineWidth = 1.5;
    styledCtx.beginPath();
    styledCtx.moveTo(W / 2, 0); styledCtx.lineTo(W / 2, H);
    styledCtx.moveTo(0, H / 2); styledCtx.lineTo(W, H / 2);
    styledCtx.stroke();

    if (state.headline.trim()) {
      styledCtx.fillStyle = 'rgba(9, 11, 16, 0.78)';
      styledCtx.fillRect(W / 2 - 150, H / 2 - 22, 300, 44);
      styledCtx.strokeStyle = 'rgba(255,255,255,0.45)';
      styledCtx.strokeRect(W / 2 - 150, H / 2 - 22, 300, 44);
      styledCtx.fillStyle = '#ffffff';
      styledCtx.font = '800 20px "Manrope", "Be Vietnam Pro", sans-serif';
      styledCtx.textAlign = 'center';
      styledCtx.textBaseline = 'middle';
      styledCtx.fillText(state.headline.toUpperCase(), W / 2, H / 2);
    }
  } else if (state.style === 'halftone') {
    // True Retro Halftone Comic Dot Matrix over warm newsprint paper
    styledCtx.drawImage(baseOff, 0, 0);
    const src = styledCtx.getImageData(0, 0, W, H).data;
    styledCtx.fillStyle = '#f5efe2';
    styledCtx.fillRect(0, 0, W, H);
    const step = 11;
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const idx = (y * W + x) * 4;
        const r = src[idx];
        const g = src[idx + 1];
        const b = src[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const rad = (1 - lum) * (step * 0.58) * (0.45 + mix * 0.65);
        if (rad < 0.7) continue;
        // Color-tinted comic dots!
        const dr = Math.min(255, Math.round(r * 0.85));
        const dg = Math.min(255, Math.round(g * 0.78));
        const db = Math.min(255, Math.round(b * 0.92));
        styledCtx.fillStyle = lum < 0.25 ? '#111827' : `rgb(${dr},${dg},${db})`;
        styledCtx.beginPath();
        styledCtx.arc(x + step / 2, y + step / 2, rad, 0, Math.PI * 2);
        styledCtx.fill();
      }
    }
  } else {
    styledCtx.drawImage(baseOff, 0, 0);
    const imgData = styledCtx.getImageData(0, 0, W, H);
    const d = imgData.data;
    const orig = state.style === 'vhs' ? new Uint8ClampedArray(d) : null;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (state.style === 'cyberpunk') {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const nr = lum < 0.5 ? 20 + lum * 180 : 120 + (lum - 0.5) * 270;
        const ng = lum < 0.5 ? 24 + lum * 310 : 210 + (lum - 0.5) * 80;
        const nb = 145 + lum * 110;
        r = r * (1 - mix) + nr * mix;
        g = g * (1 - mix) + ng * mix;
        b = b * (1 - mix) + nb * mix;
      } else if (state.style === 'kodak') {
        const nr = Math.min(255, r * 1.1 + 14);
        const ng = Math.min(255, g * 1.02 + 8);
        const nb = Math.max(0, b * 0.86 + 10);
        r = r * (1 - mix) + nr * mix;
        g = g * (1 - mix) + ng * mix;
        b = b * (1 - mix) + nb * mix;
      } else if (state.style === 'riso') {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        // Deep cobalt blue shadows -> coral fluorescent highlights on off-white paper
        let nr; let ng; let nb;
        if (lum < 0.45) {
          const t = lum / 0.45;
          nr = 22 + t * 215;
          ng = 46 + t * 55;
          nb = 158 + t * 22;
        } else {
          const t = (lum - 0.45) / 0.55;
          nr = 244 + t * 10;
          ng = 102 + t * 140;
          nb = 112 + t * 124;
        }
        r = r * (1 - mix) + nr * mix;
        g = g * (1 - mix) + ng * mix;
        b = b * (1 - mix) + nb * mix;
      } else if (state.style === 'chrome') {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const wave = Math.sin(lum * Math.PI * 2.2) * 0.5 + 0.5;
        const nr = 38 + wave * 208;
        const ng = 48 + Math.pow(wave, 0.9) * 205;
        const nb = 76 + Math.pow(wave, 0.72) * 180;
        r = r * (1 - mix) + nr * mix;
        g = g * (1 - mix) + ng * mix;
        b = b * (1 - mix) + nb * mix;
      } else if (state.style === 'vhs' && orig) {
        const px = (i / 4) % W;
        const shift = Math.round(10 * mix);
        const rIdx = i - Math.min(px, shift) * 4;
        const bIdx = i + Math.min(W - 1 - px, shift) * 4;
        r = orig[rIdx];
        g = orig[i + 1] * 0.96;
        b = orig[bIdx + 2];
      }

      // Contrast & Brightness
      r = ((r / 255 - 0.5) * cFactor + 0.5) * 255 * bFactor;
      g = ((g / 255 - 0.5) * cFactor + 0.5) * 255 * bFactor;
      b = ((b / 255 - 0.5) * cFactor + 0.5) * 255 * bFactor;

      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
    }
    styledCtx.putImageData(imgData, 0, 0);

    if (state.style === 'vhs') {
      styledCtx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      for (let y = 0; y < H; y += 5) styledCtx.fillRect(0, y, W, 2);
      styledCtx.fillStyle = '#fde047';
      styledCtx.font = '700 22px monospace';
      styledCtx.textAlign = 'left';
      styledCtx.fillText('● REC  SP 00:14:26', 32, 48);
    }
  }

  // Analog Film Grain pass
  if (state.grain > 0) {
    const gAmt = state.grain * 0.65;
    const gd = styledCtx.getImageData(0, 0, W, H);
    const p = gd.data;
    for (let i = 0; i < p.length; i += 4) {
      const n = (Math.random() - 0.5) * gAmt;
      p[i] = Math.max(0, Math.min(255, p[i] + n));
      p[i + 1] = Math.max(0, Math.min(255, p[i + 1] + n));
      p[i + 2] = Math.max(0, Math.min(255, p[i + 2] + n));
    }
    styledCtx.putImageData(gd, 0, 0);
  }

  cacheDirty = false;
}

function drawFrameOverlay(targetCtx, W, H, timeSec) {
  if (state.frame === 'none') return;

  if (state.frame === 'blindbox') {
    // Viral 2026 3D Blindbox / Action Figure Collector Blister Packaging!
    targetCtx.save();
    // Outer collector cardboard rim
    const rim = 34;
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    targetCtx.lineWidth = 6;
    targetCtx.strokeRect(rim, rim, W - rim * 2, H - rim * 2);

    // Top retail hang-tab slot
    targetCtx.fillStyle = 'rgba(11, 16, 32, 0.85)';
    targetCtx.fillRect(W / 2 - 72, rim + 14, 144, 24);
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    targetCtx.lineWidth = 2;
    targetCtx.strokeRect(W / 2 - 72, rim + 14, 144, 24);

    // Glossy plastic blister diagonal specular highlight
    const sheenX = ((timeSec * 140) % (W + 400)) - 200;
    const grad = targetCtx.createLinearGradient(sheenX, 0, sheenX + 220, H);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.13)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    targetCtx.fillStyle = grad;
    targetCtx.fillRect(rim + 24, rim + 56, W - (rim + 24) * 2, H - rim * 2 - 220);

    // Rounded blister outline
    targetCtx.strokeStyle = 'rgba(255,255,255,0.34)';
    targetCtx.lineWidth = 3;
    targetCtx.strokeRect(rim + 24, rim + 56, W - (rim + 24) * 2, H - rim * 2 - 220);

    // Top-right Limited Collector Badge
    targetCtx.fillStyle = '#f97316';
    targetCtx.fillRect(W - rim - 166, rim + 18, 148, 32);
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = '800 14px "Manrope", sans-serif';
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText('EDITION 01/99', W - rim - 92, rim + 34);

    // Bottom Collector Nameplate
    const plateY = H - rim - 148;
    const pGrad = targetCtx.createLinearGradient(0, plateY, 0, H - rim);
    pGrad.addColorStop(0, 'rgba(11, 16, 32, 0.92)');
    pGrad.addColorStop(1, 'rgba(24, 34, 64, 0.98)');
    targetCtx.fillStyle = pGrad;
    targetCtx.fillRect(rim + 3, plateY, W - (rim + 3) * 2, 145);

    targetCtx.fillStyle = '#facc15';
    targetCtx.font = '900 40px "Manrope", "Be Vietnam Pro", sans-serif';
    targetCtx.textAlign = 'center';
    targetCtx.fillText((state.headline || 'FOUNDER EDITION').toUpperCase(), W / 2, plateY + 56);

    targetCtx.fillStyle = '#cbd5e1';
    targetCtx.font = '700 19px "Manrope", "Be Vietnam Pro", sans-serif';
    targetCtx.fillText((state.subline || 'THIRD’S COLLECTIBLE · 2026').toUpperCase(), W / 2, plateY + 104);
    targetCtx.restore();
  } else if (state.frame === 'magazine') {
    // Luxury Editorial Magazine Cover
    targetCtx.save();
    const topGrad = targetCtx.createLinearGradient(0, 0, 0, 260);
    topGrad.addColorStop(0, 'rgba(6, 10, 20, 0.82)');
    topGrad.addColorStop(1, 'rgba(6, 10, 20, 0)');
    targetCtx.fillStyle = topGrad;
    targetCtx.fillRect(0, 0, W, 260);

    const botGrad = targetCtx.createLinearGradient(0, H - 240, 0, H);
    botGrad.addColorStop(0, 'rgba(6, 10, 20, 0)');
    botGrad.addColorStop(1, 'rgba(6, 10, 20, 0.88)');
    targetCtx.fillStyle = botGrad;
    targetCtx.fillRect(0, H - 240, W, 240);

    // Bold Magazine Masthead
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = '900 66px "Manrope", "Be Vietnam Pro", sans-serif';
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'top';
    targetCtx.fillText((state.headline || 'THIRD STUDIO').toUpperCase(), W / 2, 34);

    // Top metadata rule
    targetCtx.strokeStyle = 'rgba(255,255,255,0.45)';
    targetCtx.lineWidth = 1.5;
    targetCtx.beginPath();
    targetCtx.moveTo(42, 114);
    targetCtx.lineTo(W - 42, 114);
    targetCtx.stroke();

    targetCtx.fillStyle = '#e2e8f0';
    targetCtx.font = '700 15px "Manrope", sans-serif';
    targetCtx.textAlign = 'left';
    targetCtx.fillText('VOL. 12 · NANO BANANA EDITION', 44, 126);
    targetCtx.textAlign = 'right';
    targetCtx.fillText('DECEMBER 2026', W - 44, 126);

    // Bottom Feature Pull-Quote
    targetCtx.fillStyle = '#f97316';
    targetCtx.fillRect(42, H - 148, 128, 30);
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = '800 14px "Manrope", sans-serif';
    targetCtx.textAlign = 'center';
    targetCtx.fillText('EXCLUSIVE', 106, H - 140);

    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = '800 28px "Be Vietnam Pro", sans-serif';
    targetCtx.textAlign = 'left';
    targetCtx.fillText(state.subline || 'AI CREATIVE STUDIO · VŨNG TÀU', 42, H - 102);

    // Minimalist Magazine Barcode bottom-right
    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(W - 144, H - 110, 100, 62);
    targetCtx.fillStyle = '#0f172a';
    for (let bx = 0; bx < 84; bx += 5) {
      const bw = (bx % 3 === 0) ? 3 : 1.5;
      targetCtx.fillRect(W - 136 + bx, H - 102, bw, 46);
    }
    targetCtx.restore();
  }
}

function renderCanvas(timeSec) {
  if (!state.sourceImg) return;
  if (cacheDirty) rebuildStyledCache();

  const W = $canvas.width;
  const H = $canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Motion transforms
  let scale = 1;
  let tx = 0;
  let ty = 0;
  if (state.motion === 'kenburns') {
    const wave = (Math.sin(timeSec * 0.75) * 0.5 + 0.5);
    scale = 1.0 + wave * 0.12;
    tx = Math.sin(timeSec * 0.5) * 24;
    ty = Math.cos(timeSec * 0.4) * 16;
  } else if (state.motion === 'parallax') {
    scale = 1.08;
    const autoX = state.recording ? Math.sin(timeSec * 1.8) : state.pointerX;
    const autoY = state.recording ? Math.cos(timeSec * 1.4) : state.pointerY;
    tx = -autoX * 28;
    ty = -autoY * 22;
  } else if (state.motion === 'hologram') {
    scale = 1.03 + Math.sin(timeSec * 1.8) * 0.015;
  }

  const drawLayer = (imgCanvas) => {
    ctx.save();
    ctx.translate(W / 2 + tx, H / 2 + ty);
    ctx.scale(scale, scale);
    ctx.drawImage(imgCanvas, -W / 2, -H / 2, W, H);
    ctx.restore();
  };

  if (state.splitMode && !state.recording) {
    const splitX = Math.round(W * state.splitRatio);
    // Left side: original untouched
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, H);
    ctx.clip();
    drawLayer(baseOff);
    ctx.restore();

    // Right side: styled + motion + frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, W - splitX, H);
    ctx.clip();
    drawLayer(styledOff);
    drawMotionEffects(timeSec, W, H);
    drawFrameOverlay(ctx, W, H, timeSec);
    ctx.restore();

    $splitDiv.hidden = false;
    $splitDiv.style.left = `${(state.splitRatio * 100).toFixed(2)}%`;
  } else {
    $splitDiv.hidden = true;
    drawLayer(styledOff);
    drawMotionEffects(timeSec, W, H);
    drawFrameOverlay(ctx, W, H, timeSec);
  }
}

function drawMotionEffects(timeSec, W, H) {
  if (state.motion === 'hologram') {
    ctx.save();
    const pos = ((timeSec * 220) % (H + 340)) - 170;
    const hGrad = ctx.createLinearGradient(0, pos - 140, W, pos + 140);
    hGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    hGrad.addColorStop(0.35, 'rgba(56, 189, 248, 0.24)');
    hGrad.addColorStop(0.5, 'rgba(192, 132, 252, 0.3)');
    hGrad.addColorStop(0.65, 'rgba(250, 204, 21, 0.22)');
    hGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, W, H);

    // Crisp horizontal pulse scanline
    ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
    ctx.fillRect(0, (timeSec * 260) % H, W, 3);
    ctx.restore();
  } else if (state.motion === 'parallax') {
    ctx.save();
    const gx = ((state.recording ? Math.sin(timeSec * 1.8) : state.pointerX) * 0.5 + 0.5) * W;
    const pGrad = ctx.createRadialGradient(gx, H * 0.3, 20, gx, H * 0.3, W * 0.72);
    pGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    pGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = pGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

// --- Real PNG & WebM Video Export ---

function exportPng() {
  if (!state.sourceImg) return;
  const wasSplit = state.splitMode;
  state.splitMode = false;
  renderCanvas(performance.now() / 1000);
  const url = $canvas.toDataURL('image/png');
  state.splitMode = wasSplit;
  const a = document.createElement('a');
  a.href = url;
  a.download = `thirds-banana-${state.style}-${Date.now()}.png`;
  a.click();
  showToast('Đã xuất ảnh PNG sắc nét về máy!', 'good');
}

async function exportMotionVideo() {
  if (!state.sourceImg || state.recording) return;
  if (typeof MediaRecorder === 'undefined' || !$canvas.captureStream) {
    showToast('Trình duyệt hiện tại chưa hỗ trợ quay video WebM — hãy dùng tải PNG!', 'warn');
    return;
  }
  if (state.motion === 'static') {
    state.motion = 'kenburns';
    renderControls();
    showToast('Đã tự bật hiệu ứng Ken Burns Zoom để quay video động!', 'info');
  }
  state.recording = true;
  $btnExportVideo.disabled = true;
  $lblExportVideo.textContent = 'Đang quay video 4s…';

  try {
    const stream = $canvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const done = new Promise((resolve) => { rec.onstop = resolve; });
    rec.start();
    await new Promise((r) => setTimeout(r, 4000));
    rec.stop();
    await done;

    const blob = new Blob(chunks, { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thirds-banana-motion-${Date.now()}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Đã xuất xong Video động (.webm) mượt 30fps!', 'good');
  } catch (err) {
    showToast(`Không thể quay video: ${err.message}`, 'warn');
  } finally {
    state.recording = false;
    $btnExportVideo.disabled = false;
    $lblExportVideo.textContent = 'Quay Video động 4s (.webm)';
  }
}

// --- Direct Google Nano Banana (Modern Gemini Interactions API) BYOK Call ---

function getSourceBase64Jpeg() {
  if (!state.sourceImg) return null;
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(state.sourceImg.width, state.sourceImg.height));
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(64, Math.round(state.sourceImg.width * scale));
  tmp.height = Math.max(64, Math.round(state.sourceImg.height * scale));
  tmp.getContext('2d').drawImage(state.sourceImg, 0, 0, tmp.width, tmp.height);
  const dataUrl = tmp.toDataURL('image/jpeg', 0.88);
  return dataUrl.split(',')[1];
}

function extractInteractionImage(data) {
  if (data?.output_image?.data) {
    return { data: data.output_image.data, mime: data.output_image.mime_type || 'image/jpeg' };
  }
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const content = Array.isArray(steps[i]?.content) ? steps[i].content : [];
    for (let j = content.length - 1; j >= 0; j--) {
      const item = content[j];
      if (item?.type === 'image' && item.data) {
        return { data: item.data, mime: item.mime_type || 'image/jpeg' };
      }
    }
  }
  const outputs = Array.isArray(data?.outputs) ? data.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    if (outputs[i]?.type === 'image' && outputs[i].data) {
      return { data: outputs[i].data, mime: outputs[i].mime_type || 'image/jpeg' };
    }
  }
  return null;
}

async function runNanoBananaApi(promptText) {
  const key = state.apiKey.trim();
  const model = VALID_API_MODELS.includes(state.apiModel) ? state.apiModel : 'gemini-nano-banana-2.1';
  const label = MODEL_LABELS[model] || 'Nano Banana 2.1';
  $aiTitle.textContent = `${label} đang sáng tạo…`;
  $aiSub.textContent = state.sourceImg ? 'Đang biến đổi trực tiếp từ ảnh bạn đã tải lên (Interactions API)' : 'Đang tạo tác phẩm mới từ mô tả của bạn (Interactions API)';
  $aiLoading.hidden = false;
  switchView('editor');

  try {
    const input = [{ type: 'text', text: promptText }];
    if (state.sourceImg) {
      const b64 = getSourceBase64Jpeg();
      if (b64) input.push({ type: 'image', mime_type: 'image/jpeg', data: b64 });
    }

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model,
        input,
        response_format: {
          type: 'image',
          mime_type: 'image/jpeg',
        },
      }),
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error?.message || `HTTP ${resp.status}`);
    }
    const img = extractInteractionImage(data);
    if (!img) {
      throw new Error('Model chỉ trả về văn bản — hãy mô tả rõ hơn chi tiết hình ảnh bạn muốn tạo!');
    }
    const dataUrl = `data:${img.mime};base64,${img.data}`;
    state.style = 'original';
    state.frame = 'none';
    renderControls();
    await loadImageUrl(dataUrl, promptText.slice(0, 24), true);
    showToast(`${label} đã tạo xong tác phẩm mới!`, 'good');
  } catch (err) {
    showToast(`Lỗi API Nano Banana: ${err.message}`, 'warn');
  } finally {
    $aiLoading.hidden = true;
  }
}

// --- Smart Offline Instant Prompt Matcher (Zero API Key!) ---

async function runOfflinePrompt(text) {
  const q = text.toLowerCase();
  let chosenImg = state.sourceUrl || './assets/blindbox-ceo.jpg';

  if (q.includes('chùa') || q.includes('anime') || q.includes('minh họa') || q.includes('pagoda')) {
    if (!state.sourceImg) chosenImg = './assets/pagoda-neon.jpg';
    state.style = q.includes('riso') ? 'riso' : 'original';
    state.motion = 'hologram';
    state.headline = 'NEON PAGODA';
  } else if (q.includes('vũng tàu') || q.includes('cyber') || q.includes('neon') || q.includes('thành phố')) {
    if (!state.sourceImg) chosenImg = './assets/vungtau-future.jpg';
    state.style = 'cyberpunk';
    state.motion = 'kenburns';
    state.headline = 'VŨNG TÀU 2077';
  } else if (q.includes('inversion') || q.includes('grid') || q.includes('âm bản') || q.includes('album')) {
    if (!state.sourceImg) chosenImg = './assets/chrome-editorial.jpg';
    state.style = 'inversion';
    state.frame = 'none';
    state.headline = 'INVERSION 2026';
  } else if (q.includes('blindbox') || q.includes('hộp') || q.includes('đồ chơi') || q.includes('chibi') || q.includes('figure')) {
    if (!state.sourceImg) chosenImg = './assets/blindbox-ceo.jpg';
    state.style = 'original';
    state.frame = 'blindbox';
    state.motion = 'parallax';
    state.headline = 'COLLECTOR BOX';
  } else if (q.includes('tạp chí') || q.includes('magazine') || q.includes('riso')) {
    if (!state.sourceImg) chosenImg = './assets/chrome-editorial.jpg';
    state.style = 'riso';
    state.frame = 'magazine';
    state.headline = 'THIRD VOGUE';
  } else if (q.includes('halftone') || q.includes('comic') || q.includes('truyện')) {
    state.style = 'halftone';
  } else if (q.includes('vhs') || q.includes('glitch') || q.includes('retro')) {
    state.style = 'vhs';
  } else if (q.includes('chrome') || q.includes('kim loại') || q.includes('hologram') || q.includes('động')) {
    state.style = 'chrome';
    state.motion = 'hologram';
  } else {
    state.style = 'kodak';
    state.frame = 'magazine';
    state.headline = text.slice(0, 22).toUpperCase();
  }

  cacheDirty = true;
  renderControls();
  if (!state.sourceImg) {
    await loadImageUrl(chosenImg, text.slice(0, 22), true);
  } else {
    switchView('editor');
  }
  showToast('Đã áp dụng phong cách tức thì! Muốn AI vẽ ảnh hoàn toàn mới, gắn API Key ở góc phải.', 'good');
}

// --- Event Binding ---

document.querySelectorAll('.cat-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.cat = btn.dataset.cat;
    document.querySelectorAll('.cat-tab').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    if (state.view === 'editor') switchView('explore');
    renderShowcase();
  });
});

$showcaseStrip.addEventListener('click', async (e) => {
  const card = e.target.closest('[data-showcase-id]');
  if (!card) return;
  const item = SHOWCASE_ITEMS.find((x) => x.id === card.dataset.showcaseId);
  if (!item) return;
  Object.assign(state, item.preset);
  renderControls();
  await loadImageUrl(item.img, item.title, true);
});

function handleFileUpload(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP)!', 'warn');
    return;
  }
  const url = URL.createObjectURL(file);
  loadImageUrl(url, file.name.slice(0, 20), true).then(() => {
    showToast(`Đã nạp ảnh "${file.name}" vào xưởng!`, 'good');
  });
}

$dropzone.addEventListener('click', (e) => {
  if (e.target.closest('#btn-sample-jump')) return;
  $fileInput.click();
});
$dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $fileInput.click(); }
});
$dropzone.addEventListener('dragover', (e) => { e.preventDefault(); $dropzone.classList.add('dragover'); });
$dropzone.addEventListener('dragleave', () => $dropzone.classList.remove('dragover'));
$dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  $dropzone.classList.remove('dragover');
  if (e.dataTransfer?.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
});
$fileInput.addEventListener('change', () => {
  if ($fileInput.files?.[0]) handleFileUpload($fileInput.files[0]);
  $fileInput.value = '';
});

document.getElementById('btn-sample-jump').addEventListener('click', (e) => {
  e.stopPropagation();
  const first = SHOWCASE_ITEMS[1]; // Blindbox CEO 3D
  Object.assign(state, first.preset);
  renderControls();
  loadImageUrl(first.img, first.title, true);
});
document.getElementById('btn-back-explore').addEventListener('click', () => switchView('explore'));
document.getElementById('btn-replace-img').addEventListener('click', () => $fileInput.click());
document.getElementById('btn-prompt-upload').addEventListener('click', () => $fileInput.click());
document.getElementById('btn-export-png').addEventListener('click', exportPng);
$btnQuickExport.addEventListener('click', exportPng);
$btnExportVideo.addEventListener('click', exportMotionVideo);

$btnSplit.addEventListener('click', () => {
  state.splitMode = !state.splitMode;
  $btnSplit.setAttribute('aria-pressed', String(state.splitMode));
});

document.getElementById('btn-reset-params').addEventListener('click', () => {
  state.style = 'original';
  state.frame = 'none';
  state.motion = 'static';
  state.intensity = 85;
  state.contrast = 100;
  state.bright = 100;
  state.grain = 0;
  cacheDirty = true;
  renderControls();
  showToast('Đã khôi phục thông số gốc', 'info');
});

$styleGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-style]');
  if (!btn) return;
  state.style = btn.dataset.style;
  cacheDirty = true;
  renderControls();
});

$frameGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-frame]');
  if (!btn) return;
  state.frame = btn.dataset.frame;
  renderControls();
});

$motionGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-motion]');
  if (!btn) return;
  state.motion = btn.dataset.motion;
  renderControls();
});

$inpHeadline.addEventListener('input', () => { state.headline = $inpHeadline.value; if (state.style === 'inversion') cacheDirty = true; });
$inpSubline.addEventListener('input', () => { state.subline = $inpSubline.value; });

for (const [el, key, out] of [
  [$slIntensity, 'intensity', $valIntensity],
  [$slContrast, 'contrast', $valContrast],
  [$slBright, 'bright', $valBright],
  [$slGrain, 'grain', $valGrain],
]) {
  el.addEventListener('input', () => {
    state[key] = Number(el.value);
    out.textContent = `${state[key]}%`;
    cacheDirty = true;
  });
}

$historyStrip.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-hist-idx]');
  if (!btn) return;
  const idx = Number(btn.dataset.histIdx);
  const entry = state.history[idx];
  if (!entry) return;
  state.activeHistIdx = idx;
  renderHistory();
  loadImageUrl(entry.url, entry.label, false);
});

// Canvas pointer interactions: Split Slider Drag + 3D Parallax Tilt!
let draggingSplit = false;
$canvasFrame.addEventListener('pointerdown', (e) => {
  if (!state.splitMode) return;
  draggingSplit = true;
  const rect = $canvasFrame.getBoundingClientRect();
  state.splitRatio = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
});
window.addEventListener('pointerup', () => { draggingSplit = false; });
$canvasFrame.addEventListener('pointermove', (e) => {
  const rect = $canvasFrame.getBoundingClientRect();
  const nx = (e.clientX - rect.left) / rect.width;
  const ny = (e.clientY - rect.top) / rect.height;
  state.pointerX = Math.max(-1, Math.min(1, nx * 2 - 1));
  state.pointerY = Math.max(-1, Math.min(1, ny * 2 - 1));
  if (draggingSplit && state.splitMode) {
    state.splitRatio = Math.max(0.05, Math.min(0.95, nx));
  }
});
$canvasFrame.addEventListener('pointerleave', () => { state.pointerX = 0; state.pointerY = 0; });

// Prompt Composer & Chips
$promptChips.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-qprompt]');
  if (!chip) return;
  const item = QUICK_PROMPTS[Number(chip.dataset.qprompt)];
  if (!item) return;
  $promptInput.value = item.text;
  $promptForm.requestSubmit();
});

$promptForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $promptInput.value.trim();
  if (!text) {
    showToast('Nhập mô tả ý tưởng hoặc chọn 1 gợi ý nhanh phía trên!', 'warn');
    return;
  }
  if (state.apiKey.trim()) {
    runNanoBananaApi(text);
  } else {
    runOfflinePrompt(text);
  }
});

// API Modal
document.getElementById('btn-api-modal').addEventListener('click', () => {
  $inpApiKey.value = state.apiKey;
  $selApiModel.value = state.apiModel;
  $apiModal.hidden = false;
});
document.getElementById('btn-close-api').addEventListener('click', () => { $apiModal.hidden = true; });
$apiModal.addEventListener('click', (e) => { if (e.target === $apiModal) $apiModal.hidden = true; });
document.getElementById('btn-clear-api').addEventListener('click', () => {
  state.apiKey = '';
  $inpApiKey.value = '';
  try { localStorage.removeItem(LS_KEY); } catch {}
  syncApiStatusUI();
  $apiModal.hidden = true;
  showToast('Đã xóa API Key — chuyển về chế độ Instant Engine ngoại tuyến.', 'info');
});
document.getElementById('btn-save-api').addEventListener('click', () => {
  state.apiKey = $inpApiKey.value.trim();
  state.apiModel = $selApiModel.value;
  try {
    if (state.apiKey) localStorage.setItem(LS_KEY, state.apiKey);
    else localStorage.removeItem(LS_KEY);
    localStorage.setItem(LS_MODEL, state.apiModel);
  } catch {}
  syncApiStatusUI();
  $apiModal.hidden = true;
  showToast(state.apiKey ? 'Đã kết nối Nano Banana 3 API! Nhập prompt để vẽ ảnh AI thật.' : 'Đã lưu chế độ ngoại tuyến.', 'good');
});

// Boot & Animation Loop
syncApiStatusUI();
renderShowcase();
renderControls();
renderPromptChips();

// Auto-import live 3D game screenshot handed off from Third's Office / Zoo ("Mở sang Banana Studio")
try {
  const rawHandoff = sessionStorage.getItem('thirds_studio_handoff');
  if (rawHandoff) {
    sessionStorage.removeItem('thirds_studio_handoff');
    const handoff = JSON.parse(rawHandoff);
    if (handoff?.dataUrl) {
      state.style = 'original';
      state.frame = 'none';
      state.headline = 'VŨNG TÀU 3D';
      state.subline = 'THIRD’S OFFICE · LIVE CAPTURE';
      renderControls();
      loadImageUrl(handoff.dataUrl, handoff.label || 'Ảnh 3D Live', true).then(() => {
        showToast('Đã nhận góc chụp 3D từ Third’s Office — hãy chọn phong cách hoặc bấm Tạo bằng Nano Banana!', 'good');
      });
    }
  }
} catch { /* ignore handoff parse error */ }

function loop(now) {
  if (state.view === 'editor' && state.sourceImg) {
    renderCanvas(now / 1000);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

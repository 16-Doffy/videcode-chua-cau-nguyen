// Third's Office — In-Game Live 3D -> Photorealistic AI Renderer (Google Nano Banana Interactions API)
// + Zero-Key Handoff Bridge to Third's Banana Studio.

const LS_KEY = 'thirds_banana_api_key';
const LS_MODEL = 'thirds_banana_model';
const VALID_MODELS = ['gemini-nano-banana-2.1', 'gemini-3-pro-image', 'gemini-3.1-flash-lite-image'];
const HANDOFF_KEY = 'thirds_studio_handoff';

const PRESETS = [
  {
    id: 'drone_8k',
    label: 'Ảnh Chụp 8K Thực Tế',
    prompt: 'Transform this 3D isometric Vung Tau coastal city and tech office scene into an ultra-photorealistic 8K real-life architectural drone photograph. Preserve the exact layout, building shapes, positions, roads, beach, cars, and composition. Upgrade every surface to real architectural glass curtain walls with sky reflections, natural concrete, lush real tropical palm leaves, fine golden Bai Sau beach sand, shimmering turquoise ocean waves with white sea foam, realistic asphalt, crisp natural Vietnamese coastal sunlight, and lifelike details.',
  },
  {
    id: 'sunset_cinema',
    label: 'Hoàng Hôn Điện Ảnh',
    prompt: 'Transform this 3D Vung Tau coastal office and city scene into a breathtaking photorealistic golden-hour cinema photograph (Unreal Engine 5 / architectural film still quality). Keep the exact building positions, streets, and layout. Add warm golden sunset sunbeams, luminous amber interior office lights glowing through ray-traced glass facades, gleaming coastal asphalt, sparkling sunset reflections on the sea, and rich cinematic atmosphere.',
  },
  {
    id: 'night_neon',
    label: 'Đêm Neon Vũng Tàu',
    prompt: 'Transform this 3D Vung Tau coastal city scene into an ultra-photorealistic luxury night architectural photograph after a light tropical rain. Keep the exact layout, buildings, and roads. Add warm illuminated office floors visible through glass, glossy wet asphalt reflecting streetlamps and car headlights, glowing beachfront promenade, vivid coastal night sky, and photographic realism.',
  },
  {
    id: 'interior_arch',
    label: 'Nội Thất Tạp Chí',
    prompt: 'Transform this 3D isometric office interior view into an ultra-photorealistic Architectural Digest interior photograph. Keep the exact room arrangement, furniture, desks, monitors, plants, and people positions. Upgrade to genuine brushed walnut hardwood, polished Italian Calacatta marble floors, crisp daylight streaming through glass walls, realistic office tech, lush real indoor foliage, and soft ray-traced global illumination.',
  },
];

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

function resizeDataUrlJpeg(dataUrl, maxDim = 1280) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(64, Math.round(img.width * scale));
      c.height = Math.max(64, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function initAiPhotoMode({ world, getState, onToast, onPauseChange }) {
  const modal = document.getElementById('ai-photo-modal');
  if (!modal) return { open() {}, close() {} };

  let beforeUrl = '';
  let afterUrl = '';
  let activePreset = PRESETS[0].id;
  let splitPct = 50;
  let draggingSplit = false;
  let busy = false;
  let prevSpeed = null;

  function updateSplitAt(clientX) {
    const stage = modal.querySelector('#ai-photo-stage');
    if (!stage || !afterUrl) return;
    const r = stage.getBoundingClientRect();
    splitPct = Math.max(4, Math.min(96, ((clientX - r.left) / r.width) * 100));
    const afterEl = stage.querySelector('.ai-photo-after');
    const divEl = stage.querySelector('.ai-photo-divider');
    if (afterEl) afterEl.style.clipPath = `inset(0 0 0 ${splitPct}%)`;
    if (divEl) divEl.style.left = `${splitPct}%`;
  }
  window.addEventListener('pointermove', (e) => {
    if (draggingSplit && !modal.hidden) updateSplitAt(e.clientX);
  });
  window.addEventListener('pointerup', () => { draggingSplit = false; });

  let apiKey = '';
  let apiModel = 'gemini-nano-banana-2.1';
  try {
    apiKey = localStorage.getItem(LS_KEY) || '';
    const saved = localStorage.getItem(LS_MODEL) || '';
    apiModel = VALID_MODELS.includes(saved) ? saved : 'gemini-nano-banana-2.1';
  } catch { /* ignore storage errors */ }

  function renderModal() {
    const presetObj = PRESETS.find((p) => p.id === activePreset) || PRESETS[0];
    const hasKey = !!apiKey.trim();
    modal.innerHTML = `
      <div class="ai-photo-dialog" role="dialog" aria-modal="true" aria-label="AI Render Thật từ góc 3D">
        <div class="ai-photo-head">
          <div>
            <h2>AI Render Thật · Nano Banana 2.1</h2>
            <p>Chụp góc 3D hiện tại của thành phố bạn xây và biến thành ảnh chụp thực tế sắc nét</p>
          </div>
          <button type="button" class="ai-photo-close" data-act="close" aria-label="Đóng">✕</button>
        </div>

        <div class="ai-photo-stage" id="ai-photo-stage">
          <img class="ai-photo-img" src="${beforeUrl}" alt="Góc chụp 3D trong game">
          ${afterUrl ? `
            <div class="ai-photo-after" style="clip-path: inset(0 0 0 ${splitPct}%)">
              <img class="ai-photo-img" src="${afterUrl}" alt="Ảnh chụp thực tế từ Nano Banana AI">
            </div>
            <div class="ai-photo-divider" style="left:${splitPct}%"><span>↔</span></div>
            <span class="ai-photo-tag left">Game 3D PBR</span>
            <span class="ai-photo-tag right">Nano Banana AI</span>
          ` : `
            <span class="ai-photo-tag left">Góc 3D vừa chụp</span>
          `}
          ${busy ? `
            <div class="ai-photo-busy">
              <div class="ring"></div>
              <strong>Nano Banana đang render ảnh thật 8K…</strong>
              <span>Giữ nguyên bố cục tòa nhà &amp; phố biển bạn vừa xây</span>
            </div>
          ` : ''}
        </div>

        <div class="ai-photo-presets">
          ${PRESETS.map((p) => `
            <button type="button" class="ai-preset-chip ${p.id === activePreset ? 'active' : ''}" data-preset="${p.id}">${p.label}</button>
          `).join('')}
        </div>

        <div class="ai-photo-row">
          <input type="text" id="ai-custom-note" class="ai-photo-input" placeholder="Ghi chú thêm (VD: thêm ánh nắng vàng rực, phản chiếu kính mạnh hơn…)">
        </div>

        <div class="ai-photo-api-bar">
          <input type="password" id="ai-key-input" class="ai-photo-input" value="${apiKey.replace(/"/g, '&quot;')}" placeholder="Google AI Studio API Key (AIzaSy...) — dùng chung với Banana Studio">
          <select id="ai-model-select" class="ai-photo-select">
            <option value="gemini-nano-banana-2.1" ${apiModel === 'gemini-nano-banana-2.1' ? 'selected' : ''}>Nano Banana 2.1</option>
            <option value="gemini-3-pro-image" ${apiModel === 'gemini-3-pro-image' ? 'selected' : ''}>Nano Banana Pro</option>
            <option value="gemini-3.1-flash-lite-image" ${apiModel === 'gemini-3.1-flash-lite-image' ? 'selected' : ''}>Nano Banana 2 Lite</option>
          </select>
        </div>

        <div class="ai-photo-foot">
          <div class="ai-photo-foot-left">
            <button type="button" class="btn-secondary" data-act="retake">Chụp lại góc 3D</button>
            <button type="button" class="btn-secondary" data-act="studio">Mở sang Banana Studio</button>
            <button type="button" class="btn-secondary" data-act="download">${afterUrl ? 'Tải ảnh AI (PNG)' : 'Tải ảnh 3D'}</button>
          </div>
          <button type="button" class="btn-primary ai-render-go" data-act="render" ${busy ? 'disabled' : ''}>
            ${busy ? 'Đang render…' : hasKey ? 'Render Ảnh Thật bằng AI' : 'Gắn API Key & Render Ảnh Thật'}
          </button>
        </div>
        <div class="ai-photo-hint">
          Gợi ý: Mọi bề mặt 3D trong game (sàn gỗ, đá marble, cỏ, cát Bãi Sau, mặt đường) đã dùng sẵn <b>PBR Texture từ Nano Banana 3</b> chạy 60 FPS ngoại tuyến. Nút <b>Render Ảnh Thật</b> ở đây biến khung hình 3D thành ảnh chụp thật 100% (cần Google AI Studio API key), hoặc bấm <b>Mở sang Banana Studio</b> để chỉnh hiệu ứng miễn phí!
        </div>
      </div>
    `;

    // Split comparison drag when AI render is ready
    const stage = modal.querySelector('#ai-photo-stage');
    if (stage && afterUrl) {
      stage.addEventListener('pointerdown', (e) => {
        draggingSplit = true;
        updateSplitAt(e.clientX);
      });
    }
  }

  function syncInputs() {
    const kEl = modal.querySelector('#ai-key-input');
    const mEl = modal.querySelector('#ai-model-select');
    if (kEl) apiKey = kEl.value.trim();
    if (mEl && VALID_MODELS.includes(mEl.value)) apiModel = mEl.value;
    try {
      if (apiKey) localStorage.setItem(LS_KEY, apiKey);
      else localStorage.removeItem(LS_KEY);
      localStorage.setItem(LS_MODEL, apiModel);
    } catch { /* ignore */ }
  }

  async function runRender() {
    syncInputs();
    if (!apiKey) {
      const kEl = modal.querySelector('#ai-key-input');
      if (kEl) kEl.focus();
      onToast?.('Hãy dán Google AI Studio API Key (hoặc bấm "Mở sang Banana Studio" để chỉnh miễn phí)!', 'warn');
      return;
    }
    const noteEl = modal.querySelector('#ai-custom-note');
    const extra = noteEl ? noteEl.value.trim() : '';
    const presetObj = PRESETS.find((p) => p.id === activePreset) || PRESETS[0];
    const promptText = extra ? `${presetObj.prompt} Additional art direction: ${extra}` : presetObj.prompt;

    busy = true;
    renderModal();
    try {
      const resized = await resizeDataUrlJpeg(beforeUrl, 1280);
      const b64 = resized.split(',')[1];
      const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model: apiModel,
          input: [
            { type: 'text', text: promptText },
            { type: 'image', mime_type: 'image/jpeg', data: b64 },
          ],
          response_format: {
            type: 'image',
            mime_type: 'image/jpeg',
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || `HTTP ${resp.status}`);
      const img = extractInteractionImage(data);
      if (!img) throw new Error('Model chưa trả về hình ảnh — hãy thử lại với góc nhìn rõ hơn.');
      afterUrl = `data:${img.mime};base64,${img.data}`;
      splitPct = 35;
      onToast?.('Nano Banana đã render xong ảnh chụp thực tế từ góc 3D của bạn!', 'good');
    } catch (err) {
      onToast?.(`Lỗi AI Render: ${err.message}`, 'warn');
    } finally {
      busy = false;
      renderModal();
    }
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) { close(); return; }
    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      syncInputs();
      activePreset = presetBtn.dataset.preset;
      renderModal();
      return;
    }
    const actBtn = e.target.closest('[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    if (act === 'close') {
      close();
    } else if (act === 'retake') {
      syncInputs();
      beforeUrl = world.captureSnapshot(0.92);
      afterUrl = '';
      renderModal();
      onToast?.('Đã chụp lại khung hình 3D mới nhất!', 'info');
    } else if (act === 'download') {
      const url = afterUrl || beforeUrl;
      if (!url) return;
      const a = document.createElement('a');
      a.href = url;
      a.download = `thirds-vungtau-${afterUrl ? 'ai-real' : '3d'}-${Date.now()}.jpg`;
      a.click();
      onToast?.('Đã tải ảnh về máy!', 'good');
    } else if (act === 'studio') {
      syncInputs();
      try {
        sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
          dataUrl: afterUrl || beforeUrl,
          label: 'Vũng Tàu 3D Live',
        }));
      } catch { /* ignore quota */ }
      window.open('../studio/', '_blank', 'noopener');
      onToast?.('Đã gửi ảnh 3D sang Third’s Banana Studio!', 'good');
    } else if (act === 'render') {
      runRender();
    }
  });

  function open() {
    const st = getState?.();
    if (st && st.speed > 0 && prevSpeed === null) {
      prevSpeed = st.speed;
      st.speed = 0;
      onPauseChange?.();
    }
    beforeUrl = world.captureSnapshot(0.92);
    afterUrl = '';
    busy = false;
    modal.hidden = false;
    renderModal();
  }

  function close() {
    if (modal.hidden) return;
    syncInputs();
    modal.hidden = true;
    const st = getState?.();
    if (st && prevSpeed !== null) {
      st.speed = prevSpeed;
      prevSpeed = null;
      onPauseChange?.();
    }
  }

  return { open, close };
}

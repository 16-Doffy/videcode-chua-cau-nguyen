// Third's Office — Cross-Genre Tycoon Expansion Engine (Pure Headless JS, zero Three.js).
// Fuses standout mechanics from:
// - Wall Street / BAWSAQ: Real-time Stock & Crypto Exchange + IPO
// - Capitalism Lab / Software Inc.: 3 AI Rival Corporations, Corporate Warfare & Hostile Takeover
// - Civilization / Anno: 12-Node R&D Tech Tree powered by Research Points (RP)
// - Game Dev Tycoon: 3-Slider Product Tuning, Market Trends & 4-Critic Review Scores (1..10)
// - Two Point / Fallout Shelter: Live Crises (Server Overheat, DDoS Firewall, VIP Negotiation)
// - Kairosoft / Gacha: Staff Traits & SSR Headhunter

export const STOCK_TICKERS = {
  THIRD: {
    id: 'THIRD',
    name: 'Third’s Studio Holdings',
    sector: 'Cổ phiếu Công ty Bạn',
    isPlayerStock: true,
    color: '#16a34a',
    basePrice: 140,
    volatility: 0.045,
    dividendRate: 0.011,
    desc: 'Cổ phiếu chính thức của tập đoàn bạn sau IPO — tăng trưởng theo Uy tín, Thị phần & Điểm Review sản phẩm!',
  },
  APEX: {
    id: 'APEX',
    name: 'Apex Real Estate',
    sector: 'Bất động sản',
    rivalId: 'rival_apex',
    color: '#ef4444',
    basePrice: 120,
    volatility: 0.055,
    dividendRate: 0.006,
    desc: 'Cổ phiếu tập đoàn địa ốc đối thủ Apex Corp — giảm mạnh khi bị bạn tấn công thị phần.',
  },
  NOVA: {
    id: 'NOVA',
    name: 'NovaSoft AI',
    sector: 'Công nghệ & AI',
    rivalId: 'rival_nova',
    color: '#8b5cf6',
    basePrice: 165,
    volatility: 0.075,
    dividendRate: 0.005,
    desc: 'Cổ phiếu hãng phần mềm đối thủ NovaSoft — mua đủ 51% để thâu tóm toàn bộ công ty!',
  },
  OCEA: {
    id: 'OCEA',
    name: 'Oceanic Holdings',
    sector: 'Du lịch & Resort',
    rivalId: 'rival_ocea',
    color: '#0ea5e9',
    basePrice: 95,
    volatility: 0.06,
    dividendRate: 0.007,
    desc: 'Tập đoàn du lịch biển đối thủ dọc Bãi Sau — nhạy cảm với thời tiết và lễ hội biển.',
  },
  VTOUR: {
    id: 'VTOUR',
    name: 'Vũng Tàu Tourism ETF',
    sector: 'Quỹ Du lịch',
    color: '#10b981',
    basePrice: 80,
    volatility: 0.05,
    dividendRate: 0.008,
    desc: 'Quỹ chỉ số du lịch phố biển — tăng vọt khi bạn bắn Pháo hoa hoặc có Lễ Hội Biển!',
  },
  AICHIP: {
    id: 'AICHIP',
    name: 'Pacific Silicon Chip',
    sector: 'Bán dẫn & GPU',
    color: '#2563eb',
    basePrice: 240,
    volatility: 0.085,
    dividendRate: 0.004,
    desc: 'Hãng chip AI tăng trưởng nóng — bùng nổ mỗi khi tổ chức Global Hackathon hoặc ra mắt SP mới.',
  },
  BTCV: {
    id: 'BTCV',
    name: 'VungTau Coin (Crypto)',
    sector: 'Tiền số rủi ro cao',
    color: '#f59e0b',
    basePrice: 420,
    volatility: 0.145,
    dividendRate: 0,
    desc: 'Đồng tiền số biến động cực mạnh — lãi đậm hoặc mất trắng trong chớp mắt!',
  },
};

export const STOCK_ORDER = ['THIRD', 'APEX', 'NOVA', 'OCEA', 'VTOUR', 'AICHIP', 'BTCV'];

export const AI_RIVALS = {
  rival_apex: {
    id: 'rival_apex',
    name: 'Apex Corp',
    ceo: 'Trần Bá Vương',
    ticker: 'APEX',
    specialty: 'Bất động sản & Cao ốc',
    color: '#ef4444',
    totalShares: 1000,
    baseShare: 26,
    subsidiaryDaily: 9500,
    buffText: '+20% thu toàn bộ BĐS & Khu đất khi thâu tóm',
    desc: 'Ông trùm địa ốc khét tiếng chuyên thâu tóm đất vàng trung tâm và ép giá đối thủ.',
  },
  rival_nova: {
    id: 'rival_nova',
    name: 'NovaSoft AI',
    ceo: 'Elena Vũ',
    ticker: 'NOVA',
    specialty: 'Phần mềm & Game 3D',
    color: '#8b5cf6',
    totalShares: 1000,
    baseShare: 24,
    subsidiaryDaily: 11500,
    buffText: '+30% tốc độ dự án & +25% doanh thu Sản phẩm riêng khi thâu tóm',
    desc: 'Hãng công nghệ kỳ lân cạnh tranh trực tiếp ở mảng Sản phẩm riêng và hay săn dev giỏi.',
  },
  rival_ocea: {
    id: 'rival_ocea',
    name: 'Oceanic Holdings',
    ceo: 'Lê Hải Phong',
    ticker: 'OCEA',
    specialty: 'Du lịch & Giải trí Biển',
    color: '#0ea5e9',
    totalShares: 1000,
    baseShare: 22,
    subsidiaryDaily: 8200,
    buffText: '+28% thu Du lịch & +25 RP/ngày khi thâu tóm',
    desc: 'Chuỗi resort và giải trí ven biển luôn tìm cách lôi kéo du khách khỏi Bãi Sau.',
  },
};

export const RIVAL_ORDER = ['rival_apex', 'rival_nova', 'rival_ocea'];

export const TECH_TREE = {
  // Branch 1: AI & Tech
  tech_copilot: {
    id: 'tech_copilot',
    branch: 'tech',
    name: 'AI Code Copilot v4',
    rpCost: 60,
    moneyCost: 8000,
    req: null,
    buff: { workBonus: 0.25 },
    desc: '+25% tốc độ hoàn thành mọi Hợp đồng & Sản phẩm riêng trên toàn trụ sở.',
  },
  tech_auto_drone: {
    id: 'tech_auto_drone',
    branch: 'tech',
    name: 'Drone Bảo Trì Tự Động',
    rpCost: 110,
    moneyCost: 18000,
    req: 'tech_copilot',
    buff: { crisisShield: 0.5, upkeepDiscount: 0.12 },
    desc: 'Giảm 50% thiệt hại sự cố Server/DDoS và giảm 12% chi phí bảo trì toàn công ty.',
  },
  tech_quantum_cloud: {
    id: 'tech_quantum_cloud',
    branch: 'tech',
    name: 'Siêu Máy Tính Lượng Tử',
    rpCost: 190,
    moneyCost: 42000,
    req: 'tech_auto_drone',
    buff: { productBoost: 0.45, rpBonus: 18 },
    desc: '+45% doanh thu mọi Sản Phẩm Công Nghệ Riêng và +18 Điểm Nghiên cứu (RP)/ngày.',
  },
  tech_agi_core: {
    id: 'tech_agi_core',
    branch: 'tech',
    name: 'Lõi Trí Tuệ Nhân Tạo AGI',
    rpCost: 320,
    moneyCost: 95000,
    req: 'tech_quantum_cloud',
    buff: { workBonus: 0.55, productBoost: 0.60 },
    desc: 'Công nghệ tối thượng: +55% tốc độ làm việc toàn cầu & +60% doanh thu Sản phẩm riêng!',
  },

  // Branch 2: City & CEO Lifestyle
  tech_ev_supercar: {
    id: 'tech_ev_supercar',
    branch: 'city',
    name: 'Siêu Xe Điện CEO Turbo',
    rpCost: 50,
    moneyCost: 12000,
    req: null,
    buff: { carSpeedMult: 1.45, pickupBonus: 0.35 },
    desc: 'Tăng +45% tốc độ lái Siêu Xe CEO trong chế độ Nhập vai (V) & +35% thưởng nhặt Vali/VIP phố biển!',
  },
  tech_smart_grid: {
    id: 'tech_smart_grid',
    branch: 'city',
    name: 'Đô Thị Thông Minh Vũng Tàu',
    rpCost: 115,
    moneyCost: 26000,
    req: 'tech_ev_supercar',
    buff: { empireBoost: 0.22, tourismBoost: 0.20 },
    desc: 'Kết nối hạ tầng toàn thành phố: +22% thu mọi BĐS/Khu đất & +20% thu Du lịch.',
  },
  tech_ceo_heli: {
    id: 'tech_ceo_heli',
    branch: 'city',
    name: 'Trực Thăng Chuyên Cơ CEO',
    rpCost: 210,
    moneyCost: 65000,
    req: 'tech_smart_grid',
    buff: { unlockHeli: true, dailyRep: 35 },
    desc: 'Mở khóa chế độ BAY TRỰC THĂNG (phím T trong Nhập vai CEO) lượn khắp bầu trời Vũng Tàu + 35 Uy tín/ngày!',
  },
  tech_monopoly_vt: {
    id: 'tech_monopoly_vt',
    branch: 'city',
    name: 'Đặc Khu Kinh Tế Third’s Bay',
    rpCost: 340,
    moneyCost: 120000,
    req: 'tech_ceo_heli',
    buff: { empireBoost: 0.40, contractBonus: 0.40 },
    desc: 'Thành phố công nhận đặc khu thương hiệu riêng: +40% thu mọi BĐS/Khu đất & +40% thưởng Hợp đồng!',
  },

  // Branch 3: Finance & Warfare
  tech_insider_radar: {
    id: 'tech_insider_radar',
    branch: 'finance',
    name: 'AI Phân Tích Sàn Chứng Khoán',
    rpCost: 55,
    moneyCost: 10000,
    req: null,
    buff: { dividendBoost: 0.50, stockFeeZero: true },
    desc: 'Miễn phí giao dịch cổ phiếu, hiện tín hiệu Xu hướng Sàn và +50% Cổ tức hàng ngày!',
  },
  tech_headhunter_ssr: {
    id: 'tech_headhunter_ssr',
    branch: 'finance',
    name: 'Mạng Lưới Săn Nhân Tài SSR',
    rpCost: 110,
    moneyCost: 22000,
    req: 'tech_insider_radar',
    buff: { ssrDiscount: 0.30, autoXp: 10 },
    desc: 'Giảm 30% phí săn nhân sự SSR huyền thoại & tự động +10 XP cho toàn đội mỗi ngày.',
  },
  tech_pr_warfare: {
    id: 'tech_pr_warfare',
    branch: 'finance',
    name: 'Đội Tác Chiến Truyền Thông',
    rpCost: 185,
    moneyCost: 48000,
    req: 'tech_headhunter_ssr',
    buff: { warPower: 1.5, contractBonus: 0.25 },
    desc: 'Tăng 50% sát thương tấn công thị phần/cổ phiếu đối thủ AI & +25% thưởng Hợp đồng.',
  },
  tech_global_holding: {
    id: 'tech_global_holding',
    branch: 'finance',
    name: 'Tập Đoàn Holdings Đa Quốc Gia',
    rpCost: 310,
    moneyCost: 110000,
    req: 'tech_pr_warfare',
    buff: { dividendBoost: 1.0, subsidiaryMult: 1.5 },
    desc: 'Tăng gấp đôi cổ tức chứng khoán & +50% lợi nhuận nộp về từ mọi công ty con đã thâu tóm!',
  },
};

export const TECH_BRANCHES = [
  { id: 'tech', name: '🤖 AI & Công Nghệ', color: '#2563eb' },
  { id: 'city', name: '🏎️ Phố Biển & CEO', color: '#0d9488' },
  { id: 'finance', name: '📈 Tài Chính & Độc Quyền', color: '#d97706' },
];

export const TECH_ORDER = Object.keys(TECH_TREE);

// Game Dev Tycoon style: optimal slider targets per product (hidden puzzle players master!)
export const PRODUCT_PROFILES = {
  prod_travel_ai:    { ideal: { tech: 30, ux: 40, viral: 30 }, trendTag: 'Du lịch & AI', hint: 'Du khách thích UI mượt mà, dễ dùng nhất!' },
  prod_3d_game:      { ideal: { tech: 40, ux: 40, viral: 20 }, trendTag: 'Game 3D', hint: 'Game thủ đòi hỏi đồ họa/engine & gameplay cân bằng!' },
  prod_cloud_saas:   { ideal: { tech: 60, ux: 20, viral: 20 }, trendTag: 'Cloud & AI', hint: 'Doanh nghiệp ưu tiên hạ tầng Công nghệ lõi vững chắc!' },
  prod_fintech:      { ideal: { tech: 45, ux: 30, viral: 25 }, trendTag: 'Fintech', hint: 'Bảo mật công nghệ cao đi kèm trải nghiệm thanh toán nhanh!' },
  prod_metaverse_os: { ideal: { tech: 50, ux: 35, viral: 15 }, trendTag: 'SmartCity', hint: 'Hệ điều hành đô thị cần công nghệ siêu mạnh & UX trực quan!' },
};

export const MARKET_TRENDS = [
  { id: 'Du lịch & AI', label: '🔥 Sốt Du lịch Thông minh (+35% review & thu VungTau Go AI)' },
  { id: 'Game 3D', label: '🎮 Bùng nổ Game Thế giới mở (+35% review & thu OceanCraft 3D)' },
  { id: 'Cloud & AI', label: '🤖 Cơn khát AI Doanh nghiệp (+35% review & thu ThirdCloud AI)' },
  { id: 'Fintech', label: '💳 Làn sóng Thanh toán Số (+35% review & thu SeaPay SuperApp)' },
  { id: 'SmartCity', label: '🏙️ Đô thị Thông minh 5.0 (+35% review & thu SmartCity OS)' },
];

export const CRITICS = [
  {
    name: 'TechVN Review',
    focus: 'tech',
    quotes: {
      goty: 'Kiến trúc công nghệ xuất thần! Tốc độ xử lý & độ ổn định vượt chuẩn quốc tế!',
      great: 'Nền tảng kỹ thuật rất chắc tay, tối ưu hiệu năng ấn tượng trên mọi thiết bị.',
      ok: 'Công nghệ vận hành ổn định nhưng vẫn còn dư địa tăng tỷ trọng Tech lõi.',
      low: 'Độ hoàn thiện kỹ thuật chưa tương xứng — nên tăng thanh Công nghệ lõi ở bản sau!',
    },
  },
  {
    name: 'DesignPulse Asia',
    focus: 'ux',
    quotes: {
      goty: 'Kiệt tác UI/UX! Giao diện mượt như nhung, người dùng mới mở lên là mê ngay!',
      great: 'Thiết kế tinh tế, bố cục trực quan và trải nghiệm tương tác cực kỳ cuốn hút.',
      ok: 'Thẩm mỹ ổn nhưng luồng người dùng có thể gọn gàng và bóng bẩy hơn nữa.',
      low: 'Trải nghiệm người dùng hơi gượng — hãy ưu tiên thêm thanh UI/UX ở phiên bản tới!',
    },
  },
  {
    name: 'ViralMetrics',
    focus: 'viral',
    quotes: {
      goty: 'Cơn bão mạng xã hội! Tốc độ lan tỏa & giữ chân người dùng phá kỷ lục toàn ngành!',
      great: 'Chiến dịch ra mắt tạo tiếng vang lớn, cộng đồng chia sẻ rầm rộ từ ngày đầu.',
      ok: 'Độ phủ truyền thông ở mức khá, tăng thêm điểm Marketing sẽ bùng nổ mạnh hơn.',
      low: 'Ít người biết tới ngày ra mắt — hãy phân bổ thêm ngân sách Marketing Viral!',
    },
  },
  {
    name: 'Forbes Tech Global',
    focus: 'overall',
    quotes: {
      goty: 'SIÊU PHẨM GOTY! Third’s Studio chính thức định hình lại bản đồ công nghệ khu vực!',
      great: 'Cú hích thương mại xuất sắc — định giá tập đoàn và doanh thu định kỳ tăng mạnh.',
      ok: 'Sản phẩm thương mại tốt, cần cân chỉnh tỷ lệ Tech/UX/Viral sát thị hiếu hơn.',
      low: 'Chưa tạo đột phá doanh thu như kỳ vọng — hãy theo sát Hot Trend thị trường!',
    },
  },
];

// Staff Traits (Kairosoft / Software Inc. personality!)
export const STAFF_TRAITS = {
  genius:     { id: 'genius', name: 'Thiên Tài', badge: '🧠 Thiên Tài', color: '#2563eb', desc: '+28% tốc độ làm việc & sinh thêm RP' },
  coffeeholic:{ id: 'coffeeholic', name: 'Nghiện Cà Phê', badge: '☕ Cà Phê', color: '#b45309', desc: 'Hồi năng lượng nhanh gấp đôi khi nghỉ' },
  night_owl:  { id: 'night_owl', name: 'Cú Đêm', badge: '🦉 Cú Đêm', color: '#6d28d9', desc: '+35% năng suất khi bật ánh sáng Tăng ca tối' },
  rainmaker:  { id: 'rainmaker', name: 'Thánh Chốt Sale', badge: '💎 Chốt Sale', color: '#059669', desc: '+$140/ngày doanh thu thụ động riêng' },
  comedian:   { id: 'comedian', name: 'Cây Hài Team', badge: '🎉 Cây Hài', color: '#ec4899', desc: 'Tăng +12% tinh thần cho đồng nghiệp xung quanh' },
  workaholic: { id: 'workaholic', name: 'Chiến Thần Deadline', badge: '⚡ Deadline', color: '#dc2626', desc: 'Giảm 40% hao năng lượng khi làm việc' },
};

export const TRAIT_KEYS = Object.keys(STAFF_TRAITS);

export const SSR_CANDIDATES = [
  { id: 'ssr_linh', name: 'Dr. Thiên Minh (SSR)', role: 'dev', level: 4, trait: 'genius', model: 'character-male-c', cost: 14500, title: 'Cựu Kiến trúc sư AI Silicon Valley' },
  { id: 'ssr_vy', name: 'Tường Vy (SSR)', role: 'designer', level: 4, trait: 'comedian', model: 'character-female-c', cost: 13500, title: 'Giám đốc Nghệ thuật từng đoạt RedDot' },
  { id: 'ssr_khang', name: 'Vĩnh Khang (SSR)', role: 'sales', level: 4, trait: 'rainmaker', model: 'character-male-d', cost: 14000, title: 'Bậc thầy tăng trưởng triệu người dùng' },
  { id: 'ssr_quynh', name: 'Bảo Quỳnh (SSR)', role: 'ceo', level: 5, trait: 'workaholic', model: 'character-female-a', cost: 22000, title: 'Nữ tướng điều hành Kỳ Lân công nghệ' },
];

export function createTycoonState() {
  const stocks = {};
  for (const sym of STOCK_ORDER) {
    const def = STOCK_TICKERS[sym];
    const hist = [];
    let p = def.basePrice;
    for (let i = 0; i < 16; i++) {
      p = Math.max(def.basePrice * 0.45, Math.round((p * (0.97 + Math.random() * 0.06)) * 10) / 10);
      hist.push(p);
    }
    stocks[sym] = { price: hist[hist.length - 1], prevPrice: hist[hist.length - 2], history: hist, owned: 0, avgCost: 0 };
  }
  const rivals = {};
  for (const rid of RIVAL_ORDER) {
    const def = AI_RIVALS[rid];
    rivals[rid] = {
      share: def.baseShare,
      annexed: false,
      morale: 100,
      cooldown: 0,
    };
  }
  return {
    rp: 40, // Starter Research Points so Duy can test Tech Tree right away!
    unlockedTech: {},
    stocks,
    rivals,
    ipoDone: false,
    ipoValuation: 0,
    marketTrendIdx: 0,
    marketNews: 'Thị trường Vũng Tàu đang sôi động — cổ phiếu du lịch & AI thu hút dòng tiền lớn!',
    stockTickAccum: 0,
    activeCrisis: null, // { id, type: 'server_fire' | 'ddos' | 'vip_deal', title, desc, timer, targetId, x, z, deal }
    crisisCooldown: 18,
    pendingReview: null, // { productId, productName, version, scores, avgScore, mult, dailyEarn, users }
    ceoStats: { pickups: 0, dealsClosed: 0, crisesSolved: 0, takeovers: 0 },
  };
}

export function ensureTycoonState(state) {
  if (!state.tycoon || typeof state.tycoon !== 'object') {
    state.tycoon = createTycoonState();
    return state.tycoon;
  }
  const t = state.tycoon;
  const fresh = createTycoonState();
  if (!Number.isFinite(t.rp)) t.rp = 40;
  if (!t.unlockedTech || typeof t.unlockedTech !== 'object') t.unlockedTech = {};
  if (!t.stocks || typeof t.stocks !== 'object') t.stocks = fresh.stocks;
  for (const sym of STOCK_ORDER) {
    if (!t.stocks[sym]) t.stocks[sym] = fresh.stocks[sym];
    if (!Array.isArray(t.stocks[sym].history) || t.stocks[sym].history.length < 4) t.stocks[sym].history = fresh.stocks[sym].history;
  }
  if (!t.rivals || typeof t.rivals !== 'object') t.rivals = fresh.rivals;
  for (const rid of RIVAL_ORDER) {
    if (!t.rivals[rid]) t.rivals[rid] = fresh.rivals[rid];
  }
  if (!Number.isFinite(t.marketTrendIdx)) t.marketTrendIdx = 0;
  if (!t.marketNews) t.marketNews = fresh.marketNews;
  if (!Number.isFinite(t.stockTickAccum)) t.stockTickAccum = 0;
  if (!Number.isFinite(t.crisisCooldown)) t.crisisCooldown = 14;
  if (!t.ceoStats) t.ceoStats = { pickups: 0, dealsClosed: 0, crisesSolved: 0, takeovers: 0 };
  return t;
}

export function computeTechBonuses(state) {
  const t = ensureTycoonState(state);
  const out = {
    workBonus: 0,
    crisisShield: 0,
    upkeepDiscount: 0,
    productBoost: 0,
    rpBonus: 0,
    carSpeedMult: 1,
    pickupBonus: 0,
    empireBoost: 0,
    tourismBoost: 0,
    unlockHeli: false,
    dailyRep: 0,
    contractBonus: 0,
    dividendBoost: 0,
    stockFeeZero: false,
    ssrDiscount: 0,
    autoXp: 0,
    warPower: 1,
    subsidiaryMult: 1,
  };
  for (const id of TECH_ORDER) {
    if (!t.unlockedTech[id]) continue;
    const b = TECH_TREE[id]?.buff;
    if (!b) continue;
    if (b.workBonus) out.workBonus += b.workBonus;
    if (b.crisisShield) out.crisisShield = Math.max(out.crisisShield, b.crisisShield);
    if (b.upkeepDiscount) out.upkeepDiscount += b.upkeepDiscount;
    if (b.productBoost) out.productBoost += b.productBoost;
    if (b.rpBonus) out.rpBonus += b.rpBonus;
    if (b.carSpeedMult) out.carSpeedMult = Math.max(out.carSpeedMult, b.carSpeedMult);
    if (b.pickupBonus) out.pickupBonus += b.pickupBonus;
    if (b.empireBoost) out.empireBoost += b.empireBoost;
    if (b.tourismBoost) out.tourismBoost += b.tourismBoost;
    if (b.unlockHeli) out.unlockHeli = true;
    if (b.dailyRep) out.dailyRep += b.dailyRep;
    if (b.contractBonus) out.contractBonus += b.contractBonus;
    if (b.dividendBoost) out.dividendBoost += b.dividendBoost;
    if (b.stockFeeZero) out.stockFeeZero = true;
    if (b.ssrDiscount) out.ssrDiscount = Math.max(out.ssrDiscount, b.ssrDiscount);
    if (b.autoXp) out.autoXp += b.autoXp;
    if (b.warPower) out.warPower = Math.max(out.warPower, b.warPower);
    if (b.subsidiaryMult) out.subsidiaryMult = Math.max(out.subsidiaryMult, b.subsidiaryMult);
  }
  // Annexed rival subsidiary bonuses!
  if (t.rivals.rival_apex?.annexed) out.empireBoost += 0.20;
  if (t.rivals.rival_nova?.annexed) { out.workBonus += 0.30; out.productBoost += 0.25; }
  if (t.rivals.rival_ocea?.annexed) { out.tourismBoost += 0.28; out.rpBonus += 25; }
  return out;
}

export function getDailyDividendsAndSubsidiaries(state) {
  const t = ensureTycoonState(state);
  const tb = computeTechBonuses(state);
  let stockDiv = 0;
  let portfolioValue = 0;
  for (const sym of STOCK_ORDER) {
    const st = t.stocks[sym];
    const def = STOCK_TICKERS[sym];
    if (!st || st.owned <= 0) continue;
    const val = st.owned * st.price;
    portfolioValue += val;
    stockDiv += val * (def.dividendRate || 0) * (1 + tb.dividendBoost);
  }
  let subsidiaryIncome = 0;
  let annexedCount = 0;
  for (const rid of RIVAL_ORDER) {
    if (t.rivals[rid]?.annexed) {
      annexedCount++;
      subsidiaryIncome += Math.round(AI_RIVALS[rid].subsidiaryDaily * tb.subsidiaryMult);
    }
  }
  return {
    stockDividends: Math.round(stockDiv),
    subsidiaryIncome,
    portfolioValue: Math.round(portfolioValue),
    annexedCount,
  };
}

export function getPlayerMarketShare(state) {
  const t = ensureTycoonState(state);
  const rivalSum = RIVAL_ORDER.reduce((sum, rid) => sum + (t.rivals[rid]?.annexed ? 0 : (t.rivals[rid]?.share || 0)), 0);
  return Math.max(5, Math.min(100, Math.round(100 - rivalSum)));
}

export function getDailyRpGain(state) {
  const tb = computeTechBonuses(state);
  const devs = (state.staff || []).filter((s) => s.role === 'dev' || s.role === 'ceo').length;
  const geniusCount = (state.staff || []).filter((s) => s.trait === 'genius').length;
  const servers = (state.furniture || []).filter((f) => f.type === 'server_rack' || f.type === 'vr_pod').length;
  const labBonus = ((state.properties?.prop_cowork || 0) * 6);
  return 10 + devs * 4 + geniusCount * 5 + servers * 5 + labBonus + tb.rpBonus;
}

// --- Real-Time Stock Market Actions ---

export function tickStockMarket(state, dt) {
  const t = ensureTycoonState(state);
  t.stockTickAccum += dt;
  if (t.stockTickAccum < 4.5) return;
  t.stockTickAccum = 0;

  const isFest = state.activeEvent?.id === 'sea_festival' || state.activeCampaign?.id === 'fireworks_gala';
  const isHack = state.activeCampaign?.id === 'tech_hackathon' || state.activeEvent?.id === 'vc_summit';
  const isRain = state.weather === 'rain';

  for (const sym of STOCK_ORDER) {
    const def = STOCK_TICKERS[sym];
    const st = t.stocks[sym];
    if (def.isPlayerStock && !t.ipoDone) continue;
    st.prevPrice = st.price;

    // Mean reversion + random walk + live world synergy!
    let targetBase = def.basePrice;
    if (def.isPlayerStock) {
      const share = getPlayerMarketShare(state);
      targetBase = Math.max(95, 110 + (state.reputation || 0) * 0.16 + share * 1.4);
    }
    let drift = (targetBase - st.price) / targetBase * 0.08;
    if (sym === 'VTOUR' || sym === 'OCEA') {
      if (isFest) drift += 0.045;
      if (isRain) drift -= 0.025;
    }
    if (sym === 'AICHIP' || sym === 'NOVA') {
      if (isHack) drift += 0.04;
    }
    if (def.rivalId && t.rivals[def.rivalId]?.annexed) {
      drift += 0.025; // Your subsidiary performs well!
    }
    const shock = (Math.random() * 2 - 1) * def.volatility;
    const next = Math.max(targetBase * 0.28, Math.min(targetBase * 3.8, st.price * (1 + drift + shock)));
    st.price = Math.round(next * 10) / 10;
    st.history.push(st.price);
    if (st.history.length > 20) st.history.shift();
  }
}

export function buyStock(state, sym, qty, pushToast) {
  const t = ensureTycoonState(state);
  const def = STOCK_TICKERS[sym];
  const st = t.stocks[sym];
  if (!def || !st) return { ok: false, reason: 'Mã cổ phiếu không hợp lệ' };
  if (def.isPlayerStock && !t.ipoDone) {
    return { ok: false, reason: 'Hãy bấm Lên Sàn IPO [THIRD] trước để giao dịch cổ phiếu công ty bạn!' };
  }
  const tb = computeTechBonuses(state);
  const maxAllowed = def.rivalId ? AI_RIVALS[def.rivalId].totalShares - st.owned : 999999;
  const amount = Math.max(1, Math.min(maxAllowed, Math.floor(qty)));
  if (amount <= 0) return { ok: false, reason: 'Bạn đã nắm giữ 100% cổ phần công ty này!' };

  // Realistic market impact / price slippage on large bulk accumulation!
  const slippageMult = 1 + Math.min(0.18, (amount / 100) * 0.032);
  const execPrice = Math.round(st.price * slippageMult * 10) / 10;
  const feeMult = tb.stockFeeZero ? 1.0 : 1.01;
  const rawCost = Math.round(amount * execPrice * feeMult);
  const cost = state.admin ? 0 : rawCost;
  if (state.money < cost) return { ok: false, reason: `Thiếu tiền mua ${amount} CP ${sym} (cần $${cost.toLocaleString('en-US')})` };

  const prevTotal = st.owned * st.avgCost;
  state.money -= cost;
  state.stats.totalSpent += cost;
  st.owned += amount;
  st.avgCost = Math.round(((prevTotal + amount * execPrice) / st.owned) * 10) / 10;
  // Market price ticks up slightly after a big buy order
  st.prevPrice = st.price;
  st.price = Math.round(st.price * (1 + Math.min(0.14, (amount / 100) * 0.025)) * 10) / 10;

  // Check Hostile Takeover (>= 51% of rival shares!)
  let takeoverMsg = '';
  if (def.rivalId) {
    const rival = t.rivals[def.rivalId];
    const rdef = AI_RIVALS[def.rivalId];
    const pct = (st.owned / rdef.totalShares) * 100;
    if (!rival.annexed && pct >= 51) {
      rival.annexed = true;
      rival.share = 0;
      t.ceoStats.takeovers = (t.ceoStats.takeovers || 0) + 1;
      state.reputation += 220;
      state.fireworksQueue = (state.fireworksQueue || 0) + 14;
      takeoverMsg = ` 🏆 THÂU TÓM THÀNH CÔNG ${rdef.name.toUpperCase()} (${pct.toFixed(0)}%)! Giữ ≥510 CP để nhận +$${rdef.subsidiaryDaily.toLocaleString('en-US')}/ngày!`;
    }
  }
  if (pushToast) {
    pushToast(state, `📈 Mua ${amount} CP ${sym} giá $${execPrice.toFixed(1)}${takeoverMsg}`, 'good');
  }
  return { ok: true, sym, amount, cost, owned: st.owned };
}

export function sellStock(state, sym, qty, pushToast) {
  const t = ensureTycoonState(state);
  const def = STOCK_TICKERS[sym];
  const st = t.stocks[sym];
  if (!def || !st || st.owned <= 0) return { ok: false, reason: 'Bạn không nắm giữ cổ phiếu này' };

  // Seal Hostile Takeover Exploit: must retain >= 510 controlling shares (51%) for annexed subsidiaries!
  const minHold = (def.rivalId && t.rivals[def.rivalId]?.annexed) ? Math.ceil(AI_RIVALS[def.rivalId].totalShares * 0.51) : 0;
  const sellable = Math.max(0, st.owned - minHold);
  if (sellable <= 0) {
    return { ok: false, reason: `Cần giữ tối thiểu ${minHold} CP (51%) để duy trì quyền kiểm soát Công ty con ${AI_RIVALS[def.rivalId].name}!` };
  }

  const amount = Math.max(1, Math.min(sellable, Math.floor(qty)));
  const proceeds = Math.round(amount * st.price);
  const profit = Math.round((st.price - st.avgCost) * amount);
  st.owned -= amount;
  if (st.owned === 0) st.avgCost = 0;
  state.money += proceeds;
  state.stats.totalEarned += Math.max(0, profit);
  if (pushToast) {
    const sign = profit >= 0 ? '+' : '';
    pushToast(state, `💵 Bán ${amount} CP ${sym} thu $${proceeds.toLocaleString('en-US')} (Lãi/Lỗ: ${sign}$${profit.toLocaleString('en-US')})`, profit >= 0 ? 'good' : 'info');
  }
  return { ok: true, proceeds, profit };
}

export function launchCompanyIpo(state, pushToast) {
  const t = ensureTycoonState(state);
  if (t.ipoDone) return { ok: false, reason: 'Third’s Studio đã niêm yết IPO rồi!' };
  if (!state.admin && state.reputation < 350) {
    return { ok: false, reason: `Cần ít nhất 350 Uy tín để lên sàn IPO (hiện có ${Math.round(state.reputation)})` };
  }
  const raise = Math.round(95000 + state.reputation * 180 + (state.hqFloors || 1) * 25000);
  t.ipoDone = true;
  t.ipoValuation = raise * 4;
  // Seed live [THIRD] stock listing with 100 founder shares!
  const initPrice = Math.round((115 + state.reputation * 0.16) * 10) / 10;
  t.stocks.THIRD = {
    price: initPrice,
    prevPrice: initPrice,
    history: Array.from({ length: 12 }, (_, i) => Math.round((initPrice * (0.9 + i * 0.01)) * 10) / 10),
    owned: 100,
    avgCost: initPrice,
  };
  state.money += raise;
  state.stats.totalEarned += raise;
  state.reputation += 140;
  state.fireworksQueue = (state.fireworksQueue || 0) + 14;
  t.marketNews = `🔔 Third’s Studio chính thức niêm yết mã [THIRD] giá $${initPrice}/CP — gọi vốn +$${raise.toLocaleString('en-US')}!`;
  if (pushToast) {
    pushToast(state, `🔔 RUNG CHUÔNG IPO THÀNH CÔNG! Mã [THIRD] lên sàn giá $${initPrice} (+$${raise.toLocaleString('en-US')} & 100 CP sáng lập)!`, 'good');
  }
  return { ok: true, raise, valuation: t.ipoValuation };
}

// --- AI Rival Corporate Warfare ---

export function attackRival(state, rivalId, actionType, pushToast) {
  const t = ensureTycoonState(state);
  const rdef = AI_RIVALS[rivalId];
  const rival = t.rivals[rivalId];
  if (!rdef || !rival) return { ok: false, reason: 'Không tìm thấy đối thủ' };
  if (rival.annexed) return { ok: false, reason: `${rdef.name} đã là công ty con của bạn!` };
  if ((rival.cooldown || 0) > 0) return { ok: false, reason: `Đợi ${rival.cooldown} ngày nữa để ra đòn tiếp vào ${rdef.name}` };

  const tb = computeTechBonuses(state);
  const power = tb.warPower || 1;
  const stock = t.stocks[rdef.ticker];

  if (actionType === 'pr_war') {
    const cost = state.admin ? 0 : 14000;
    if (state.money < cost) return { ok: false, reason: `Thiếu ngân sách chiến dịch PR ($${cost.toLocaleString()})` };
    state.money -= cost;
    state.stats.totalSpent += cost;
    const steal = Math.min(rival.share - 2, Math.round(5 * power));
    rival.share = Math.max(2, rival.share - steal);
    if (stock) stock.price = Math.max(STOCK_TICKERS[rdef.ticker].basePrice * 0.35, Math.round(stock.price * (1 - 0.14 * power) * 10) / 10);
    rival.cooldown = 2;
    state.reputation += 35;
    t.marketNews = `⚔️ Third’s Studio mở chiến dịch PR áp đảo ${rdef.name}! Cổ phiếu ${rdef.ticker} lao dốc mạnh!`;
    if (pushToast) pushToast(state, `⚔️ Giành +${steal}% thị phần từ ${rdef.name}! Giá CP ${rdef.ticker} giảm còn $${stock?.price} — cơ hội gom cổ phiếu thâu tóm!`, 'good');
    return { ok: true, steal };
  }

  if (actionType === 'price_war') {
    const cost = state.admin ? 0 : 22000;
    if (state.money < cost) return { ok: false, reason: `Thiếu ngân sách phá giá ($${cost.toLocaleString()})` };
    state.money -= cost;
    state.stats.totalSpent += cost;
    const steal = Math.min(rival.share - 1, Math.round(8 * power));
    rival.share = Math.max(1, rival.share - steal);
    if (stock) stock.price = Math.max(STOCK_TICKERS[rdef.ticker].basePrice * 0.30, Math.round(stock.price * (1 - 0.22 * power) * 10) / 10);
    rival.cooldown = 3;
    t.marketNews = `💥 Chiến tranh giá khốc liệt! ${rdef.name} mất ${steal}% thị phần, cổ phiếu ${rdef.ticker} sụt mạnh!`;
    if (pushToast) pushToast(state, `💥 Đánh sập ${steal}% thị phần của ${rdef.name}! Cổ phiếu ${rdef.ticker} rớt mạnh còn $${stock?.price}!`, 'good');
    return { ok: true, steal };
  }

  return { ok: false, reason: 'Hành động không hợp lệ' };
}

// --- R&D Tech Tree ---

export function unlockTechNode(state, techId, pushToast) {
  const t = ensureTycoonState(state);
  const def = TECH_TREE[techId];
  if (!def) return { ok: false, reason: 'Không tìm thấy công nghệ' };
  if (t.unlockedTech[techId]) return { ok: false, reason: 'Công nghệ này đã mở khóa rồi' };
  if (def.req && !t.unlockedTech[def.req]) {
    return { ok: false, reason: `Cần mở khóa "${TECH_TREE[def.req]?.name}" trước!` };
  }
  const rpNeed = state.admin ? 0 : def.rpCost;
  const mNeed = state.admin ? 0 : def.moneyCost;
  if (t.rp < rpNeed) return { ok: false, reason: `Thiếu Điểm Nghiên Cứu RP (cần ${rpNeed} RP, hiện có ${Math.floor(t.rp)})` };
  if (state.money < mNeed) return { ok: false, reason: `Thiếu ngân sách R&D (cần $${mNeed.toLocaleString()})` };

  t.rp -= rpNeed;
  state.money -= mNeed;
  state.stats.totalSpent += mNeed;
  t.unlockedTech[techId] = true;
  state.reputation += 45;
  state.dirtyWorld = true;
  if (pushToast) pushToast(state, `🧬 Đã nghiên cứu xong "${def.name}"! (${def.desc})`, 'good');
  return { ok: true, techId };
}

// --- Game Dev Tycoon Style Product Review Scorer ---

export function evaluateProductReview(state, productId, sliders, version) {
  const t = ensureTycoonState(state);
  const prof = PRODUCT_PROFILES[productId] || { ideal: { tech: 34, ux: 33, viral: 33 }, trendTag: '' };
  const s = sliders || { tech: 34, ux: 33, viral: 33 };
  const diff = Math.abs(s.tech - prof.ideal.tech) + Math.abs(s.ux - prof.ideal.ux) + Math.abs(s.viral - prof.ideal.viral);
  // Accuracy 0..1: 0 diff = 1.0, 90 diff = 0.25
  const accuracy = Math.max(0.22, 1 - diff / 115);
  const activeTrend = MARKET_TRENDS[t.marketTrendIdx % MARKET_TRENDS.length];
  const trendHit = activeTrend?.id === prof.trendTag;
  const base = 5.4 + accuracy * 3.8 + (trendHit ? 0.8 : 0) + Math.min(0.6, version * 0.12);

  const scores = CRITICS.map((cr) => {
    // Domain-weighted scoring so TechVN reacts strongly to Tech slider, DesignPulse to UX, ViralMetrics to Viral!
    let focusBonus = 0;
    if (cr.focus !== 'overall' && prof.ideal[cr.focus] !== undefined) {
      const fDiff = Math.abs((s[cr.focus] || 33) - prof.ideal[cr.focus]);
      focusBonus = Math.max(-0.9, 0.55 - fDiff * 0.045);
    }
    const jitter = (Math.random() - 0.48) * 0.7;
    const sc = Math.max(3.5, Math.min(10, Math.round((base + focusBonus + jitter) * 10) / 10));
    const tier = sc >= 9.0 ? 'goty' : sc >= 7.8 ? 'great' : sc >= 6.6 ? 'ok' : 'low';
    const quote = cr.quotes[tier];
    return { critic: cr.name, score: sc, quote };
  });

  const avgScore = Math.round((scores.reduce((a, b) => a + b.score, 0) / scores.length) * 10) / 10;
  // Review score drives revenue multiplier (0.75x at 5.0 up to 2.2x at 9.5+ GOTY!)
  const mult = avgScore >= 9.0 ? 2.15 : avgScore >= 8.0 ? 1.55 : avgScore >= 7.0 ? 1.18 : 0.85;
  return { scores, avgScore, mult, trendHit, goty: avgScore >= 9.0 };
}

// --- Live 3D Crises & Interactive Minigames ---

export function spawnRandomCrisis(state, pushToast) {
  const t = ensureTycoonState(state);
  if (t.activeCrisis) return null;

  const roll = Math.random();
  const servers = (state.furniture || []).filter((f) => f.type === 'server_rack' || f.type === 'vr_pod');
  if (roll < 0.34 && servers.length) {
    const pick = servers[Math.floor(Math.random() * servers.length)];
    t.activeCrisis = {
      id: `cr_${Date.now()}`,
      type: 'server_fire',
      title: '🔥 QUÁ TẢI TỦ SERVER!',
      desc: `Tủ máy chủ ở Tầng ${pick.floor || 1} đang bốc khói! Bấm "Sửa Ngay" để cứu dữ liệu & nhận thưởng bảo mật!`,
      timer: 26,
      targetId: pick.id,
      floor: pick.floor || 1,
      x: pick.x,
      z: pick.z,
    };
  } else if (roll < 0.67) {
    t.activeCrisis = {
      id: `cr_${Date.now()}`,
      type: 'ddos',
      title: '🛡️ TẤN CÔNG DDOS VÀO HỆ THỐNG!',
      desc: 'Hacker đối thủ đang đánh sập cổng mạng! Vào tường lửa chặn 5 gói tin độc hại để nhận thưởng +$16,000!',
      timer: 28,
    };
  } else {
    const baseOffer = Math.round(18000 + (state.reputation || 100) * 35);
    t.activeCrisis = {
      id: `cr_${Date.now()}`,
      type: 'vip_deal',
      title: '🤝 TỶ PHÚ QUỐC TẾ GHÉ ĐÀM PHÁN!',
      desc: 'Khách VIP đang chờ chốt thương vụ lớn — bạn chọn nhận ngay hay ép giá thêm trong tối đa 3 vòng?',
      timer: 32,
      deal: {
        round: 1,
        maxRounds: 3,
        offer: baseOffer,
        patience: 88,
      },
    };
  }
  if (pushToast) pushToast(state, `🚨 ${t.activeCrisis.title} — Nhấp thanh cảnh báo trên cùng để xử lý ngay!`, 'warn');
  return t.activeCrisis;
}

export function resolveCrisis(state, outcome, pushToast) {
  const t = ensureTycoonState(state);
  const cr = t.activeCrisis;
  if (!cr) return { ok: false };
  const tb = computeTechBonuses(state);
  t.activeCrisis = null;
  t.crisisCooldown = 36 + Math.random() * 22;

  if (outcome === 'win') {
    t.ceoStats.crisesSolved = (t.ceoStats.crisesSolved || 0) + 1;
    const bonus = cr.type === 'ddos' ? 16000 : cr.type === 'server_fire' ? 12000 : (cr.deal?.offer || 20000);
    state.money += bonus;
    state.stats.totalEarned += bonus;
    state.reputation += 40;
    t.rp += 15;
    if (cr.type === 'vip_deal') t.ceoStats.dealsClosed = (t.ceoStats.dealsClosed || 0) + 1;
    if (pushToast) pushToast(state, `✅ Xử lý xuất sắc! Thưởng +$${bonus.toLocaleString()} · +40 Uy tín · +15 RP!`, 'good');
    return { ok: true, bonus };
  }

  // Timeout or failed negotiation (fairly capped at 12% cash so early startups are never wiped!)
  const rawPen = Math.min(6500, Math.max(800, Math.round((state.money || 0) * 0.12)));
  const penalty = cr.type === 'vip_deal' ? 0 : Math.round(rawPen * (1 - tb.crisisShield));
  if (penalty > 0 && !state.admin) state.money = Math.max(0, state.money - penalty);
  if (pushToast) {
    pushToast(
      state,
      cr.type === 'vip_deal'
        ? '😬 Khách VIP hết kiên nhẫn và đã rời đi — lần sau hãy chốt sớm hơn!'
        : `⚠️ Sự cố gây gián đoạn hệ thống (-$${penalty.toLocaleString('en-US')}).`,
      'warn',
    );
  }
  return { ok: true, penalty };
}

export function negotiateVipDeal(state, action, pushToast) {
  const t = ensureTycoonState(state);
  const cr = t.activeCrisis;
  if (!cr || cr.type !== 'vip_deal' || !cr.deal) return { ok: false };

  if (action === 'accept') {
    return resolveCrisis(state, 'win', pushToast);
  }
  if (action === 'push') {
    const risk = 100 - cr.deal.patience;
    if (Math.random() * 100 < risk) {
      return resolveCrisis(state, 'fail', pushToast);
    }
    cr.deal.round += 1;
    cr.deal.offer = Math.round(cr.deal.offer * 1.38);
    cr.deal.patience = Math.max(22, cr.deal.patience - (24 + Math.floor(Math.random() * 14)));
    if (cr.deal.round > cr.deal.maxRounds) {
      return resolveCrisis(state, 'win', pushToast);
    }
    if (pushToast) pushToast(state, `🔥 Ép giá thành công! Đối tác nâng đề nghị lên $${cr.deal.offer.toLocaleString()}!`, 'good');
    return { ok: true, deal: cr.deal };
  }
  return { ok: false };
}

export function advanceTycoonDay(state, pushToast) {
  const t = ensureTycoonState(state);
  const rpGain = getDailyRpGain(state);
  t.rp += rpGain;

  // Rotate market trend every 4 days
  if (state.day % 4 === 0) {
    t.marketTrendIdx = (t.marketTrendIdx + 1) % MARKET_TRENDS.length;
    const tr = MARKET_TRENDS[t.marketTrendIdx];
    t.marketNews = tr.label;
    if (pushToast) pushToast(state, `📊 Xu hướng thị trường mới: ${tr.label}`, 'info');
  }

  // Tick rival cooldowns & slight dynamic rival AI moves
  for (const rid of RIVAL_ORDER) {
    const r = t.rivals[rid];
    if (!r || r.annexed) continue;
    if ((r.cooldown || 0) > 0) r.cooldown -= 1;
    if (Math.random() < 0.25 && r.share < 32) {
      r.share = Math.min(35, r.share + 1);
    }
  }
  return { rpGain };
}

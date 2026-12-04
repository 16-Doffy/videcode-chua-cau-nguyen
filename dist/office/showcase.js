// Third's Office — Pre-built starter & showcase layouts inspired by the isometric studio diorama.
import {
  createEmptyState, paintRoomRect, placeFurniture, hireStaff,
  refreshAvailableContracts, acceptContract,
} from './sim.js';

/**
 * Default Showcase Office — matches the multi-room timber-glass diorama layout:
 * - Top peak: CEO Suite (walnut wood, executive desk, bookcase, world map, plants)
 * - Upper-left wing: Dev / Engineering Lab (dual-monitor desks, sprint whiteboard, server rack)
 * - Center hub: Reception & Lobby (curved reception desk, sofa lounge, phone booth, trophy stand)
 * - Upper-right wing: Meeting & Collaboration (long meeting table, 4K screen, team desks, safe)
 * - Lower-right wing: Sales & Marketing (workstations, bookcase, vending machine, plants)
 * - Lower-left alcove: Pantry & Coffee Lounge (coffee bar, fridge, greenery)
 * Leaves crisp outer white grid tiles around all four edges for easy expansion!
 */
export function buildShowcaseOffice({ admin = false } = {}) {
  const s = createEmptyState({ admin, companyName: 'Third’s Studio' });
  s.money = 9200;
  s.reputation = 55;
  s.mrr = 140;

  // 1. Rooms (102 floor tiles centered on the 32x32 mega-campus with 7+ tiles of open land on ALL 4 sides!)
  const O = 7; // Centering offset on 32x32 mega-campus
  paintRoomRect(s, 3 + O, 3 + O, 6 + O, 6 + O, 'ceo', { free: true });         // 16 tiles (top peak)
  paintRoomRect(s, 3 + O, 7 + O, 6 + O, 11 + O, 'dev', { free: true });        // 20 tiles (left wing)
  paintRoomRect(s, 7 + O, 7 + O, 10 + O, 11 + O, 'reception', { free: true }); // 20 tiles (center front lobby facing Thuy Van!)
  paintRoomRect(s, 7 + O, 3 + O, 12 + O, 6 + O, 'meeting', { free: true });    // 24 tiles (right wing)
  paintRoomRect(s, 11 + O, 8 + O, 14 + O, 11 + O, 'sales', { free: true });    // 16 tiles (bottom-right)
  paintRoomRect(s, 4 + O, 12 + O, 6 + O, 13 + O, 'lounge', { free: true });    // 6 tiles (south-west pantry opening to patio)

  // 2. CEO Suite furniture
  placeFurniture(s, 'potted_plant', 3 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'world_map', 4 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'bookcase', 5 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'bookcase', 6 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'ceo_desk', 4 + O, 4 + O, 0, { free: true });
  placeFurniture(s, 'floor_lamp', 3 + O, 5 + O, 0, { free: true });
  placeFurniture(s, 'potted_plant', 6 + O, 6 + O, 0, { free: true });

  // 3. Dev / Engineering Lab
  placeFurniture(s, 'whiteboard', 3 + O, 8 + O, 1, { free: true });
  placeFurniture(s, 'filing_cabinet', 3 + O, 10 + O, 1, { free: true });
  placeFurniture(s, 'server_rack', 3 + O, 11 + O, 1, { free: true });
  placeFurniture(s, 'dev_station', 4 + O, 7 + O, 0, { free: true });
  placeFurniture(s, 'dev_station', 5 + O, 7 + O, 0, { free: true });
  placeFurniture(s, 'dev_station', 4 + O, 10 + O, 2, { free: true });
  placeFurniture(s, 'small_plant', 3 + O, 7 + O, 0, { free: true });

  // 4. Center Reception & Lobby
  placeFurniture(s, 'reception_desk', 7 + O, 7 + O, 0, { free: true });
  placeFurniture(s, 'trophy_stand', 10 + O, 7 + O, 0, { free: true });
  placeFurniture(s, 'lounge_sofa', 7 + O, 9 + O, 1, { free: true });
  placeFurniture(s, 'phone_booth', 10 + O, 9 + O, 0, { free: true });
  placeFurniture(s, 'potted_plant', 10 + O, 11 + O, 0, { free: true });

  // 5. Meeting & Collab Wing
  placeFurniture(s, 'potted_plant', 7 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'tv_screen', 8 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'meeting_table', 8 + O, 4 + O, 0, { free: true });
  placeFurniture(s, 'sales_desk', 11 + O, 3 + O, 0, { free: true });
  placeFurniture(s, 'sales_desk', 11 + O, 5 + O, 2, { free: true });
  placeFurniture(s, 'filing_cabinet', 12 + O, 6 + O, 0, { free: true });
  placeFurniture(s, 'small_plant', 12 + O, 3 + O, 0, { free: true });

  // 6. Sales & Marketing Wing
  placeFurniture(s, 'bookcase', 11 + O, 8 + O, 0, { free: true });
  placeFurniture(s, 'vending_machine', 14 + O, 8 + O, 0, { free: true });
  placeFurniture(s, 'sales_desk', 12 + O, 9 + O, 0, { free: true });
  placeFurniture(s, 'sales_desk', 13 + O, 9 + O, 0, { free: true });
  placeFurniture(s, 'potted_plant', 11 + O, 11 + O, 0, { free: true });
  placeFurniture(s, 'floor_lamp', 14 + O, 11 + O, 0, { free: true });

  // 7. Pantry & Coffee Lounge
  placeFurniture(s, 'coffee_bar', 4 + O, 12 + O, 0, { free: true });
  placeFurniture(s, 'office_fridge', 5 + O, 12 + O, 0, { free: true });
  placeFurniture(s, 'small_plant', 6 + O, 13 + O, 0, { free: true });

  // 8. Starter team (6 expressive Chibi staff with staggered autonomous interactions!)
  hireStaff(s, 'ceo', { free: true, name: 'Minh Khôi', level: 2, snapToDesk: true });
  hireStaff(s, 'dev', { free: true, name: 'Hoàng Nam', level: 1, snapToDesk: true });
  hireStaff(s, 'dev', { free: true, name: 'Thảo Vy', level: 1, snapToDesk: true });
  hireStaff(s, 'designer', { free: true, name: 'Gia Hân', level: 1, snapToDesk: true });
  hireStaff(s, 'sales', { free: true, name: 'Quốc Bảo', level: 1, snapToDesk: true });
  hireStaff(s, 'reception', { free: true, name: 'Khánh Linh', level: 1, snapToDesk: true });
  // Stagger first autonomous movements so the office feels alive right away!
  s.staff.forEach((st, i) => { st.autoActionTimer = 5 + i * 3.8; });

  // 9. Contracts: activate a mid-sized starter project at ~18% so live progress bars animate steadily
  refreshAvailableContracts(s);
  const starterOffer = s.availableContracts.find((c) => c.tier === 2) || s.availableContracts[0];
  if (starterOffer) {
    const res = acceptContract(s, starterOffer.uid);
    if (res.ok && res.project) {
      res.project.progress.code = Math.round(res.project.need.code * 0.22);
      res.project.progress.design = Math.round(res.project.need.design * 0.18);
      res.project.progress.marketing = Math.round(res.project.need.marketing * 0.16);
    }
  }
  s.toasts = [];
  s.popups = [];
  s.dirtyWorld = true;
  return s;
}

/**
 * Compact Startup Mode — start lean from a 6x6 starter studio and build up from scratch!
 */
export function buildStartupOffice({ admin = false } = {}) {
  const s = createEmptyState({ admin, companyName: 'Startup Khởi Nghiệp' });
  s.money = 6500;
  s.reputation = 15;
  s.mrr = 60;

  const O = 7;
  paintRoomRect(s, 6 + O, 6 + O, 10 + O, 9 + O, 'dev', { free: true });
  paintRoomRect(s, 6 + O, 10 + O, 10 + O, 11 + O, 'reception', { free: true });

  placeFurniture(s, 'dev_station', 7 + O, 7 + O, 0, { free: true });
  placeFurniture(s, 'sales_desk', 9 + O, 7 + O, 0, { free: true });
  placeFurniture(s, 'whiteboard', 6 + O, 8 + O, 1, { free: true });
  placeFurniture(s, 'coffee_bar', 6 + O, 11 + O, 2, { free: true });
  placeFurniture(s, 'potted_plant', 10 + O, 11 + O, 0, { free: true });

  hireStaff(s, 'dev', { free: true, name: 'Hoàng Nam', level: 1, snapToDesk: true });
  hireStaff(s, 'designer', { free: true, name: 'Gia Hân', level: 1, snapToDesk: true });

  refreshAvailableContracts(s);
  s.toasts = [];
  s.popups = [];
  s.dirtyWorld = true;
  return s;
}
